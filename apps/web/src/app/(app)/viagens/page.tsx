import { localDateIn, tripPhase, type TripSummary } from "@triply/core";
import { getProfile, SupabaseTripRepository } from "@triply/db";
import { buttonClasses, EmptyState } from "@triply/ui";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { TripList } from "@/components/trip-cards";
import { DEFAULT_TIMEZONE } from "@/lib/format";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Viagens" };

type Group = { id: string; title: string; trips: TripSummary[] };

export default async function TripsPage() {
  const { supabase, user } = await requireSession("/viagens");
  const [profile, trips] = await Promise.all([getProfile(supabase, user.id), new SupabaseTripRepository(supabase).list()]);
  const today = localDateIn(profile?.timezone ?? DEFAULT_TIMEZONE);

  const groups: Record<"ongoing" | "upcoming" | "undated" | "finished" | "archived", Group> = {
    ongoing: { id: "andamento", title: "Em andamento", trips: [] },
    upcoming: { id: "proximas", title: "Próximas", trips: [] },
    undated: { id: "sem-datas", title: "Sem datas", trips: [] },
    finished: { id: "concluidas", title: "Concluídas", trips: [] },
    archived: { id: "arquivadas", title: "Arquivadas", trips: [] },
  };
  for (const trip of trips) {
    const key = trip.status === "archived" ? "archived" : tripPhase(trip.startDate, trip.endDate, today).kind;
    groups[key].trips.push(trip);
  }
  groups.finished.trips.reverse(); // as mais recentes primeiro

  return (
    <>
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Viagens</h1>
        <Link href="/viagens/nova" className={buttonClasses()}>
          Nova viagem
        </Link>
      </header>
      {trips.length === 0 ? (
        <EmptyState
          illustration={<Image src="/brand/companion-feliz.svg" alt="" width={72} height={72} />}
          title="Nenhuma viagem ainda"
          description="Crie a primeira e convide quem vai com você."
        />
      ) : (
        Object.values(groups)
          .filter((group) => group.trips.length > 0)
          .map((group) => (
            <section key={group.id} aria-labelledby={group.id} className="flex flex-col gap-3">
              <h2 id={group.id} className="text-lg font-semibold">
                {group.title}
              </h2>
              <TripList trips={group.trips} today={today} />
            </section>
          ))
      )}
    </>
  );
}
