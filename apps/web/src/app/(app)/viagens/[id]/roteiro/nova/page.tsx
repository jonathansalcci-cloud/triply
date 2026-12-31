import { can } from "@triply/core";
import { Card } from "@triply/ui";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ActivityForm } from "@/components/activity-form";
import { BackLink } from "@/components/back-link";
import { dayOptions } from "@/lib/itinerary";
import { addActivityAction } from "@/server/actions/itinerary";
import { requireSession } from "@/server/session";
import { loadTrip } from "@/server/trip-loader";

export const metadata: Metadata = { title: "Nova atividade" };

export default async function NewActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ dia?: string | string[] }>;
}) {
  const { id } = await params;
  const { dia } = await searchParams;
  const { supabase } = await requireSession(`/viagens/${id}/roteiro`);
  const trip = await loadTrip(supabase, id);
  if (trip === null) notFound();
  const back = `/viagens/${trip.id}/roteiro`;
  if (!can(trip.myRole, "edit")) redirect(`${back}?erro=forbidden`);
  if (trip.status === "archived") redirect(`${back}?erro=archived`);
  if (trip.startDate === null || trip.endDate === null) redirect(`${back}?erro=trip_without_dates`);

  const days = dayOptions(trip.startDate, trip.endDate);
  const chosen = days.find((day) => day.value === dia)?.value ?? days[0]?.value ?? "";

  return (
    <>
      <BackLink href={back}>Roteiro de {trip.title}</BackLink>
      <h1 className="text-2xl font-bold">Nova atividade</h1>
      <Card>
        <ActivityForm
          action={addActivityAction}
          days={days}
          defaults={{ localDate: chosen, title: "", startTime: "", endTime: "", notes: "" }}
          hidden={{ tripId: trip.id }}
          submitLabel="Adicionar"
          pendingLabel="Adicionando…"
        />
      </Card>
    </>
  );
}
