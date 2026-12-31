import { isCurrencyCode, minorUnit, type CurrencyCode } from "./currency";

export type MoneyErrorCode =
  | "invalid_currency"
  | "invalid_amount"
  | "too_many_decimals"
  | "currency_mismatch"
  | "invalid_rate"
  | "invalid_weights";

export class MoneyError extends Error {
  constructor(
    readonly code: MoneyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "MoneyError";
  }
}

/** Limite exato no JavaScript e no JSON da API do Supabase (ver docs/05 §2). */
const MAX_SAFE = 2n ** 53n - 1n;

function assertCurrency(currency: string): CurrencyCode {
  if (!isCurrencyCode(currency)) throw new MoneyError("invalid_currency", `Moeda não suportada: ${currency}`);
  return currency;
}

/** Divisão inteira com arredondamento meio para longe do zero. `den` > 0. */
function divRound(num: bigint, den: bigint): bigint {
  const quotient = num / den;
  const remainder = num % den;
  const absRemainder = remainder < 0n ? -remainder : remainder;
  if (2n * absRemainder >= den) return quotient + (num < 0n ? -1n : 1n);
  return quotient;
}

/**
 * Valor monetário exato, em unidade menor (centavos, groszy). Nunca usa ponto flutuante.
 * Imutável: toda operação devolve um novo valor.
 */
export class Money {
  private constructor(
    readonly minor: bigint,
    readonly currency: CurrencyCode,
  ) {}

  static of(minor: bigint | number | string, currency: string): Money {
    const code = assertCurrency(currency);
    let value: bigint;
    if (typeof minor === "bigint") {
      value = minor;
    } else if (typeof minor === "number") {
      if (!Number.isSafeInteger(minor)) throw new MoneyError("invalid_amount", "A unidade menor precisa ser um inteiro.");
      value = BigInt(minor);
    } else {
      if (!/^-?\d+$/.test(minor)) throw new MoneyError("invalid_amount", `Valor inválido: ${minor}`);
      value = BigInt(minor);
    }
    if (value > MAX_SAFE || value < -MAX_SAFE) throw new MoneyError("invalid_amount", "Valor acima do limite seguro.");
    return new Money(value, code);
  }

  static zero(currency: string): Money {
    return Money.of(0n, currency);
  }

