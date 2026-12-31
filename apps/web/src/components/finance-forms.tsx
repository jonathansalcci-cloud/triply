"use client";

import { isCurrencyCode, parseAmountInput, parseFxRate, type CurrencyCode } from "@triply/core";
import { describedBy, Field, inputClasses } from "@triply/ui";
import { useActionState, useState } from "react";
import { categoryOptions, currencyOptions, rateInputValue, type PersonOption } from "@/lib/finance";
import type {
  BudgetFormState,
  ExpenseField,
  ExpenseFormState,
  ExpenseFormValues,
  SettlementField,
  SettlementFormState,
  SettlementFormValues,
} from "@/server/actions/finances";
import { SubmitButton, useAnswerKey, useResultFocus } from "./form-controls";
import { Notice } from "./notice";

const DESCRIPTION_HINT = "Ex.: jantar em Cracóvia, trem para Varsóvia, ingressos do museu.";
const AMOUNT_HINT = "Como está no recibo, na moeda em que foi pago.";
const SPLIT_HINT = "Cada pessoa marcada fica com a mesma parte.";

/** Valor convertido para a moeda da viagem, com a mesma conta do servidor (Money.convert). */
function convertedPreview(amount: string, currency: string, rate: string, base: CurrencyCode): string | null {
  if (!isCurrencyCode(currency) || currency === base) return null;
  const parsedAmount = parseAmountInput(amount, currency);
  const parsedRate = parseFxRate(rate);
  if (!parsedAmount.ok || parsedRate === null) return null;
  return parsedAmount.value.convert(parsedRate, base).format("pt-BR");
}

function FormError({ error, field }: { error?: string | undefined; field?: string | undefined }) {
  return error && field === undefined ? (
    <Notice tone="danger" result>
      {error}
    </Notice>
  ) : null;
}

