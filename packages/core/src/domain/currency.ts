/**
 * Moedas aceitas e casas decimais (expoente ISO 4217).
 * A tabela `currencies` do banco tem a mesma lista: manter os dois em sincronia.
 */
const MINOR_UNITS = {
  AED: 2, ARS: 2, AUD: 2, BHD: 3, BRL: 2, CAD: 2, CHF: 2, CLP: 0, CNY: 2, COP: 2,
  CZK: 2, DKK: 2, EUR: 2, GBP: 2, HUF: 2, IDR: 2, ILS: 2, INR: 2, ISK: 0, JOD: 3,
  JPY: 0, KRW: 0, KWD: 3, MXN: 2, NOK: 2, NZD: 2, OMR: 3, PEN: 2, PLN: 2, PYG: 0,
  SEK: 2, THB: 2, TND: 3, TRY: 2, USD: 2, UYU: 2, VND: 0, ZAR: 2,
} as const satisfies Record<string, number>;

export type CurrencyCode = keyof typeof MINOR_UNITS;

export const SUPPORTED_CURRENCIES = Object.freeze(Object.keys(MINOR_UNITS) as CurrencyCode[]);

export function isCurrencyCode(value: string): value is CurrencyCode {
  return Object.hasOwn(MINOR_UNITS, value);
}

export function minorUnit(currency: CurrencyCode): number {
  return MINOR_UNITS[currency];
}
