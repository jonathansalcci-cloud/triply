import { describe, expect, it } from "vitest";
import {
  amountInputValue,
  budgetStatus,
  computeBalances,
  expenseShares,
  groupExpensesByDay,
  lastRates,
  Money,
  parseAmountInput,
  parseFxRate,
  suggestTransfers,
  summarizeSpending,
  validateExpenseInput,
  validateSettlementInput,
  type Expense,
  type ExpenseDraft,
  type FxRate,
  type LocalDate,
} from "../src";

const brl = (minor: number) => Money.of(minor, "BRL");
const minorOf = (result: ReturnType<typeof parseAmountInput>) => (result.ok ? result.value.minor : result.error);

describe("cotação digitada", () => {
  it.each([
    ["1,5234", "1.5234"],
    ["1.5234", "1.5234"],
    [" 6,40 ", "6.4"],
    ["0,0365", "0.0365"],
    ["002", "2"],
    ["5,0", "5"],
    ["9999999999,9999999999", "9999999999.9999999999"],
  ])("%s vira %s", (text, rate) => {
    expect(parseFxRate(text)).toBe(rate);
  });

  it.each(["", "0", "0,000", "-1", "1,2,3", "1.234,5", "abc", ",5", "12345678901", "1,12345678901", "1e3"])("recusa %j", (text) => {
    expect(parseFxRate(text)).toBeNull();
  });
});

describe("valor digitado", () => {
  it.each([
    ["1.234,56", 123456n],
    ["1234,56", 123456n],
    ["45,5", 4550n],
    ["45.50", 4550n],
    ["1.234", 123400n],
    ["1.234.567", 123456700n],
    ["1 234,56", 123456n],
    ["0,99", 99n],
    ["10", 1000n],
  ])("BRL: %s vira %s centavos", (text, minor) => {
    expect(minorOf(parseAmountInput(text, "BRL"))).toBe(minor);
  });

  it("iene não tem centavos; dinar do Kuwait tem três casas", () => {
    expect(minorOf(parseAmountInput("1.500", "JPY"))).toBe(1500n);
    expect(minorOf(parseAmountInput("15,5", "JPY"))).toBe("amount_too_many_decimals");
    expect(minorOf(parseAmountInput("1,500", "KWD"))).toBe(1500n);
    expect(minorOf(parseAmountInput("45,505", "BRL"))).toBe("amount_too_many_decimals");
  });

  it.each([
    ["", "amount_required"],
    ["   ", "amount_required"],
    ["abc", "invalid_amount"],
    ["R$ 5", "invalid_amount"],
    ["-5", "invalid_amount"],
    ["1,2,3", "invalid_amount"],
    ["12.34.56", "invalid_amount"],
    ["1.23,45", "invalid_amount"],
    ["0", "amount_not_positive"],
    ["0,00", "amount_not_positive"],
    ["10.000.000.001", "amount_too_large"],
    ["99999999999999999999", "amount_too_large"],
  ])("%j: %s", (text, error) => {
    expect(minorOf(parseAmountInput(text, "BRL"))).toBe(error);
  });

  it("volta para o formulário no jeito brasileiro, sem milhar", () => {
    expect(amountInputValue(Money.of(123456n, "BRL"))).toBe("1234,56");
    expect(amountInputValue(Money.of(1500n, "JPY"))).toBe("1500");
  });
});

