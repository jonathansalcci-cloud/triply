import { describe, expect, it } from "vitest";
import {
  acceptInvite,
  addActivity,
  addExpense,
  addParticipant,
  addSettlement,
  addStop,
  archiveTrip,
  createInvite,
  createTrip,
  duplicateTrip,
  Money,
  removeActivity,
  removeBudget,
  removeExpense,
  removeParticipant,
  setBudget,
  updateActivity,
  updateExpense,
  updateSettlement,
  updateTrip,
  type Activity,
  type ActivityDraft,
  type Budget,
  type Expense,
  type ExpenseDraft,
  type TripChanges,
  type TripContext,
  type TripDetail,
  type TripRepository,
  type TripRole,
} from "../src";

/** Repositório em memória: simula o papel do usuário numa viagem já existente. */
class FakeTrips implements TripRepository {
  created: unknown[] = [];
  invites: { tokenHash: string; role: string }[] = [];
  participants: { name: string }[] = [];
  updates: TripChanges[] = [];
  acceptedTokens: string[] = [];
  activities: Activity[] = [];
  savedActivities: unknown[] = [];
  expenses: Expense[] = [];
  savedExpenses: { id: string | null; version: number | null; draft: ExpenseDraft }[] = [];
  budget: Budget | null = null;
  savedBudgets: { amount: string; expectedVersion: number | null }[] = [];
  /** Pessoas que aparecem em gastos: o banco não deixa tirar. */
  inUse = new Set<string>();

  constructor(public trip: TripDetail | null) {}

  async list() {
    return this.trip ? [this.trip] : [];
  }
  async get(id: string) {
    return this.trip?.id === id ? this.trip : null;
  }
  async create(trip: Parameters<TripRepository["create"]>[0]) {
    this.created.push(trip);
    return { id: "nova" };
  }
  async update(id: string, expectedVersion: number, changes: TripChanges) {
    if (this.trip?.id !== id) return "not_found" as const;
    if (this.trip.version !== expectedVersion) return "conflict" as const;
    this.updates.push(changes);
    return "ok" as const;
  }
  async duplicate(source: TripDetail, title: string) {
    this.created.push({ from: source.id, title });
    return { id: "copia" };
  }
  async addParticipant(_tripId: string, participant: { name: string }) {
    this.participants.push(participant);
    return { id: "p1" };
  }
  async removeParticipant(_tripId: string, participantId: string) {
    return this.inUse.has(participantId) ? ("in_use" as const) : ("ok" as const);
  }
  async addStop() {
    return { id: "s1" };
  }
  async removeStop() {
    return true;
  }
  async createInvite(_tripId: string, invite: { tokenHash: string; role: string }) {
    this.invites.push(invite);
    return { id: "i1" };
  }
  async revokeInvite() {
    return true;
  }
  async acceptInvite(token: string) {
    this.acceptedTokens.push(token);
    return { tripId: "t1" };
  }
  async listActivities() {
    return this.activities;
  }
  async addActivity(_tripId: string, activity: ActivityDraft & { position: number }) {
    this.savedActivities.push(activity);
    return { id: "a-nova" };
  }
  async updateActivity(_tripId: string, activityId: string, expectedVersion: number, activity: ActivityDraft) {
    const current = this.activities.find((a) => a.id === activityId);
    if (current === undefined) return "not_found" as const;
    if (current.version !== expectedVersion) return "conflict" as const;
    this.savedActivities.push(activity);
    return "ok" as const;
  }
  async removeActivity(_tripId: string, activityId: string) {
    return this.activities.some((a) => a.id === activityId);
  }
  async listExpenses() {
    return this.expenses;
  }
  async addExpense(_tripId: string, draft: ExpenseDraft) {
    this.savedExpenses.push({ id: null, version: null, draft });
    return { id: "g-novo" };
  }
  async updateExpense(_tripId: string, expenseId: string, expectedVersion: number, draft: ExpenseDraft) {
    const current = this.expenses.find((e) => e.id === expenseId);
    if (current === undefined) return "not_found" as const;
    if (current.version !== expectedVersion || current.kind !== draft.kind) return "conflict" as const;
    this.savedExpenses.push({ id: expenseId, version: expectedVersion, draft });
    return "ok" as const;
  }
  async removeExpense(_tripId: string, expenseId: string) {
    return this.expenses.some((e) => e.id === expenseId);
  }
  async getBudget() {
    return this.budget;
  }
  async saveBudget(_tripId: string, amount: Money, expectedVersion: number | null) {
    if (expectedVersion === null ? this.budget !== null : this.budget?.version !== expectedVersion) return "conflict" as const;
    this.savedBudgets.push({ amount: amount.toDecimalString(), expectedVersion });
    return "ok" as const;
  }
  async removeBudget() {
    return this.budget !== null;
  }
  async hasFinances() {
    return this.expenses.length > 0 || this.budget !== null;
  }
}

