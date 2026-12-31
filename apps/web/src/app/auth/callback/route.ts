import { getProfile } from "@triply/db";
import { NextResponse, type NextRequest } from "next/server";
import { appUrl } from "@/lib/env";
import { afterLoginPath, safeNext } from "@/lib/redirect";
import { securityEvent } from "@/server/security-log";
import { createSupabaseServerClient } from "@/server/supabase";

/** Só códigos curtos do Supabase (ex.: otp_expired) vão para o log. */
const reasonOf = (value: string | null | undefined, fallback: string) =>
  value && /^[a-z0-9_]{1,60}$/.test(value) ? value : fallback;

/** Volta do link mágico ou do Google: troca o código pela sessão (PKCE). */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const next = safeNext(params.get("next"));
  const supabase = await createSupabaseServerClient();
  if (code && supabase) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Primeiro acesso passa pelas boas-vindas. Falha ao ler o perfil não impede a entrada.
      const profile = await getProfile(supabase, data.user.id).catch(() => null);
      return NextResponse.redirect(appUrl(afterLoginPath(next, profile?.onboardedAt === null)));
    }
    await securityEvent("auth_callback_failed", { reason: reasonOf(error.code, "exchange_failed") });
  } else {
    await securityEvent("auth_callback_failed", { reason: reasonOf(params.get("error_code"), "missing_code") });
  }
  return NextResponse.redirect(appUrl("/entrar?erro=link"));
}
