import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSupabaseServerClient } from "./supabase";

export type Session = { supabase: SupabaseClient; user: User };

export type SessionState = { configured: false } | { configured: true; session: Session | null };

/** Uma leitura por requisição. getUser valida o token no servidor do Supabase. */
export const getSession = cache(async (): Promise<SessionState> => {
  const supabase = await createSupabaseServerClient();
  if (supabase === null) return { configured: false };
  const { data } = await supabase.auth.getUser();
  return { configured: true, session: data.user ? { supabase, user: data.user } : null };
});

/** Exige login. Sem Supabase ligado, leva à tela que explica a configuração. */
export async function requireSession(next = "/"): Promise<Session> {
  const state = await getSession();
  if (!state.configured) redirect("/entrar");
  if (state.session === null) redirect(next === "/" ? "/boas-vindas" : `/entrar?next=${encodeURIComponent(next)}`);
  return state.session;
}
