import { can } from "@triply/core";
import { SupabaseTripRepository } from "@triply/db";
import { Card } from "@triply/ui";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { TripForm } from "@/components/trip-forms";
import { updateTripAction } from "@/server/actions/trips";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Editar viagem" };

export default async function EditTripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireSession(`/viagens/${id}/editar`);
  const repository = new SupabaseTripRepository(supabase);
  const [trip, currencyLocked] = await Promise.all([repository.get(id), repository.hasFinances(id)]);
  if (trip === null) notFound();
  if (!can(trip.myRole, "edit")) redirect(`/viagens/${id}?erro=forbidden`);
  if (trip.status === "archived") redirect(`/viagens/${id}?erro=archived`);

  return (
    <>
      <BackLink href={`/viagens/${id}`}>{trip.title}</BackLink>
      <h1 className="text-2xl font-bold">Editar viagem</h1>
      <Card>
        <TripForm
          action={updateTripAction}
          hidden={{ id, version: String(trip.version) }}
          defaults={{ title: trip.title, startDate: trip.startDate ?? "", endDate: trip.endDate ?? "", baseCurrency: trip.baseCurrency }}
          submitLabel="Salvar"
          currencyLocked={currencyLocked}
        />
      </Card>
    </>
  );
}
