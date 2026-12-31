import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { configuredAppUrl } from "@/lib/app-url";
import { isProductionDeploy } from "@/lib/deploy";
import { sessionCookieOptions } from "@/lib/session-cookies";
import { checkStagingAuth, isCrossSiteWrite } from "@/server/request-guard";
import { safePath, securityEvent } from "@/server/security-log";

/** CSP com nonce por requisição (docs/06). O Next aplica o nonce aos próprios scripts. */
function contentSecurityPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV !== "production";
  // Só força https quando o app roda em https (um build local em http quebraria os arquivos).
  const https = (configuredAppUrl ?? "").startsWith("https://");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    // O navegador só conversa com o próprio app: o Supabase é chamado pelo servidor.
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/** Resposta de bloqueio: sem cache e fora dos buscadores. */
function blocked(status: 401 | 403 | 503, body: string, extra: Record<string, string> = {}): NextResponse {
  return new NextResponse(body, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      ...extra,
    },
  });
}

export async function proxy(request: NextRequest) {
  const path = safePath(request.nextUrl.pathname);

  // Item 6: site de teste com senha, antes de qualquer outra coisa.
  const gate = checkStagingAuth(process.env.STAGING_BASIC_AUTH, request.headers.get("authorization"));
  if (gate === "misconfigured") {
    await securityEvent("staging_auth_misconfigured", { path });
    return blocked(503, "Acesso de teste mal configurado.");
  }
  if (gate === "denied") {
    // Sem cabeçalho é só o primeiro acesso (o navegador ainda vai pedir a senha).
    if (request.headers.has("authorization")) await securityEvent("staging_auth_failed", { path });
    return blocked(401, "Acesso restrito.", { "www-authenticate": 'Basic realm="Triply (teste)", charset="UTF-8"' });
  }

  // Item 12: pedido que muda dados precisa vir do próprio app.
  if (isCrossSiteWrite(request.method, request.headers)) {
    await securityEvent("cross_site_blocked", { method: request.method, path, site: request.headers.get("sec-fetch-site") });
    return blocked(403, "Pedido bloqueado.");
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);
  const forwardedHeaders = () => {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("content-security-policy", csp);
    return headers;
  };

  let response = NextResponse.next({ request: { headers: forwardedHeaders() } });
  const noCacheHeaders: Record<string, string> = {};

  // Prefetch do next/link não renova a sessão: a página confere quando abrir de fato.
  const prefetch = request.headers.has("next-router-prefetch") || request.headers.get("purpose") === "prefetch";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url && key && !prefetch) {
    const supabase = createServerClient(url, key, {
      cookieOptions: sessionCookieOptions(configuredAppUrl),
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet, headers) => {
          // Resposta com cookie de sessão não pode ficar em cache: uma CDN entregaria a outra pessoa.
          Object.assign(noCacheHeaders, headers);
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request: { headers: forwardedHeaders() } });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    });
    // Renova o token da sessão. getUser (e não getSession) valida o token no servidor.
    await supabase.auth.getUser();
  }

  for (const [header, value] of Object.entries(noCacheHeaders)) response.headers.set(header, value);
  response.headers.set("content-security-policy", csp);
  if (!isProductionDeploy()) response.headers.set("x-robots-tag", "noindex, nofollow");
  return response;
}

export const config = {
  // Sem exceção para prefetch: um cabeçalho forjado não pode pular a senha de teste nem a CSP.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|brand/|photos/|manifest.webmanifest).*)"],
};
