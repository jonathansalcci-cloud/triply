import { SUPPORTED_CURRENCIES } from "@triply/core";
import { Field, inputClasses } from "@triply/ui";
import { currencyName } from "@/lib/format";
import type { ProfileFormValues } from "@/lib/profile-input";

const TIMEZONE_HINT = "Define o que é hoje para contar os dias da viagem.";

/**
 * Campos do perfil, usados no Perfil e nas boas-vindas.
 * As listas usam key: um padrão novo (fuso do navegador, valores devolvidos) remonta o campo.
 */
export function ProfileFields({
  defaults,
  timezones,
  timezoneHint = TIMEZONE_HINT,
}: {
  defaults: ProfileFormValues;
  /** Vem do servidor: a lista de fusos do navegador pode ser diferente e quebrar a hidratação. */
  timezones: readonly string[];
  timezoneHint?: string;
}) {
  return (
    <>
      <Field label="Seu nome" htmlFor="displayName" hint="Aparece para quem viaja com você.">
        <input
          id="displayName"
          name="displayName"
          maxLength={80}
          autoComplete="name"
          defaultValue={defaults.displayName}
          aria-describedby="displayName-hint"
          className={inputClasses}
        />
      </Field>
      <Field label="Moeda de casa" htmlFor="homeCurrency" hint="Usada como padrão em viagens novas.">
        <select
          key={defaults.homeCurrency}
          id="homeCurrency"
          name="homeCurrency"
          defaultValue={defaults.homeCurrency}
          aria-describedby="homeCurrency-hint"
          className={inputClasses}
        >
          {SUPPORTED_CURRENCIES.map((code) => (
            <option key={code} value={code}>
              {currencyName(code)} ({code})
            </option>
          ))}
        </select>
      </Field>
      <Field label="Seu fuso horário" htmlFor="timezone" hint={timezoneHint}>
        <select
          key={defaults.timezone}
          id="timezone"
          name="timezone"
          defaultValue={defaults.timezone}
          aria-describedby="timezone-hint"
          className={inputClasses}
        >
          {timezones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </Field>
    </>
  );
}
