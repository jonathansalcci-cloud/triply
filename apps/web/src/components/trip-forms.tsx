"use client";

import { buttonClasses, describedBy, Field, inputClasses } from "@triply/ui";
import { useActionState } from "react";
import { currencyName } from "@/lib/format";
import { currencyOptions } from "@/lib/finance";
import {
  addParticipantAction,
  addStopAction,
  createInviteAction,
  type InlineFormState,
  type InviteFormState,
  type TripFormState,
} from "@/server/actions/trips";
import { CopyButton, SubmitButton, useAnswerKey, useResultFocus } from "./form-controls";
import { Notice } from "./notice";

export type TripFormValues = { title: string; startDate: string; endDate: string; baseCurrency: string };

/** Avisa o leitor de tela do que deu certo sem tirar o foco do lugar. Fica sempre na página (WCAG 4.1.3). */
function DoneStatus({ text }: { text?: string | undefined }) {
  return (
    <p role="status" className="sr-only">
      {text ?? ""}
    </p>
  );
}

/**
 * Criar e editar viagem. A validação de verdade é a do domínio, no servidor.
 * `currencyLocked`: a viagem já tem gastos ou orçamento, e a moeda não muda mais (o banco também trava).
 */
export function TripForm({
  action,
  defaults,
  hidden = {},
  submitLabel,
  currencyLocked = false,
}: {
  action: (state: TripFormState, form: FormData) => Promise<TripFormState>;
  defaults: TripFormValues;
  hidden?: Record<string, string>;
  submitLabel: string;
  currencyLocked?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const ref = useResultFocus<HTMLFormElement>(state);
  const answer = useAnswerKey(state);
  const values = { ...defaults, ...state.values };
  return (
    <form key={answer} ref={ref} action={formAction} className="flex flex-col gap-4" noValidate>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {state.error ? (
        <Notice tone="danger" result>
          {state.error}
        </Notice>
      ) : null}
      <Field label="Nome da viagem" htmlFor="title" hint="Ex.: Polônia em abril">
        <input
          id="title"
          name="title"
          maxLength={120}
          required
          autoComplete="off"
          defaultValue={values.title}
          aria-describedby="title-hint"
          className={inputClasses}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ida" htmlFor="startDate">
          <input id="startDate" name="startDate" type="date" defaultValue={values.startDate} aria-describedby="dates-hint" className={inputClasses} />
        </Field>
        <Field label="Volta" htmlFor="endDate">
          <input id="endDate" name="endDate" type="date" defaultValue={values.endDate} aria-describedby="dates-hint" className={inputClasses} />
        </Field>
      </div>
      <p id="dates-hint" className="-mt-2 text-xs text-fg-muted">
        Ainda sem datas? Deixe as duas em branco.
      </p>
      {currencyLocked ? (
        <div className="flex flex-col gap-1.5">
          <input type="hidden" name="baseCurrency" value={defaults.baseCurrency} />
          <p className="text-sm font-semibold">Moeda da viagem</p>
          <p>
            {currencyName(defaults.baseCurrency)} ({defaults.baseCurrency})
          </p>
          <p className="text-xs text-fg-muted">Já há gastos ou orçamento nesta moeda, então ela não muda mais.</p>
        </div>
      ) : (
        <Field label="Moeda da viagem" htmlFor="baseCurrency" hint="Os gastos serão somados nesta moeda.">
          <select
            id="baseCurrency"
            name="baseCurrency"
            defaultValue={values.baseCurrency}
            aria-describedby="baseCurrency-hint"
            className={inputClasses}
          >
            {currencyOptions.map(({ code, name }) => (
              <option key={code} value={code}>
                {name} ({code})
              </option>
            ))}
          </select>
        </Field>
      )}
      <SubmitButton block>{submitLabel}</SubmitButton>
    </form>
  );
}

/** Coleta mínima (LGPD): para organizar o grupo, um apelido basta. Vale também para crianças. */
const PARTICIPANT_HINT = "Pode ser só o primeiro nome ou um apelido.";

/** Transparência (LGPD, art. 14): a caixa é opcional e só gera o selo da lista. O campo diz isso. */
const MINOR_HINT = "Opcional. Só mostra o selo “Menor de idade” na lista, para o grupo lembrar de documentos e autorizações.";

export function ParticipantForm({ tripId }: { tripId: string }) {
  const [state, formAction] = useActionState<InlineFormState, FormData>(addParticipantAction, {});
  const ref = useResultFocus<HTMLFormElement>(state);
  return (
    <form ref={ref} action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="tripId" value={tripId} />
      <Field label="Nome de quem viaja" htmlFor="participant-name" hint={PARTICIPANT_HINT} error={state.error}>
        <input
          id="participant-name"
          name="name"
          maxLength={80}
          autoComplete="off"
          defaultValue={state.values?.name ?? ""}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={describedBy("participant-name", { hint: PARTICIPANT_HINT, error: state.error })}
          className={inputClasses}
        />
      </Field>
      <div className="flex flex-col gap-1">
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            name="isMinor"
            defaultChecked={state.values?.isMinor === "on"}
            aria-describedby="participant-minor-hint"
            className="size-5 accent-[var(--tp-action)]"
          />
          Menor de 18 anos
        </label>
        <p id="participant-minor-hint" className="pl-8 text-xs text-fg-muted">
          {MINOR_HINT}
        </p>
      </div>
      <SubmitButton variant="secondary" pendingLabel="Adicionando…">
        Adicionar pessoa
      </SubmitButton>
      <DoneStatus text={state.done} />
    </form>
  );
}

export function StopForm({ tripId, min, max }: { tripId: string; min?: string | undefined; max?: string | undefined }) {
  const [state, formAction] = useActionState<InlineFormState, FormData>(addStopAction, {});
  const ref = useResultFocus<HTMLFormElement>(state);
  return (
    <form ref={ref} action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="tripId" value={tripId} />
      {state.error ? (
        <Notice tone="danger" result>
          {state.error}
        </Notice>
      ) : null}
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Field label="Cidade ou lugar" htmlFor="stop-name">
          <input id="stop-name" name="name" maxLength={120} autoComplete="off" defaultValue={state.values?.name ?? ""} className={inputClasses} />
        </Field>
        <Field label="País" htmlFor="stop-country" hint="Ex.: PL">
          <input
            id="stop-country"
            name="countryCode"
            maxLength={2}
            autoCapitalize="characters"
            autoComplete="off"
            defaultValue={state.values?.countryCode ?? ""}
            aria-describedby="stop-country-hint"
            className={`${inputClasses} uppercase`}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Chegada" htmlFor="stop-arrive">
          <input id="stop-arrive" name="arriveOn" type="date" min={min} max={max} defaultValue={state.values?.arriveOn ?? ""} className={inputClasses} />
        </Field>
        <Field label="Saída" htmlFor="stop-leave">
          <input id="stop-leave" name="leaveOn" type="date" min={min} max={max} defaultValue={state.values?.leaveOn ?? ""} className={inputClasses} />
        </Field>
      </div>
      <SubmitButton variant="secondary" pendingLabel="Adicionando…">
        Adicionar destino
      </SubmitButton>
      <DoneStatus text={state.done} />
    </form>
  );
}

export function InviteForm({ tripId, tripTitle }: { tripId: string; tripTitle: string }) {
  const [state, formAction] = useActionState<InviteFormState, FormData>(createInviteAction, {});
  const ref = useResultFocus<HTMLDivElement>(state);
  const whatsapp = state.link
    ? `https://wa.me/?text=${encodeURIComponent(`Vem planejar a viagem "${tripTitle}" comigo na Triply: ${state.link}`)}`
    : null;
  return (
    <div ref={ref} className="flex flex-col gap-3">
      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="tripId" value={tripId} />
        <input type="hidden" name="expiresInDays" value="7" />
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-semibold">Quem entrar pelo link vai poder</legend>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="radio" name="role" value="viewer" defaultChecked className="size-5 accent-[var(--tp-action)]" />
            Ver a viagem
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="radio" name="role" value="editor" className="size-5 accent-[var(--tp-action)]" />
            Ver e editar
          </label>
        </fieldset>
        <SubmitButton variant="secondary" pendingLabel="Criando link…">
          Criar link de convite (vale 7 dias)
        </SubmitButton>
      </form>
      {state.error ? (
        <Notice tone="danger" result>
          {state.error}
        </Notice>
      ) : null}
      {state.link && whatsapp ? (
        <div tabIndex={-1} data-result="" className="flex flex-col gap-2 rounded-md border border-line bg-bg-subtle p-3">
          <p className="text-sm font-semibold">Link criado. Ele só aparece agora; guarde ou envie.</p>
          <p className="text-sm break-all text-fg-secondary">{state.link}</p>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={state.link} />
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClasses()}>
              Enviar pelo WhatsApp<span className="sr-only"> (abre em outra aba)</span>
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
