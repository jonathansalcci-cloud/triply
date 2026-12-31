import { can, groupByDay, localDateIn, type Activity } from "@triply/core";
import { getProfile } from "@triply/db";
import { Badge, buttonClasses, Card } from "@triply/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { Notice } from "@/components/notice";
import { TripHeader, TripTabs } from "@/components/trip-header";
import { DEFAULT_TIMEZONE, formatDate, tripDayLabel } from "@/lib/format";
import { message } from "@/lib/messages";
import { getSession, requireSession } from "@/server/session";
import { loadActivities, loadTrip } from "@/server/trip-loader";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const state = await getSession();
  if (!state.configured || state.session === null) return { title: "Roteiro" };
  const trip = await loadTrip(state.session.supabase, id).catch(() => null);
  return { title: trip ? `Roteiro · ${trip.title}` : "Roteiro" };
}

const DONE: Record<string, string> = {
  adicionada: "Atividade adicionada.",
  salva: "Atividade salva.",
  removida: "Atividade removida.",
};

/** Horário visível curto ("09:00–11:30"); o leitor de tela ouve a frase inteira. */
function ActivityTime({ activity }: { activity: Activity }) {
  if (activity.startTime === null) return <>Sem horário</>;
  if (activity.endTime === null) {
    return (
      <>
        <span aria-hidden="true">{activity.startTime}</span>
        <span className="sr-only">Às {activity.startTime}</span>
      </>
    );
  }
  return (
    <>
      <span aria-hidden="true">
        {activity.startTime}–{activity.endTime}
      </span>
      <span className="sr-only">
        Das {activity.startTime} às {activity.endTime}
      </span>
    </>
  );
}

function ActivityItem({ activity, editHref, dateLabel }: { activity: Activity; editHref: string | null; dateLabel?: string }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="w-24 shrink-0 pt-0.5 text-sm font-semibold text-fg-secondary tabular-nums">
        {dateLabel ? <span className="block">{dateLabel}</span> : null}
        <ActivityTime activity={activity} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-semibold break-words">{activity.title}</span>
        {activity.notes ? <span className="text-sm whitespace-pre-line break-words text-fg-secondary">{activity.notes}</span> : null}
      </span>
      {editHref ? (
        // Vários "Editar" na página: o nome acessível diz qual atividade cada um abre.
        <Link
          href={editHref}
          aria-label={`Editar ${activity.title}`}
          className="-my-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md px-2 text-sm font-semibold text-link hover:bg-bg-subtle"
        >
          Editar
        </Link>
      ) : null}
    </li>
  );
}

export default async function ItineraryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string; feito?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { supabase, user } = await requireSession(`/viagens/${id}/roteiro`);
  const [trip, profile, activities] = await Promise.all([loadTrip(supabase, id), getProfile(supabase, user.id), loadActivities(supabase, id)]);
  if (trip === null) notFound();

  const today = localDateIn(profile?.timezone ?? DEFAULT_TIMEZONE);
  const { days, outside } = groupByDay(activities, trip);
  const archived = trip.status === "archived";
  const canEdit = can(trip.myRole, "edit") && !archived;
  const base = `/viagens/${trip.id}/roteiro`;
  const editHref = (activity: Activity) => (canEdit ? `${base}/${activity.id}/editar` : null);
  const done = query.feito ? DONE[query.feito] : undefined;

  return (
    <>
      <BackLink href="/viagens">Viagens</BackLink>
      <TripHeader trip={trip} today={today} />
      <TripTabs tripId={trip.id} current="itinerary" />

      {query.erro ? <Notice tone="danger">{message(query.erro)}</Notice> : null}
      {done ? <Notice tone="success">{done}</Notice> : null}
      {archived ? <Notice title="Viagem arquivada">O roteiro fica só para leitura.</Notice> : null}

      {days.length === 0 ? (
        <Notice title="Sem datas, sem dias">
          <p>O roteiro é montado dia a dia. Defina a ida e a volta da viagem para começar.</p>
          {canEdit ? (
            <Link href={`/viagens/${trip.id}/editar`} className={buttonClasses({ variant: "secondary", className: "mt-3" })}>
              Definir datas
            </Link>
          ) : null}
        </Notice>
      ) : (
        <>
          {activities.length === 0 ? (
            <p className="text-fg-secondary">
              {canEdit
                ? "Planeje cada dia: passeios, refeições, deslocamentos. Quem tem acesso à viagem vê o mesmo roteiro."
                : "Ainda não há atividades no roteiro."}
            </p>
          ) : null}
          {days.some((day) => day.date === today) ? (
            <a href={`#dia-${today}`} className="inline-flex min-h-11 w-fit items-center rounded-md text-sm font-semibold text-link">
              Ir para hoje
            </a>
          ) : null}

          {days.map((day) => (
            <Card key={day.date} className="flex flex-col gap-3" aria-labelledby={`dia-${day.date}`}>
              <h2 id={`dia-${day.date}`} className="flex scroll-mt-8 flex-wrap items-center gap-2 text-lg font-semibold">
                {tripDayLabel(day.dayNumber, day.date)}
                {day.date === today ? <Badge tone="info">Hoje</Badge> : null}
              </h2>
              {day.items.length > 0 ? (
                <ul className="flex flex-col divide-y divide-line">
                  {day.items.map((activity) => (
                    <ActivityItem key={activity.id} activity={activity} editHref={editHref(activity)} />
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-fg-muted">Nada planejado.</p>
              )}
              {canEdit ? (
                <Link href={`${base}/nova?dia=${day.date}`} className={buttonClasses({ variant: "secondary", className: "w-fit" })}>
                  Adicionar atividade<span className="sr-only"> no dia {day.dayNumber}</span>
                </Link>
              ) : null}
            </Card>
          ))}
        </>
      )}

      {outside.length > 0 ? (
        <Card className="flex flex-col gap-3" aria-labelledby="fora-das-datas">
          <div className="flex flex-col gap-1">
            <h2 id="fora-das-datas" className="text-lg font-semibold">
              Fora das datas da viagem
            </h2>
            <p className="text-sm text-fg-secondary">
              As datas da viagem mudaram depois que estas atividades entraram.
              {canEdit ? " Abra cada uma para escolher um dia novo, ou remova." : ""}
            </p>
          </div>
          <ul className="flex flex-col divide-y divide-line">
            {outside.map((activity) => (
              <ActivityItem key={activity.id} activity={activity} editHref={editHref(activity)} dateLabel={formatDate(activity.localDate)} />
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
