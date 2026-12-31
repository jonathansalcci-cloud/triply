"use client";

import { useActionState, useSyncExternalStore } from "react";
import type { ProfileFormValues } from "@/lib/profile-input";
import { finishOnboardingAction, type OnboardingState } from "@/server/actions/preferences";
import { SubmitButton, useResultFocus } from "./form-controls";
import { Notice } from "./notice";
import { ProfileFields } from "./profile-fields";

const neverChanges = () => () => {};
const browserTimeZone = (): string | null => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
};
const noTimeZoneOnServer = (): string | null => null;

/** Boas-vindas do primeiro acesso. O fuso vem do navegador, quando ele está na lista. */
export function OnboardingForm({
  next,
  defaults,
  timezones,
}: {
  next: string;
  defaults: ProfileFormValues;
  timezones: readonly string[];
}) {
  const [state, formAction] = useActionState<OnboardingState, FormData>(finishOnboardingAction, {});
  const ref = useResultFocus<HTMLFormElement>(state);
  // No servidor e na hidratação vale o padrão; logo depois, o fuso do navegador.
  const detected = useSyncExternalStore(neverChanges, browserTimeZone, noTimeZoneOnServer);
  const found = detected !== null && timezones.includes(detected) ? detected : null;
  const values = state.values ?? { ...defaults, timezone: found ?? defaults.timezone };

  return (
    <form ref={ref} action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {state.error ? (
        <Notice tone="danger" result>
          {state.error}
        </Notice>
      ) : null}
      <ProfileFields
        defaults={values}
        timezones={timezones}
        timezoneHint={found ? "Pegamos do seu aparelho. Define o que é hoje na contagem da viagem." : undefined}
      />
      <div className="flex flex-col gap-2">
        <SubmitButton block name="intent" value="save" pendingLabel="Salvando…">
          Começar a planejar
        </SubmitButton>
        <SubmitButton block variant="ghost" name="intent" value="skip" pendingLabel="Pulando…">
          Pular por agora
        </SubmitButton>
      </div>
    </form>
  );
}
