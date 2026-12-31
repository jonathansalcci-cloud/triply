"use server";

import {
  addExpense,
  addSettlement,
  isUuid,
  removeBudget,
  removeExpense,
  setBudget,
  updateExpense,
  updateSettlement,
  type ExpenseInput,
  type SettlementInput,
} from "@triply/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { message } from "@/lib/messages";
import { field, withLimits } from "../action-helpers";
import { tripContext } from "../context";

export type ExpenseField = "description" | "amount" | "currency" | "rate" | "spentOn" | "category" | "paidBy" | "split";
export type ExpenseFormValues = {
  description: string;
  amount: string;
  currency: string;
  rate: string;
  spentOn: string;
  category: string;
  paidBy: string;
  splitAmong: string[];
};
/** Em erro, devolve o que foi digitado e qual campo marcar (o foco vai para ele). */
export type ExpenseFormState = { error?: string; field?: ExpenseField; values?: ExpenseFormValues };

export type SettlementField = "from" | "to" | "amount" | "spentOn";
export type SettlementFormValues = { from: string; to: string; amount: string; spentOn: string };
export type SettlementFormState = { error?: string; field?: SettlementField; values?: SettlementFormValues };

export type BudgetFormState = { error?: string; field?: "amount"; values?: { amount: string } };

const AMOUNT_ERRORS = ["amount_required", "invalid_amount", "amount_too_many_decimals", "amount_not_positive", "amount_too_large"];

const EXPENSE_FIELD_OF: Record<string, ExpenseField> = {
  expense_description_required: "description",
  expense_description_too_long: "description",
  invalid_currency: "currency",
  rate_required: "rate",
  invalid_rate: "rate",
  converted_amount_out_of_range: "rate",
  invalid_spent_on: "spentOn",
  invalid_category: "category",
  payer_required: "paidBy",
  invalid_payer: "paidBy",
  split_required: "split",
  invalid_split: "split",
  ...Object.fromEntries(AMOUNT_ERRORS.map((code) => [code, "amount" as const])),
};

const SETTLEMENT_FIELD_OF: Record<string, SettlementField> = {
  payer_required: "from",
  invalid_payer: "from",
  receiver_required: "to",
  invalid_receiver: "to",
  same_person: "to",
  invalid_spent_on: "spentOn",
  ...Object.fromEntries(AMOUNT_ERRORS.map((code) => [code, "amount" as const])),
};

/** Só UUID entra no endereço de volta; o resto cai na lista de viagens. */
const expensesPath = (tripId: string) => (isUuid(tripId) ? `/viagens/${tripId}/gastos` : "/viagens");

function backToExpenses(tripId: string, query: string): never {
  revalidatePath(`/viagens/${tripId}`, "layout");
  redirect(`${expensesPath(tripId)}?${query}`);
}

const expenseValues = (form: FormData): ExpenseFormValues => ({
  description: field(form, "description"),
  amount: field(form, "amount"),
  currency: field(form, "currency"),
  rate: field(form, "rate"),
  spentOn: field(form, "spentOn"),
  category: field(form, "category"),
  paidBy: field(form, "paidBy"),
  splitAmong: form.getAll("splitAmong").filter((value): value is string => typeof value === "string"),
});

const expenseInput = (values: ExpenseFormValues): ExpenseInput => values;

const settlementValues = (form: FormData): SettlementFormValues => ({
  from: field(form, "from"),
  to: field(form, "to"),
  amount: field(form, "amount"),
  spentOn: field(form, "spentOn"),
});

const settlementInput = (values: SettlementFormValues): SettlementInput => values;

const versionOf = (form: FormData) => Number.parseInt(field(form, "version"), 10);

function expenseFailed(code: string, values: ExpenseFormValues): ExpenseFormState {
  const where = EXPENSE_FIELD_OF[code];
  return where ? { error: message(code), field: where, values } : { error: message(code), values };
}

function settlementFailed(code: string, values: SettlementFormValues): SettlementFormState {
  const where = SETTLEMENT_FIELD_OF[code];
  return where ? { error: message(code), field: where, values } : { error: message(code), values };
}

export async function addExpenseAction(_previous: ExpenseFormState, form: FormData): Promise<ExpenseFormState> {
  const tripId = field(form, "tripId");
  const values = expenseValues(form);
  const ctx = await tripContext(expensesPath(tripId));
  const result = await withLimits("expense.add", () => addExpense(ctx, tripId, expenseInput(values)));
  if (!result.ok) return expenseFailed(result.error, values);
  backToExpenses(tripId, "feito=adicionado");
}

export async function updateExpenseAction(_previous: ExpenseFormState, form: FormData): Promise<ExpenseFormState> {
  const tripId = field(form, "tripId");
  const values = expenseValues(form);
  const ctx = await tripContext(expensesPath(tripId));
  const result = await updateExpense(ctx, tripId, field(form, "expenseId"), versionOf(form), expenseInput(values));
  if (!result.ok) return expenseFailed(result.error, values);
  backToExpenses(tripId, "feito=salvo");
}

export async function addSettlementAction(_previous: SettlementFormState, form: FormData): Promise<SettlementFormState> {
  const tripId = field(form, "tripId");
  const values = settlementValues(form);
  const ctx = await tripContext(expensesPath(tripId));
  const result = await withLimits("settlement.add", () => addSettlement(ctx, tripId, settlementInput(values)));
  if (!result.ok) return settlementFailed(result.error, values);
  backToExpenses(tripId, "feito=pagamento");
}

export async function updateSettlementAction(_previous: SettlementFormState, form: FormData): Promise<SettlementFormState> {
  const tripId = field(form, "tripId");
  const values = settlementValues(form);
  const ctx = await tripContext(expensesPath(tripId));
  const result = await updateSettlement(ctx, tripId, field(form, "expenseId"), versionOf(form), settlementInput(values));
  if (!result.ok) return settlementFailed(result.error, values);
  backToExpenses(tripId, "feito=salvo");
}

export async function removeExpenseAction(form: FormData): Promise<void> {
  const tripId = field(form, "tripId");
  const result = await removeExpense(await tripContext(expensesPath(tripId)), tripId, field(form, "expenseId"));
  backToExpenses(tripId, result.ok ? "feito=removido" : `erro=${result.error}`);
}

export async function setBudgetAction(_previous: BudgetFormState, form: FormData): Promise<BudgetFormState> {
  const tripId = field(form, "tripId");
  const values = { amount: field(form, "amount") };
  const ctx = await tripContext(expensesPath(tripId));
  const version = field(form, "version") === "" ? null : versionOf(form);
  const result = await withLimits("budget.set", () => setBudget(ctx, tripId, values, version));
  if (!result.ok) {
    return AMOUNT_ERRORS.includes(result.error)
      ? { error: message(result.error), field: "amount", values }
      : { error: message(result.error), values };
  }
  backToExpenses(tripId, "feito=orcamento");
}

export async function removeBudgetAction(form: FormData): Promise<void> {
  const tripId = field(form, "tripId");
  const result = await removeBudget(await tripContext(expensesPath(tripId)), tripId);
  backToExpenses(tripId, result.ok ? "feito=orcamento-removido" : `erro=${result.error}`);
}
