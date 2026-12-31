"use server";

import {
  acceptInvite,
  addParticipant,
  addStop,
  archiveTrip,
  createInvite,
  createTrip,
  duplicateTrip,
  removeParticipant,
  removeStop,
  restoreTrip,
  revokeInvite,
  updateTrip,
} from "@triply/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { appUrl } from "@/lib/env";
import { message } from "@/lib/messages";
import { field, withLimits } from "../action-helpers";
import { tripContext } from "../context";
import { securityEvent } from "../security-log";

export type TripFormState = { error?: string; values?: Record<string, string> };
/**
 * Em erro, devolve o que foi digitado: o React limpa o formulário depois de cada envio.
 * Em acerto, `done` é a frase que o leitor de tela anuncia.
 */
export type InlineFormState = { error?: string; values?: Record<string, string>; done?: string };

/** Nome como a pessoa vê na lista, para o aviso de acerto. */
const spoken = (text: string) => text.trim().replace(/\s+/g, " ");
export type InviteFormState = { error?: string; link?: string; expiresAt?: string };

const versionOf = (form: FormData) => Number.parseInt(field(form, "version"), 10);

const tripValues = (form: FormData) => ({
  title: field(form, "title"),
  startDate: field(form, "startDate"),
  endDate: field(form, "endDate"),
  baseCurrency: field(form, "baseCurrency"),
});

/** Ações de um botão voltam para a viagem; em erro, com o código na URL. */
function backToTrip(tripId: string, error?: string): never {
  redirect(error ? `/viagens/${tripId}?erro=${error}` : `/viagens/${tripId}`);
}

export async function createTripAction(_previous: TripFormState, form: FormData): Promise<TripFormState> {
  const values = tripValues(form);
  const ctx = await tripContext("/viagens/nova");
  const result = await withLimits("trip.create", () => createTrip(ctx, values));
  if (!result.ok) return { error: message(result.error), values };
  revalidatePath("/", "layout");
  redirect(`/viagens/${result.value.id}`);
}

export async function updateTripAction(_previous: TripFormState, form: FormData): Promise<TripFormState> {
  const tripId = field(form, "id");
  const values = tripValues(form);
  const result = await updateTrip(await tripContext(), tripId, versionOf(form), values);
  if (!result.ok) return { error: message(result.error), values };
  revalidatePath("/", "layout");
  redirect(`/viagens/${tripId}`);
}

export async function archiveTripAction(form: FormData): Promise<void> {
  const tripId = field(form, "id");
  const result = await archiveTrip(await tripContext(), tripId, versionOf(form));
  revalidatePath("/", "layout");
  backToTrip(tripId, result.ok ? undefined : result.error);
}

export async function restoreTripAction(form: FormData): Promise<void> {
  const tripId = field(form, "id");
  const result = await restoreTrip(await tripContext(), tripId, versionOf(form));
  revalidatePath("/", "layout");
  backToTrip(tripId, result.ok ? undefined : result.error);
}

export async function duplicateTripAction(form: FormData): Promise<void> {
  const tripId = field(form, "id");
  const ctx = await tripContext();
  const result = await withLimits("trip.duplicate", () => duplicateTrip(ctx, tripId));
  if (!result.ok) backToTrip(tripId, result.error);
  revalidatePath("/", "layout");
  redirect(`/viagens/${result.value.id}?copiada=1`);
}

export async function addParticipantAction(_previous: InlineFormState, form: FormData): Promise<InlineFormState> {
  const tripId = field(form, "tripId");
  const values = { name: field(form, "name"), isMinor: form.get("isMinor") === "on" ? "on" : "" };
  const ctx = await tripContext();
  const result = await withLimits("participant.add", () =>
    addParticipant(ctx, tripId, { name: values.name, isMinor: values.isMinor === "on" }),
  );
  if (!result.ok) return { error: message(result.error), values };
  revalidatePath(`/viagens/${tripId}`);
  return { done: `${spoken(values.name)} entrou na lista de quem viaja.` };
}

export async function removeParticipantAction(form: FormData): Promise<void> {
  const tripId = field(form, "tripId");
  const result = await removeParticipant(await tripContext(), tripId, field(form, "participantId"));
  revalidatePath(`/viagens/${tripId}`);
  if (!result.ok) backToTrip(tripId, result.error);
}

export async function addStopAction(_previous: InlineFormState, form: FormData): Promise<InlineFormState> {
  const tripId = field(form, "tripId");
  const values = {
    name: field(form, "name"),
    countryCode: field(form, "countryCode"),
    arriveOn: field(form, "arriveOn"),
    leaveOn: field(form, "leaveOn"),
  };
  const ctx = await tripContext();
  const result = await withLimits("stop.add", () => addStop(ctx, tripId, values));
  if (!result.ok) return { error: message(result.error), values };
  revalidatePath(`/viagens/${tripId}`);
  return { done: `${spoken(values.name)} entrou nos destinos.` };
}

export async function removeStopAction(form: FormData): Promise<void> {
  const tripId = field(form, "tripId");
  const result = await removeStop(await tripContext(), tripId, field(form, "stopId"));
  revalidatePath(`/viagens/${tripId}`);
  if (!result.ok) backToTrip(tripId, result.error);
}

export async function createInviteAction(_previous: InviteFormState, form: FormData): Promise<InviteFormState> {
  const tripId = field(form, "tripId");
  const ctx = await tripContext();
  const result = await withLimits("invite.create", () =>
    createInvite(ctx, tripId, {
      role: field(form, "role"),
      expiresInDays: Number.parseInt(field(form, "expiresInDays"), 10),
    }),
  );
  if (!result.ok) return { error: message(result.error) };
  revalidatePath(`/viagens/${tripId}`);
  return { link: appUrl(`/convite/${result.value.token}`), expiresAt: result.value.expiresAt };
}

export async function revokeInviteAction(form: FormData): Promise<void> {
  const tripId = field(form, "tripId");
  const result = await revokeInvite(await tripContext(), tripId, field(form, "inviteId"));
  revalidatePath(`/viagens/${tripId}`);
  if (!result.ok) backToTrip(tripId, result.error);
}

/** O banco conta cada convite errado e bloqueia por 15 minutos quem erra 10 vezes (item 19). */
export async function acceptInviteAction(form: FormData): Promise<void> {
  const token = field(form, "token");
  const ctx = await tripContext(`/convite/${token}`);
  const result = await withLimits("invite.accept", () => acceptInvite(ctx, token));
  if (!result.ok) {
    if (result.error === "invite_invalid") await securityEvent("invite_failed", { action: "invite.accept" });
    const code = result.error === "limit_reached" ? "invite_limit" : result.error;
    redirect(`/convite/${encodeURIComponent(token)}?erro=${code}`);
  }
  revalidatePath("/", "layout");
  redirect(`/viagens/${result.value.tripId}?entrou=1`);
}
