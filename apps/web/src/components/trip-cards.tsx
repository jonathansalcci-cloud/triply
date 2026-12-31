import { tripPhase, type LocalDate, type TripSummary } from "@triply/core";
import { Badge, buttonClasses } from "@triply/ui";
import Link from "next/link";
import { daysLabel, formatTripDates, phaseLabel, roleLabel } from "@/lib/format";

/** Capa da viagem no Início. Sem foto até a Fase 3 (lugares reais); fundo da marca, nunca imagem inventada. */
export function TripHero({ trip, today }: { trip: TripSummary; today: LocalDate }) {
  const phase = tripPhase(trip.startDate, trip.endDate, today);
  return (
    <section
      aria-labelledby="viagem-destaque"
      className="relative overflow-hidden rounded-xl border border-line text-white shadow-md"
      style={{ background: "linear-gradient(150deg, #08152E 0%, #172C55 55%, #3F0C94 100%)" }}
    >
      <div
        aria-hidden="true"
        className="absolute -top-20 -right-16 size-64 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(121, 40, 255, 0.45) 0%, rgba(121, 40, 255, 0) 70%)" }}
      />
      <div aria-hidden="true" className="absolute bottom-2 -left-12 h-28 w-80 -rotate-[14deg] rounded-full border-2 border-white/10" />
      <div className="relative flex min-h-56 flex-col justify-end gap-4 p-5">
        <span className="font-brand text-[11px] font-semibold tracking-[0.08em] text-tp-cyan-300">
          {phase.kind === "ongoing" ? "VIAGEM EM ANDAMENTO" : "PRÓXIMA VIAGEM"}
        </span>
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id="viagem-destaque" className="text-[32px] leading-9 font-bold tracking-[-0.01em] break-words">
              {trip.title}
            </h2>
            <p className="text-sm">
              {formatTripDates(trip.startDate, trip.endDate)}
              {phase.kind === "undated" ? "" : ` · ${daysLabel(phase.length)}`}
            </p>
          </div>
          {phase.kind === "undated" ? null : (
            <p className="shrink-0 rounded-lg border border-tp-navy-600 bg-tp-navy-950/70 px-3 py-2 text-center font-brand text-base leading-6 font-bold">
              {phaseLabel(phase)}
            </p>
          )}
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-tp-ink-300">Seu papel: {roleLabel[trip.myRole].toLowerCase()}</span>
          <Link href={`/viagens/${trip.id}`} className={buttonClasses({ className: "bg-white text-tp-navy-950 hover:bg-tp-violet-50" })}>
            Abrir viagem
          </Link>
        </div>
      </div>
    </section>
  );
}

export function TripList({ trips, today }: { trips: readonly TripSummary[]; today: LocalDate }) {
  return (
    <ul className="flex flex-col gap-2">
      {trips.map((trip) => (
        <li key={trip.id}>
          <Link
            href={`/viagens/${trip.id}`}
            className="flex min-h-16 items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-sm transition-colors hover:border-line-strong"
          >
            <span className="flex min-w-0 flex-col">
              <span className="font-semibold break-words">{trip.title}</span>
              <span className="text-sm text-fg-secondary">{formatTripDates(trip.startDate, trip.endDate)}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-sm font-semibold">
                {trip.status === "archived" ? "Arquivada" : phaseLabel(tripPhase(trip.startDate, trip.endDate, today))}
              </span>
              <Badge>{roleLabel[trip.myRole]}</Badge>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
