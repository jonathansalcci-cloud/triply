import { can, lastRates, localDateIn } from "@triply/core";
import { getProfile } from "@triply/db";
import { Card } from "@triply/ui";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { ExpenseForm } from "@/components/finance-forms";
import { peopleOptions, rateInputValue } from "@/lib/finance";
import { DEFAULT_TIMEZONE } from "@/lib/format";
import { addExpenseAction } from "@/server/actions/finances";
import { requireSession } from "@/server/session";
import { loadExpenses, loadTrip } from "@/server/trip-loader";

export const metadata: Metadata = { title: "Lançar gasto" };

export default async function NewExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireSession(`/viagens/${id}/gastos`);
  const [trip, profile] = await Promise.all([loadTrip(supabase, id), getProfile(supabase, user.id)]);
  if (trip === null) notFound();
  const back = `/viagens/${trip.id}/gastos`;
  if (!can(trip.myRole, "edit")) redirect(`${back}?erro=forbidden`);
  if (trip.status === "archived") redirect(`${back}?erro=archived`);
  const first = trip.participants[0];
  if (first === undefined) redirect(`${back}?erro=no_participants`);

  const expenses = await loadExpenses(supabase, trip.id, trip.baseCurrency);
  const rates = lastRates(expenses);
  // Sugere a moeda do último gasto: numa viagem à Polônia, quase tudo é em złoty.
  const latest = expenses.filter((expense) => expense.kind === "expense").sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
  const currency = latest?.amount.currency ?? trip.baseCurrency;
  const rate = rates.get(currency);
  const me = trip.participants.find((person) => person.userId === user.id) ?? first;

  return (
    <>
      <BackLink href={back}>Gastos de {trip.title}</BackLink>
      <h1 className="text-2xl font-bold">Lançar gasto</h1>
      <Card>
        <ExpenseForm
          action={addExpenseAction}
          baseCurrency={trip.baseCurrency}
          people={peopleOptions(trip)}
          lastRates={Object.fromEntries(rates)}
          defaults={{
            description: "",
            amount: "",
            currency,
            rate: rate === undefined || currency === trip.baseCurrency ? "" : rateInputValue(rate),
            spentOn: localDateIn(profile?.timezone ?? DEFAULT_TIMEZONE),
            category: "other",
            paidBy: me.id,
            splitAmong: trip.participants.map((person) => person.id),
          }}
          hidden={{ tripId: trip.id }}
          submitLabel="Lançar"
          pendingLabel="Lançando…"
        />
      </Card>
    </>
  );
}
