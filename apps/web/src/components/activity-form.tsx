"use client";

import { describedBy, Field, inputClasses } from "@triply/ui";
import { useActionState } from "react";
import type { ActivityField, ActivityFormState, ActivityFormValues } from "@/server/actions/itinerary";
import { SubmitButton, useAnswerKey, useResultFocus } from "./form-controls";
import { Notice } from "./notice";

export type DayOption = { value: string; label: string };

const TITLE_HINT = "Ex.: Castelo de Wawel, almoço no mercado, trem para Varsóvia.";
const TIMES_HINT = "Opcional. Hora local do destino. Sem horário, a atividade fica no topo do dia.";
/** Coleta mínima (LGPD): o grupo todo lê as notas. Documento e saúde não entram aqui. */
const NOTES_HINT = "Opcional. Endereço, ingresso, o que levar. Todo o grupo vê; não ponha documentos nem saúde.";

/**
 * Nova atividade e edição. A validação de verdade é a do domínio, no servidor.
 * Erro de um campo aparece embaixo dele e leva o foco até lá; os outros, num aviso no topo.
 */
export function ActivityForm({
  action,
  days,
  defaults,
  hidden,
  submitLabel,
  pendingLabel,
}: {
  action: (state: ActivityFormState, form: FormData) => Promise<ActivityFormState>;
  days: readonly DayOption[];
  defaults: ActivityFormValues;
  hidden: Record<string, string>;
  submitLabel: string;
  pendingLabel: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const ref = useResultFocus<HTMLFormElement>(state);
  const answer = useAnswerKey(state);
  const values = { ...defaults, ...state.values };
  const errorOf = (name: ActivityField) => (state.field === name ? state.error : undefined);
  const invalid = (name: ActivityField) => (state.field === name ? true : undefined);
  // Dia fora da lista (a viagem mudou de data): a pessoa escolhe um dia novo.
  const chooseDay = !days.some((day) => day.value === values.localDate);
  const timesDescription = (name: "start" | "end", id: string) => (errorOf(name) ? `${id}-error` : "activity-times-hint");

  return (
    <form key={answer} ref={ref} action={formAction} className="flex flex-col gap-4" noValidate>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {state.error && state.field === undefined ? (
        <Notice tone="danger" result>
          {state.error}
        </Notice>
      ) : null}

      <Field label="Dia" htmlFor="activity-day" error={errorOf("day")}>
        <select
          id="activity-day"
          name="localDate"
          defaultValue={chooseDay ? "" : values.localDate}
          aria-invalid={invalid("day")}
          aria-describedby={describedBy("activity-day", { error: errorOf("day") })}
          className={inputClasses}
        >
          {chooseDay ? <option value="">Escolha um dia</option> : null}
          {days.map((day) => (
            <option key={day.value} value={day.value}>
              {day.label}
            </option>
          ))}
        </select>
      </Field>

      <Field label="O que vai fazer" htmlFor="activity-title" hint={TITLE_HINT} error={errorOf("title")}>
        <input
          id="activity-title"
          name="title"
          maxLength={120}
          required
          autoComplete="off"
          defaultValue={values.title}
          aria-invalid={invalid("title")}
          aria-describedby={describedBy("activity-title", { hint: TITLE_HINT, error: errorOf("title") })}
          className={inputClasses}
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Início" htmlFor="activity-start" error={errorOf("start")}>
            <input
              id="activity-start"
              name="startTime"
              type="time"
              defaultValue={values.startTime}
              aria-invalid={invalid("start")}
              aria-describedby={timesDescription("start", "activity-start")}
              className={inputClasses}
            />
          </Field>
          <Field label="Fim" htmlFor="activity-end" error={errorOf("end")}>
            <input
              id="activity-end"
              name="endTime"
              type="time"
              defaultValue={values.endTime}
              aria-invalid={invalid("end")}
              aria-describedby={timesDescription("end", "activity-end")}
              className={inputClasses}
            />
          </Field>
        </div>
        <p id="activity-times-hint" className="text-xs text-fg-muted">
          {TIMES_HINT}
        </p>
      </div>

      <Field label="Notas" htmlFor="activity-notes" hint={NOTES_HINT} error={errorOf("notes")}>
        <textarea
          id="activity-notes"
          name="notes"
          rows={4}
          maxLength={1000}
          defaultValue={values.notes}
          aria-invalid={invalid("notes")}
          aria-describedby={describedBy("activity-notes", { hint: NOTES_HINT, error: errorOf("notes") })}
          className={`${inputClasses} h-auto py-2`}
        />
      </Field>

      <SubmitButton block pendingLabel={pendingLabel}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
