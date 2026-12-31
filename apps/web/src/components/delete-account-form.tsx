"use client";

import { describedBy, Field, inputClasses } from "@triply/ui";
import { useActionState } from "react";
import { deleteAccountAction, type DeleteAccountState } from "@/server/actions/account";
import { SubmitButton, useResultFocus } from "./form-controls";
import { Notice } from "./notice";

const HINT = "Não dá para desfazer.";

export function DeleteAccountForm() {
  const [state, formAction] = useActionState<DeleteAccountState, FormData>(deleteAccountAction, {});
  const ref = useResultFocus<HTMLFormElement>(state);
  return (
    <form ref={ref} action={formAction} className="flex flex-col gap-4">
      {state.error ? (
        <Notice tone="danger" result>
          {state.error}
        </Notice>
      ) : null}
      <Field label="Para confirmar, digite APAGAR" htmlFor="confirm" hint={HINT}>
        <input
          id="confirm"
          name="confirm"
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-describedby={describedBy("confirm", { hint: HINT })}
          className={inputClasses}
        />
      </Field>
      <SubmitButton variant="danger" pendingLabel="Apagando…">
        Apagar minha conta
      </SubmitButton>
    </form>
  );
}
