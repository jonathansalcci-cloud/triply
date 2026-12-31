import { tripPhase, type LocalDate, type TripSummary } from "@triply/core";
import { Badge, cn } from "@triply/ui";
import Link from "next/link";
import { daysLabel, formatTripDates, phaseLabel, roleLabel, statusLabel } from "@/lib/format";

/** Cabeçalho comum às seções da viagem: fase, papel, nome e datas. O h1 é sempre o nome da viagem. */
export function TripHeader({ trip, today }: { trip: TripSummary; today: LocalDate }) {
  const phase = tripPhase(trip.startDate, trip.endDate, today);
  const archived = trip.status === "archived";
  return (
    <header className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={archived ? "warning" : "info"}>{archived ? statusLabel.archived : phaseLabel(phase)}</Badge>
        <Badge>{roleLabel[trip.myRole]}</Badge>
      </div>
      <h1 className="text-[28px] leading-9 font-bold break-words">{trip.title}</h1>
      <p className="text-fg-secondary">
        {formatTripDates(trip.startDate, trip.endDate)}
        {phase.kind === "undated" ? "" : ` · ${daysLabel(phase.length)}`} · moeda {trip.baseCurrency}
      </p>
    </header>
  );
}

const SECTIONS = [
  { key: "overview", label: "Visão geral", path: "" },
  { key: "itinerary", label: "Roteiro", path: "/roteiro" },
  { key: "expenses", label: "Gastos", path: "/gastos" },
] as const;

/**
 * Seções da viagem (docs/02: Visão geral · Roteiro · Gastos · …). São links de página, não abas ARIA:
 * cada seção tem endereço próprio, e aria-current diz onde a pessoa está.
 */
export function TripTabs({ tripId, current }: { tripId: string; current: (typeof SECTIONS)[number]["key"] }) {
  return (
    <nav aria-label="Seções da viagem" className="border-b border-line">
      <ul className="-mb-px flex gap-1">
        {SECTIONS.map((section) => {
          const active = section.key === current;
          return (
            <li key={section.key}>
              <Link
                href={`/viagens/${tripId}${section.path}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold",
                  active ? "border-action text-fg" : "border-transparent text-fg-secondary hover:text-fg",
                )}
              >
                {section.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
