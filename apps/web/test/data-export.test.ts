import type { User } from "@supabase/supabase-js";
import { Money } from "@triply/core";
import type { Profile } from "@triply/db";
import { describe, expect, it } from "vitest";
import { buildDataExport, type ExportTrip } from "../src/lib/data-export";

const ANA = "00000000-0000-4000-8000-00000000000a";
const BIA = "00000000-0000-4000-8000-00000000000b";

const user = {
  id: ANA,
  aud: "authenticated",
  email: "ana@exemplo.invalid",
  created_at: "2026-12-01T10:00:00Z",
  last_sign_in_at: "2026-12-28T09:00:00Z",
  app_metadata: { providers: ["google"] },
  user_metadata: { full_name: "Ana Souza", avatar_url: "https://exemplo.invalid/ana.png" },
  identities: [
    {
      id: "id-google",
      identity_id: "identity-1",
      user_id: ANA,
      provider: "google",
      created_at: "2026-12-01T10:00:00Z",
      identity_data: { email: "ana@exemplo.invalid", name: "Ana Souza", sub: "1234567890" },
    },
  ],
} as unknown as User;

const profile: Profile = {
  id: ANA,
  displayName: "Ana",
  homeCurrency: "BRL",
  timezone: "Europe/Warsaw",
  onboardedAt: "2026-12-01T10:05:00Z",
};

/** Viagem da Bia em que a Ana edita: o arquivo da Ana não pode levar o id da conta da Bia. */
const trip = {
  id: "trip-1",
  title: "Polônia",
  status: "planned",
  startDate: "2027-04-12",
  endDate: "2027-04-26",
  baseCurrency: "PLN",
  version: 3,
  ownerId: BIA,
  myRole: "editor",
  participants: [
    { id: "p1", name: "Ana Souza", isMinor: false, userId: ANA },
    { id: "p2", name: "Leo", isMinor: true, userId: null },
  ],
  stops: [{ id: "s1", position: 0, name: "Cracóvia", countryCode: "PL", arriveOn: "2027-04-12", leaveOn: "2027-04-16" }],
  members: [
    { userId: BIA, displayName: "Bia", role: "owner", status: "active" },
    { userId: ANA, displayName: "Ana", role: "editor", status: "active" },
  ],
  invites: [],
  activities: [
    {
      id: "a1",
      localDate: "2027-04-13",
      startTime: "09:00",
      endTime: "11:30",
      title: "Wawel",
      notes: "Ingressos no app",
      position: 0,
      version: 2,
      createdAt: "2026-12-29T10:00:00Z",
    },
  ],
  expenses: [
    {
      id: "g1",
      kind: "expense",
      description: "Jantar",
      category: "food",
      spentOn: "2027-04-13",
      amount: Money.of(4550n, "EUR"),
      fxRate: "4.2",
      baseAmount: Money.of(19110n, "PLN"),
      paidBy: "p1",
      splitAmong: ["p1", "p2"],
      version: 1,
      createdAt: "2027-04-13T20:00:00Z",
    },
    {
      id: "g2",
      kind: "settlement",
      description: "Pagamento",
      category: "other",
      spentOn: "2027-04-20",
      amount: Money.of(5000n, "PLN"),
      fxRate: "1",
      baseAmount: Money.of(5000n, "PLN"),
      paidBy: "p2",
      splitAmong: ["p1"],
      version: 1,
      createdAt: "2027-04-20T10:00:00Z",
    },
  ],
  budget: { amount: Money.of(800000n, "PLN"), version: 2 },
} as unknown as ExportTrip;

describe("Baixar meus dados", () => {
  const now = new Date("2026-12-28T12:00:00Z");
  const file = buildDataExport({ user, profile, trips: [trip], now });
  const json = JSON.stringify(file);

  it("leva conta, dados do login, perfil e viagens", () => {
    expect(file.account).toMatchObject({ id: ANA, email: "ana@exemplo.invalid", signInMethods: ["google"] });
    expect(file.account.identities).toEqual([
      { provider: "google", createdAt: "2026-12-01T10:00:00Z", data: { email: "ana@exemplo.invalid", name: "Ana Souza", sub: "1234567890" } },
    ]);
    expect(file.profile).toEqual({ displayName: "Ana", homeCurrency: "BRL", timezone: "Europe/Warsaw", onboardedAt: "2026-12-01T10:05:00Z" });
    expect(file.trips[0]).toMatchObject({ title: "Polônia", yourRole: "editor" });
    expect(file.trips[0]?.stops).toEqual([{ name: "Cracóvia", countryCode: "PL", arriveOn: "2027-04-12", leaveOn: "2027-04-16" }]);
    expect(file.trips[0]?.itinerary).toEqual([
      { day: "2027-04-13", startTime: "09:00", endTime: "11:30", title: "Wawel", notes: "Ingressos no app" },
    ]);
    expect(file.trips[0]?.expenses).toEqual([
      {
        type: "gasto",
        date: "2027-04-13",
        description: "Jantar",
        category: "food",
        amount: "45.50",
        currency: "EUR",
        rateToTripCurrency: "4.2",
        amountInTripCurrency: "191.10",
        paidBy: "Ana Souza",
        splitAmong: ["Ana Souza", "Leo"],
      },
      {
        type: "pagamento entre pessoas",
        date: "2027-04-20",
        description: "Pagamento",
        category: "other",
        amount: "50.00",
        currency: "PLN",
        rateToTripCurrency: "1",
        amountInTripCurrency: "50.00",
        paidBy: "Leo",
        splitAmong: ["Ana Souza"],
      },
    ]);
    expect(file.trips[0]?.budget).toEqual({ amount: "8000.00", currency: "PLN" });
    expect(file.generatedAt).toBe("2026-12-28T12:00:00.000Z");
  });

  it("marca o que é da pessoa e não leva o id da conta de mais ninguém", () => {
    expect(file.trips[0]?.participants).toEqual([
      { name: "Ana Souza", isMinor: false, isYou: true },
      { name: "Leo", isMinor: true, isYou: false },
    ]);
    expect(file.trips[0]?.members).toEqual([
      { displayName: "Bia", role: "owner", status: "active", isYou: false },
      { displayName: "Ana", role: "editor", status: "active", isYou: true },
    ]);
    expect(json).not.toContain(BIA);
    // Ids de "quem viaja" também não saem: gastos levam nomes.
    expect(json).not.toContain('"p1"');
  });

  it("sem perfil, o arquivo sai mesmo assim", () => {
    expect(buildDataExport({ user, profile: null, trips: [], now }).profile).toBeNull();
  });
});
