import { amountInputValue, can, lastRates } from "@triply/core";
import { Card } from "@triply/ui";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { ExpenseForm, SettlementForm } from "@/components/finance-forms";
import { SubmitButton } from "@/components/form-controls";
import { peopleOptions, rateInputValue } from "@/lib/finance";
import { removeExpenseAction, updateExpenseAction, updateSettlementAction } from "@/server/actions/finances";
import { requireSession } from "@/server/session";
import { loadExpenses, loadTrip } from "@/server/trip-loader";

export const metadata: Metadata = { title: "Editar lançamento" };

export default async function EditExpensePage({ params }: { params: Promise<{ id: string; expenseId: string }> }) {
  const { id, expenseId } = await params;
  const { supabase } = await requireSession(`/viagens/${id}/gastos`);
  const trip = await loadTrip(supabase, id);
  if (trip === null) notFound();
  const back = `/viagens/${trip.id}/gastos`;
  const expenses = await loadExpenses(supabase, trip.id, trip.baseCurrency);
  const expense = expenses.find((item) => item.id === expenseId);
  if (expense === undefined) redirect(`${back}?erro=expense_not_found`);
  if (!can(trip.myRole, "edit")) redirect(`${back}?erro=forbidden`);
  if (trip.status === "archived") redirect(`${back}?erro=archived`);

  const settlement = expense.kind === "settlement";
  const hidden = { tripId: trip.id, expenseId: expense.id, version: String(expense.version) };
  const foreign = expense.amount.currency !== trip.baseCurrency;

  return (
    <>
      <BackLink href={back}>Gastos de {trip.title}</BackLink>
      <h1 className="text-2xl font-bold">{settlement ? "Editar pagamento" : "Editar gasto"}</h1>
      <Card>
        {settlement ? (
          <SettlementForm
            action={updateSettlementAction}
            baseCurrency={trip.baseCurrency}
            people={peopleOptions(trip)}
            defaults={{
              from: expense.paidBy,
              to: expense.splitAmong[0] ?? "",
              amount: amountInputValue(expense.amount),
              spentOn: expense.spentOn,
            }}
            hidden={hidden}
            submitLabel="Salvar"
            pendingLabel="Salvando…"
          />
        ) : (
          <ExpenseForm
            action={updateExpenseAction}
            baseCurrency={trip.baseCurrency}
            people={peopleOptions(trip)}
            lastRates={Object.fromEntries(lastRates(expenses))}
            defaults={{
              description: expense.description,
              amount: amountInputValue(expense.amount),
              currency: expense.amount.currency,
              rate: foreign ? rateInputValue(expense.fxRate) : "",
              spentOn: expense.spentOn,
              category: expense.category,
              paidBy: expense.paidBy,
              splitAmong: [...expense.splitAmong],
            }}
            hidden={hidden}
            submitLabel="Salvar"
            pendingLabel="Salvando…"
          />
        )}
      </Card>

      <Card className="flex flex-col gap-3" aria-labelledby="remover-lancamento">
        <h2 id="remover-lancamento" className="text-lg font-semibold">
          {settlement ? "Remover pagamento" : "Remover gasto"}
        </h2>
        <p className="text-sm text-fg-secondary">Sai da conta do grupo, e os saldos mudam na hora.</p>
        <form action={removeExpenseAction}>
          <input type="hidden" name="tripId" value={trip.id} />
          <input type="hidden" name="expenseId" value={expense.id} />
          <SubmitButton variant="danger" pendingLabel="Removendo…">
            {settlement ? "Remover pagamento" : "Remover gasto"}
          </SubmitButton>
        </form>
      </Card>
    </>
  );
}
