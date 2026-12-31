import { err, ok, type Result } from "../result";
import { addDays, diffDays, parseLocalDate, type LocalDate } from "./dates";

/**
 * Roteiro por dia (docs/01 §6). Cada atividade cai num dia da viagem: a data local do destino.
 * Horários são de relógio local, como a pessoa lê no papel, sem fuso.
 */

declare const localTimeBrand: unique symbol;
/** Hora de relógio no formato HH:MM (24 h). */
export type LocalTime = string & { readonly [localTimeBrand]: true };

export const ACTIVITY_TITLE_MAX = 120;
export const ACTIVITY_NOTES_MAX = 1000;
/** Mesmo teto do banco (private.limit_of('itinerary_items_per_trip')). */
export const ITINERARY_ITEMS_MAX = 500;
/** Mesmo teto da coluna position no banco. */
export const ITINERARY_POSITION_MAX = 10_000;

const LOCAL_TIME = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/;

/** Aceita "HH:MM" (formulário) e "HH:MM:SS" (banco). Devolve sempre "HH:MM". */
export function parseLocalTime(value: string): LocalTime | null {
  const match = LOCAL_TIME.exec(value.trim());
  return match ? (`${match[1]}:${match[2]}` as LocalTime) : null;
}

export type ActivityDraft = {
  readonly localDate: LocalDate;
  readonly startTime: LocalTime | null;
  readonly endTime: LocalTime | null;
  readonly title: string;
  readonly notes: string | null;
};

export type ActivityInput = {
  localDate: string;
  startTime?: string | null;
  endTime?: string | null;
  title: string;
  notes?: string | null;
};

export type ActivityInputError =
  | "trip_without_dates"
  | "activity_title_required"
  | "activity_title_too_long"
  | "invalid_day"
  | "day_outside_trip"
  | "invalid_time"
  | "end_time_without_start"
  | "end_time_not_after_start"
  | "notes_too_long";

const blankToNull = (value: string | null | undefined) => {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
};

/** Notas guardam as quebras de linha; o formulário manda "\r\n". */
const normalizeNotes = (value: string | null | undefined) => {
  const text = (value ?? "").replace(/\r\n?/g, "\n").trim();
  return text === "" ? null : text;
};

/** O dia precisa estar dentro das datas da viagem. Sem datas, não há dias para montar o roteiro. */
export function validateActivityInput(
  input: ActivityInput,
  trip: { startDate: LocalDate | null; endDate: LocalDate | null },
): Result<ActivityDraft, ActivityInputError> {
  if (trip.startDate === null || trip.endDate === null) return err("trip_without_dates");

  const title = input.title.trim().replace(/\s+/g, " ");
  if (title.length === 0) return err("activity_title_required");
  if (title.length > ACTIVITY_TITLE_MAX) return err("activity_title_too_long");

  const localDate = parseLocalDate(input.localDate.trim());
  if (localDate === null) return err("invalid_day");
  if (diffDays(trip.startDate, localDate) < 0 || diffDays(localDate, trip.endDate) < 0) return err("day_outside_trip");

  const rawStart = blankToNull(input.startTime);
  const rawEnd = blankToNull(input.endTime);
  const startTime = rawStart === null ? null : parseLocalTime(rawStart);
  const endTime = rawEnd === null ? null : parseLocalTime(rawEnd);
  if ((rawStart !== null && startTime === null) || (rawEnd !== null && endTime === null)) return err("invalid_time");
  if (endTime !== null && startTime === null) return err("end_time_without_start");
  // "HH:MM" com zeros à esquerda: comparar o texto é comparar o horário.
  if (startTime !== null && endTime !== null && endTime <= startTime) return err("end_time_not_after_start");

  const notes = normalizeNotes(input.notes);
  if (notes !== null && notes.length > ACTIVITY_NOTES_MAX) return err("notes_too_long");

  return ok({ localDate, startTime, endTime, title, notes });
}

/** Todos os dias da viagem, do primeiro ao último. */
export function tripDays(startDate: LocalDate, endDate: LocalDate): LocalDate[] {
  const days: LocalDate[] = [];
  for (let offset = 0; offset <= diffDays(startDate, endDate); offset += 1) days.push(addDays(startDate, offset));
  return days;
}

type Orderable = {
  readonly localDate: LocalDate;
  readonly startTime: LocalTime | null;
  readonly position: number;
  readonly createdAt: string;
};

/**
 * Ordem dentro do dia: sem horário primeiro (como "dia todo" na agenda), depois pelo relógio.
 * Empate: a ordem em que entraram (posição), e por fim a criação.
 */
export function compareActivities(a: Orderable, b: Orderable): number {
  if (a.localDate !== b.localDate) return a.localDate < b.localDate ? -1 : 1;
  if (a.startTime !== b.startTime) {
    if (a.startTime === null) return -1;
    if (b.startTime === null) return 1;
    return a.startTime < b.startTime ? -1 : 1;
  }
  if (a.position !== b.position) return a.position - b.position;
  if (a.createdAt === b.createdAt) return 0;
  return a.createdAt < b.createdAt ? -1 : 1;
}

export type ItineraryDay<T> = { readonly date: LocalDate; readonly dayNumber: number; readonly items: readonly T[] };

/**
 * Dias da viagem com as atividades de cada um, em ordem.
 * O que ficou fora das datas (a viagem mudou de data depois) vem à parte: nada some sem a pessoa ver.
 */
export function groupByDay<T extends Orderable>(
  items: readonly T[],
  trip: { startDate: LocalDate | null; endDate: LocalDate | null },
): { days: ItineraryDay<T>[]; outside: T[] } {
  const sorted = [...items].sort(compareActivities);
  if (trip.startDate === null || trip.endDate === null) return { days: [], outside: sorted };

  const days = tripDays(trip.startDate, trip.endDate).map((date, index) => ({ date, dayNumber: index + 1, items: [] as T[] }));
  const byDate = new Map(days.map((day) => [day.date as string, day]));
  const outside: T[] = [];
  for (const item of sorted) {
    const day = byDate.get(item.localDate);
    if (day) day.items.push(item);
    else outside.push(item);
  }
  return { days, outside };
}

/** Próxima posição: depois de todas, sem passar do teto do banco. */
export function nextActivityPosition(items: readonly { position: number }[]): number {
  const next = items.reduce((max, item) => Math.max(max, item.position), -1) + 1;
  return Math.min(next, ITINERARY_POSITION_MAX);
}
