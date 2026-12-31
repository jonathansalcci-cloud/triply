"use server";

import { finishOnboarding, updateProfile } from "@triply/db";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { secureCookies } from "@/lib/env";
import { message } from "@/lib/messages";
import { profileFormValues, readProfileForm, type ProfileFormValues } from "@/lib/profile-input";
import { safeNext } from "@/lib/redirect";
import { THEME_COOKIE, isTheme } from "@/lib/theme";
import { requireSession } from "../session";

export type ProfileState = { error?: string; savedAt?: number };
export type OnboardingState = { error?: string; values?: ProfileFormValues };

export async function updateProfileAction(_previous: ProfileState, form: FormData): Promise<ProfileState> {
  const { supabase, user } = await requireSession("/perfil");
  const changes = readProfileForm(form);
  if (changes === null) return { error: message("invalid_profile") };
  await updateProfile(supabase, user.id, changes);
  revalidatePath("/", "layout");
  return { savedAt: Date.now() };
}

/** Boas-vindas do primeiro acesso: salva (ou pula) e segue para onde a pessoa ia, como um convite. */
export async function finishOnboardingAction(_previous: OnboardingState, form: FormData): Promise<OnboardingState> {
  const { supabase, user } = await requireSession("/comecar");
  const skip = form.get("intent") === "skip";
  const changes = skip ? null : readProfileForm(form);
  if (!skip && changes === null) return { error: message("invalid_profile"), values: profileFormValues(form) };
  await finishOnboarding(supabase, user.id, changes, new Date());
  revalidatePath("/", "layout");
  redirect(safeNext(form.get("next")));
}

/** Tema guardado em cookie: o servidor já entrega a página com o tema certo, sem script inline. */
export async function setThemeAction(form: FormData): Promise<void> {
  const theme = form.get("theme");
  if (!isTheme(theme)) return;
  (await cookies()).set(THEME_COOKIE, theme, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: secureCookies,
  });
  revalidatePath("/", "layout");
}
