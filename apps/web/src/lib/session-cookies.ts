import type { CookieOptionsWithName } from "@supabase/ssr";

/**
 * Cookies da sessão do Supabase (docs/06). O padrão da biblioteca deixa o JavaScript
 * da página ler o token; aqui não: o navegador nunca fala direto com o Supabase.
 * - httpOnly: um script injetado não rouba a sessão.
 * - SameSite=Lax: pedidos de outros sites que mudam dados vão sem a sessão.
 * - Secure: em https, o cookie só trafega cifrado.
 */
export function sessionCookieOptions(appUrl: string | undefined): CookieOptionsWithName {
  return { path: "/", sameSite: "lax", httpOnly: true, secure: (appUrl ?? "").startsWith("https://") };
}
