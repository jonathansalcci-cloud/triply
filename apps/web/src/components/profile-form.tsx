"use client";

import { useActionState } from "react";
import type { ProfileFormValues } from "@/lib/profile-input";
import { updateProfileAction, type ProfileState } from "@/server/actions/preferences";
import { SubmitButton, useResultFocus } from "./form-controls";
import { Notice } from "./notice";
import { ProfileFields } from "./profile-fields";

export function ProfileForm({ defaults, timezones }: { defaults: ProfileFormValues; timezones: readonly string[] }) {
  const [state, formAction] = useActionState<ProfileState, FormData>(updateProfileAction, {});
  const ref = useResultFocus<HTMLFormElement>(state);
  return (
    <form ref={ref} action={formAction} className="flex flex-col gap-4">
      {state.error ? (
        <Notice tone="danger" result>
          {state.error}
        </Notice>
      ) : null}
      {state.savedAt ? (
        <Notice tone="success" result>
          Perfil salvo.
        </Notice>
      ) : null}
      <ProfileFields defaults={defaults} timezones={timezones} />
      <SubmitButton>Salvar perfil</SubmitButton>
    </form>
  );
}
