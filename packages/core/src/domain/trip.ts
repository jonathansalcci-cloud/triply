import { err, ok, type Result } from "../result";
import { isCurrencyCode, type CurrencyCode } from "./currency";
import { diffDays, parseLocalDate, type LocalDate } from "./dates";

export const TRIP_ROLES = ["owner", "editor", "viewer"] as const;
export type TripRole = (typeof TRIP_ROLES)[number];

/** Convite nunca cria dono: a viagem tem um dono só. */
export const INVITE_ROLES = ["editor", "viewer"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];

export const TRIP_STATUSES = ["draft", "planned", "ongoing", "completed", "archived"] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

const ROLE_RANK: Record<TripRole, number> = { owner: 3, editor: 2, viewer: 1 };

export function hasRole(actual: TripRole | null | undefined, minimum: TripRole): boolean {
  return actual != null && ROLE_RANK[actual] >= ROLE_RANK[minimum];
}

export type TripAction = "read" | "duplicate" | "edit" | "invite" | "manage_members" | "archive" | "delete";

/** Mesma regra da RLS (docs/05 §6): ler = membro; escrever = editor; administrar = dono. */
const MINIMUM_ROLE: Record<TripAction, TripRole> = {
  read: "viewer",
  duplicate: "viewer",
  edit: "editor",
  invite: "owner",
  manage_members: "owner",
  archive: "owner",
  delete: "owner",
};

export function can(role: TripRole | null | undefined, action: TripAction): boolean {
  return hasRole(role, MINIMUM_ROLE[action]);
}

export const TRIP_TITLE_MAX = 120;
export const TRIP_MAX_NIGHTS = 365;
export const PERSON_NAME_MAX = 80;
export const PLACE_NAME_MAX = 120;
export const INVITE_MAX_DAYS = 30;

const collapseSpaces = (value: string) => value.trim().replace(/\s+/g, " ");
const blankToNull = (value: string | null | undefined) => {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
};

export type TripDraft = {
  readonly title: string;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly baseCurrency: CurrencyCode;
};

export type TripInput = {
  title: string;
  startDate?: string | null;
  endDate?: string | null;
  baseCurrency: string;
};

export type TripInputError =
  | "title_required"
  | "title_too_long"
  | "dates_incomplete"
  | "invalid_date"
  | "end_before_start"
  | "trip_too_long"
  | "invalid_currency";

export function validateTripInput(input: TripInput): Result<TripDraft, TripInputError> {
  const title = collapseSpaces(input.title);
  if (title.length === 0) return err("title_required");
  if (title.length > TRIP_TITLE_MAX) return err("title_too_long");

  const rawStart = blankToNull(input.startDate);
  const rawEnd = blankToNull(input.endDate);
  if ((rawStart === null) !== (rawEnd === null)) return err("dates_incomplete");

  let startDate: LocalDate | null = null;
  let endDate: LocalDate | null = null;
  if (rawStart !== null && rawEnd !== null) {
    startDate = parseLocalDate(rawStart);
    endDate = parseLocalDate(rawEnd);
    if (startDate === null || endDate === null) return err("invalid_date");
    const nights = diffDays(startDate, endDate);
    if (nights < 0) return err("end_before_start");
    if (nights > TRIP_MAX_NIGHTS) return err("trip_too_long");
  }

  const currency = input.baseCurrency.trim().toUpperCase();
  if (!isCurrencyCode(currency)) return err("invalid_currency");

  return ok({ title, startDate, endDate, baseCurrency: currency });
}

/** Status guardado: rascunho sem datas, planejada com datas. "Em andamento" e "concluída" vêm das datas. */
export function initialStatus(trip: { startDate: LocalDate | null }): "draft" | "planned" {
  return trip.startDate === null ? "draft" : "planned";
}

export type TripPhase =
  | { readonly kind: "undated" }
  | { readonly kind: "upcoming"; readonly daysUntil: number; readonly length: number }
  | { readonly kind: "ongoing"; readonly day: number; readonly length: number }
  | { readonly kind: "finished"; readonly length: number };

/** Fase da viagem em relação a hoje (data local), ex.: "faltam 42 dias", "dia 9 de 15". */
export function tripPhase(startDate: LocalDate | null, endDate: LocalDate | null, today: LocalDate): TripPhase {
  if (startDate === null || endDate === null) return { kind: "undated" };
  const length = diffDays(startDate, endDate) + 1;
  const daysUntil = diffDays(today, startDate);
  if (daysUntil > 0) return { kind: "upcoming", daysUntil, length };
  if (diffDays(endDate, today) > 0) return { kind: "finished", length };
  return { kind: "ongoing", day: diffDays(startDate, today) + 1, length };
}