describe("validar gasto", () => {
  const trip = { baseCurrency: "BRL" as const, participantIds: ["p-ana", "p-bia", "p-caio"] };
  const input = {
    description: "  Jantar   em Cracóvia ",
    category: "food",
    spentOn: "2027-04-13",
    amount: "45,50",
    currency: "pln",
    rate: "1,5234",
    paidBy: "p-ana",
    splitAmong: ["p-caio", "p-ana", "p-ana", ""],
  };

  it("converte com a cotação e guarda a divisão sem repetição, em ordem", () => {
    const result = validateExpenseInput(input, trip);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      kind: "expense",
      description: "Jantar em Cracóvia",
      category: "food",
      spentOn: "2027-04-13",
      fxRate: "1.5234",
      paidBy: "p-ana",
      splitAmong: ["p-ana", "p-caio"],
    });
    expect(result.value.amount.toJSON()).toEqual({ amountMinor: "4550", currency: "PLN" });
    expect(result.value.baseAmount.toJSON()).toEqual({ amountMinor: "6931", currency: "BRL" });
  });

  it("na moeda da viagem, a cotação é 1 e o campo é ignorado", () => {
    const result = validateExpenseInput({ ...input, currency: "BRL", amount: "120", rate: "" }, trip);
    expect(result.ok && result.value.fxRate).toBe("1");
    expect(result.ok && result.value.baseAmount.toJSON()).toEqual({ amountMinor: "12000", currency: "BRL" });
  });

  it("iene: sem centavos na origem, com centavos na conversão", () => {
    const result = validateExpenseInput({ ...input, currency: "JPY", amount: "1.000", rate: "0,0365" }, trip);
    expect(result.ok && result.value.baseAmount.toJSON()).toEqual({ amountMinor: "3650", currency: "BRL" });
  });

  it.each([
    [{ description: "   " }, "expense_description_required"],
    [{ description: "x".repeat(121) }, "expense_description_too_long"],
    [{ currency: "XYZ" }, "invalid_currency"],
    [{ amount: "" }, "amount_required"],
    [{ amount: "45,505" }, "amount_too_many_decimals"],
    [{ rate: "" }, "rate_required"],
    [{ rate: "0" }, "invalid_rate"],
    [{ currency: "JPY", amount: "1", rate: "0,0001" }, "converted_amount_out_of_range"],
    [{ spentOn: "2027-02-30" }, "invalid_spent_on"],
    [{ spentOn: "1999-12-31" }, "invalid_spent_on"],
    [{ category: "luxo" }, "invalid_category"],
    [{ paidBy: "" }, "payer_required"],
    [{ paidBy: "p-estranha" }, "invalid_payer"],
    [{ splitAmong: [] }, "split_required"],
    [{ splitAmong: ["", " "] }, "split_required"],
    [{ splitAmong: ["p-ana", "p-estranha"] }, "invalid_split"],
  ])("%j → %s", (change, error) => {
    expect(validateExpenseInput({ ...input, ...change }, trip)).toEqual({ ok: false, error });
  });

  it("sem ninguém em quem viaja, não há como dividir", () => {
    expect(validateExpenseInput(input, { ...trip, participantIds: [] })).toEqual({ ok: false, error: "no_participants" });
  });
});

describe("validar acerto", () => {
  const trip = { baseCurrency: "BRL" as const, participantIds: ["p-ana", "p-bia"] };
  const input = { from: "p-bia", to: "p-ana", amount: "50,00", spentOn: "2027-04-20" };

  it("vai de uma pessoa a outra, na moeda da viagem", () => {
    const result = validateSettlementInput(input, trip);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({ kind: "settlement", category: "other", paidBy: "p-bia", splitAmong: ["p-ana"], fxRate: "1" });
    expect(result.value.amount.toJSON()).toEqual({ amountMinor: "5000", currency: "BRL" });
    expect(result.value.baseAmount.equals(result.value.amount)).toBe(true);
  });

  it.each([
    [{ from: "" }, "payer_required"],
    [{ from: "p-estranha" }, "invalid_payer"],
    [{ to: "" }, "receiver_required"],
    [{ to: "p-estranha" }, "invalid_receiver"],
    [{ to: "p-bia" }, "same_person"],
    [{ amount: "0" }, "amount_not_positive"],
    [{ spentOn: "" }, "invalid_spent_on"],
  ])("%j → %s", (change, error) => {
    expect(validateSettlementInput({ ...input, ...change }, trip)).toEqual({ ok: false, error });
  });
});

/** Lançamento mínimo para as contas (só o que importa para saldos e totais). */
const entry = (
  paidBy: string,
  minor: number,
  splitAmong: string[],
  extra: Partial<ExpenseDraft> = {},
): Pick<ExpenseDraft, "kind" | "category" | "baseAmount" | "paidBy" | "splitAmong"> => ({
  kind: "expense",
  category: "food",
  baseAmount: brl(minor),
  paidBy,
  splitAmong,
  ...extra,
});