const tripAs = (myRole: TripRole, overrides: Partial<TripDetail> = {}): TripDetail => ({
  id: "t1",
  title: "Polônia",
  status: "planned",
  startDate: "2027-04-12" as TripDetail["startDate"],
  endDate: "2027-04-26" as TripDetail["endDate"],
  baseCurrency: "BRL",
  version: 3,
  ownerId: "dono",
  myRole,
  participants: [],
  stops: [],
  members: [],
  invites: [],
  ...overrides,
});

const context = (trips: FakeTrips): TripContext => ({
  userId: "eu",
  trips,
  now: () => new Date("2026-11-29T12:00:00Z"),
  randomToken: () => "TOKEN_secreto_de_teste_1234",
  hashToken: async (token) => `hash(${token})`,
});

describe("criar e editar viagem", () => {
  it("valida antes de gravar e define o status pelas datas", async () => {
    const trips = new FakeTrips(null);
    expect(await createTrip(context(trips), { title: "", baseCurrency: "BRL" })).toEqual({ ok: false, error: "title_required" });
    expect(trips.created).toHaveLength(0);

    await createTrip(context(trips), { title: "Polônia", startDate: "2027-04-12", endDate: "2027-04-26", baseCurrency: "BRL" });
    await createTrip(context(trips), { title: "Ideia", baseCurrency: "BRL" });
    expect(trips.created).toMatchObject([
      { title: "Polônia", ownerId: "eu", status: "planned" },
      { title: "Ideia", ownerId: "eu", status: "draft" },
    ]);
  });

  it("leitor não edita; editor com versão antiga recebe conflito", async () => {
    const input = { title: "Polônia e Chéquia", startDate: "2027-04-12", endDate: "2027-04-28", baseCurrency: "BRL" };
    expect(await updateTrip(context(new FakeTrips(tripAs("viewer"))), "t1", 3, input)).toEqual({ ok: false, error: "forbidden" });
    expect(await updateTrip(context(new FakeTrips(tripAs("editor"))), "t1", 2, input)).toEqual({ ok: false, error: "conflict" });

    const trips = new FakeTrips(tripAs("editor"));
    expect(await updateTrip(context(trips), "t1", 3, input)).toEqual({ ok: true, value: { id: "t1" } });
    expect(trips.updates[0]).toMatchObject({ title: "Polônia e Chéquia", endDate: "2027-04-28" });
  });

  it("a moeda da viagem não muda depois de gastos ou orçamento", async () => {
    const trips = new FakeTrips(tripAs("editor"));
    trips.budget = { amount: Money.of(500000n, "BRL"), version: 1 };
    const input = { title: "Polônia", baseCurrency: "EUR" };
    expect(await updateTrip(context(trips), "t1", 3, input)).toEqual({ ok: false, error: "base_currency_locked" });
    expect(trips.updates).toHaveLength(0);
    // Mudar o resto continua valendo.
    expect(await updateTrip(context(trips), "t1", 3, { ...input, baseCurrency: "BRL" })).toEqual({ ok: true, value: { id: "t1" } });
    trips.budget = null;
    expect(await updateTrip(context(trips), "t1", 3, input)).toEqual({ ok: true, value: { id: "t1" } });
  });

  it("viagem arquivada fica só para leitura", async () => {
    const trips = new FakeTrips(tripAs("owner", { status: "archived" }));
    const result = await updateTrip(context(trips), "t1", 3, { title: "X", baseCurrency: "BRL" });
    expect(result).toEqual({ ok: false, error: "archived" });
    expect(await addParticipant(context(trips), "t1", { name: "Ana", isMinor: false })).toEqual({ ok: false, error: "archived" });
  });

  it("só o dono arquiva; viagem de outra pessoa não aparece", async () => {
    expect(await archiveTrip(context(new FakeTrips(tripAs("editor"))), "t1", 3)).toEqual({ ok: false, error: "forbidden" });
    const trips = new FakeTrips(tripAs("owner"));
    expect(await archiveTrip(context(trips), "t1", 3)).toEqual({ ok: true, value: { id: "t1" } });
    expect(trips.updates[0]).toEqual({ status: "archived" });
    expect(await archiveTrip(context(trips), "outra", 1)).toEqual({ ok: false, error: "not_found" });
  });

  it("qualquer membro duplica", async () => {
    const trips = new FakeTrips(tripAs("viewer"));
    expect(await duplicateTrip(context(trips), "t1")).toEqual({ ok: true, value: { id: "copia" } });
    expect(trips.created).toEqual([{ from: "t1", title: "Cópia de Polônia" }]);
  });
});

