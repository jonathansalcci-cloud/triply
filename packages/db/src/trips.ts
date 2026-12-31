import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isUuid,
  LimitError,
  Money,
  type Activity,
  type ActivityDraft,
  type Budget,
  type CurrencyCode,
  type Expense,
  type ExpenseDraft,
  type InviteRole,
  type StopDraft,
  type TripChanges,
  type TripDetail,
  type TripDraft,
  type TripRepository,
  type TripStatus,
  type TripSummary,
  type UpdateOutcome,
} from "@triply/core";
import { z } from "zod";
import {
  ACTIVITY_COLUMNS,
  ActivityRow,
  BUDGET_COLUMNS,
  BudgetRow,
  EXPENSE_COLUMNS,
  ExpenseRow,
  InviteRow,
  MemberRow,
  ParticipantRow,
  SaveExpenseResult,
  StopRow,
  TRIP_COLUMNS,
  TripRow,
} from "./rows";

/** Falha de infraestrutura (rede, banco). Erros de regra voltam como Result nos casos de uso. */
export class RepositoryError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "RepositoryError";
  }
}

/**
 * Teto de cada listagem. Bate com os limites do banco (supabase/migrations, private.limit_of):
 * nenhuma tela carrega uma lista sem fim, mesmo que alguém grave direto pela API.
 */
export const LIST_LIMITS = {
  trips: 200,
  participants: 50,
  stops: 100,
  members: 200,
  invites: 20,
  activities: 500,
  expenses: 1000,
} as const;

/**
 * Gastos vêm em páginas: o Supabase corta respostas em 1000 linhas (max_rows), e um total de dinheiro
 * calculado sobre uma lista cortada estaria errado sem aviso.
 */
const EXPENSE_PAGE = 500;

/** Chave estrangeira violada: a pessoa ainda aparece em algum gasto. */
const FOREIGN_KEY_VIOLATION = "23503";
const UNIQUE_VIOLATION = "23505";

type PostgrestLikeError = { message: string; code?: string } | null;

function check(error: PostgrestLikeError, action: string): void {
  if (!error) return;
  // Limites do banco (PT409 → HTTP 409, PT429 → HTTP 429): viram LimitError para a tela explicar.
  if (error.code === "PT409") throw new LimitError("limit_reached");
  if (error.code === "PT429") throw new LimitError("rate_limited");
  throw new RepositoryError(`${action}: ${error.message}`, error.code);
}

const toSummary = (row: z.infer<typeof TripRow>): TripSummary => ({
  id: row.id,
  title: row.title,
  status: row.status,
  startDate: row.start_date,
  endDate: row.end_date,
  baseCurrency: row.base_currency,
  version: row.version,
  ownerId: row.owner_id,
  myRole: row.my_role,
});

const IdRow = z.object({ id: z.string().min(1) });

const toExpense = (row: z.infer<typeof ExpenseRow>, baseCurrency: CurrencyCode): Expense => ({
  id: row.id,
  kind: row.kind,
  description: row.description,
  category: row.category,
  spentOn: row.spent_on,
  amount: Money.of(row.amount_minor, row.currency),
  fxRate: row.fx_rate,
  baseAmount: Money.of(row.base_amount_minor, baseCurrency),
  paidBy: row.paid_by,
  splitAmong: [...new Set(row.expense_shares.map((share) => share.participant_id))].sort(),
  version: row.version,
  createdAt: row.created_at,
});

/** Parâmetros da função save_expense. Valores vão como texto: bigint e numeric sem passar por float. */
const saveExpenseArgs = (tripId: string, expense: ExpenseDraft, expenseId: string | null, version: number | null) => ({
  p_trip_id: tripId,
  p_expense_id: expenseId,
  p_version: version,
  p_kind: expense.kind,
  p_description: expense.description,
  p_category: expense.category,
  p_spent_on: expense.spentOn,
  p_amount_minor: expense.amount.minor.toString(),
  p_currency: expense.amount.currency,
  p_fx_rate: expense.fxRate,
  p_paid_by: expense.paidBy,
  p_split: [...expense.splitAmong],
});

const toActivity = (row: z.infer<typeof ActivityRow>): Activity => ({
  id: row.id,
  localDate: row.local_date,
  startTime: row.start_time,
  endTime: row.end_time,
  title: row.title,
  notes: row.notes,
  position: row.position,
  version: row.version,
  createdAt: row.created_at,
});

const activityColumns = (activity: ActivityDraft) => ({
  local_date: activity.localDate,
  start_time: activity.startTime,
  end_time: activity.endTime,
  title: activity.title,
  notes: activity.notes,
});

/**
 * Repositório de viagens sobre o Supabase. Recebe um cliente com o JWT do usuário:
 * a RLS do banco é a última palavra sobre o que ele pode ver e alterar.
 */
