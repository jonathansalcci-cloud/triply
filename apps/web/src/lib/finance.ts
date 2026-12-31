import { EXPENSE_CATEGORIES, SUPPORTED_CURRENCIES, type ExpenseCategory, type FxRate, type TripDetail } from "@triply/core";
import { currencyName } from "./format";

export const categoryLabel: Record<ExpenseCategory, string> = {
  lodging: "Hospedagem",
  transport: "Transporte",
  food: "Comida",
  activities: "Passeios",
  shopping: "Compras",
  other: "Outros",
};

export const categoryOptions = EXPENSE_CATEGORIES.map((value) => ({ value, label: categoryLabel[value] }));

/** "1 PLN = 1,5234 BRL". */
export const rateLabel = (from: string, rate: FxRate | string, to: string) => `1 ${from} = ${rate.replace(".", ",")} ${to}`;

/** "1,5234": cotação para um campo de formulário. */
export const rateInputValue = (rate: FxRate | string) => rate.replace(".", ",");

const FIRST = ["BRL", "USD", "EUR"];

/** Moedas para escolher: real, dólar e euro primeiro; o resto em ordem alfabética do nome. */
export const currencyOptions = [...SUPPORTED_CURRENCIES]
  .map((code) => ({ code, name: currencyName(code) }))
  .sort((a, b) => {
    const rank = (code: string) => (FIRST.includes(code) ? FIRST.indexOf(code) : FIRST.length);
    return rank(a.code) - rank(b.code) || a.name.localeCompare(b.name, "pt-BR");
  });

export type PersonOption = { value: string; label: string };

/** Pessoas de "quem viaja", na ordem da lista. */
export const peopleOptions = (trip: Pick<TripDetail, "participants">): PersonOption[] =>
  trip.participants.map((person) => ({ value: person.id, label: person.name }));

/** Nome de quem viaja; quem saiu da lista (não deveria acontecer) aparece como "Pessoa removida". */
export const personName = (trip: Pick<TripDetail, "participants">, id: string) =>
  trip.participants.find((person) => person.id === id)?.name ?? "Pessoa removida";

/** "Ana", "Ana e Bia", "Ana, Bia e Caio". */
export function namesList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;
}
