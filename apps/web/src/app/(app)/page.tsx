import { localDateIn, pickNextTrip } from "@triply/core";
import { getProfile, SupabaseTripRepository } from "@triply/db";
import { buttonClasses, EmptyState } from "@triply/ui";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { TripHero, TripList } from "@/components/trip-cards";
import { DEFAULT_TIMEZONE } from "@/lib/format";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Início" };

export default async function HomePage() {
  const { supabase, user } = await requireSession();
  const [profile, trips] = await Promise.all([getProfile(supabase, user.id), new SupabaseTripRepository(supabase).list()]);
  // Antes da viagem, a data local de casa basta. O fuso de cada destino chega com os lugares (Fase 3b).
  const today = localDateIn(profile?.timezone ?? DEFAULT_TIMEZONE);
  const highlight = pickNextTrip(trips, today);
  const others = trips.filter((trip) => trip.id !== highlight?.id && trip.status !== "archived").slice(0, 3);
  const firstName = profile?.displayName?.split(" ")[0];

  return (
    <>
      <header className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-2xl leading-8 font-bold">{firstName ? `Olá, ${firstName}!` : "Olá!"}</h1>
          <p className="text-sm text-fg-secondary">{highlight ? "Sua viagem em destaque" : "Vamos planejar a primeira viagem?"}</p>
        </div>
        <Logo variant="symbol" />
      </header>

      {highlight ? (
        <TripHero trip={highlight} today={today} />
      ) : (
        <EmptyState
          illustration={<Image src="/brand/companion-feliz.svg" alt="" width={72} height={72} />}
          title="Nenhuma viagem ainda"
          description="Comece pelo nome e pelas datas. Depois chame quem vai com você."
          action={
            <Link href="/viagens/nova" className={buttonClasses()}>
              Criar viagem
            </Link>
          }
        />
      )}

      {others.length > 0 ? (
        <section aria-labelledby="outras" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 id="outras" className="text-lg font-semibold">
              Outras viagens
            </h2>
            <Link href="/viagens" className="inline-flex min-h-11 items-center text-sm font-semibold text-link">
              Ver todas
            </Link>
          </div>
          <TripList trips={others} today={today} />
        </section>
      ) : null}

      {highlight ? (
        <Link href="/viagens/nova" className={buttonClasses({ variant: "secondary" })}>
          Nova viagem
        </Link>
      ) : null}
    </>
  );
}