export class SupabaseTripRepository implements TripRepository {
  constructor(private readonly db: SupabaseClient) {}

  async list(): Promise<TripSummary[]> {
    const { data, error } = await this.db
      .from("my_trips")
      .select(TRIP_COLUMNS)
      .order("start_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(LIST_LIMITS.trips);
    check(error, "listar viagens");
    return z.array(TripRow).parse(data ?? []).map(toSummary);
  }

  async get(id: string): Promise<TripDetail | null> {
    if (!isUuid(id)) return null;
    const { data, error } = await this.db.from("my_trips").select(TRIP_COLUMNS).eq("id", id).maybeSingle();
    check(error, "abrir viagem");
    if (data === null) return null;
    const trip = toSummary(TripRow.parse(data));

    const [participants, stops, members, invites] = await Promise.all([
      this.db
        .from("trip_participants")
        .select("id,name,is_minor,user_id,position")
        .eq("trip_id", id)
        .order("position")
        .limit(LIST_LIMITS.participants),
      this.db
        .from("trip_stops")
        .select("id,name,country_code,arrive_on,leave_on,position")
        .eq("trip_id", id)
        .order("position")
        .limit(LIST_LIMITS.stops),
      this.db.rpc("trip_member_list", { p_trip_id: id }).limit(LIST_LIMITS.members),
      trip.myRole === "owner"
        ? this.db
            .from("trip_invites")
            .select("id,role,expires_at,uses")
            .eq("trip_id", id)
            .is("revoked_at", null)
            .gt("expires_at", new Date().toISOString())
            .order("created_at", { ascending: false })
            .limit(LIST_LIMITS.invites)
        : Promise.resolve({ data: [], error: null }),
    ]);
    check(participants.error, "listar participantes");
    check(stops.error, "listar destinos");
    check(members.error, "listar membros");
    check(invites.error, "listar convites");

    return {
      ...trip,
      participants: z
        .array(ParticipantRow)
        .parse(participants.data ?? [])
        .map((p) => ({ id: p.id, name: p.name, isMinor: p.is_minor, userId: p.user_id })),
      stops: z
        .array(StopRow)
        .parse(stops.data ?? [])
        .map((s) => ({ id: s.id, name: s.name, countryCode: s.country_code, arriveOn: s.arrive_on, leaveOn: s.leave_on, position: s.position })),
      members: z
        .array(MemberRow)
        .parse(members.data ?? [])
        .map((m) => ({ userId: m.user_id, displayName: m.display_name, role: m.role, status: m.status })),
      invites: z
        .array(InviteRow)
        .parse(invites.data ?? [])
        .map((i) => ({ id: i.id, role: i.role, expiresAt: i.expires_at, uses: i.uses })),
    };
  }

  async create(trip: TripDraft & { ownerId: string; status: TripStatus }): Promise<{ id: string }> {
    const { data, error } = await this.db
      .from("trips")
      .insert({
        owner_id: trip.ownerId,
        title: trip.title,
        status: trip.status,
        start_date: trip.startDate,
        end_date: trip.endDate,
        base_currency: trip.baseCurrency,
      })
      .select("id")
      .single();
    check(error, "criar viagem");
    return IdRow.parse(data);
  }

  async update(id: string, expectedVersion: number, changes: TripChanges): Promise<UpdateOutcome> {
    if (!isUuid(id)) return "not_found";
    if (!Number.isSafeInteger(expectedVersion)) return "conflict";
    const patch: Record<string, unknown> = {};
    if (changes.title !== undefined) patch.title = changes.title;
    if (changes.startDate !== undefined) patch.start_date = changes.startDate;
    if (changes.endDate !== undefined) patch.end_date = changes.endDate;
    if (changes.baseCurrency !== undefined) patch.base_currency = changes.baseCurrency;
    if (changes.status !== undefined) patch.status = changes.status;

    const { data, error } = await this.db.from("trips").update(patch).eq("id", id).eq("version", expectedVersion).select("id");
    check(error, "salvar viagem");
    if ((data ?? []).length === 1) return "ok";

    const { data: still, error: readError } = await this.db.from("my_trips").select("id").eq("id", id).maybeSingle();
    check(readError, "conferir viagem");
    return still === null ? "not_found" : "conflict";
  }

  async duplicate(source: TripDetail, title: string): Promise<{ id: string }> {
    const { data, error } = await this.db.rpc("duplicate_trip", { p_trip_id: source.id, p_title: title });
    check(error, "duplicar viagem");
    return { id: z.string().min(1).parse(data) };
  }

  async addParticipant(tripId: string, participant: { name: string; isMinor: boolean; position: number }): Promise<{ id: string }> {
    const { data, error } = await this.db
      .from("trip_participants")
      .insert({ trip_id: tripId, name: participant.name, is_minor: participant.isMinor, position: participant.position })
      .select("id")
      .single();
    check(error, "adicionar participante");
    return IdRow.parse(data);
  }

  async removeParticipant(tripId: string, participantId: string): Promise<"ok" | "not_found" | "in_use"> {
    if (!isUuid(tripId) || !isUuid(participantId)) return "not_found";
    const { data, error } = await this.db.from("trip_participants").delete().eq("trip_id", tripId).eq("id", participantId).select("id");
    if (error?.code === FOREIGN_KEY_VIOLATION) return "in_use";
    check(error, "remover participante");
    return (data ?? []).length === 1 ? "ok" : "not_found";
  }

  async addStop(tripId: string, stop: StopDraft & { position: number }): Promise<{ id: string }> {
    const { data, error } = await this.db
      .from("trip_stops")
      .insert({
        trip_id: tripId,
        name: stop.name,
        country_code: stop.countryCode,
        arrive_on: stop.arriveOn,
        leave_on: stop.leaveOn,
        position: stop.position,
      })
      .select("id")
      .single();
    check(error, "adicionar destino");
    return IdRow.parse(data);
  }

  async removeStop(tripId: string, stopId: string): Promise<boolean> {
    if (!isUuid(tripId) || !isUuid(stopId)) return false;
    const { data, error } = await this.db.from("trip_stops").delete().eq("trip_id", tripId).eq("id", stopId).select("id");
    check(error, "remover destino");
    return (data ?? []).length === 1;
  }

  async createInvite(
    tripId: string,
    invite: { role: InviteRole; tokenHash: string; expiresAt: string; createdBy: string },
  ): Promise<{ id: string }> {
    const { data, error } = await this.db
      .from("trip_invites")
      .insert({ trip_id: tripId, role: invite.role, token_hash: invite.tokenHash, expires_at: invite.expiresAt, created_by: invite.createdBy })
      .select("id")
      .single();
    check(error, "criar convite");
    return IdRow.parse(data);
  }

  async revokeInvite(tripId: string, inviteId: string): Promise<boolean> {
    if (!isUuid(tripId) || !isUuid(inviteId)) return false;
    const { data, error } = await this.db
      .from("trip_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("trip_id", tripId)
      .eq("id", inviteId)
      .is("revoked_at", null)
      .select("id");
    check(error, "revogar convite");
    return (data ?? []).length === 1;
  }

  /** null: convite inválido, vencido ou revogado (o banco conta a tentativa e bloqueia quem erra muito). */
  async acceptInvite(token: string): Promise<{ tripId: string } | null> {
    const { data, error } = await this.db.rpc("accept_trip_invite", { p_token: token });
    check(error, "aceitar convite");
    if (data === null) return null;
    return { tripId: z.uuid().parse(data) };
  }

  /** Ordem do banco é só de leitura; a tela ordena pelo domínio (compareActivities). */
  async listActivities(tripId: string): Promise<Activity[]> {
    if (!isUuid(tripId)) return [];
    const { data, error } = await this.db
      .from("itinerary_items")
      .select(ACTIVITY_COLUMNS)
      .eq("trip_id", tripId)
      .order("local_date")
      .order("position")
      .limit(LIST_LIMITS.activities);
    check(error, "listar roteiro");
    return z.array(ActivityRow).parse(data ?? []).map(toActivity);
  }

  async addActivity(tripId: string, activity: ActivityDraft & { position: number }): Promise<{ id: string }> {
    const { data, error } = await this.db
      .from("itinerary_items")
      .insert({ trip_id: tripId, ...activityColumns(activity), position: activity.position })
      .select("id")
      .single();
    check(error, "adicionar atividade");
    return IdRow.parse(data);
  }

  async updateActivity(tripId: string, activityId: string, expectedVersion: number, activity: ActivityDraft): Promise<UpdateOutcome> {
    if (!isUuid(tripId) || !isUuid(activityId)) return "not_found";
    if (!Number.isSafeInteger(expectedVersion)) return "conflict";
    const { data, error } = await this.db
      .from("itinerary_items")
      .update(activityColumns(activity))
      .eq("trip_id", tripId)
      .eq("id", activityId)
      .eq("version", expectedVersion)
      .select("id");
    check(error, "salvar atividade");
    if ((data ?? []).length === 1) return "ok";

    const { data: still, error: readError } = await this.db
      .from("itinerary_items")
      .select("id")
      .eq("trip_id", tripId)
      .eq("id", activityId)
      .maybeSingle();
    check(readError, "conferir atividade");
    return still === null ? "not_found" : "conflict";
  }

  async removeActivity(tripId: string, activityId: string): Promise<boolean> {
    if (!isUuid(tripId) || !isUuid(activityId)) return false;
    const { data, error } = await this.db.from("itinerary_items").delete().eq("trip_id", tripId).eq("id", activityId).select("id");
    check(error, "remover atividade");
    return (data ?? []).length === 1;
  }

  /** Ordem do banco é só para paginar; a tela ordena pelo domínio (compareExpensesNewestFirst). */
  async listExpenses(tripId: string, baseCurrency: CurrencyCode): Promise<Expense[]> {
    if (!isUuid(tripId)) return [];
    const expenses: Expense[] = [];
    while (expenses.length < LIST_LIMITS.expenses) {
      const from = expenses.length;
      const { data, error } = await this.db
        .from("expenses")
        .select(EXPENSE_COLUMNS)
        .eq("trip_id", tripId)
        .order("id")
        .range(from, from + EXPENSE_PAGE - 1);
      check(error, "listar gastos");
      const page = z.array(ExpenseRow).parse(data ?? []);
      expenses.push(...page.map((row) => toExpense(row, baseCurrency)));
      if (page.length < EXPENSE_PAGE) break;
    }
    return expenses;
  }

  async addExpense(tripId: string, expense: ExpenseDraft): Promise<{ id: string }> {
    const { data, error } = await this.db.rpc("save_expense", saveExpenseArgs(tripId, expense, null, null));
    check(error, "lançar gasto");
    const result = SaveExpenseResult.parse(data);
    if (result.status !== "ok") throw new RepositoryError(`lançar gasto: ${result.status}`);
    return { id: result.id };
  }

  async updateExpense(tripId: string, expenseId: string, expectedVersion: number, expense: ExpenseDraft): Promise<UpdateOutcome> {
    if (!isUuid(tripId) || !isUuid(expenseId)) return "not_found";
    if (!Number.isSafeInteger(expectedVersion)) return "conflict";
    const { data, error } = await this.db.rpc("save_expense", saveExpenseArgs(tripId, expense, expenseId, expectedVersion));
    check(error, "salvar gasto");
    return SaveExpenseResult.parse(data).status;
  }

  async removeExpense(tripId: string, expenseId: string): Promise<boolean> {
    if (!isUuid(tripId) || !isUuid(expenseId)) return false;
    const { data, error } = await this.db.from("expenses").delete().eq("trip_id", tripId).eq("id", expenseId).select("id");
    check(error, "remover gasto");
    return (data ?? []).length === 1;
  }

  async getBudget(tripId: string, baseCurrency: CurrencyCode): Promise<Budget | null> {
    if (!isUuid(tripId)) return null;
    const { data, error } = await this.db.from("trip_budgets").select(BUDGET_COLUMNS).eq("trip_id", tripId).maybeSingle();
    check(error, "abrir orçamento");
    if (data === null) return null;
    const row = BudgetRow.parse(data);
    return { amount: Money.of(row.amount_minor, baseCurrency), version: row.version };
  }

  async saveBudget(tripId: string, amount: Money, expectedVersion: number | null): Promise<UpdateOutcome> {
    if (!isUuid(tripId)) return "not_found";
    const amountMinor = amount.minor.toString();
    if (expectedVersion === null) {
      const { error } = await this.db.from("trip_budgets").insert({ trip_id: tripId, amount_minor: amountMinor });
      // Outra pessoa criou o orçamento enquanto esta tela estava aberta.
      if (error?.code === UNIQUE_VIOLATION) return "conflict";
      check(error, "criar orçamento");
      return "ok";
    }
    if (!Number.isSafeInteger(expectedVersion)) return "conflict";
    const { data, error } = await this.db
      .from("trip_budgets")
      .update({ amount_minor: amountMinor })
      .eq("trip_id", tripId)
      .eq("version", expectedVersion)
      .select("trip_id");
    check(error, "salvar orçamento");
    if ((data ?? []).length === 1) return "ok";

    const { data: still, error: readError } = await this.db.from("trip_budgets").select("trip_id").eq("trip_id", tripId).maybeSingle();
    check(readError, "conferir orçamento");
    return still === null ? "not_found" : "conflict";
  }

  async removeBudget(tripId: string): Promise<boolean> {
    if (!isUuid(tripId)) return false;
    const { data, error } = await this.db.from("trip_budgets").delete().eq("trip_id", tripId).select("trip_id");
    check(error, "remover orçamento");
    return (data ?? []).length === 1;
  }

  async hasFinances(tripId: string): Promise<boolean> {
    if (!isUuid(tripId)) return false;
    const [expenses, budget] = await Promise.all([
      this.db.from("expenses").select("id").eq("trip_id", tripId).limit(1),
      this.db.from("trip_budgets").select("trip_id").eq("trip_id", tripId).limit(1),
    ]);
    check(expenses.error, "conferir gastos");
    check(budget.error, "conferir orçamento");
    return (expenses.data ?? []).length > 0 || (budget.data ?? []).length > 0;
  }
}
