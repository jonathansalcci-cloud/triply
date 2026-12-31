import { can, localDateIn } from "@triply/core";
import { getProfile } from "@triply/db";
import { Avatar, Badge, buttonClasses, Card } from "@triply/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BackLink } from "@/components/back-link";
import { SubmitButton } from "@/components/form-controls";
import { Notice } from "@/components/notice";
import { InviteForm, ParticipantForm, StopForm } from "@/components/trip-forms";
import { TripHeader, TripTabs } from "@/components/trip-header";
import { countryName, DEFAULT_TIMEZONE, formatDate, roleLabel } from "@/lib/format";
import { message } from "@/lib/messages";
import {
  archiveTripAction,
  duplicateTripAction,
  removeParticipantAction,
  removeStopAction,
  restoreTripAction,
  revokeInviteAction,
} from "@/server/actions/trips";
import { getSession, requireSession } from "@/server/session";
import { loadTrip } from "@/server/trip-loader";

/** Título da aba com o nome da viagem: cada viagem tem o seu (WCAG 2.4.2; o Next anuncia o título ao navegar). */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const state = await getSession();
  if (!state.configured || state.session === null) return { title: "Viagem" };
  const trip = await loadTrip(state.session.supabase, id).catch(() => null);
  return { title: trip?.title ?? "Viagem" };
}

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4" aria-labelledby={id}>
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {description ? <p className="text-sm text-fg-secondary">{description}</p> : null}
      </div>
      {children}
    </Card>
  );
}