function Hidden({ fields }: { fields: Record<string, string> }) {
  return (
    <>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}

function PersonSelect({
  id,
  name,
  label,
  people,
  value,
  error,
}: {
  id: string;
  name: string;
  label: string;
  people: readonly PersonOption[];
  value: string;
  error?: string | undefined;
}) {
  const known = people.some((person) => person.value === value);
  return (
    <Field label={label} htmlFor={id} error={error}>
      <select
        id={id}
        name={name}
        defaultValue={known ? value : ""}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, { error })}
        className={inputClasses}
      >
        {known ? null : <option value="">Escolha uma pessoa</option>}
        {people.map((person) => (
          <option key={person.value} value={person.value}>
            {person.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/**
 * Lançar e editar gasto. A validação de verdade é a do domínio, no servidor.
 * A cotação só aparece quando a moeda do gasto não é a da viagem; ela vem preenchida com a última que o
 * grupo usou para aquela moeda, e a tela diz isso: não é cotação oficial.
 */
export function ExpenseForm({
  action,
  baseCurrency,
  people,
  lastRates,
  defaults,
  hidden,
  submitLabel,
  pendingLabel,
}: {
  action: (state: ExpenseFormState, form: FormData) => Promise<ExpenseFormState>;
  baseCurrency: CurrencyCode;
  people: readonly PersonOption[];
  /** Última cotação usada nesta viagem, por moeda ("1.5234"). */
  lastRates: Readonly<Record<string, string>>;
  defaults: ExpenseFormValues;
  hidden: Record<string, string>;
  submitLabel: string;
  pendingLabel: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const ref = useResultFocus<HTMLFormElement>(state);
  const answer = useAnswerKey(state);
  const values = { ...defaults, ...state.values };
  const errorOf = (name: ExpenseField) => (state.field === name ? state.error : undefined);
  const invalid = (name: ExpenseField) => (state.field === name ? true : undefined);

  // Moeda, valor e cotação alimentam a prévia da conversão.
  const [currency, setCurrency] = useState(values.currency);
  const [amount, setAmount] = useState(values.amount);
  const [rate, setRate] = useState(values.rate);
  // Depois de cada resposta, o React limpa o formulário e os campos voltam ao que foi enviado:
  // a prévia acompanha (ajuste durante a renderização, sem efeito).
  const [answered, setAnswered] = useState(state);
  if (answered !== state) {
    setAnswered(state);
    if (state.values !== undefined) {
      setCurrency(state.values.currency);
      setAmount(state.values.amount);
      setRate(state.values.rate);
    }
  }

  const rateDefault = (code: string) => (code === values.currency && values.rate !== "" ? values.rate : rateInputValue(lastRates[code] ?? ""));
  const foreign = currency !== baseCurrency;
  const suggested = foreign && lastRates[currency] !== undefined;
  const preview = convertedPreview(amount, currency, rate, baseCurrency);
  const rateHint = suggested
    ? "Preenchida com a última cotação usada nesta viagem. Confira no recibo do cartão ou no app do banco."
    : `Quanto vale 1 ${currency} em ${baseCurrency}. Veja no recibo do cartão, no app do banco ou na casa de câmbio.`;
  const splitError = errorOf("split");

  return (
    <form key={answer} ref={ref} action={formAction} className="flex flex-col gap-4" noValidate>
      <Hidden fields={hidden} />
      <FormError error={state.error} field={state.field} />

      <Field label="Descrição" htmlFor="expense-description" hint={DESCRIPTION_HINT} error={errorOf("description")}>
        <input
          id="expense-description"
          name="description"
          maxLength={120}
          required
          autoComplete="off"
          defaultValue={values.description}
          aria-invalid={invalid("description")}
          aria-describedby={describedBy("expense-description", { hint: DESCRIPTION_HINT, error: errorOf("description") })}
          className={inputClasses}
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor" htmlFor="expense-amount" error={errorOf("amount")}>
            <input
              id="expense-amount"
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              required
              defaultValue={values.amount}
              onChange={(event) => setAmount(event.target.value)}
              aria-invalid={invalid("amount")}
              aria-describedby={errorOf("amount") ? "expense-amount-error" : "expense-amount-hint"}
              className={inputClasses}
            />
          </Field>
          <Field label="Moeda" htmlFor="expense-currency" error={errorOf("currency")}>
            <select
              id="expense-currency"
              name="currency"
              defaultValue={values.currency}
              onChange={(event) => {
                setCurrency(event.target.value);
                setRate(rateDefault(event.target.value));
              }}
              aria-invalid={invalid("currency")}
              aria-describedby={describedBy("expense-currency", { error: errorOf("currency") })}
              className={inputClasses}
            >
              {currencyOptions.map(({ code, name }) => (
                <option key={code} value={code}>
                  {code} · {name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <p id="expense-amount-hint" className="text-xs text-fg-muted">
          {AMOUNT_HINT}
        </p>
      </div>

      {foreign ? (
        <div className="flex flex-col gap-1.5">
          <Field label={`Cotação: 1 ${currency} em ${baseCurrency}`} htmlFor="expense-rate" hint={rateHint} error={errorOf("rate")}>
            <input
              key={currency}
              id="expense-rate"
              name="rate"
              inputMode="decimal"
              autoComplete="off"
              defaultValue={rateDefault(currency)}
              onChange={(event) => setRate(event.target.value)}
              aria-invalid={invalid("rate")}
              aria-describedby={`${describedBy("expense-rate", { hint: rateHint, error: errorOf("rate") })} expense-rate-preview`}
              className={inputClasses}
            />
          </Field>
          <p id="expense-rate-preview" className="text-sm text-fg-secondary">
            {preview ? `Na moeda da viagem: ${preview}` : ""}
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Data" htmlFor="expense-date" error={errorOf("spentOn")}>
          <input
            id="expense-date"
            name="spentOn"
            type="date"
            required
            defaultValue={values.spentOn}
            aria-invalid={invalid("spentOn")}
            aria-describedby={describedBy("expense-date", { error: errorOf("spentOn") })}
            className={inputClasses}
          />
        </Field>
        <Field label="Categoria" htmlFor="expense-category" error={errorOf("category")}>
          <select
            id="expense-category"
            name="category"
            defaultValue={values.category}
            aria-invalid={invalid("category")}
            aria-describedby={describedBy("expense-category", { error: errorOf("category") })}
            className={inputClasses}
          >
            {categoryOptions.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <PersonSelect id="expense-paid-by" name="paidBy" label="Quem pagou" people={people} value={values.paidBy} error={errorOf("paidBy")} />

      <fieldset className="flex flex-col gap-1.5" aria-describedby={splitError ? "expense-split-error" : "expense-split-hint"}>
        <legend className="text-sm font-semibold text-fg">Dividir igual entre</legend>
        <ul className="flex flex-col">
          {people.map((person) => (
            <li key={person.value}>
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  name="splitAmong"
                  value={person.value}
                  defaultChecked={values.splitAmong.includes(person.value)}
                  aria-invalid={splitError ? true : undefined}
                  className="size-5 accent-[var(--tp-action)]"
                />
                {person.label}
              </label>
            </li>
          ))}
        </ul>
        {splitError ? (
          <p id="expense-split-error" className="text-sm text-danger">
            {splitError}
          </p>
        ) : (
          <p id="expense-split-hint" className="text-xs text-fg-muted">
            {SPLIT_HINT}
          </p>
        )}
      </fieldset>

      <SubmitButton block pendingLabel={pendingLabel}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
}

/** Registrar que uma pessoa pagou a outra. O app só anota: dinheiro não passa por aqui. */
export function SettlementForm({
  action,
  baseCurrency,
  people,
  defaults,
  hidden,
  submitLabel,
  pendingLabel,
}: {
  action: (state: SettlementFormState, form: FormData) => Promise<SettlementFormState>;
  baseCurrency: CurrencyCode;
  people: readonly PersonOption[];
  defaults: SettlementFormValues;
  hidden: Record<string, string>;
  submitLabel: string;
  pendingLabel: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const ref = useResultFocus<HTMLFormElement>(state);
  const answer = useAnswerKey(state);
  const values = { ...defaults, ...state.values };
  const errorOf = (name: SettlementField) => (state.field === name ? state.error : undefined);
  const amountHint = `Na moeda da viagem (${baseCurrency}).`;

  return (
    <form key={answer} ref={ref} action={formAction} className="flex flex-col gap-4" noValidate>
      <Hidden fields={hidden} />
      <FormError error={state.error} field={state.field} />
      <div className="grid gap-3 sm:grid-cols-2">
        <PersonSelect id="settlement-from" name="from" label="Quem pagou" people={people} value={values.from} error={errorOf("from")} />
        <PersonSelect id="settlement-to" name="to" label="Quem recebeu" people={people} value={values.to} error={errorOf("to")} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor" htmlFor="settlement-amount" hint={amountHint} error={errorOf("amount")}>
          <input
            id="settlement-amount"
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            required
            defaultValue={values.amount}
            aria-invalid={errorOf("amount") ? true : undefined}
            aria-describedby={describedBy("settlement-amount", { hint: amountHint, error: errorOf("amount") })}
            className={inputClasses}
          />
        </Field>
        <Field label="Data" htmlFor="settlement-date" error={errorOf("spentOn")}>
          <input
            id="settlement-date"
            name="spentOn"
            type="date"
            required
            defaultValue={values.spentOn}
            aria-invalid={errorOf("spentOn") ? true : undefined}
            aria-describedby={describedBy("settlement-date", { error: errorOf("spentOn") })}
            className={inputClasses}
          />
        </Field>
      </div>
      <SubmitButton block pendingLabel={pendingLabel}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
}

export function BudgetForm({
  action,
  baseCurrency,
  defaultAmount,
  hidden,
}: {
  action: (state: BudgetFormState, form: FormData) => Promise<BudgetFormState>;
  baseCurrency: CurrencyCode;
  defaultAmount: string;
  hidden: Record<string, string>;
}) {
  const [state, formAction] = useActionState(action, {});
  const ref = useResultFocus<HTMLFormElement>(state);
  const error = state.field === "amount" ? state.error : undefined;
  const hint = `Total para a viagem toda, em ${baseCurrency}. É só uma meta: a tela de gastos mostra quanto já foi.`;
  return (
    <form ref={ref} action={formAction} className="flex flex-col gap-4" noValidate>
      <Hidden fields={hidden} />
      <FormError error={state.error} field={state.field} />
      <Field label="Orçamento" htmlFor="budget-amount" hint={hint} error={error}>
        <input
          id="budget-amount"
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          required
          defaultValue={state.values?.amount ?? defaultAmount}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy("budget-amount", { hint, error })}
          className={inputClasses}
        />
      </Field>
      <SubmitButton block>Salvar orçamento</SubmitButton>
    </form>
  );
}