  /**
   * Lê texto decimal sem perder precisão. Padrão pt-BR: "1.234,56".
   * Com `decimalSeparator: "."`, lê "1,234.56". Rejeita casas além do expoente da moeda.
   */
  static parse(text: string, currency: string, decimalSeparator: "," | "." = ","): Money {
    const code = assertCurrency(currency);
    const exponent = minorUnit(code);
    const thousands = decimalSeparator === "," ? "." : ",";
    let value = text.replace(/[\s\u00a0]/g, "");
    const negative = value.startsWith("-");
    if (negative) value = value.slice(1);
    value = value.split(thousands).join("");
    const parts = value.split(decimalSeparator);
    const integerPart = parts[0] ?? "";
    const fractionPart = parts[1] ?? "";
    if (parts.length > 2 || !/^\d+$/.test(integerPart) || (parts.length === 2 && !/^\d+$/.test(fractionPart))) {
      throw new MoneyError("invalid_amount", `Valor inválido: ${text}`);
    }
    if (fractionPart.length > exponent) {
      throw new MoneyError("too_many_decimals", `${code} aceita no máximo ${exponent} casas decimais.`);
    }
    const minor = BigInt(integerPart + fractionPart.padEnd(exponent, "0"));
    return Money.of(negative ? -minor : minor, code);
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.of(this.minor + other.minor, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.of(this.minor - other.minor, this.currency);
  }

  negate(): Money {
    return Money.of(-this.minor, this.currency);
  }

  isZero(): boolean {
    return this.minor === 0n;
  }

  isNegative(): boolean {
    return this.minor < 0n;
  }

  compare(other: Money): -1 | 0 | 1 {
    this.assertSameCurrency(other);
    if (this.minor === other.minor) return 0;
    return this.minor < other.minor ? -1 : 1;
  }

  equals(other: Money): boolean {
    return this.currency === other.currency && this.minor === other.minor;
  }

  /**
   * Divide em partes proporcionais aos pesos pelo método do maior resto.
   * Invariante: a soma das partes é exatamente o total. Peso zero nunca recebe centavo.
   */
  allocate(weights: readonly number[]): Money[] {
    if (weights.length === 0 || weights.some((w) => !Number.isSafeInteger(w) || w < 0) || weights.every((w) => w === 0)) {
      throw new MoneyError("invalid_weights", "Pesos precisam ser inteiros, não negativos e não todos zero.");
    }
    const sign = this.minor < 0n ? -1n : 1n;
    const absolute = this.minor * sign;
    const total = weights.reduce((sum, w) => sum + BigInt(w), 0n);
    const shares = weights.map((w) => (absolute * BigInt(w)) / total);
    const order = weights
      .map((w, index) => ({ index, remainder: (absolute * BigInt(w)) % total }))
      .sort((a, b) => (a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1));
    let leftover = absolute - shares.reduce((sum, s) => sum + s, 0n);
    for (const { index } of order) {
      if (leftover === 0n) break;
      shares[index] = (shares[index] ?? 0n) + 1n;
      leftover -= 1n;
    }
    return shares.map((share) => Money.of(share * sign, this.currency));
  }

  splitEvenly(parts: number): Money[] {
    if (!Number.isSafeInteger(parts) || parts < 1) throw new MoneyError("invalid_weights", "Número de partes inválido.");
    return this.allocate(Array.from({ length: parts }, () => 1));
  }

  /**
   * Converte com taxa decimal em texto (até 10 casas, como `numeric(20,10)` no banco).
   * Arredonda meio para longe do zero na moeda de destino.
   */
  convert(rate: string, to: string): Money {
    const target = assertCurrency(to);
    const match = /^(\d+)(?:\.(\d{1,10}))?$/.exec(rate.trim());
    if (!match) throw new MoneyError("invalid_rate", `Taxa inválida: ${rate}`);
    const integerPart = match[1] ?? "0";
    const fractionPart = match[2] ?? "";
    const scaledRate = BigInt(integerPart + fractionPart);
    if (scaledRate === 0n) throw new MoneyError("invalid_rate", "A taxa não pode ser zero.");
    let numerator = this.minor * scaledRate;
    let denominator = 10n ** BigInt(fractionPart.length);
    const shift = minorUnit(target) - minorUnit(this.currency);
    if (shift >= 0) numerator *= 10n ** BigInt(shift);
    else denominator *= 10n ** BigInt(-shift);
    return Money.of(divRound(numerator, denominator), target);
  }

  /** Texto decimal exato, ex.: "-1234.56". */
  toDecimalString(): string {
    const exponent = minorUnit(this.currency);
    const negative = this.minor < 0n;
    const digits = (negative ? -this.minor : this.minor).toString().padStart(exponent + 1, "0");
    const integerPart = exponent === 0 ? digits : digits.slice(0, -exponent);
    const fractionPart = exponent === 0 ? "" : `.${digits.slice(-exponent)}`;
    return `${negative ? "-" : ""}${integerPart}${fractionPart}`;
  }

  /** Formata para exibição. O Intl recebe o decimal como texto, sem passar por float. */
  format(locale = "pt-BR"): string {
    return new Intl.NumberFormat(locale, { style: "currency", currency: this.currency }).format(
      this.toDecimalString() as Intl.StringNumericLiteral,
    );
  }

  toJSON(): { amountMinor: string; currency: CurrencyCode } {
    return { amountMinor: this.minor.toString(), currency: this.currency };
  }

  private assertSameCurrency(other: Money): void {
    if (other.currency !== this.currency) {
      throw new MoneyError("currency_mismatch", `Moedas diferentes: ${this.currency} e ${other.currency}.`);
    }
  }
}