describe("participantes e destinos", () => {
  it("valida nome e respeita o papel", async () => {
    expect(await addParticipant(context(new FakeTrips(tripAs("viewer"))), "t1", { name: "Ana", isMinor: false })).toEqual({
      ok: false,
      error: "forbidden",
    });
    const trips = new FakeTrips(tripAs("editor"));
    expect(await addParticipant(context(trips), "t1", { name: "  ", isMinor: false })).toEqual({ ok: false, error: "name_required" });
    expect(await addParticipant(context(trips), "t1", { name: " Ana ", isMinor: false })).toEqual({ ok: true, value: { id: "p1" } });
    expect(trips.participants[0]).toMatchObject({ name: "Ana" });
  });

  it("quem aparece num gasto não sai de quem viaja", async () => {
    const trips = new FakeTrips(tripAs("editor"));
    trips.inUse.add("p-ana");
    expect(await removeParticipant(context(trips), "t1", "p-ana")).toEqual({ ok: false, error: "participant_in_use" });
    expect(await removeParticipant(context(trips), "t1", "p-bia")).toEqual({ ok: true, value: true });
  });

  it("recusa destino fora das datas da viagem", async () => {
    const trips = new FakeTrips(tripAs("editor"));
    expect(await addStop(context(trips), "t1", { name: "Cracóvia", arriveOn: "2027-05-01" })).toEqual({ ok: false, error: "outside_trip" });
    expect(await addStop(context(trips), "t1", { name: "Cracóvia", arriveOn: "2027-04-17" })).toEqual({ ok: true, value: { id: "s1" } });
  });
});

describe("convites", () => {
  it("só o dono convida e o banco recebe só o hash", async () => {
    expect(await createInvite(context(new FakeTrips(tripAs("editor"))), "t1", { role: "viewer", expiresInDays: 7 })).toEqual({
      ok: false,
      error: "forbidden",
    });
    const trips = new FakeTrips(tripAs("owner"));
    const result = await createInvite(context(trips), "t1", { role: "editor", expiresInDays: 7 });
    expect(result).toEqual({ ok: true, value: { token: "TOKEN_secreto_de_teste_1234", expiresAt: "2026-12-06T12:00:00.000Z" } });
    expect(trips.invites).toEqual([
      { role: "editor", tokenHash: "hash(TOKEN_secreto_de_teste_1234)", expiresAt: "2026-12-06T12:00:00.000Z", createdBy: "eu" },
    ]);
  });

  it("token com formato inválido nem chega ao banco", async () => {
    const trips = new FakeTrips(null);
    expect(await acceptInvite(context(trips), "x")).toEqual({ ok: false, error: "invite_invalid" });
    expect(trips.acceptedTokens).toHaveLength(0);
  });
});

