import { can } from "@triply/core";
import { Card } from "@triply/ui";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ActivityForm } from "@/components/activity-form";
import { BackLink } from "@/components/back-link";
import { SubmitButton } from "@/components/form-controls";
import { Notice } from "@/components/notice";
import { formatDate } from "@/lib/format";
import { dayOptions } from "@/lib/itinerary";
import { removeActivityAction, updateActivityAction } from "@/server/actions/itinerary";
import { requireSession } from "@/server/session";
import { loadActivities, loadTrip } from "@/server/trip-loader";

export const metadata: Metadata = { title: "Editar atividade" };

export default async function EditActivityPage({ params }: { params: Promise<{ id: string; activityId: string }> }) {
  const { id, activityId } = await params;
  const { supabase } = await requireSession(`/viagens/${id}/roteiro`);
  const [trip, activities] = await Promise.all([loadTrip(supabase, id), loadActivities(supabase, id)]);
  if (trip === null) notFound();
  const back = `/viagens/${trip.id}/roteiro`;
  const activity = activities.find((item) => item.id === activityId);
  if (activity === undefined) redirect(`${back}?erro=activity_not_found`);
  if (!can(trip.myRole, "edit")) redirect(`${back}?erro=forbidden`);
  if (trip.status === "archived") redirect(`${back}?erro=archived`);

  const days = trip.startDate !== null && trip.endDate !== null ? dayOptions(trip.startDate, trip.endDate) : [];
  const outside = !days.some((day) => day.value === activity.localDate);

  return (
    <>
      <BackLink href={back}>Roteiro de {trip.title}</BackLink>
      <h1 className="text-2xl font-bold">Editar atividade</h1>

      {days.length === 0 ? (
        <Notice title="Viagem sem datas">Defina as datas da viagem para mudar esta atividade. Remover continua possível.</Notice>
      ) : (
        <>
          {outside ? (
            <Notice title="Fora das datas da viagem">
              Estava em {formatDate(activity.localDate)}, que não é mais um dia da viagem. Escolha um dia novo para salvar.
            </Notice>
          ) : null}
          <Card>
            <ActivityForm
              action={updateActivityAction}
              days={days}
              defaults={{
                localDate: activity.localDate,
                title: activity.title,
                startTime: activity.startTime ?? "",
                endTime: activity.endTime ?? "",
                notes: activity.notes ?? "",
              }}
              hidden={{ tripId: trip.id, activityId: activity.id, version: String(activity.version) }}
              submitLabel="Salvar"
              pendingLabel="Salvando…"
            />
          </Card>
        </>
      )}

      <Card className="flex flex-col gap-3" aria-labelledby="remover-atividade">
        <h2 id="remover-atividade" className="text-lg font-semibold">
          Remover atividade
        </h2>
        <p className="text-sm text-fg-secondary">Sai do roteiro para todo o grupo.</p>
        <form action={removeActivityAction}>
          <input type="hidden" name="tripId" value={trip.id} />
          <input type="hidden" name="activityId" value={activity.id} />
          <SubmitButton variant="danger" pendingLabel="Removendo…">
            Remover atividade
          </SubmitButton>
        </form>
      </Card>
    </>
  );
}
