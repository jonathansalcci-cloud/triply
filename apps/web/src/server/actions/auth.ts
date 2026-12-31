"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { appUrl } from "@/lib/env";
import { message } from "@/lib/messages";
import { safeNext } from "@/lib/redirect";
import { securityEvent } from "../security-log";
import { createSupabaseServerClient } from "../supabase";

export type LoginState = { status: "idle" | "sent" | "error"; message?: string; email?: string };

const Email = z.email();

/** Limites do Supabase Auth (pedidos por hora, intervalo entre e-mails para o mesmo endereço). */
const AUTH_RATE_LIMITS = new Set(["over_email_send_rate_limit", "over_request_rate_limit"]);

/**
 * Link mágico por e-mail (PKCE): precisa ser aberto no mesmo navegador.
 * A resposta é a mesma para e-mail novo ou já cadastrado (docs/06, item 8).
 */
export async function sendMagicLinkAction(_previous: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const next = safeNext(form.get("next"));
  if (!Email.safeParse(email).success) return { status: "error", message: "Confira o e-mail.", email };

  const supabase = await createSupabaseServerClient();
  if (supabase === null) return { status: "error", message: "O login ainda não está disponível neste ambiente.", email };

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: appUrl(`/auth/callback?next=${encodeURIComponent(next)}`) },
  });
  if (error) {
    if (error.status === 429 || AUTH_RATE_LIMITS.has(error.code ?? "")) {
      await securityEvent("auth_rate_limited", { action: "auth.magic_link" });
      return { status: "error", message: message("rate_limited"), email };
    }
    return { status: "error", message: "Não foi possível enviar o link agora. Tente de novo em alguns minutos.", email };
  }
  return { status: "sent", email, message: `Enviamos um link para ${email}. Abra neste mesmo navegador.` };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase?.auth.signOut();
  redirect("/boas-vindas");
}
