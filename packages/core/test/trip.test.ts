import { describe, expect, it } from "vitest";
import {
  can,
  duplicateTitle,
  hasRole,
  isInviteTokenFormat,
  parseLocalDate,
  pickNextTrip,
  tripPhase,
  validateInviteInput,
  validateStopInput,
  validateTripInput,
  type LocalDate,
} from "../src";

const d = (value: string) => parseLocalDate(value) as LocalDate;

describe("validateTripInput", () => {
  it("normaliza título e moeda", () => {
    const result = validateTripInput({ title: "  Polônia   2027 ", startDate: "2027-04-12", endDate: "2027-04-26", baseCurrency: "brl" });
    expect(result).toEqual({
      ok: true,
      value: { title: "Polônia 2027", startDate: "2027-04-12", endDate: "2027-04-26", baseCurrency: "BRL" },
    });
  });

  it("aceita viagem sem datas", () => {
    const result = validateTripInput({ title: "Ideia", startDate: "", endDate: null, baseCurrency: "BRL" });
    expect(result.ok && result.value.startDate).toBeNull();
  });

  it.each([
    [{ title: "   ", baseCurrency: "BRL" }, "title_required"],
    [{ title: "x".repeat(121), baseCurrency: "BRL" }, "title_too_long"],
    [{ title: "A", startDate: "2027-04-12", baseCurrency: "BRL" }, "dates_incomplete"],
    [{ title: "A", startDate: "2027-02-30", endDate: "2027-03-02", baseCurrency: "BRL" }, "invalid_date"],
    [{ title: "A", startDate: "2027-04-26", endDate: "2027-04-12", baseCurrency: "BRL" }, "end_before_start"],
    [{ title: "A", startDate: "2027-01-01", endDate: "2028-01-02", baseCurrency: "BRL" }, "trip_too_long"],
    [{ title: "A", baseCurrency: "XYZ" }, "invalid_currency"],
  ] as const)("recusa %j com %s", (input, error) => {
    expect(validateTripInput(input)).toEqual({ ok: false, error });
  });
});

describe("tripPhase", () => {
  const start = d("2027-04-12");
  const end = d("2027-04-26");

  it("conta os dias que faltam", () => {
    expect(tripPhase(start, end, d("2027-03-01"))).toEqual({ kind: "upcoming", daysUntil: 42, length: 15 });
  });

  it("diz em que dia da viagem estamos", () => {
    expect(tripPhase(start, end, d("2027-04-20"))).toEqual({ kind: "ongoing", day: 9, length: 15 });
    expect(tripPhase(start, end, start)).toEqual({ kind: "ongoing", day: 1, length: 15 });
    expect(tripPhase(start, end, end)).toEqual({ kind: "ongoing", day: 15, length: 15 });
  });

  it("marca viagem terminada e sem datas", () => {
    expect(tripPhase(start, end, d("2027-04-27"))).toEqual({ kind: "finished", length: 15 });
    expect(tripPhase(null, null, d("2027-04-27"))).toEqual({ kind: "undated" });
  });
});

describe("papéis", () => {
  it("segue a mesma regra da RLS", () => {
    expect(can("viewer", "read")).toBe(true);
    expect(can("viewer", "duplicate")).toBe(true);
    expect(can("viewer", "edit")).toBe(false);
    expect(can("editor", "edit")).toBe(true);
    expect(can("editor", "invite")).toBe(false);
    expect(can("editor", "archive")).toBe(false);
    expect(can("owner", "invite")).toBe(true);
    expect(can("owner", "delete")).toBe(true);
    expect(can(null, "read")).toBe(false);
    expect(hasRole("owner", "viewer")).toBe(true);
  });
});

describe("destinos", () => {
  const trip = { startDate: d("2027-04-12"), endDate: d("2027-04-26") };

  it("aceita destino dentro da viagem", () => {
    const result = validateStopInput({ name: " Cracóvia ", countryCode: "pl", arriveOn: "2027-04-17", leaveOn: "2027-04-21" }, trip);
    expect(result).toEqual({ ok: true, value: { name: "Cracóvia", countryCode: "PL", arriveOn: "2027-04-17", leaveOn: "2027-04-21" } });
  });

  it("recusa datas fora da viagem, invertidas ou país inválido", () => {
    expect(validateStopInput({ name: "Varsóvia", arriveOn: "2027-04-10" }, trip)).toEqual({ ok: false, error: "outside_trip" });
    expect(validateStopInput({ name: "Varsóvia", arriveOn: "2027-04-20", leaveOn: "2027-04-18" }, trip)).toEqual({
      ok: false,
      error: "leave_before_arrive",
    });
    expect(validateStopInput({ name: "Varsóvia", countryCode: "POL" }, trip)).toEqual({ ok: false, error: "invalid_country" });
    expect(validateStopInput({ name: "" }, trip)).toEqual({ ok: false, error: "name_required" });
  });
});

describe("convites", () => {
  it("nunca convida como dono e limita a validade", () => {
    expect(validateInviteInput({ role: "editor", expiresInDays: 7 })).toEqual({ ok: true, value: { role: "editor", expiresInDays: 7 } });
    expect(validateInviteInput({ role: "owner", expiresInDays: 7 })).toEqual({ ok: false, error: "invalid_role" });
    expect(validateInviteInput({ role: "viewer", expiresInDays: 0 })).toEqual({ ok: false, error: "invalid_expiry" });
    expect(validateInviteInput({ role: "viewer", expiresInDays: 31 })).toEqual({ ok: false, error: "invalid_expiry" });
  });

  it("valida o formato do token", () => {
    expect(isInviteTokenFormat("abcDEF123_-abcDEF123_-xy")).toBe(true);
    expect(isInviteTokenFormat("curto")).toBe(false);
    expect(isInviteTokenFormat("tem espaço e é longo o bastante")).toBe(false);
  });
});

describe("pickNextTrip", () => {
  const trip = (id: string, status: "draft" | "planned" | "archived", start: string | null, end: string | null) => ({
    id,
    status,
    startDate: start === null ? null : d(start),
    endDate: end === null ? null : d(end),
  });
  const today = d("2027-04-20");

  it("prefere a viagem em andamento, depois a mais próxima, depois a sem datas", () => {
    const trips = [
      trip("ideia", "draft", null, null),
      trip("chile", "planned", "2027-07-01", "2027-07-08"),
      trip("polonia", "planned", "2027-04-12", "2027-04-26"),
      trip("japao", "planned", "2027-05-01", "2027-05-15"),
    ];
    expect(pickNextTrip(trips, today)?.id).toBe("polonia");
    expect(pickNextTrip(trips.filter((t) => t.id !== "polonia"), today)?.id).toBe("japao");
    expect(pickNextTrip([trips[0]!], today)?.id).toBe("ideia");
  });

  it("ignora arquivadas e concluídas", () => {
    const trips = [trip("velha", "planned", "2026-01-01", "2026-01-10"), trip("guardada", "archived", "2027-05-01", "2027-05-02")];
    expect(pickNextTrip(trips, today)).toBeNull();
  });
});

describe("duplicateTitle", () => {
  it("prefixa e respeita o limite", () => {
    expect(duplicateTitle("Polônia")).toBe("Cópia de Polônia");
    expect(duplicateTitle("x".repeat(120))).toHaveLength(120);
  });
});
