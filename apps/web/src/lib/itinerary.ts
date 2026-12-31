import { tripDays, type LocalDate } from "@triply/core";
import { tripDayLabel } from "./format";

/** Opções do campo "Dia": todos os dias da viagem, com número e dia da semana. */
export function dayOptions(startDate: LocalDate, endDate: LocalDate): { value: string; label: string }[] {
  return tripDays(startDate, endDate).map((date, index) => ({ value: date, label: tripDayLabel(index + 1, date) }));
}
