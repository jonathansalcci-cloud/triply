import { createHash, timingSafeEqual } from "node:crypto";

/*
 * Barreiras que o proxy aplica antes de qualquer página (docs/06).
 * Sem dependência do Next, para os testes rodarem direto no Node.
 */

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Pedido que muda dados vindo de outro site (item 12: barre pedidos forjados).
 * Mesma regra do CrossOriginProtection do Go: vale o Sec-Fetch-Site dos navegadores
 * atuais; sem ele, Origin precisa bater com o Host. Sem nenhum dos dois não é
 * navegador (curl, scripts), e então não há cookie de vítima para forjar.
 */
export function isCrossSiteWrite(method: string, headers: Headers): boolean {
  if (!UNSAFE_METHODS.has(method.toUpperCase())) return false;

  const site = headers.get("sec-fetch-site");
  if (site !== null) return site !== "same-origin" && site !== "none";

  const origin = headers.get("origin");
  if (origin === null) return false;
  const host = (headers.get("x-forwarded-host") ?? headers.get("host") ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  if (host === "") return true;
  try {
    return new URL(origin).host.toLowerCase() !== host;
  } catch {
    return true; // Origin "null": iframe isolado, arquivo local.
  }
}

export type StagingGate = "open" | "allowed" | "denied" | "misconfigured";

/** Senha curta não vale: o site de teste fica fechado até a variável ser corrigida. */
export const STAGING_MIN_PASSWORD = 16;

const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();

/**
 * Senha no site de teste (item 6). STAGING_BASIC_AUTH="usuario:senha" liga o bloqueio.
 * Sem senha padrão nem fraca (item 1). A comparação leva o mesmo tempo para qualquer tentativa.
 */
export function checkStagingAuth(setting: string | undefined, authorization: string | null): StagingGate {
  const expected = setting?.trim() ?? "";
  if (expected === "") return "open";

  const separator = expected.indexOf(":");
  if (separator < 1 || expected.length - separator - 1 < STAGING_MIN_PASSWORD) return "misconfigured";

  const match = /^Basic\s+([A-Za-z0-9+/]+={0,2})\s*$/i.exec(authorization ?? "");
  if (!match?.[1]) return "denied";
  const given = Buffer.from(match[1], "base64").toString("utf8");
  return timingSafeEqual(digest(given), digest(expected)) ? "allowed" : "denied";
}
