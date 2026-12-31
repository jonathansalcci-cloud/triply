"use server";

import { addActivity, isUuid, removeActivity, updateActivity } from "@triply/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { message } from "@/lib/messages";
import { field, withLimits } from "../action-helpers";
import { tripContext } from "../context";

export type ActivityField = "day" | "title" | "start" | "end" | "notes";
export type ActivityFormValues = { localDate: string; title: string; startTime: string; endTime: string; notes: string };
/** Em erro, devolve o que foi digitado e qual campo marcar (o foco vai para ele). */
export type ActivityFormState = { error?: string; field?: ActivityField; values?: ActivityFormValues };

const FIELD_OF: Record<string, ActivityField> = {
  invalid_day: "day",
  day_outside_trip: "day",
  activity_title_required: "title",
  activity_title_too_long: "title",
  invalid_time: "start",
  end_time_without_start: "start",
  end_time_not_after_start: "end",
  notes_too_long: "notes",
};

const activityValues = (form: FormData): ActivityFormValues => ({
  localDate: field(form, "localDate"),
  title: field(form, "title"),
  startTime: field(form, "startTime"),
  endTime: field(form, "endTime"),
  notes: field(form, "notes"),
});

const failed = (code: string, values: ActivityFormValues): ActivityFormState => {
  const where = FIELD_OF[code];
  return where ? { error: message(code), field: where, values } : { error: message(code), values };
};

/** Só UUID entra no endereço de volta; o resto cai na lista de viagens. */
const itineraryPath = (tripId: string) => (isUuid(tripId) ? `/viagens/${tripId}/roteiro` : "/viagens");

/** Volta ao roteiro, no dia da atividade (o dia já passou pela validação do domínio). */
function backToDay(tripId: string, done: string, localDate: string): never {
  revalidatePath(`/viagens/${tripId}`, "layout");
  redirect(`${itineraryPath(tripId)}?feito=${done}#dia-${localDate.trim()}`);
}

export async function addActivityAction(_previous: ActivityFormState, form: FormData): Promise<ActivityFormState> {
  const tripId = field(form, "tripId");
  const values = activityValues(form);
  const ctx = await tripContext(itineraryPath(tripId));
  const result = await withLimits("activity.add", () => addActivity(ctx, tripId, values));
  if (!result.ok) return failed(result.error, values);
  backToDay(tripId, "adicionada", values.localDate);
}

export async function updateActivityAction(_previous: ActivityFormState, form: FormData): Promise<ActivityFormState> {
  const tripId = field(form, "tripId");
  const values = activityValues(form);
  const ctx = await tripContext(itineraryPath(tripId));
  const version = Number.parseInt(field(form, "version"), 10);
  const result = await updateActivity(ctx, tripId, field(form, "activityId"), version, values);
  if (!result.ok) return failed(result.error, values);
  backToDay(tripId, "salva", values.localDate);
}

export async function removeActivityAction(form: FormData): Promise<void> {
  const tripId = field(form, "tripId");
  const result = await removeActivity(await tripContext(itineraryPath(tripId)), tripId, field(form, "activityId"));
  revalidatePath(`/viagens/${tripId}`, "layout");
  redirect(`${itineraryPath(tripId)}?${result.ok ? "feito=removida" : `erro=${result.error}`}`);
}
