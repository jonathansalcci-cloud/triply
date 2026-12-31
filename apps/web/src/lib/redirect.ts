/** Origem fictícia só para o parser de URL: nada sai daqui. */
const BASE = "http://triply.internal";

/** Um "next" maior que isso não é caminho de tela. */
const MAX_LENGTH = 2048;

/** Barra invertida, espaço de qualquer tipo e caracteres de controle (o navegador apaga tab e quebra de linha). */
const SUSPICIOUS = /[\\\s\p{Cc}]/u;

/**
 * Para onde voltar depois do login (docs/06, item 13: sem redirecionar à toa).
 * Só aceita caminhos do próprio app. Exemplos recusados: "//mal.com", "/\t/mal.com",
 * "/\\mal.com", "https://mal.com" e "/.//mal.com" (o parser transforma em "//mal.com").
 */
export function safeNext(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || value.length > MAX_LENGTH) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || SUSPICIOUS.test(value)) return fallback;

  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;

  const path = `${url.pathname}${url.search}${url.hash}`;
  // Pontos no caminho podem virar barra dupla depois de normalizados.
  if (!path.startsWith("/") || path.startsWith("//")) return fallback;
  return path;
}

/** Boas-vindas do primeiro acesso. */
export const ONBOARDING_PATH = "/comecar";

/**
 * Para onde ir depois do login. Quem ainda não passou pelas boas-vindas vai antes
 * para lá e depois segue para o destino (por exemplo, o convite que abriu).
 */
export function afterLoginPath(next: unknown, needsOnboarding: boolean): string {
  const target = safeNext(next);
  if (!needsOnboarding || target === ONBOARDING_PATH || target.startsWith(`${ONBOARDING_PATH}?`)) return target;
  return `${ONBOARDING_PATH}?next=${encodeURIComponent(target)}`;
}
