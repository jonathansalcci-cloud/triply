import {
  amountInputValue,
  budgetStatus,
  can,
  computeBalances,
  groupExpensesByDay,
  localDateIn,
  suggestTransfers,
  summarizeSpending,
  type Expense,
  type TripDetail,
} from "@triply/core";
import { getProfile } from "@triply/db";
import { buttonClasses, Card } from "@triply/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { Notice } from "@/components/notice";
import { TripHeader, TripTabs } from "@/components/trip-header";
import { categoryLabel, namesList, personName, rateLabel } from "@/lib/finance";
import { DEFAULT_TIMEZONE, formatWeekdayDate } from "@/lib/format";
import { message } from "@/lib/messages";
import { getSession, requireSession } from "@/server/session";
import { loadBudget, loadExpenses, loadTrip } from "@/server/trip-loader";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const state = await getSession();
  if (!state.configured || state.session === null) return { title: "Gastos" };
  const trip = await loadTrip(state.session.supabase, id).catch(() => null);
  return { title: trip ? `Gastos · ${trip.title}` : "Gastos" };
}

const DONE: Record<string, string> = {
  adicionado: "Gasto lançado.",
  salvo: "Lançamento salvo.",
  removido: "Lançamento removido.",
  pagamento: "Pagamento registrado.",
  orcamento: "Orçamento salvo.",
  "orcamento-removido": "Orçamento removido.",
};

const linkClasses =
  "-my-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md px-2 text-sm font-semibold text-link hover:bg-bg-subtle";

/** Uma linha da lista: o que foi, quanto (na moeda da viagem) e, embaixo, quem pagou e como dividiu. */
function ExpenseItem({ trip, expense, editHref }: { trip: TripDetail; expense: Expense; editHref: string | null }) {
  const settlement = expense.kind === "settlement";
  const payer = personName(trip, expense.paidBy);
  const title = settlement ? `${payer} pagou ${namesList(expense.splitAmong.map((id) => personName(trip, id)))}` : expense.description;
  const everyone = expense.splitAmong.length === trip.participants.length && trip.participants.length > 1;
  const split = everyone ? "dividido entre todos" : `dividido entre ${namesList(expense.splitAmong.map((id) => personName(trip, id)))}`;
  const foreign = expense.amount.currency !== expense.baseAmount.currency;
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="font-semibold break-words">{title}</span>
          <span className="shrink-0 font-semibold tabular-nums">{expense.baseAmount.format("pt-BR")}</span>
        </span>
        <span className="text-sm text-fg-secondary">
          {settlement
            ? "Pagamento entre pessoas do grupo · não entra no total gasto"
            : `${categoryLabel[expense.category]} · ${payer} pagou · ${split}`}
        </span>
        {foreign ? (
          <span className="text-sm text-fg-secondary tabular-nums">
            {expense.amount.format("pt-BR")} · {rateLabel(expense.amount.currency, expense.fxRate, expense.baseAmount.currency)}
          </span>
        ) : null}
      </span>
      {editHref ? (
        // Vários "Editar" na página: o nome acessível diz qual lançamento cada um abre.
        <Link href={editHref} aria-label={`Editar ${title}`} className={linkClasses}>
          Editar
        </Link>
      ) : null}
    </li>
  );
}

