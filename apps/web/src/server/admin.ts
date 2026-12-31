import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseSettings } from "@/lib/env";

/**
 * Cliente com a chave secreta do Supabase. Ela ignora a RLS: use só no que a pessoa não faz com o próprio JWT.
 * Hoje, uma coisa: apagar o login dela (auth.admin.deleteUser) quando ela apaga a conta.
 *
 * A chave mora só no servidor: SUPABASE_SECRET_KEY, sem NEXT_PUBLIC_ (docs/10). O CI falha se ela
 * aparecer no código que vai ao navegador. Sem a chave, devolve null: quem chama mostra erro e não apaga nada.
 */
export function adminClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  // O prefixo evita usar por engano a chave publicável no lugar da secreta.
  if (supabaseSettings === null || !key?.startsWith("sb_secret_")) return null;
  return createClient(supabaseSettings.url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
