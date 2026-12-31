import { describe, expect, it } from "vitest";
import { Money, MoneyError } from "../src";

const plain = (text: string) => text.replace(/\u00a0|\u202f/g, " ");

function expectMoneyError(fn: () => unknown, code: MoneyError["code"]) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(MoneyError);
    expect((error as MoneyError).code).toBe(code);
    return;
  }
  throw new Error(`esperava MoneyError ${code}`);
}

describe("Money.parse", () => {
  it("lê o formato brasileiro sem float", () => {
    expect(Money.parse("1.234,56", "BRL").minor).toBe(123456n);
    expect(Money.parse("1234,5", "BRL").minor).toBe(123450n);
    expect(Money.parse("-10,00", "BRL").minor).toBe(-1000n);
    expect(Money.parse(" 0,01 ", "BRL").minor).toBe(1n);
  });

  it("lê ponto decimal quando pedido", () => {
    expect(Money.parse("1,234.56", "USD", ".").minor).toBe(123456n);
  });

  it("respeita o expoente de cada moeda", () => {
    expect(Money.parse("1.500", "JPY").minor).toBe(1500n);
    expect(Money.parse("1,250", "KWD").minor).toBe(1250n);
    expectMoneyError(() => Money.parse("1,234", "BRL"), "too_many_decimals");
    expectMoneyError(() => Money.parse("10,5", "CLP"), "too_many_decimals");
  });

  it("rejeita texto inválido e moeda desconhecida", () => {
    expectMoneyError(() => Money.parse("abc", "BRL"), "invalid_amount");
    expectMoneyError(() => Money.parse("1,2,3", "BRL"), "invalid_amount");
    expectMoneyError(() => Money.parse("10", "XYZ"), "invalid_currency");
  });
});

describe("Money.of", () => {
  it("aceita só inteiros seguros", () => {
    expect(Money.of(150, "BRL").minor).toBe(150n);
    expect(Money.of("-42", "BRL").minor).toBe(-42n);
    expectMoneyError(() => Money.of(0.1, "BRL"), "invalid_amount");
    expectMoneyError(() => Money.of(2n ** 60n, "BRL"), "invalid_amount");
  });
});

describe("operações", () => {
  it("soma e subtrai na mesma moeda", () => {
    const a = Money.parse("10,00", "BRL");
    const b = Money.parse("0,30", "BRL");
    expect(a.add(b).minor).toBe(1030n);
    expect(a.subtract(b).minor).toBe(970n);
    expect(b.subtract(a).isNegative()).toBe(true);
  });

  it("recusa moedas diferentes", () => {
    expectMoneyError(() => Money.of(1, "BRL").add(Money.of(1, "PLN")), "currency_mismatch");
  });
});

describe("allocate (maior resto)", () => {
  it("divide sem perder centavo", () => {
    const parts = Money.parse("10,00", "BRL").splitEvenly(3).map((m) => m.minor);
    expect(parts).toEqual([334n, 333n, 333n]);
  });

  it("dá o centavo extra a quem tem o maior resto", () => {
    expect(Money.of(1, "BRL").allocate([1, 1, 1]).map((m) => m.minor)).toEqual([1n, 0n, 0n]);
    expect(Money.of(100, "BRL").allocate([1, 2]).map((m) => m.minor)).toEqual([33n, 67n]);
  });

  it("peso zero não recebe nada e valor negativo mantém o sinal", () => {
    expect(Money.of(1001, "BRL").allocate([1, 0, 1]).map((m) => m.minor)).toEqual([501n, 0n, 500n]);
    expect(Money.of(-1000, "BRL").splitEvenly(3).map((m) => m.minor)).toEqual([-334n, -333n, -333n]);
  });

  it("a soma das partes é sempre o total", () => {
    let seed = 42;
    const random = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed;
    };
    for (let round = 0; round < 300; round += 1) {
      const total = Money.of((random() % 2_000_001) - 1_000_000, "BRL");
      const weights = Array.from({ length: (random() % 6) + 1 }, () => random() % 10);
      if (!weights.some((w) => w > 0)) weights[0] = 1;
      const sum = total.allocate(weights).reduce((acc, part) => acc + part.minor, 0n);
      expect(sum).toBe(total.minor);
    }
  });

  it("recusa pesos inválidos", () => {
    expectMoneyError(() => Money.of(10, "BRL").allocate([]), "invalid_weights");
    expectMoneyError(() => Money.of(10, "BRL").allocate([0, 0]), "invalid_weights");
    expectMoneyError(() => Money.of(10, "BRL").allocate([1.5]), "invalid_weights");
  });
});

describe("convert", () => {
  it("converte zł 145,00 a 1,48 para R$ 214,60", () => {
    expect(Money.parse("145,00", "PLN").convert("1.48", "BRL").minor).toBe(21460n);
  });

  it("ajusta expoentes diferentes e arredonda meio para longe do zero", () => {
    expect(Money.of(1000, "JPY").convert("0.0365", "BRL").minor).toBe(3650n);
    expect(Money.of(1250, "KWD").convert("18.5", "BRL").minor).toBe(2313n);
    expect(Money.of(-1250, "KWD").convert("18.5", "BRL").minor).toBe(-2313n);
  });

  it("recusa taxa inválida", () => {
    expectMoneyError(() => Money.of(1, "BRL").convert("0", "USD"), "invalid_rate");
    expectMoneyError(() => Money.of(1, "BRL").convert("1,48", "USD"), "invalid_rate");
    expectMoneyError(() => Money.of(1, "BRL").convert("1.12345678901", "USD"), "invalid_rate");
  });
});

describe("formatação", () => {
  it("formata em pt-BR e gera JSON sem float", () => {
    const value = Money.parse("1.234,56", "BRL");
    expect(plain(value.format())).toBe("R$ 1.234,56");
    expect(value.toDecimalString()).toBe("1234.56");
    expect(Money.of(-5, "BRL").toDecimalString()).toBe("-0.05");
    expect(Money.of(1500, "JPY").toDecimalString()).toBe("1500");
    expect(JSON.stringify(value)).toBe('{"amountMinor":"123456","currency":"BRL"}');
  });
});
