import { isCurrencyCode, isValidTimeZone, type CurrencyCode } from "@triply/core";

/** O que a pessoa digitou, para devolver à tela quando algo não passa. */
export type ProfileFormValues = { displayName: string; homeCurrency: string; timezone: string };

/** Perfil validado, pronto para o banco. */
export type ProfileInput = { displayName: string | null; homeCurrency: CurrencyCode; timezone: string };

const NAME_MAX = 80;

/**
 * Caracteres invisíveis num nome: controles e marcas de direção do texto.
 * Um nome não precisa deles, e eles servem para disfarçar nomes na lista do grupo.
 */
const INVISIBLE = /[\p{Cc}‎‏‪-‮⁦-⁩]/gu;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export function profileFormValues(form: FormData): ProfileFormValues {
  return {
    displayName: text(form, "displayName").slice(0, 200),
    homeCurrency: text(form, "homeCurrency").slice(0, 3),
    timezone: text(form, "timezone").slice(0, 64),
  };
}

/** Dados do perfil vindos de formulário (Perfil e boas-vindas). Nome vazio vira null; dado inválido, null. */
export function readProfileForm(form: FormData): ProfileInput | null {
  // Tab e quebra de linha viram espaço antes de sumirem os outros invisíveis.
  const displayName = text(form, "displayName").replace(/\s+/g, " ").replace(INVISIBLE, "").replace(/ {2,}/g, " ").trim();
  const homeCurrency = text(form, "homeCurrency");
  const timezone = text(form, "timezone");
  if (displayName.length > NAME_MAX || !isCurrencyCode(homeCurrency) || !isValidTimeZone(timezone)) return null;
  return {
    displayName: displayName === "" ? null : displayName,
    homeCurrency,
    // Grafia oficial do fuso ("america/sao_paulo" vira "America/Sao_Paulo").
    timezone: new Intl.DateTimeFormat("en-US", { timeZone: timezone }).resolvedOptions().timeZone,
  };
}
