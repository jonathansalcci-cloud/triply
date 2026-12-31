"use client";

import { describedBy, Field, inputClasses } from "@triply/ui";
import { useActionState } from "react";
import { sendMagicLinkAction, type LoginState } from "@/server/actions/auth";
import { SubmitButton, useResultFocus } from "./form-controls";
import { Notice } from "./notice";

export function LoginForm({ next }: { next: string }) {
  const [state, formAction] = useActionState<LoginState, FormData>(sendMagicLinkAction, { status: "idle" });
  // A área fica a mesma quando o formulário vira o aviso de "confira seu e-mail": o foco vai para o aviso.
  const ref = useResultFocus<HTMLDivElement>(state);
  const error = state.status === "error" ? state.message : undefined;
  return (
    <div ref={ref}>
      {state.status === "sent" ? (
        <Notice tone="success" title="Confira seu e-mail" result>
          {state.message}
        </Notice>
      ) : (
        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <Field label="E-mail" htmlFor="email" error={error}>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              defaultValue={state.email ?? ""}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy("email", { error })}
              className={inputClasses}
            />
          </Field>
          <SubmitButton block pendingLabel="Enviando…">
            Receber link de acesso
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
