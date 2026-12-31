"use server";

import { redirect } from "next/navigation";
import { message } from "@/lib/messages";
import { adminClient } from "../admin";
import { securityEvent } from "../security-log";
import { requireSession } from "../session";

export type DeleteAccountState = { error?: string };

/** Palavra que a pessoa digita para confirmar: evita apagar a conta num toque sem querer. */
const CONFIRMATION = "APAGAR";

/**
 * Apaga a conta e os dados (LGPD, art. 18, VI): apaga o usuário no Supabase Auth, na hora.
 * No banco, as chaves estrangeiras e o gatilho on_auth_user_deleted fazem o resto numa transação só
 * (supabase/migrations/20261228120000_lgpd_conta.sql): ou sai tudo, ou nada.
 * Se falhar, a pessoa vê o erro, e o alerta de segurança avisa a equipe, que termina pelo painel dentro do prazo.
 */
export async function deleteAccountAction(_previous: DeleteAccountState, form: FormData): Promise<DeleteAccountState> {
  const { supabase, user } = await requireSession("/perfil/apagar-conta");

  const typed = form.get("confirm");
  if (typeof typed !== "string" || typed.trim().toUpperCase() !== CONFIRMATION) {
    return { error: message("delete_confirm") };
  }

  const admin = adminClient();
  if (admin === null) {
    await securityEvent("account_delete_failed", { step: "config" });
    return { error: message("delete_failed") };
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    await securityEvent("account_delete_failed", { step: "auth", status: error.status ?? null });
    return { error: message("delete_failed") };
  }

  // O login já não existe: signOut só limpa os cookies deste navegador.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/conta-apagada");
}
