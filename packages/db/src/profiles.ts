import type { SupabaseClient } from "@supabase/supabase-js";
import type { CurrencyCode } from "@triply/core";
import { ProfileRow } from "./rows";
import { RepositoryError } from "./trips";

export type Profile = {
  readonly id: string;
  readonly displayName: string | null;
  readonly homeCurrency: CurrencyCode;
  readonly timezone: string;
  /** Quando concluiu ou pulou o onboarding. null: ainda não passou por ele. */
  readonly onboardedAt: string | null;
};

export type ProfileChanges = { displayName: string | null; homeCurrency: CurrencyCode; timezone: string };

const toColumns = (changes: ProfileChanges) => ({
  display_name: changes.displayName,
  home_currency: changes.homeCurrency,
  timezone: changes.timezone,
});

export async function getProfile(db: SupabaseClient, userId: string): Promise<Profile | null> {
  const { data, error } = await db
    .from("profiles")
    .select("id,display_name,home_currency,timezone,onboarded_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new RepositoryError(`abrir perfil: ${error.message}`, error.code);
  if (data === null) return null;
  const row = ProfileRow.parse(data);
  return {
    id: row.id,
    displayName: row.display_name,
    homeCurrency: row.home_currency,
    timezone: row.timezone,
    onboardedAt: row.onboarded_at,
  };
}

export async function updateProfile(db: SupabaseClient, userId: string, changes: ProfileChanges): Promise<void> {
  const { error } = await db.from("profiles").update(toColumns(changes)).eq("id", userId);
  if (error) throw new RepositoryError(`salvar perfil: ${error.message}`, error.code);
}

/** Fim do onboarding: salva o que a pessoa preencheu (nada, se ela pulou) e marca a data. */
export async function finishOnboarding(db: SupabaseClient, userId: string, changes: ProfileChanges | null, now: Date): Promise<void> {
  const patch = { ...(changes ? toColumns(changes) : {}), onboarded_at: now.toISOString() };
  const { error } = await db.from("profiles").update(patch).eq("id", userId);
  if (error) throw new RepositoryError(`concluir boas-vindas: ${error.message}`, error.code);
}