function RemoveButton({ label }: { label: string }) {
  return (
    <button
      type="submit"
      aria-label={label}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-sm font-semibold text-fg-secondary hover:bg-bg-subtle hover:text-danger"
    >
      Remover
    </button>
  );
}

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string; entrou?: string; copiada?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { supabase, user } = await requireSession(`/viagens/${id}`);
  const [trip, profile] = await Promise.all([loadTrip(supabase, id), getProfile(supabase, user.id)]);
  if (trip === null) notFound();

  const timezone = profile?.timezone ?? DEFAULT_TIMEZONE;
  const archived = trip.status === "archived";
  const canEdit = can(trip.myRole, "edit") && !archived;
  const isOwner = can(trip.myRole, "invite");
  const expiry = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: timezone });

  return (
    <>
      <BackLink href="/viagens">Viagens</BackLink>

      <TripHeader trip={trip} today={localDateIn(timezone)} />
      <TripTabs tripId={trip.id} current="overview" />

      {query.erro ? <Notice tone="danger">{message(query.erro)}</Notice> : null}
      {query.entrou ? <Notice tone="success">Você entrou na viagem.</Notice> : null}
      {query.copiada ? <Notice tone="success">Cópia criada. Destinos, participantes, roteiro e orçamento vieram junto; gastos e acessos não.</Notice> : null}
      {archived ? (
        <Notice title="Viagem arquivada">{isOwner ? "Ela fica só para leitura. Restaure para voltar a editar." : "Ela fica só para leitura."}</Notice>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {canEdit ? (
          <Link href={`/viagens/${trip.id}/editar`} className={buttonClasses({ variant: "secondary" })}>
            Editar
          </Link>
        ) : null}
        <form action={duplicateTripAction}>
          <input type="hidden" name="id" value={trip.id} />
          <SubmitButton variant="secondary" pendingLabel="Duplicando…">
            Duplicar
          </SubmitButton>
        </form>
        {isOwner ? (
          <form action={archived ? restoreTripAction : archiveTripAction}>
            <input type="hidden" name="id" value={trip.id} />
            <input type="hidden" name="version" value={trip.version} />
            <SubmitButton variant="ghost" pendingLabel={archived ? "Restaurando…" : "Arquivando…"}>
              {archived ? "Restaurar" : "Arquivar"}
            </SubmitButton>
          </form>
        ) : null}
      </div>

      <Section id="destinos" title="Destinos" description={trip.stops.length === 0 ? "Nenhum destino ainda." : undefined}>
        {trip.stops.length > 0 ? (
          <ol className="flex flex-col divide-y divide-line">
            {trip.stops.map((stop) => (
              <li key={stop.id} className="flex min-h-12 items-center justify-between gap-3 py-2">
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">
                    {stop.name}
                    {stop.countryCode ? <span className="font-normal text-fg-secondary"> · {countryName(stop.countryCode)}</span> : null}
                  </span>
                  {stop.arriveOn || stop.leaveOn ? (
                    <span className="text-sm text-fg-secondary">
                      {stop.arriveOn ? formatDate(stop.arriveOn) : "?"} a {stop.leaveOn ? formatDate(stop.leaveOn) : "?"}
                    </span>
                  ) : null}
                </span>
                {canEdit ? (
                  <form action={removeStopAction}>
                    <input type="hidden" name="tripId" value={trip.id} />
                    <input type="hidden" name="stopId" value={stop.id} />
                    <RemoveButton label={`Remover ${stop.name}`} />
                  </form>
                ) : null}
              </li>
            ))}
          </ol>
        ) : null}
        {canEdit ? <StopForm tripId={trip.id} min={trip.startDate ?? undefined} max={trip.endDate ?? undefined} /> : null}
      </Section>

      <Section
        id="quem-viaja"
        title="Quem viaja"
        description="Base da divisão de gastos. Crianças entram aqui sem precisar de conta."
      >
        {trip.participants.length > 0 ? (
          <ul className="flex flex-col divide-y divide-line">
            {trip.participants.map((person) => (
              <li key={person.id} className="flex min-h-12 items-center justify-between gap-3 py-2">
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar name={person.name} />
                  {/* Nome inteiro, quebrando linha: cortar com "…" esconderia o nome em tela estreita (WCAG 1.4.10). */}
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold break-words">{person.name}</span>
                    {person.isMinor ? <Badge tone="warning">Menor de idade</Badge> : null}
                  </span>
                </span>
                {canEdit ? (
                  <form action={removeParticipantAction}>
                    <input type="hidden" name="tripId" value={trip.id} />
                    <input type="hidden" name="participantId" value={person.id} />
                    <RemoveButton label={`Remover ${person.name}`} />
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {canEdit ? <ParticipantForm tripId={trip.id} /> : null}
      </Section>

      <Section id="acesso" title="Quem tem acesso" description="Quem pode abrir esta viagem no app.">
        <ul className="flex flex-col divide-y divide-line">
          {trip.members.map((member) => {
            const name = member.displayName ?? "Pessoa sem nome";
            return (
              <li key={member.userId} className="flex min-h-12 items-center justify-between gap-3 py-2">
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar name={name} />
                  <span className="min-w-0 font-semibold break-words">
                    {name}
                    {member.userId === user.id ? <span className="font-normal text-fg-secondary"> (você)</span> : null}
                  </span>
                </span>
                <Badge tone={member.role === "owner" ? "ai" : "neutral"}>{roleLabel[member.role]}</Badge>
              </li>
            );
          })}
        </ul>
        {isOwner && !archived ? (
          <>
            <InviteForm tripId={trip.id} tripTitle={trip.title} />
            {trip.invites.length > 0 ? (
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">Links ativos</h3>
                <ul className="flex flex-col divide-y divide-line">
                  {trip.invites.map((invite) => {
                    const what = `${invite.role === "editor" ? "Ver e editar" : "Ver a viagem"} · vence em ${expiry.format(new Date(invite.expiresAt))}`;
                    return (
                      <li key={invite.id} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
                        <span>
                          {what} · {invite.uses === 1 ? "usado 1 vez" : `usado ${invite.uses} vezes`}
                        </span>
                        <form action={revokeInviteAction}>
                          <input type="hidden" name="tripId" value={trip.id} />
                          <input type="hidden" name="inviteId" value={invite.id} />
                          {/* Vários botões "Desativar": o nome acessível diz qual link cada um desativa. */}
                          <button
                            type="submit"
                            aria-label={`Desativar link: ${what}`}
                            className="inline-flex min-h-11 items-center rounded-md px-2 font-semibold text-fg-secondary hover:bg-bg-subtle hover:text-danger"
                          >
                            Desativar
                          </button>
                        </form>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </>
        ) : null}
      </Section>
    </>
  );
}
