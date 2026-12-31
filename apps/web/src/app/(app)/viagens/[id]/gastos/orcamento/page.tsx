import { amountInputValue, can } from "@triply/core";
import { Card } from "@triply/ui";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { BudgetForm } from "@/components/finance-forms";
import { SubmitButton } from "@/components/form-controls";
import { removeBudgetAction, setBudgetAction } from "@/server/actions/finances";
import { requireSession } from "@/server/session";
import { loadBudget, loadTrip } from "@/server/trip-loader";

export const metadata: Metadata = { title: "Orçamento" };

export default async function BudgetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireSession(`/viagens/${id}/gastos`);
  const trip = await loadTrip(supabase, id);
  if (trip === null) notFound();
  const back = `/viagens/${trip.id}/gastos`;
  if (!can(trip.myRole, "edit")) redirect(`${back}?erro=forbidden`);
  if (trip.status === "archived") redirect(`${back}?erro=archived`);
  const budget = await loadBudget(supabase, trip.id, trip.baseCurrency);

  return (
    <>
      <BackLink href={back}>Gastos de {trip.title}</BackLink>
      <h1 className="text-2xl font-bold">{budget ? "Mudar orçamento" : "Definir orçamento"}</h1>
      <Card>
        <BudgetForm
          action={setBudgetAction}
          baseCurrency={trip.baseCurrency}
          defaultAmount={budget ? amountInputValue(budget.amount) : ""}
          hidden={{ tripId: trip.id, version: budget ? String(budget.version) : "" }}
        />
      </Card>
      {budget ? (
        <Card className="flex flex-col gap-3" aria-labelledby="remover-orcamento">
          <h2 id="remover-orcamento" className="text-lg font-semibold">
            Remover orçamento
          </h2>
          <p className="text-sm text-fg-secondary">Os gastos continuam. Só a meta sai.</p>
          <form action={removeBudgetAction}>
            <input type="hidden" name="tripId" value={trip.id} />
            <SubmitButton variant="danger" pendingLabel="Removendo…">
              Remover orçamento
            </SubmitButton>
          </form>
        </Card>
      ) : null}
    </>
  );
}
