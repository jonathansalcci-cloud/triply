import { describe, expect, it } from "vitest";
import { addDays, compareLocalDates, diffDays, formatLocalDate, isValidTimeZone, localDateIn, parseLocalDate, type LocalDate } from "../src";

const d = (value: string) => {
  const parsed = parseLocalDate(value);
  if (parsed === null) throw new Error(`data inválida no teste: ${value}`);
  return parsed;
};

describe("datas locais", () => {
  it("valida o calendário", () => {
    expect(parseLocalDate("2026-02-29")).toBeNull();
    expect(parseLocalDate("2028-02-29")).toBe("2028-02-29");
    expect(parseLocalDate("2026-13-01")).toBeNull();
    expect(parseLocalDate("26-01-01")).toBeNull();
  });

  it("conta dias sem sofrer com horário de verão", () => {
    expect(diffDays(d("2026-03-28"), d("2026-03-30"))).toBe(2);
    expect(diffDays(d("2026-10-24"), d("2026-10-26"))).toBe(2);
    expect(diffDays(d("2027-04-26"), d("2027-04-12"))).toBe(-14);
  });

  it("soma dias e compara", () => {
    expect(addDays(d("2026-12-31"), 1)).toBe("2027-01-01");
    expect(addDays(d("2028-03-01"), -1)).toBe("2028-02-29");
    expect(compareLocalDates(d("2027-04-12"), d("2027-04-26"))).toBe(-1);
    expect(compareLocalDates(d("2027-04-12"), d("2027-04-12") as LocalDate)).toBe(0);
  });
});

describe("fusos", () => {
  it("usa a data local do destino", () => {
    const instant = new Date("2027-04-19T22:30:00Z");
    expect(localDateIn("Europe/Warsaw", instant)).toBe("2027-04-20");
    expect(localDateIn("America/Sao_Paulo", instant)).toBe("2027-04-19");
  });

  it("atravessa a virada do horário de verão na Polônia", () => {
    expect(localDateIn("Europe/Warsaw", new Date("2026-03-28T23:30:00Z"))).toBe("2026-03-29");
    expect(localDateIn("Europe/Warsaw", new Date("2026-10-24T22:30:00Z"))).toBe("2026-10-25");
    expect(localDateIn("Europe/Warsaw", new Date("2026-10-25T22:30:00Z"))).toBe("2026-10-25");
  });

  it("reconhece fusos IANA", () => {
    expect(isValidTimeZone("Europe/Warsaw")).toBe(true);
    expect(isValidTimeZone("Marte/Olimpo")).toBe(false);
  });

  it("formata em pt-BR", () => {
    expect(formatLocalDate(d("2027-04-12"))).toContain("abr");
  });
});
