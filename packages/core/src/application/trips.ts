import type { CurrencyCode } from "../domain/currency";
import type { LocalDate } from "../domain/dates";
import type { Budget, Expense, ExpenseDraft } from "../domain/finance";
import {
  nextActivityPosition,
  validateActivityInput,
  type ActivityDraft,
  type ActivityInput,
  type ActivityInputError,
} from "../domain/itinerary";
import {
  can,
  duplicateTitle,
  initialStatus,
  isInviteTokenFormat,
  validateInviteInput,
  validatePersonName,
  validateStopInput,
  validateTripInput,
  type InviteInputError,
  type InviteRole,
  type NameError,
  type StopDraft,
  type StopInput,
  type StopInputError,
  type TripAction,
  type TripDraft,
  type TripInput,
  type TripInputError,
  type TripRole,
  type TripStatus,
} from "../domain/trip";
import type { Money } from "../domain/money";
import { err, ok, type Result } from "../result";

export type TripSummary = {
  readonly id: string;
  readonly title: string;
  readonly status: TripStatus;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly baseCurrency: CurrencyCode;
  readonly version: number;
  readonly ownerId: string;
  readonly myRole: TripRole;
};

export type Participant = { readonly id: string; readonly name: string; readonly isMinor: boolean; readonly userId: string | null };

export type Stop = StopDraft & { readonly id: string; readonly position: number };

export type Member = {
  readonly userId: string;
  readonly displayName: string | null;
  readonly role: TripRole;
  readonly status: "invited" | "active" | "removed";
};

export type InviteSummary = { readonly id: string; readonly role: InviteRole; readonly expiresAt: string; readonly uses: number };

export type TripDetail = TripSummary & {
  readonly participants: readonly Participant[];
  readonly stops: readonly Stop[];
  readonly members: readonly Member[];
  /** Só o dono enxerga convites (RLS). Para os demais, lista vazia. */
  readonly invites: readonly InviteSummary[];
};

export type UpdateOutcome = "ok" | "conflict" | "not_found";

/** Atividade do roteiro. `version` serve à concorrência otimista; `position` guarda a ordem de entrada. */
export type Activity = ActivityDraft & {
  readonly id: string;
  readonly position: number;
  readonly version: number;
  readonly createdAt: string;
};

export type TripChanges = Partial<TripDraft> & { status?: TripStatus };

/** Porta de persistência. A implementação real (packages/db) usa o JWT do usuário e a RLS. */
export interface TripRepository {
  list(): Promise<TripSummary[]>;
  get(id: string): Promise<TripDetail | null>;
  create(trip: TripDraft & { ownerId: string; status: TripStatus }): Promise<{ id: string }>;
  /** Concorrência otimista: só grava se a versão ainda for `expectedVersion`. */
  update(id: string, expectedVersion: number, changes: TripChanges): Promise<UpdateOutcome>;
  duplicate(source: TripDetail, title: string, ownerId: string): Promise<{ id: string }>;
  addParticipant(tripId: string, participant: { name: string; isMinor: boolean; position: number }): Promise<{ id: string }>;
  /** "in_use": a pessoa aparece em algum gasto, e o banco não deixa tirá-la. */
  removeParticipant(tripId: string, participantId: string): Promise<"ok" | "not_found" | "in_use">;
  addStop(tripId: string, stop: StopDraft & { position: number }): Promise<{ id: string }>;
  removeStop(tripId: string, stopId: string): Promise<boolean>;
  createInvite(tripId: string, invite: { role: InviteRole; tokenHash: string; expiresAt: string; createdBy: string }): Promise<{ id: string }>;
  revokeInvite(tripId: string, inviteId: string): Promise<boolean>;
  acceptInvite(token: string): Promise<{ tripId: string } | null>;
  listActivities(tripId: string): Promise<Activity[]>;
  addActivity(tripId: string, activity: ActivityDraft & { position: number }): Promise<{ id: string }>;
  /** Concorrência otimista, como em `update`. "not_found": a atividade não existe nesta viagem. */
  updateActivity(tripId: string, activityId: string, expectedVersion: number, activity: ActivityDraft): Promise<UpdateOutcome>;
  removeActivity(tripId: string, activityId: string): Promise<boolean>;
  /**
   * Gastos e acertos, com a divisão de cada um. `baseCurrency` é a moeda da viagem: o banco não deixa
   * mudá-la depois do primeiro gasto, então é a moeda de todos os valores convertidos.
   */
  listExpenses(tripId: string, baseCurrency: CurrencyCode): Promise<Expense[]>;
  /** Grava o lançamento e a divisão juntos (função save_expense do banco). */
  addExpense(tripId: string, expense: ExpenseDraft): Promise<{ id: string }>;
  /** Concorrência otimista. O tipo (gasto ou acerto) não muda: tipo diferente é "conflict". */
  updateExpense(tripId: string, expenseId: string, expectedVersion: number, expense: ExpenseDraft): Promise<UpdateOutcome>;
  removeExpense(tripId: string, expenseId: string): Promise<boolean>;
  getBudget(tripId: string, baseCurrency: CurrencyCode): Promise<Budget | null>;
  /** `expectedVersion` null cria o orçamento. "conflict": já existe um, ou a versão mudou. */
  saveBudget(tripId: string, amount: Money, expectedVersion: number | null): Promise<UpdateOutcome>;
  removeBudget(tripId: string): Promise<boolean>;
  /** Há gasto, acerto ou orçamento? Com eles gravados, a moeda da viagem não muda. */
  hasFinances(tripId: string): Promise<boolean>;
}