/**
 * A viagem que o Início destaca: a que está acontecendo; senão a próxima a começar;
 * senão a sem datas que vem primeiro na lista. Arquivadas e concluídas ficam de fora.
 */
export function pickNextTrip<T extends { status: TripStatus; startDate: LocalDate | null; endDate: LocalDate | null }>(
  trips: readonly T[],
  today: LocalDate,
): T | null {
  let ongoing: T | null = null;
  let upcoming: { trip: T; daysUntil: number } | null = null;
  let undated: T | null = null;
  for (const trip of trips) {
    if (trip.status === "archived") continue;
    const phase = tripPhase(trip.startDate, trip.endDate, today);
    if (phase.kind === "ongoing" && ongoing === null) ongoing = trip;
    if (phase.kind === "upcoming" && (upcoming === null || phase.daysUntil < upcoming.daysUntil)) {
      upcoming = { trip, daysUntil: phase.daysUntil };
    }
    if (phase.kind === "undated" && undated === null) undated = trip;
  }
  return ongoing ?? upcoming?.trip ?? undated;
}

export function duplicateTitle(title: string): string {
  const copy = `Cópia de ${title}`;
  return copy.length > TRIP_TITLE_MAX ? copy.slice(0, TRIP_TITLE_MAX).trimEnd() : copy;
}

export type NameError = "name_required" | "name_too_long";

function validateName(value: string, max: number): Result<string, NameError> {
  const name = collapseSpaces(value);
  if (name.length === 0) return err("name_required");
  if (name.length > max) return err("name_too_long");
  return ok(name);
}

export const validatePersonName = (value: string) => validateName(value, PERSON_NAME_MAX);
export const validatePlaceName = (value: string) => validateName(value, PLACE_NAME_MAX);

export type StopDraft = {
  readonly name: string;
  readonly countryCode: string | null;
  readonly arriveOn: LocalDate | null;
  readonly leaveOn: LocalDate | null;
};

export type StopInput = {
  name: string;
  countryCode?: string | null;
  arriveOn?: string | null;
  leaveOn?: string | null;
};

export type StopInputError = NameError | "invalid_country" | "invalid_date" | "leave_before_arrive" | "outside_trip";

export function validateStopInput(
  input: StopInput,
  trip: { startDate: LocalDate | null; endDate: LocalDate | null },
): Result<StopDraft, StopInputError> {
  const name = validatePlaceName(input.name);
  if (!name.ok) return name;

  const rawCountry = blankToNull(input.countryCode);
  const countryCode = rawCountry === null ? null : rawCountry.toUpperCase();
  if (countryCode !== null && !/^[A-Z]{2}$/.test(countryCode)) return err("invalid_country");

  const rawArrive = blankToNull(input.arriveOn);
  const rawLeave = blankToNull(input.leaveOn);
  const arriveOn = rawArrive === null ? null : parseLocalDate(rawArrive);
  const leaveOn = rawLeave === null ? null : parseLocalDate(rawLeave);
  if ((rawArrive !== null && arriveOn === null) || (rawLeave !== null && leaveOn === null)) return err("invalid_date");
  if (arriveOn !== null && leaveOn !== null && diffDays(arriveOn, leaveOn) < 0) return err("leave_before_arrive");

  if (trip.startDate !== null && trip.endDate !== null) {
    const { startDate, endDate } = trip;
    const outside = (date: LocalDate | null) =>
      date !== null && (diffDays(startDate, date) < 0 || diffDays(date, endDate) < 0);
    if (outside(arriveOn) || outside(leaveOn)) return err("outside_trip");
  }

  return ok({ name: name.value, countryCode, arriveOn, leaveOn });
}

export type InviteInputError = "invalid_role" | "invalid_expiry";

export function validateInviteInput(input: {
  role: string;
  expiresInDays: number;
}): Result<{ role: InviteRole; expiresInDays: number }, InviteInputError> {
  const role = INVITE_ROLES.find((r) => r === input.role);
  if (role === undefined) return err("invalid_role");
  if (!Number.isInteger(input.expiresInDays) || input.expiresInDays < 1 || input.expiresInDays > INVITE_MAX_DAYS) {
    return err("invalid_expiry");
  }
  return ok({ role, expiresInDays: input.expiresInDays });
}

/** Token de convite: base64url, gerado no servidor. Só o hash vai para o banco. */
export function isInviteTokenFormat(token: string): boolean {
  return /^[A-Za-z0-9_-]{20,100}$/.test(token);
}
