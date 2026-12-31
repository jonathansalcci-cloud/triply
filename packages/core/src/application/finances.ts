import {
  parseAmountInput,
  validateExpenseInput,
  validateSettlementInput,
  type AmountError,
  type ExpenseDraft,
  type ExpenseInput,
  type ExpenseInputError,
  type FinanceTrip,
  type SettlementInput,
  type SettlementInputError,
} from "../domain/finance";
import { err, ok, type Result } from "../result";
import { requireEditable, type AccessError, type TripContext, type TripDetail, type UpdateOutcome } from "./trips";

/** Erros próprios das finanças: "not_found" e "conflict" sozinhos falariam da viagem. */
export type ExpenseError = "expense_not_found" | "expense_conflict";
export type BudgetError = "budget_not_found" | "budget_conflict";

/** Pessoas de "quem viaja" e a moeda da viagem: o que a validação precisa. */
export const financeTrip = (trip: Pick<TripDetail, "baseCurrency" | "participants">): FinanceTrip => ({
  baseCurrency: trip.baseCurrency,
  participantIds: trip.participants.map((person) => person.id),
});

function fromExpenseOutcome(outcome: UpdateOutcome, expenseId: string): Result<{ id: string }, ExpenseError> {
  if (outcome === "not_found") return err("expense_not_found");
  if (outcome === "conflict") return err("expense_conflict");
  return ok({ id: expenseId });
}

async function add<E extends string>(
  ctx: TripContext,
  tripId: string,
  validate: (trip: TripDetail) => Result<ExpenseDraft, E>,
): Promise<Result<{ id: string }, AccessError | "archived" | E>> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  const draft = validate(access.value);
  if (!draft.ok) return draft;
  return ok(await ctx.trips.addExpense(tripId, draft.value));
}

async function update<E extends string>(
  ctx: TripContext,
  tripId: string,
  expenseId: string,
  expectedVersion: number,
  validate: (trip: TripDetail) => Result<ExpenseDraft, E>,
): Promise<Result<{ id: string }, AccessError | "archived" | E | ExpenseError>> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  const draft = validate(access.value);
  if (!draft.ok) return draft;
  if (!Number.isSafeInteger(expectedVersion)) return err("expense_conflict");
  return fromExpenseOutcome(await ctx.trips.updateExpense(tripId, expenseId, expectedVersion, draft.value), expenseId);
}

/** Novo gasto. Pagador e divisão precisam ser de "quem viaja" desta viagem. */
export function addExpense(ctx: TripContext, tripId: string, input: ExpenseInput) {
  return add<ExpenseInputError>(ctx, tripId, (trip) => validateExpenseInput(input, financeTrip(trip)));
}

/** Editar gasto: só sobre a versão que a pessoa abriu. Um acerto não vira gasto (nem o contrário). */
export function updateExpense(ctx: TripContext, tripId: string, expenseId: string, expectedVersion: number, input: ExpenseInput) {
  return update<ExpenseInputError>(ctx, tripId, expenseId, expectedVersion, (trip) => validateExpenseInput(input, financeTrip(trip)));
}

/** Registrar que uma pessoa pagou a outra (acerto), na moeda da viagem. */
export function addSettlement(ctx: TripContext, tripId: string, input: SettlementInput) {
  return add<SettlementInputError>(ctx, tripId, (trip) => validateSettlementInput(input, financeTrip(trip)));
}

export function updateSettlement(ctx: TripContext, tripId: string, expenseId: string, expectedVersion: number, input: SettlementInput) {
  return update<SettlementInputError>(ctx, tripId, expenseId, expectedVersion, (trip) =>
    validateSettlementInput(input, financeTrip(trip)),
  );
}

export async function removeExpense(
  ctx: TripContext,
  tripId: string,
  expenseId: string,
): Promise<Result<true, AccessError | "archived" | "expense_not_found">> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  return (await ctx.trips.removeExpense(tripId, expenseId)) ? ok(true) : err("expense_not_found");
}

/**
 * Definir ou mudar o orçamento, na moeda da viagem. `expectedVersion` null: a pessoa abriu a tela sem
 * orçamento; se outra pessoa criou um nesse meio-tempo, é conflito (nada é sobrescrito).
 */
export async function setBudget(
  ctx: TripContext,
  tripId: string,
  input: { amount: string },
  expectedVersion: number | null,
): Promise<Result<true, AccessError | "archived" | AmountError | BudgetError>> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  const amount = parseAmountInput(input.amount, access.value.baseCurrency);
  if (!amount.ok) return amount;
  if (expectedVersion !== null && !Number.isSafeInteger(expectedVersion)) return err("budget_conflict");
  const outcome = await ctx.trips.saveBudget(tripId, amount.value, expectedVersion);
  if (outcome === "conflict") return err("budget_conflict");
  if (outcome === "not_found") return err("budget_not_found");
  return ok(true);
}

export async function removeBudget(
  ctx: TripContext,
  tripId: string,
): Promise<Result<true, AccessError | "archived" | "budget_not_found">> {
  const access = await requireEditable(ctx, tripId);
  if (!access.ok) return access;
  return (await ctx.trips.removeBudget(tripId)) ? ok(true) : err("budget_not_found");
}