export type TripContext = {
  readonly userId: string;
  readonly trips: TripRepository;
  readonly now: () => Date;
  readonly randomToken: () => string;
  readonly hashToken: (token: string) => Promise<string>;
};

export type AccessError = "not_found" | "forbidden";

/** Uso interno dos casos de uso (viagens e finanças). */
export async function requireAccess(ctx: TripContext, tripId: string, action: TripAction): Promise<Result<TripDetail, AccessError>> {
  const trip = await ctx.trips.get(tripId);
  if (trip === null) return err("not_found");
  if (!can(trip.myRole, action)) return err("forbidden");
  return ok(trip);
}

/** Viagem arquivada fica só para leitura até ser restaurada. Uso interno dos casos de uso. */
export async function requireEditable(ctx: TripContext, tripId: string): Promise<Result<TripDetail, AccessError | "archived">> {
  const access = await requireAccess(ctx, tripId, "edit");
  if (!access.ok) return access;
  if (access.value.status === "archived") return err("archived");
  return access;
}

export async function createTrip(ctx: TripContext, input: TripInput): Promise<Result<{ id: string }, TripInputError>> {
  const draft = validateTripInput(input);
  if (!draft.ok) return draft;
  return ok(await ctx.trips.create({ ...draft.value, ownerId: ctx.userId, status: initialStatus(draft.value) }));
}

function fromOutcome(outcome: UpdateOutcome, tripId: string): Result<{ id: string }, "conflict" | "not_found"> {
  if (outcome === "conflict") return err("conflict");
  if (outcome === "not_found") return err("not_found");
  return ok({ id: tripId });
}

export async function updateTrip(
  ctx: TripContext,
  tripId: string,
  expectedVersion: number,
  input: TripInput,
): Promise<Result<{ id: string }, TripInputError | AccessError | "archived" | "conflict" | "base_currency_locked">> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  const draft = validateTripInput(input);
  if (!draft.ok) return draft;
  // Valores convertidos e orçamento estão na moeda da viagem: com eles gravados, ela fica (o banco também trava).
  if (draft.value.baseCurrency !== access.value.baseCurrency && (await ctx.trips.hasFinances(tripId))) {
    return err("base_currency_locked");
  }
  const outcome = await ctx.trips.update(tripId, expectedVersion, { ...draft.value, status: initialStatus(draft.value) });
  return fromOutcome(outcome, tripId);
}

export async function archiveTrip(
  ctx: TripContext,
  tripId: string,
  expectedVersion: number,
): Promise<Result<{ id: string }, AccessError | "conflict">> {
  const access = await requireAccess(ctx, tripId, "archive");
  if (!access.ok) return access;
  return fromOutcome(await ctx.trips.update(tripId, expectedVersion, { status: "archived" }), tripId);
}

export async function restoreTrip(
  ctx: TripContext,
  tripId: string,
  expectedVersion: number,
): Promise<Result<{ id: string }, AccessError | "conflict">> {
  const access = await requireAccess(ctx, tripId, "archive");
  if (!access.ok) return access;
  return fromOutcome(await ctx.trips.update(tripId, expectedVersion, { status: initialStatus(access.value) }), tripId);
}

/** Copia viagem, destinos, participantes, roteiro e orçamento. Gastos, membros e convites não são copiados. */
export async function duplicateTrip(ctx: TripContext, tripId: string): Promise<Result<{ id: string }, AccessError>> {
  const access = await requireAccess(ctx, tripId, "duplicate");
  if (!access.ok) return access;
  return ok(await ctx.trips.duplicate(access.value, duplicateTitle(access.value.title), ctx.userId));
}

const nextPosition = (items: readonly { position?: number }[]) =>
  items.reduce((max, item) => Math.max(max, item.position ?? -1), -1) + 1;

