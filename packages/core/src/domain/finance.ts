import { err, ok, type Result } from "../result";
import { isCurrencyCode, type CurrencyCode } from "./currency";
import { parseLocalDate, type LocalDate } from "./dates";
import { Money, MoneyError } from "./money";

/**
 * Finanças da viagem (docs/01 §6; docs/05 §5.3). Tudo em unidade menor, com o Money: nada de ponto flutuante.
 *
 * Cada gasto tem valor e moeda de quando aconteceu, e a cotação que a pessoa informou para a moeda da viagem
 * (1 unidade da moeda do gasto = cotação na moeda da viagem). O valor convertido sai da mesma conta que o
 * banco faz (Money.convert: meio para longe do zero) e fica congelado no gasto.
 *
 * Divisão igual entre as pessoas escolhidas de "quem viaja". Um acerto ("settlement") registra que uma
 * pessoa pagou a outra: entra nos saldos, não nos totais de gasto.
 */

export const EXPENSE_CATEGORIES = ["lodging", "transport", "food", "activities", "shopping", "other"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const isExpenseCategory = (value: string): value is ExpenseCategory =>
  (EXPENSE_CATEGORIES as readonly string[]).includes(value);

export const EXPENSE_KINDS = ["expense", "settlement"] as const;
export type ExpenseKind = (typeof EXPENSE_KINDS)[number];

export const EXPENSE_DESCRIPTION_MAX = 120;
/** Mesmo teto do banco (private.limit_of('expenses_per_trip')). */
export const EXPENSES_MAX = 1000;
/** Uma viagem tem até 50 pessoas em "quem viaja". */
export const SPLIT_MAX = 50;
/** Tetos das colunas do banco, em unidade menor. */
export const AMOUNT_MINOR_MAX = 1_000_000_000_000n;
export const BASE_AMOUNT_MINOR_MAX = 10_000_000_000_000n;
const FIRST_DAY = "2000-01-01";
const LAST_DAY = "2100-12-31";

/** Descrição de um acerto: a tela mostra "Bia pagou R$ 50,00 a Ana". */
export const SETTLEMENT_DESCRIPTION = "Pagamento";

declare const fxRateBrand: unique symbol;
/** Cotação em texto decimal com ponto ("1.5234"): até 10 dígitos de cada lado, como numeric(20,10) no banco. */
export type FxRate = string & { readonly [fxRateBrand]: true };

export const SAME_CURRENCY_RATE = "1" as FxRate;

/**
 * Cotação digitada: "1,5234" ou "1.5234". Vírgula ou ponto separa as casas; não há separador de milhar.
 * Maior que zero. Devolve o texto canônico, sem zeros sobrando ("1,50" → "1.5").
 */
export function parseFxRate(text: string): FxRate | null {
  const match = /^(\d{1,10})(?:[.,](\d{1,10}))?$/.exec(text.trim());
  if (!match) return null;
  const integer = (match[1] ?? "0").replace(/^0+(?=\d)/, "");
  const fraction = (match[2] ?? "").replace(/0+$/, "");
  if (integer === "0" && fraction === "") return null;
  return (fraction === "" ? integer : `${integer}.${fraction}`) as FxRate;
}

export type AmountError = "amount_required" | "invalid_amount" | "amount_too_many_decimals" | "amount_not_positive" | "amount_too_large";

const THOUSANDS = /^\d{1,3}(?:\.\d{3})+$/;

/**
 * Valor digitado como a pessoa escreve: "1.234,56", "1234,56", "45,5", "45.50" ou "1.234" (mil duzentos e
 * trinta e quatro). Com vírgula, ela separa as casas e os pontos são de milhar. Só com ponto: grupos de três
 * dígitos são milhar; senão, o ponto separa as casas. Casas além das da moeda são erro (iene não tem centavos).
 */
export function parseAmountInput(text: string, currency: CurrencyCode): Result<Money, AmountError> {
  const value = text.replace(/[\s\u00a0]/g, "");
  if (value === "") return err("amount_required");

  let decimal: string;
  if (value.includes(",")) {
    const parts = value.split(",");
    const integer = parts[0] ?? "";
    const fraction = parts[1] ?? "";
    if (parts.length !== 2 || !/^\d+$/.test(fraction) || !(/^\d+$/.test(integer) || THOUSANDS.test(integer))) {
      return err("invalid_amount");
    }
    decimal = `${integer.replaceAll(".", "")}.${fraction}`;
  } else if (THOUSANDS.test(value)) {
    decimal = value.replaceAll(".", "");
  } else if (/^\d+(?:\.\d+)?$/.test(value)) {
    decimal = value;
  } else {
    return err("invalid_amount");
  }

  let amount: Money;
  try {
    amount = Money.parse(decimal, currency, ".");
  } catch (error) {
    if (error instanceof MoneyError && error.code === "too_many_decimals") return err("amount_too_many_decimals");
    if (error instanceof MoneyError && error.code === "invalid_amount") return err("amount_too_large");
    throw error;
  }
  if (amount.minor <= 0n) return err("amount_not_positive");
  if (amount.minor > AMOUNT_MINOR_MAX) return err("amount_too_large");
  return ok(amount);
}

/** Valor para um campo de formulário, no jeito brasileiro e sem milhar: "1234,56". */
export function amountInputValue(amount: Money): string {
  return amount.toDecimalString().replace(".", ",");
}

export type ExpenseDraft = {
  readonly kind: ExpenseKind;
  readonly description: string;
  readonly category: ExpenseCategory;
  readonly spentOn: LocalDate;
  readonly amount: Money;
  readonly fxRate: FxRate;
  /** Na moeda da viagem: a mesma conta que o banco faz e guarda. */
  readonly baseAmount: Money;
  /** Pessoa de "quem viaja" que pagou. */
  readonly paidBy: string;
  /** Pessoas de "quem viaja" que dividem o gasto: sem repetição, em ordem de id. */
  readonly splitAmong: readonly string[];
};

/** Gasto ou acerto gravado. `version` serve à concorrência otimista. */
export type Expense = ExpenseDraft & { readonly id: string; readonly version: number; readonly createdAt: string };

/** Orçamento da viagem, na moeda da viagem. */
export type Budget = { readonly amount: Money; readonly version: number };

/** O que a validação precisa saber da viagem. */
export type FinanceTrip = { readonly baseCurrency: CurrencyCode; readonly participantIds: readonly string[] };

export type ExpenseInput = {
  readonly description: string;
  readonly category: string;
  readonly spentOn: string;
  readonly amount: string;
  readonly currency: string;
  /** Ignorada quando o gasto já está na moeda da viagem. */
  readonly rate: string;
  readonly paidBy: string;
  readonly splitAmong: readonly string[];
};

export type ExpenseInputError =
  | "no_participants"
  | "expense_description_required"
  | "expense_description_too_long"
  | "invalid_currency"
  | AmountError
  | "rate_required"
  | "invalid_rate"
  | "converted_amount_out_of_range"
  | "invalid_spent_on"
  | "invalid_category"
  | "payer_required"
  | "invalid_payer"
  | "split_required"
  | "invalid_split";

function parseSpentOn(value: string): LocalDate | null {
  const date = parseLocalDate(value.trim());
  return date !== null && date >= FIRST_DAY && date <= LAST_DAY ? date : null;
}

/** Converte e confere o teto do banco para o valor na moeda da viagem. */
function toBase(amount: Money, rate: FxRate, base: CurrencyCode): Money | null {
  const converted = amount.convert(rate, base);
  return converted.minor >= 1n && converted.minor <= BASE_AMOUNT_MINOR_MAX ? converted : null;
}

/** Na ordem dos campos do formulário: o primeiro erro é o do campo mais acima. */
export function validateExpenseInput(input: ExpenseInput, trip: FinanceTrip): Result<ExpenseDraft, ExpenseInputError> {
  if (trip.participantIds.length === 0) return err("no_participants");

  const description = input.description.trim().replace(/\s+/g, " ");
  if (description.length === 0) return err("expense_description_required");
  if (description.length > EXPENSE_DESCRIPTION_MAX) return err("expense_description_too_long");

  const currency = input.currency.trim().toUpperCase();
  if (!isCurrencyCode(currency)) return err("invalid_currency");
  const amount = parseAmountInput(input.amount, currency);
  if (!amount.ok) return amount;

  let fxRate = SAME_CURRENCY_RATE;
  if (currency !== trip.baseCurrency) {
    if (input.rate.trim() === "") return err("rate_required");
    const rate = parseFxRate(input.rate);
    if (rate === null) return err("invalid_rate");
    fxRate = rate;
  }
  const baseAmount = toBase(amount.value, fxRate, trip.baseCurrency);
  if (baseAmount === null) return err("converted_amount_out_of_range");

  const spentOn = parseSpentOn(input.spentOn);
  if (spentOn === null) return err("invalid_spent_on");

  const category = input.category.trim();
  if (!isExpenseCategory(category)) return err("invalid_category");

  const paidBy = input.paidBy.trim();
  if (paidBy === "") return err("payer_required");
  if (!trip.participantIds.includes(paidBy)) return err("invalid_payer");

  const splitAmong = [...new Set(input.splitAmong.map((id) => id.trim()).filter((id) => id !== ""))].sort();
  if (splitAmong.length === 0) return err("split_required");
  if (splitAmong.length > SPLIT_MAX || splitAmong.some((id) => !trip.participantIds.includes(id))) return err("invalid_split");

  return ok({
    kind: "expense",
    description,
    category,
    spentOn,
    amount: amount.value,
    fxRate,
    baseAmount,
    paidBy,
    splitAmong,
  });
}

export type SettlementInput = {
  readonly from: string;
  readonly to: string;
  readonly amount: string;
  readonly spentOn: string;
};

export type SettlementInputError =
  | "no_participants"
  | "payer_required"
  | "invalid_payer"
  | "receiver_required"
  | "invalid_receiver"
  | "same_person"
  | AmountError
  | "invalid_spent_on";

/** Acerto: quem pagou (`from`) a quem (`to`), sempre na moeda da viagem. */
export function validateSettlementInput(input: SettlementInput, trip: FinanceTrip): Result<ExpenseDraft, SettlementInputError> {
  if (trip.participantIds.length === 0) return err("no_participants");

  const from = input.from.trim();
  if (from === "") return err("payer_required");
  if (!trip.participantIds.includes(from)) return err("invalid_payer");
  const to = input.to.trim();
  if (to === "") return err("receiver_required");
  if (!trip.participantIds.includes(to)) return err("invalid_receiver");
  if (from === to) return err("same_person");

  const amount = parseAmountInput(input.amount, trip.baseCurrency);
  if (!amount.ok) return amount;

  const spentOn = parseSpentOn(input.spentOn);
  if (spentOn === null) return err("invalid_spent_on");

  return ok({
    kind: "settlement",
    description: SETTLEMENT_DESCRIPTION,
    category: "other",
    spentOn,
    amount: amount.value,
    fxRate: SAME_CURRENCY_RATE,
    baseAmount: amount.value,
    paidBy: from,
    splitAmong: [to],
  });
}

/**
 * Parte de cada pessoa na moeda da viagem. Divisão igual pelo maior resto: a soma das partes é o valor exato,
 * e o centavo que sobra vai para as primeiras pessoas na ordem de id (sempre as mesmas).
 */
export function expenseShares(expense: Pick<ExpenseDraft, "baseAmount" | "splitAmong">): Map<string, Money> {
  const people = [...new Set(expense.splitAmong)].sort();
  if (people.length === 0) return new Map();
  const parts = expense.baseAmount.splitEvenly(people.length);
  return new Map(people.map((id, index) => [id, parts[index] ?? Money.zero(expense.baseAmount.currency)]));
}

export type Balance = {
  readonly participantId: string;
  /** O que a pessoa pagou (gastos e acertos). */
  readonly paid: Money;
  /** A parte dela nos gastos, mais o que recebeu em acertos. */
  readonly owed: Money;
  /** Positivo: tem a receber. Negativo: deve. A soma de todos os saldos é zero. */
  readonly net: Money;
};

/**
 * Saldo de cada pessoa, na ordem de `participantIds`. Quem aparece num lançamento e não está na lista
 * (não deveria acontecer: o banco não deixa tirar) entra no fim, para a conta fechar.
 */
export function computeBalances(
  expenses: readonly Pick<ExpenseDraft, "baseAmount" | "paidBy" | "splitAmong">[],
  participantIds: readonly string[],
  base: CurrencyCode,
): Balance[] {
  const paid = new Map<string, bigint>();
  const owed = new Map<string, bigint>();
  const order = [...participantIds];
  const track = (id: string) => {
    if (!order.includes(id)) order.push(id);
  };
  for (const expense of expenses) {
    track(expense.paidBy);
    paid.set(expense.paidBy, (paid.get(expense.paidBy) ?? 0n) + expense.baseAmount.minor);
    for (const [id, share] of expenseShares(expense)) {
      track(id);
      owed.set(id, (owed.get(id) ?? 0n) + share.minor);
    }
  }
  return order.map((id) => {
    const p = paid.get(id) ?? 0n;
    const o = owed.get(id) ?? 0n;
    return { participantId: id, paid: Money.of(p, base), owed: Money.of(o, base), net: Money.of(p - o, base) };
  });
}

export type Transfer = { readonly from: string; readonly to: string; readonly amount: Money };

/**
 * Quem paga a quem para zerar os saldos, com poucas transferências: quem mais deve paga a quem mais tem a
 * receber, e assim por diante. Empate: a ordem da lista de saldos.
 */
export function suggestTransfers(balances: readonly Balance[]): Transfer[] {
  const currency = balances[0]?.net.currency;
  if (currency === undefined) return [];
  const byAmount = (a: { left: bigint; index: number }, b: { left: bigint; index: number }) =>
    a.left === b.left ? a.index - b.index : a.left > b.left ? -1 : 1;
  const debtors = balances
    .map((balance, index) => ({ id: balance.participantId, left: -balance.net.minor, index }))
    .filter((entry) => entry.left > 0n)
    .sort(byAmount);
  const creditors = balances
    .map((balance, index) => ({ id: balance.participantId, left: balance.net.minor, index }))
    .filter((entry) => entry.left > 0n)
    .sort(byAmount);

  const transfers: Transfer[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const debtor = debtors[d];
    const creditor = creditors[c];
    if (debtor === undefined || creditor === undefined) break;
    const amount = debtor.left < creditor.left ? debtor.left : creditor.left;
    transfers.push({ from: debtor.id, to: creditor.id, amount: Money.of(amount, currency) });
    debtor.left -= amount;
    creditor.left -= amount;
    if (debtor.left === 0n) d += 1;
    if (creditor.left === 0n) c += 1;
  }
  return transfers;
}

export type CategoryTotal = { readonly category: ExpenseCategory; readonly amount: Money };

export type SpendingSummary = {
  /** Soma dos gastos (sem os acertos) na moeda da viagem. */
  readonly total: Money;
  readonly count: number;
  /** Só categorias com gasto, do maior para o menor. */
  readonly byCategory: readonly CategoryTotal[];
  /** Quanto a viagem custou para cada pessoa (a parte dela nos gastos), na ordem de `participantIds`. */
  readonly byPerson: readonly { readonly participantId: string; readonly amount: Money }[];
};

export function summarizeSpending(
  expenses: readonly Pick<ExpenseDraft, "kind" | "category" | "baseAmount" | "splitAmong">[],
  participantIds: readonly string[],
  base: CurrencyCode,
): SpendingSummary {
  const spending = expenses.filter((expense) => expense.kind === "expense");
  const byCategory = new Map<ExpenseCategory, bigint>();
  const byPerson = new Map<string, bigint>(participantIds.map((id) => [id, 0n]));
  let total = 0n;
  for (const expense of spending) {
    total += expense.baseAmount.minor;
    byCategory.set(expense.category, (byCategory.get(expense.category) ?? 0n) + expense.baseAmount.minor);
    for (const [id, share] of expenseShares(expense)) byPerson.set(id, (byPerson.get(id) ?? 0n) + share.minor);
  }
  return {
    total: Money.of(total, base),
    count: spending.length,
    byCategory: EXPENSE_CATEGORIES.filter((category) => (byCategory.get(category) ?? 0n) > 0n)
      .map((category) => ({ category, amount: Money.of(byCategory.get(category) ?? 0n, base) }))
      .sort((a, b) => b.amount.compare(a.amount)),
    byPerson: [...byPerson].map(([participantId, amount]) => ({ participantId, amount: Money.of(amount, base) })),
  };
}

export type BudgetStatus = {
  readonly budget: Money;
  readonly spent: Money;
  /** Negativo quando passou do orçamento. */
  readonly remaining: Money;
  /** Quanto do orçamento já foi gasto, em % inteiro arredondado para baixo (pode passar de 100). */
  readonly percent: number;
  readonly over: boolean;
};

export function budgetStatus(budget: Money, spent: Money): BudgetStatus {
  const remaining = budget.subtract(spent);
  const percent = budget.minor > 0n ? Number((spent.minor * 100n) / budget.minor) : 0;
  return { budget, spent, remaining, percent, over: remaining.isNegative() };
}

/** Mais recente primeiro: data do gasto, depois a hora em que foi lançado. */
export function compareExpensesNewestFirst(
  a: Pick<Expense, "spentOn" | "createdAt" | "id">,
  b: Pick<Expense, "spentOn" | "createdAt" | "id">,
): number {
  if (a.spentOn !== b.spentOn) return a.spentOn < b.spentOn ? 1 : -1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/** Lançamentos agrupados por dia, do dia mais recente para o mais antigo. */
export function groupExpensesByDay<T extends Pick<Expense, "spentOn" | "createdAt" | "id">>(
  expenses: readonly T[],
): { date: LocalDate; items: T[] }[] {
  const days: { date: LocalDate; items: T[] }[] = [];
  for (const expense of [...expenses].sort(compareExpensesNewestFirst)) {
    const last = days.at(-1);
    if (last && last.date === expense.spentOn) last.items.push(expense);
    else days.push({ date: expense.spentOn, items: [expense] });
  }
  return days;
}

/**
 * Última cotação usada para cada moeda nesta viagem (do gasto lançado por último). O formulário sugere esse
 * valor e diz de onde ele veio: é a cotação que o grupo informou, não uma cotação oficial.
 */
export function lastRates(expenses: readonly Pick<Expense, "kind" | "fxRate" | "createdAt" | "amount">[]): Map<CurrencyCode, FxRate> {
  const rates = new Map<CurrencyCode, { rate: FxRate; at: string }>();
  for (const expense of expenses) {
    if (expense.kind !== "expense") continue;
    const currency = expense.amount.currency;
    const known = rates.get(currency);
    if (known === undefined || expense.createdAt > known.at) rates.set(currency, { rate: expense.fxRate, at: expense.createdAt });
  }
  return new Map([...rates].map(([currency, { rate }]) => [currency, rate]));
}
