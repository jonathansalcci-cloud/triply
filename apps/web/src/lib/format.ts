import { formatLocalDate, type LocalDate, type TripPhase, type TripRole, type TripStatus } from "@triply/core";

/** Fuso padrão até a pessoa escolher o dela no Perfil. */
export const DEFAULT_TIMEZONE = "America/Sao_Paulo";

const month = (date: LocalDate) => formatLocalDate(date, "pt-BR", { month: "short" }).replace(".", "");
const day = (date: LocalDate) => Number(date.slice(8));
const year = (date: LocalDate) => date.slice(0, 4);

/** "12 a 26 abr", "28 mar a 3 abr", "28 dez 2026 a 3 jan 2027". */
export function formatTripDates(start: LocalDate | null, end: LocalDate | null): string {
  if (start === null || end === null) return "Datas a definir";
  if (year(start) !== year(end)) return `${day(start)} ${month(start)} ${year(start)} a ${day(end)} ${month(end)} ${year(end)}`;
  if (start.slice(5, 7) === end.slice(5, 7)) return `${day(start)} a ${day(end)} ${month(end)}`;
  return `${day(start)} ${month(start)} a ${day(end)} ${month(end)}`;
}

export function formatDate(date: LocalDate): string {
  return `${day(date)} ${month(date)}`;
}

/** "sábado, 12 abr": o dia da semana ajuda a planejar (museu fechado na segunda, feira no domingo). */
export function formatWeekdayDate(date: LocalDate): string {
  return `${formatLocalDate(date, "pt-BR", { weekday: "long" })}, ${formatDate(date)}`;
}

/** "Dia 1 · sábado, 12 abr". */
export const tripDayLabel = (dayNumber: number, date: LocalDate) => `Dia ${dayNumber} · ${formatWeekdayDate(date)}`;

export function phaseLabel(phase: TripPhase): string {
  switch (phase.kind) {
    case "undated":
      return "Datas a definir";
    case "upcoming":
      return phase.daysUntil === 1 ? "Falta 1 dia" : `Faltam ${phase.daysUntil} dias`;
    case "ongoing":
      return `Dia ${phase.day} de ${phase.length}`;
    case "finished":
      return "Viagem concluída";
  }
}

export const daysLabel = (days: number) => (days === 1 ? "1 dia" : `${days} dias`);

export const roleLabel: Record<TripRole, string> = { owner: "Organiza", editor: "Edita", viewer: "Só vê" };

export const statusLabel: Record<TripStatus, string> = {
  draft: "Rascunho",
  planned: "Planejada",
  ongoing: "Em andamento",
  completed: "Concluída",
  archived: "Arquivada",
};

const currencyNames = new Intl.DisplayNames("pt-BR", { type: "currency" });
export const currencyName = (code: string) => currencyNames.of(code) ?? code;

const regionNames = new Intl.DisplayNames("pt-BR", { type: "region" });
export const countryName = (code: string) => regionNames.of(code) ?? code;