describe("roteiro", () => {
  const activity = (id: string, position: number): Activity =>
    ({
      id,
      localDate: "2027-04-13",
      startTime: null,
      endTime: null,
      title: id,
      notes: null,
      position,
      version: 2,
      createdAt: "2027-01-01T00:00:00Z",
    }) as Activity;
  const input = { localDate: "2027-04-13", title: "Wawel", startTime: "09:00" };

  it("só quem edita mexe, e o dia precisa estar dentro da viagem", async () => {
    expect(await addActivity(context(new FakeTrips(tripAs("viewer"))), "t1", input)).toEqual({ ok: false, error: "forbidden" });
    expect(await addActivity(context(new FakeTrips(tripAs("editor", { status: "archived" }))), "t1", input)).toEqual({
      ok: false,
      error: "archived",
    });
    expect(await addActivity(context(new FakeTrips(tripAs("editor", { startDate: null, endDate: null }))), "t1", input)).toEqual({
      ok: false,
      error: "trip_without_dates",
    });

    const trips = new FakeTrips(tripAs("editor"));
    expect(await addActivity(context(trips), "t1", { ...input, localDate: "2027-05-01" })).toEqual({ ok: false, error: "day_outside_trip" });
    expect(trips.savedActivities).toHaveLength(0);
  });

  it("nova atividade entra depois das que já existem", async () => {
    const trips = new FakeTrips(tripAs("owner"));
    trips.activities = [activity("a", 0), activity("b", 3)];
    expect(await addActivity(context(trips), "t1", input)).toEqual({ ok: true, value: { id: "a-nova" } });
    expect(trips.savedActivities).toEqual([
      { localDate: "2027-04-13", title: "Wawel", startTime: "09:00", endTime: null, notes: null, position: 4 },
    ]);
  });

  it("editar: versão velha dá conflito, e atividade de fora não existe", async () => {
    const trips = new FakeTrips(tripAs("editor"));
    trips.activities = [activity("a", 0)];
    expect(await updateActivity(context(trips), "t1", "a", 1, input)).toEqual({ ok: false, error: "activity_conflict" });
    expect(await updateActivity(context(trips), "t1", "a", Number.NaN, input)).toEqual({ ok: false, error: "activity_conflict" });
    expect(await updateActivity(context(trips), "t1", "outra", 2, input)).toEqual({ ok: false, error: "activity_not_found" });
    expect(await updateActivity(context(trips), "t1", "a", 2, { ...input, endTime: "08:00" })).toEqual({
      ok: false,
      error: "end_time_not_after_start",
    });
    expect(await updateActivity(context(trips), "t1", "a", 2, input)).toEqual({ ok: true, value: { id: "a" } });
    expect(await updateActivity(context(new FakeTrips(tripAs("viewer"))), "t1", "a", 2, input)).toEqual({ ok: false, error: "forbidden" });
  });

  it("remover respeita o papel e avisa quando a atividade já não existe", async () => {
    const trips = new FakeTrips(tripAs("editor"));
    trips.activities = [activity("a", 0)];
    expect(await removeActivity(context(trips), "t1", "a")).toEqual({ ok: true, value: true });
    expect(await removeActivity(context(trips), "t1", "sumiu")).toEqual({ ok: false, error: "activity_not_found" });
    expect(await removeActivity(context(new FakeTrips(tripAs("viewer"))), "t1", "a")).toEqual({ ok: false, error: "forbidden" });
  });
});

