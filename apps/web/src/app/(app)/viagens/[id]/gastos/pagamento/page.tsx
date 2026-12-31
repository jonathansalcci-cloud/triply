import { amountInputValue, can, localDateIn, parseAmountInput } from "@triply/core";
import { getProfile } from "@triply/db";
import { buttonClasses, Card } from "@triply/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { SettlementForm } from "@/components/finance-forms";
import { Notice } from "@/components/notice";
import { peopleOptions } from "@/lib/finance";
import { DEFAULT_TIMEZONE } from "@/lib/format";
import { addSettlementAction } from "@/server/actions/finances";
import { requireSession } from "@/server/session";
import { loadTrip } from "@/server/trip-loader";

export const metadata: Metadata = { title: "Registrar pagamento" };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

/** Vem preenchido pelo "Como acertar" (de, para, valor). O que não for da viagem é ignorado. */
export default async function SettlementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ de?: string | string[]; para?: string | string[]; valor?: string | string[] }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { supabase, user } = await requireSession(`/viagens/${id}/gastos`);
  const [trip, profile] = await Promise.all([loadTrip(supabase, id), getProfile(supabase, user.id)]);
  if (trip === null) notFound();
  const back = `/viagens/${trip.id}/gastos`;
  if (!can(trip.myRole, "edit")) redirect(`${back}?erro=forbidden`);
  if (trip.status === "archived") redirect(`${back}?erro=archived`);

  const known = (value: string) => (trip.participants.some((person) => person.id === value) ? value : "");
  const amount = parseAmountInput(one(query.valor), trip.baseCurrency);

  return (
    <>
      <BackLink href={back}>Gastos de {trip.title}</BackLink>
      <h1 className="text-2xl font-bold">Registrar pagamento</h1>
      <p className="text-fg-secondary">
        Anote um pagamento que já aconteceu entre duas pessoas do grupo, por Pix, dinheiro ou transferência. O Triply não movimenta
        dinheiro: só atualiza quem deve a quem.
      </p>
      {trip.participants.length < 2 ? (
        <Notice title="Falta gente em quem viaja">
          <p>Um pagamento acontece entre duas pessoas. Adicione o grupo na visão geral da viagem.</p>
          <Link href={`/viagens/${trip.id}#quem-viaja`} className={buttonClasses({ variant: "secondary", className: "mt-3" })}>
            Adicionar quem viaja
          </Link>
        </Notice>
      ) : (
        <Card>
          <SettlementForm
            action={addSettlementAction}
            baseCurrency={trip.baseCurrency}
            people={peopleOptions(trip)}
            defaults={{
              from: known(one(query.de)),
              to: known(one(query.para)),
              amount: amount.ok ? amountInputValue(amount.value) : "",
              spentOn: localDateIn(profile?.timezone ?? DEFAULT_TIMEZONE),
            }}
            hidden={{ tripId: trip.id }}
            submitLabel="Registrar"
            pendingLabel="Registrando…"
          />
        </Card>
      )}
    </>
  );
}