export async function addParticipant(
  ctx: TripContext,
  tripId: string,
  input: { name: string; isMinor: boolean },
): Promise<Result<{ id: string }, AccessError | "archived" | NameError>> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  const name = validatePersonName(input.name);
  if (!name.ok) return name;
  const position = access.value.participants.length;
  return ok(await ctx.trips.addParticipant(tripId, { name: name.value, isMinor: input.isMinor, position }));
}

export async function removeParticipant(
  ctx: TripContext,
  tripId: string,
  participantId: string,
): Promise<Result<true, AccessError | "archived" | "participant_in_use">> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  const outcome = await ctx.trips.removeParticipant(tripId, participantId);
  if (outcome === "in_use") return err("participant_in_use");
  return outcome === "ok" ? ok(true) : err("not_found");
}

export async function addStop(
  ctx: TripContext,
  tripId: string,
  input: StopInput,
): Promise<Result<{ id: string }, AccessError | "archived" | StopInputError>> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  const stop = validateStopInput(input, access.value);
  if (!stop.ok) return stop;
  return ok(await ctx.trips.addStop(tripId, { ...stop.value, position: nextPosition(access.value.stops) }));
}

export async function removeStop(ctx: TripContext, tripId: string, stopId: string): Promise<Result<true, AccessError | "archived">> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  return (await ctx.trips.removeStop(tripId, stopId)) ? ok(true) : err("not_found");
}

const DAY_MS = 86_400_000;

/** Cria link de convite. O token volta só agora; o banco guarda apenas o hash. */
export async function createInvite(
  ctx: TripContext,
  tripId: string,
  input: { role: string; expiresInDays: number },
): Promise<Result<{ token: string; expiresAt: string }, AccessError | "archived" | InviteInputError>> {
  const access = await requireAccess(ctx, tripId, "invite");
  if (!access.ok) return access;
  if (access.value.status === "archived") return err("archived");
  const invite = validateInviteInput(input);
  if (!invite.ok) return invite;
  const token = ctx.randomToken();
  const expiresAt = new Date(ctx.now().getTime() + invite.value.expiresInDays * DAY_MS).toISOString();
  await ctx.trips.createInvite(tripId, {
    role: invite.value.role,
    tokenHash: await ctx.hashToken(token),
    expiresAt,
    createdBy: ctx.userId,
  });
  return ok({ token, expiresAt });
}

export async function revokeInvite(ctx: TripContext, tripId: string, inviteId: string): Promise<Result<true, AccessError>> {
  const access = await requireAccess(ctx, tripId, "invite");
  if (!access.ok) return access;
  return (await ctx.trips.revokeInvite(tripId, inviteId)) ? ok(true) : err("not_found");
}

export async function acceptInvite(ctx: TripContext, token: string): Promise<Result<{ tripId: string }, "invite_invalid">> {
  if (!isInviteTokenFormat(token)) return err("invite_invalid");
  const accepted = await ctx.trips.acceptInvite(token);
  return accepted === null ? err("invite_invalid") : ok(accepted);
}

/** Erros próprios da atividade: "not_found" e "conflict" sozinhos falariam da viagem. */
export type ActivityError = "activity_not_found" | "activity_conflict";

export async function addActivity(
  ctx: TripContext,
  tripId: string,
  input: ActivityInput,
): Promise<Result<{ id: string }, AccessError | "archived" | ActivityInputError>> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  const activity = validateActivityInput(input, access.value);
  if (!activity.ok) return activity;
  const position = nextActivityPosition(await ctx.trips.listActivities(tripId));
  return ok(await ctx.trips.addActivity(tripId, { ...activity.value, position }));
}

/** Mudar o dia também passa pela regra: o novo dia precisa estar dentro da viagem. */
export async function updateActivity(
  ctx: TripContext,
  tripId: string,
  activityId: string,
  expectedVersion: number,
  input: ActivityInput,
): Promise<Result<{ id: string }, AccessError | "archived" | ActivityInputError | ActivityError>> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  const activity = validateActivityInput(input, access.value);
  if (!activity.ok) return activity;
  if (!Number.isSafeInteger(expectedVersion)) return err("activity_conflict");
  const outcome = await ctx.trips.updateActivity(tripId, activityId, expectedVersion, activity.value);
  if (outcome === "not_found") return err("activity_not_found");
  if (outcome === "conflict") return err("activity_conflict");
  return ok({ id: activityId });
}

export async function removeActivity(
  ctx: TripContext,
  tripId: string,
  activityId: string,
): Promise<Result<true, AccessError | "archived" | "activity_not_found">> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  return (await ctx.trips.removeActivity(tripId, activityId)) ? ok(true) : err("activity_not_found");
}