describe("finanças", () => {
  const people = [
    { id: "p-ana", name: "Ana", isMinor: false, userId: null },
    { id: "p-bia", name: "Bia", isMinor: false, userId: null },
  ];
  const withPeople = (role: TripRole, overrides: Partial<TripDetail> = {}) => new FakeTrips(tripAs(role, { participants: people, ...overrides }));
  const dinner = {
    description: "Jantar em Cracóvia",
    category: "food",
    spentOn: "2027-04-13",
    amount: "45,50",
    currency: "PLN",
    rate: "1,5234",
    paidBy: "p-ana",
    splitAmong: ["p-bia", "p-ana"],
  };
  const saved = (id: string, kind: "expense" | "settlement", version = 2): Expense =>
    ({ id, kind, version, createdAt: "2027-04-13T20:00:00Z" }) as Expense;

  it("só quem edita lança, em viagem não arquivada e com gente em quem viaja", async () => {
    expect(await addExpense(context(withPeople("viewer")), "t1", dinner)).toEqual({ ok: false, error: "forbidden" });
    expect(await addExpense(context(withPeople("editor", { status: "archived" })), "t1", dinner)).toEqual({ ok: false, error: "archived" });
    expect(await addExpense(context(new FakeTrips(tripAs("editor"))), "t1", dinner)).toEqual({ ok: false, error: "no_participants" });
    expect(await addExpense(context(withPeople("editor")), "outra", dinner)).toEqual({ ok: false, error: "not_found" });
  });

  it("converte com a cotação informada e divide só entre gente da viagem", async () => {
    const trips = withPeople("editor");
    expect(await addExpense(context(trips), "t1", { ...dinner, splitAmong: ["p-ana", "p-estranha"] })).toEqual({
      ok: false,
      error: "invalid_split",
    });
    expect(await addExpense(context(trips), "t1", dinner)).toEqual({ ok: true, value: { id: "g-novo" } });
    const draft = trips.savedExpenses[0]?.draft;
    expect(draft?.amount.toJSON()).toEqual({ amountMinor: "4550", currency: "PLN" });
    expect(draft?.fxRate).toBe("1.5234");
    expect(draft?.baseAmount.toJSON()).toEqual({ amountMinor: "6931", currency: "BRL" });
    expect(draft?.splitAmong).toEqual(["p-ana", "p-bia"]);
  });

  it("editar: versão velha dá conflito, gasto de fora não existe e acerto não vira gasto", async () => {
    const trips = withPeople("editor");
    trips.expenses = [saved("g1", "expense"), saved("a1", "settlement")];
    expect(await updateExpense(context(trips), "t1", "g1", 1, dinner)).toEqual({ ok: false, error: "expense_conflict" });
    expect(await updateExpense(context(trips), "t1", "g1", Number.NaN, dinner)).toEqual({ ok: false, error: "expense_conflict" });
    expect(await updateExpense(context(trips), "t1", "sumiu", 2, dinner)).toEqual({ ok: false, error: "expense_not_found" });
    expect(await updateExpense(context(trips), "t1", "a1", 2, dinner)).toEqual({ ok: false, error: "expense_conflict" });
    expect(await updateExpense(context(trips), "t1", "g1", 2, { ...dinner, amount: "abc" })).toEqual({ ok: false, error: "invalid_amount" });
    expect(await updateExpense(context(trips), "t1", "g1", 2, dinner)).toEqual({ ok: true, value: { id: "g1" } });
  });

  it("acerto: de uma pessoa para outra, na moeda da viagem", async () => {
    const trips = withPeople("editor");
    const payment = { from: "p-bia", to: "p-ana", amount: "50", spentOn: "2027-04-20" };
    expect(await addSettlement(context(trips), "t1", { ...payment, to: "p-bia" })).toEqual({ ok: false, error: "same_person" });
    expect(await addSettlement(context(trips), "t1", payment)).toEqual({ ok: true, value: { id: "g-novo" } });
    expect(trips.savedExpenses[0]?.draft).toMatchObject({ kind: "settlement", paidBy: "p-bia", splitAmong: ["p-ana"], fxRate: "1" });
    trips.expenses = [saved("a1", "settlement")];
    expect(await updateSettlement(context(trips), "t1", "a1", 2, { ...payment, amount: "40" })).toEqual({ ok: true, value: { id: "a1" } });
  });

  it("remover respeita o papel e avisa quando o gasto já não existe", async () => {
    const trips = withPeople("editor");
    trips.expenses = [saved("g1", "expense")];
    expect(await removeExpense(context(trips), "t1", "g1")).toEqual({ ok: true, value: true });
    expect(await removeExpense(context(trips), "t1", "sumiu")).toEqual({ ok: false, error: "expense_not_found" });
    expect(await removeExpense(context(withPeople("viewer")), "t1", "g1")).toEqual({ ok: false, error: "forbidden" });
  });

  it("orçamento: valor na moeda da viagem; quem abriu a tela sem orçamento não sobrescreve um novo", async () => {
    const trips = withPeople("editor");
    expect(await setBudget(context(trips), "t1", { amount: "0" }, null)).toEqual({ ok: false, error: "amount_not_positive" });
    expect(await setBudget(context(trips), "t1", { amount: "8.000" }, null)).toEqual({ ok: true, value: true });
    expect(trips.savedBudgets).toEqual([{ amount: "8000.00", expectedVersion: null }]);

    trips.budget = { amount: Money.of(800000n, "BRL"), version: 1 };
    expect(await setBudget(context(trips), "t1", { amount: "9.000" }, null)).toEqual({ ok: false, error: "budget_conflict" });
    expect(await setBudget(context(trips), "t1", { amount: "9.000" }, 2)).toEqual({ ok: false, error: "budget_conflict" });
    expect(await setBudget(context(trips), "t1", { amount: "9.000,50" }, 1)).toEqual({ ok: true, value: true });
    expect(await setBudget(context(withPeople("viewer")), "t1", { amount: "1" }, 1)).toEqual({ ok: false, error: "forbidden" });

    expect(await removeBudget(context(trips), "t1")).toEqual({ ok: true, value: true });
    trips.budget = null;
    expect(await removeBudget(context(trips), "t1")).toEqual({ ok: false, error: "budget_not_found" });
  });
});
