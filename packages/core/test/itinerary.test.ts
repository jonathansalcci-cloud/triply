import { describe, expect, it } from "vitest";
import {
  groupByDay,
  nextActivityPosition,
  parseLocalDate,
  parseLocalTime,
  tripDays,
  validateActivityInput,
  type LocalDate,
  type LocalTime,
} from "../src";

const day = (value: string) => parseLocalDate(value) as LocalDate;
const time = (value: string) => parseLocalTime(value) as LocalTime;
const trip = { startDate: day("2027-04-12"), endDate: day("2027-04-14") };

describe("horário do roteiro", () => {
  it("aceita HH:MM do formulário e HH:MM:SS do banco, e devolve HH:MM", () => {
    expect(parseLocalTime("09:30")).toBe("09:30");
    expect(parseLocalTime("09:30:00")).toBe("09:30");
    expect(parseLocalTime(" 23:59 ")).toBe("23:59");
    expect(parseLocalTime("00:00")).toBe("00:00");
  });

  it("recusa o que não é horário de relógio", () => {
    for (const value of ["9:30", "24:00", "12:60", "12h30", "", "12:30 PM"]) expect(parseLocalTime(value)).toBeNull();
  });
});

describe("validar atividade", () => {
  const valid = { localDate: "2027-04-13", title: "  Castelo   de Wawel ", startTime: "09:00", endTime: "11:30" };

  it("limpa espaços e devolve o rascunho", () => {
    expect(validateActivityInput(valid, trip)).toEqual({
      ok: true,
      value: { localDate: "2027-04-13", title: "Castelo de Wawel", startTime: "09:00", endTime: "11:30", notes: null },
    });
  });

  it("sem datas na viagem, não há dia para escolher", () => {
    expect(validateActivityInput(valid, { startDate: null, endDate: null })).toEqual({ ok: false, error: "trip_without_dates" });
  });

  it("título é obrigatório e tem tamanho máximo", () => {
    expect(validateActivityInput({ ...valid, title: "   " }, trip)).toEqual({ ok: false, error: "activity_title_required" });
    expect(validateActivityInput({ ...valid, title: "a".repeat(121) }, trip)).toEqual({ ok: false, error: "activity_title_too_long" });
    expect(validateActivityInput({ ...valid, title: "a".repeat(120) }, trip).ok).toBe(true);
  });

  it("o dia precisa existir e estar dentro da viagem, contando o primeiro e o último", () => {
    expect(validateActivityInput({ ...valid, localDate: "2027-02-30" }, trip)).toEqual({ ok: false, error: "invalid_day" });
    expect(validateActivityInput({ ...valid, localDate: "2027-04-11" }, trip)).toEqual({ ok: false, error: "day_outside_trip" });
    expect(validateActivityInput({ ...valid, localDate: "2027-04-15" }, trip)).toEqual({ ok: false, error: "day_outside_trip" });
    expect(validateActivityInput({ ...valid, localDate: "2027-04-12" }, trip).ok).toBe(true);
    expect(validateActivityInput({ ...valid, localDate: "2027-04-14" }, trip).ok).toBe(true);
  });

  it("horário é opcional; fim só com início, e depois dele", () => {
    expect(validateActivityInput({ ...valid, startTime: "", endTime: "" }, trip)).toMatchObject({
      ok: true,
      value: { startTime: null, endTime: null },
    });
    expect(validateActivityInput({ ...valid, startTime: "25:00" }, trip)).toEqual({ ok: false, error: "invalid_time" });
    expect(validateActivityInput({ ...valid, startTime: "", endTime: "10:00" }, trip)).toEqual({ ok: false, error: "end_time_without_start" });
    expect(validateActivityInput({ ...valid, endTime: "09:00" }, trip)).toEqual({ ok: false, error: "end_time_not_after_start" });
    expect(validateActivityInput({ ...valid, endTime: "08:00" }, trip)).toEqual({ ok: false, error: "end_time_not_after_start" });
  });

  it("notas guardam as linhas, sem o \\r do formulário, até 1000 caracteres", () => {
    const notes = validateActivityInput({ ...valid, notes: "  Ingressos no app\r\nLevar casaco  " }, trip);
    expect(notes).toMatchObject({ ok: true, value: { notes: "Ingressos no app\nLevar casaco" } });
    expect(validateActivityInput({ ...valid, notes: "   " }, trip)).toMatchObject({ ok: true, value: { notes: null } });
    // 999 letras + uma quebra de linha: o formulário manda 1001, mas são 1000.
    expect(validateActivityInput({ ...valid, notes: `${"a".repeat(500)}\r\n${"a".repeat(499)}` }, trip).ok).toBe(true);
    expect(validateActivityInput({ ...valid, notes: "a".repeat(1001) }, trip)).toEqual({ ok: false, error: "notes_too_long" });
  });
});

describe("dias da viagem", () => {
  it("lista do primeiro ao último, virando mês e ano", () => {
    expect(tripDays(day("2026-12-30"), day("2027-01-02"))).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(tripDays(day("2027-04-12"), day("2027-04-12"))).toEqual(["2027-04-12"]);
  });
});

describe("agrupar por dia", () => {
  const item = (id: string, localDate: string, startTime: string | null, position = 0, createdAt = "2027-01-01T00:00:00Z") => ({
    id,
    localDate: day(localDate),
    startTime: startTime === null ? null : time(startTime),
    position,
    createdAt,
  });

  it("põe cada atividade no seu dia: sem horário primeiro, depois pelo relógio", () => {
    const { days, outside } = groupByDay(
      [
        item("jantar", "2027-04-12", "19:00"),
        item("trem", "2027-04-12", "08:15"),
        item("chip", "2027-04-12", null, 1),
        item("mapa", "2027-04-12", null, 0),
        item("mina", "2027-04-14", "10:00"),
      ],
      trip,
    );
    expect(days.map((d) => [d.dayNumber, d.date, d.items.map((i) => i.id)])).toEqual([
      [1, "2027-04-12", ["mapa", "chip", "trem", "jantar"]],
      [2, "2027-04-13", []],
      [3, "2027-04-14", ["mina"]],
    ]);
    expect(outside).toEqual([]);
  });

  it("empate de horário e posição: vale a ordem de criação", () => {
    const { days } = groupByDay(
      [item("b", "2027-04-13", "10:00", 0, "2027-01-02T00:00:00Z"), item("a", "2027-04-13", "10:00", 0, "2027-01-01T00:00:00Z")],
      trip,
    );
    expect(days[1]?.items.map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("o que ficou fora das datas vem à parte, sem sumir", () => {
    const { days, outside } = groupByDay([item("antes", "2027-04-01", null), item("dentro", "2027-04-13", null)], trip);
    expect(days[1]?.items.map((i) => i.id)).toEqual(["dentro"]);
    expect(outside.map((i) => i.id)).toEqual(["antes"]);
    expect(groupByDay([item("x", "2027-04-13", null)], { startDate: null, endDate: null })).toMatchObject({
      days: [],
      outside: [{ id: "x" }],
    });
  });

  it("nova atividade entra depois das outras, sem passar do teto do banco", () => {
    expect(nextActivityPosition([])).toBe(0);
    expect(nextActivityPosition([{ position: 0 }, { position: 5 }, { position: 2 }])).toBe(6);
    expect(nextActivityPosition([{ position: 10_000 }])).toBe(10_000);
  });
});