describe("divisão e saldos", () => {
  it("divide igual; o centavo que sobra vai sempre para as mesmas pessoas", () => {
    const shares = expenseShares({ baseAmount: brl(100), splitAmong: ["c", "a", "b"] });
    expect([...shares].map(([id, money]) => [id, money.minor])).toEqual([
      ["a", 34n],
      ["b", 33n],
      ["c", 33n],
    ]);
    const again = expenseShares({ baseAmount: brl(100), splitAmong: ["b", "c", "a"] });
    expect(again.get("a")?.minor).toBe(34n);
  });

  it("saldo = o que pagou menos a sua parte; acerto conta; a soma é zero", () => {
    const people = ["ana", "bia", "caio"];
    const expenses = [entry("ana", 9000, ["ana", "bia", "caio"]), entry("bia", 3000, ["ana", "bia"])];
    const before = computeBalances(expenses, people, "BRL");
    expect(before.map((b) => [b.participantId, b.net.minor])).toEqual([
      ["ana", 4500n],
      ["bia", -1500n],
      ["caio", -3000n],
    ]);
    expect(before.reduce((sum, b) => sum + b.net.minor, 0n)).toBe(0n);

    const after = computeBalances([...expenses, entry("caio", 3000, ["ana"], { kind: "settlement" })], people, "BRL");
    expect(after.map((b) => b.net.minor)).toEqual([1500n, -1500n, 0n]);
  });

  it("quem não está na lista entra no fim, para a conta fechar", () => {
    const balances = computeBalances([entry("ana", 1000, ["sumida"])], ["ana"], "BRL");
    expect(balances.map((b) => [b.participantId, b.net.minor])).toEqual([
      ["ana", 1000n],
      ["sumida", -1000n],
    ]);
  });

  it("sugere poucas transferências: quem mais deve paga quem mais tem a receber", () => {
    const people = ["ana", "bia", "caio"];
    const balances = computeBalances([entry("ana", 9000, ["ana", "bia", "caio"]), entry("bia", 3000, ["ana", "bia"])], people, "BRL");
    expect(suggestTransfers(balances).map((t) => [t.from, t.to, t.amount.minor])).toEqual([
      ["caio", "ana", 3000n],
      ["bia", "ana", 1500n],
    ]);

    const net = (participantId: string, minor: number) => ({ participantId, paid: brl(0), owed: brl(0), net: brl(minor) });
    expect(suggestTransfers([net("a", 5000), net("b", 3000), net("c", -6000), net("d", -2000)]).map((t) => [t.from, t.to, t.amount.minor])).toEqual([
      ["c", "a", 5000n],
      ["c", "b", 1000n],
      ["d", "b", 2000n],
    ]);
    expect(suggestTransfers([net("a", 0), net("b", 0)])).toEqual([]);
    expect(suggestTransfers([])).toEqual([]);
  });
});

describe("resumo e orçamento", () => {
  it("total e categorias só com gastos; quanto custou para cada um", () => {
    const summary = summarizeSpending(
      [
        entry("ana", 9000, ["ana", "bia"], { category: "lodging" }),
        entry("bia", 3000, ["ana", "bia"], { category: "food" }),
        entry("bia", 1000, ["ana"], { category: "food" }),
        entry("bia", 5000, ["ana"], { kind: "settlement", category: "other" }),
      ],
      ["ana", "bia", "caio"],
      "BRL",
    );
    expect(summary.total.minor).toBe(13000n);
    expect(summary.count).toBe(3);
    expect(summary.byCategory.map((c) => [c.category, c.amount.minor])).toEqual([
      ["lodging", 9000n],
      ["food", 4000n],
    ]);
    expect(summary.byPerson.map((p) => [p.participantId, p.amount.minor])).toEqual([
      ["ana", 7000n],
      ["bia", 6000n],
      ["caio", 0n],
    ]);
  });

  it("orçamento: quanto falta, quanto passou e a porcentagem arredondada para baixo", () => {
    expect(budgetStatus(brl(100000), brl(33333))).toMatchObject({ percent: 33, over: false });
    expect(budgetStatus(brl(100000), brl(33333)).remaining.minor).toBe(66667n);
    const over = budgetStatus(brl(100000), brl(125000));
    expect(over).toMatchObject({ percent: 125, over: true });
    expect(over.remaining.minor).toBe(-25000n);
    expect(budgetStatus(brl(100000), brl(0)).percent).toBe(0);
  });
});

describe("lista e cotações sugeridas", () => {
  const record = (id: string, spentOn: string, createdAt: string, currency = "BRL", fxRate = "1", kind: "expense" | "settlement" = "expense") =>
    ({
      id,
      kind,
      spentOn: spentOn as LocalDate,
      createdAt,
      amount: Money.of(100n, currency),
      fxRate: fxRate as FxRate,
    }) as Expense;

  it("agrupa por dia, do mais recente; no mesmo dia, o último lançado primeiro", () => {
    const days = groupExpensesByDay([
      record("a", "2027-04-13", "2027-04-13T10:00:00Z"),
      record("b", "2027-04-14", "2027-04-14T09:00:00Z"),
      record("c", "2027-04-13", "2027-04-13T21:00:00Z"),
    ]);
    expect(days.map((day) => [day.date, day.items.map((item) => item.id)])).toEqual([
      ["2027-04-14", ["b"]],
      ["2027-04-13", ["c", "a"]],
    ]);
  });

  it("sugere a última cotação lançada de cada moeda, e acerto não conta", () => {
    const rates = lastRates([
      record("a", "2027-04-13", "2027-04-13T10:00:00Z", "PLN", "1.5"),
      record("b", "2027-04-12", "2027-04-14T10:00:00Z", "PLN", "1.52"),
      record("c", "2027-04-15", "2027-04-15T10:00:00Z", "EUR", "6.4"),
      record("d", "2027-04-16", "2027-04-16T10:00:00Z", "PLN", "9", "settlement"),
    ]);
    expect(Object.fromEntries(rates)).toEqual({ PLN: "1.52", EUR: "6.4" });
  });
});