export default async function ExpensesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string; feito?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { supabase, user } = await requireSession(`/viagens/${id}/gastos`);
  const [trip, profile] = await Promise.all([loadTrip(supabase, id), getProfile(supabase, user.id)]);
  if (trip === null) notFound();
  const [expenses, budget] = await Promise.all([
    loadExpenses(supabase, trip.id, trip.baseCurrency),
    loadBudget(supabase, trip.id, trip.baseCurrency),
  ]);

  const today = localDateIn(profile?.timezone ?? DEFAULT_TIMEZONE);
  const archived = trip.status === "archived";
  const canEdit = can(trip.myRole, "edit") && !archived;
  const base = `/viagens/${trip.id}/gastos`;
  const people = trip.participants.map((person) => person.id);
  const summary = summarizeSpending(expenses, people, trip.baseCurrency);
  const balances = computeBalances(expenses, people, trip.baseCurrency);
  const transfers = suggestTransfers(balances);
  const status = budget ? budgetStatus(budget.amount, summary.total) : null;
  const days = groupExpensesByDay(expenses);
  const hasForeign = expenses.some((expense) => expense.amount.currency !== expense.baseAmount.currency);
  const done = query.feito ? DONE[query.feito] : undefined;
  const shareOf = new Map(summary.byPerson.map((entry) => [entry.participantId, entry.amount]));

  return (
    <>
      <BackLink href="/viagens">Viagens</BackLink>
      <TripHeader trip={trip} today={today} />
      <TripTabs tripId={trip.id} current="expenses" />

      {query.erro ? <Notice tone="danger">{message(query.erro)}</Notice> : null}
      {done ? <Notice tone="success">{done}</Notice> : null}
      {archived ? <Notice title="Viagem arquivada">Os gastos ficam só para leitura.</Notice> : null}

      {trip.participants.length === 0 ? (
        <Notice title="Falta dizer quem viaja">
          <p>Os gastos são divididos entre as pessoas de “Quem viaja”. Adicione o grupo na visão geral da viagem.</p>
          {canEdit ? (
            <Link href={`/viagens/${trip.id}#quem-viaja`} className={buttonClasses({ variant: "secondary", className: "mt-3" })}>
              Adicionar quem viaja
            </Link>
          ) : null}
        </Notice>
      ) : canEdit ? (
        <div className="flex flex-wrap gap-3">
          <Link href={`${base}/novo`} className={buttonClasses()}>
            Lançar gasto
          </Link>
          {trip.participants.length > 1 ? (
            <Link href={`${base}/pagamento`} className={buttonClasses({ variant: "secondary" })}>
              Registrar pagamento
            </Link>
          ) : null}
        </div>
      ) : null}

      <Card className="flex flex-col gap-3" aria-labelledby="resumo">
        <h2 id="resumo" className="text-lg font-semibold">
          Resumo
        </h2>
        <p className="flex flex-col">
          <span className="text-sm text-fg-secondary">Total gasto</span>
          <span className="text-[28px] leading-9 font-bold tabular-nums">{summary.total.format("pt-BR")}</span>
          <span className="text-sm text-fg-secondary">
            {summary.count === 1 ? "1 gasto" : `${summary.count} gastos`}, somados em {trip.baseCurrency}
          </span>
        </p>

        {status ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm">
              Orçamento de {status.budget.format("pt-BR")}: {status.percent}% usado.{" "}
              {status.over ? (
                <strong className="text-danger">Passou {status.remaining.negate().format("pt-BR")}.</strong>
              ) : (
                <>Faltam {status.remaining.format("pt-BR")}.</>
              )}
            </p>
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-bg-subtle">
              <div
                className={status.over ? "h-full bg-danger" : "h-full bg-action"}
                style={{ width: `${Math.min(status.percent, 100)}%` }}
              />
            </div>
          </div>
        ) : null}
        {canEdit ? (
          <Link href={`${base}/orcamento`} className="inline-flex min-h-11 w-fit items-center rounded-md text-sm font-semibold text-link">
            {budget ? "Mudar orçamento" : "Definir orçamento"}
          </Link>
        ) : null}

        {summary.byCategory.length > 0 ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Por categoria</h3>
            <ul className="flex flex-col gap-2">
              {summary.byCategory.map((entry) => {
                const share = summary.total.minor > 0n ? Number((entry.amount.minor * 100n) / summary.total.minor) : 0;
                return (
                  <li key={entry.category} className="flex flex-col gap-1">
                    <span className="flex justify-between gap-3 text-sm">
                      <span>{categoryLabel[entry.category]}</span>
                      <span className="tabular-nums">
                        {entry.amount.format("pt-BR")} <span className="text-fg-secondary">({share}%)</span>
                      </span>
                    </span>
                    <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-bg-subtle">
                      <div className="h-full bg-action" style={{ width: `${share}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
        {hasForeign ? (
          <p className="text-xs text-fg-muted">Valores em outras moedas foram convertidos com a cotação informada em cada gasto.</p>
        ) : null}
      </Card>

      {trip.participants.length > 0 && expenses.length > 0 ? (
        <Card className="flex flex-col gap-3" aria-labelledby="saldos">
          <div className="flex flex-col gap-1">
            <h2 id="saldos" className="text-lg font-semibold">
              Quem deve a quem
            </h2>
            <p className="text-sm text-fg-secondary">O Triply só faz a conta. Os pagamentos acontecem fora do app.</p>
          </div>
          <ul className="flex flex-col divide-y divide-line">
            {balances.map((balance) => (
              <li key={balance.participantId} className="flex items-baseline justify-between gap-3 py-2">
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold break-words">{personName(trip, balance.participantId)}</span>
                  <span className="text-sm text-fg-secondary">
                    Parte nos gastos: {(shareOf.get(balance.participantId) ?? balance.owed).format("pt-BR")}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">
                  {balance.net.isZero() ? (
                    "Em dia"
                  ) : balance.net.isNegative() ? (
                    <span className="text-danger">Deve {balance.net.negate().format("pt-BR")}</span>
                  ) : (
                    <span className="text-success">Recebe {balance.net.format("pt-BR")}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>

          <h3 className="text-sm font-semibold">Como acertar</h3>
          {transfers.length === 0 ? (
            <p className="text-sm text-fg-secondary">Ninguém deve nada. Contas em dia.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {transfers.map((transfer) => {
                const from = personName(trip, transfer.from);
                const to = personName(trip, transfer.to);
                const sentence = `${from} paga ${transfer.amount.format("pt-BR")} a ${to}`;
                const href = `${base}/pagamento?${new URLSearchParams({ de: transfer.from, para: transfer.to, valor: amountInputValue(transfer.amount) })}`;
                return (
                  <li key={`${transfer.from}-${transfer.to}`} className="flex items-center justify-between gap-3 py-2">
                    <span className="text-sm">{sentence}</span>
                    {canEdit ? (
                      <Link href={href} aria-label={`Registrar: ${sentence}`} className={linkClasses}>
                        Registrar
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      ) : null}

      <Card className="flex flex-col gap-3" aria-labelledby="lancamentos">
        <h2 id="lancamentos" className="text-lg font-semibold">
          Lançamentos
        </h2>
        {days.length === 0 ? (
          <p className="text-sm text-fg-secondary">
            {canEdit ? "Nenhum gasto ainda. Lance o primeiro: hospedagem, passagem, o jantar de hoje." : "Nenhum gasto ainda."}
          </p>
        ) : (
          days.map((day) => (
            <section key={day.date} aria-labelledby={`gastos-${day.date}`} className="flex flex-col">
              <h3 id={`gastos-${day.date}`} className="text-sm font-semibold text-fg-secondary first-letter:uppercase">
                {formatWeekdayDate(day.date)}
                {day.date.slice(0, 4) !== today.slice(0, 4) ? ` de ${day.date.slice(0, 4)}` : ""}
              </h3>
              <ul className="flex flex-col divide-y divide-line">
                {day.items.map((expense) => (
                  <ExpenseItem key={expense.id} trip={trip} expense={expense} editHref={canEdit ? `${base}/${expense.id}/editar` : null} />
                ))}
              </ul>
            </section>
          ))
        )}
      </Card>
    </>
  );
}
