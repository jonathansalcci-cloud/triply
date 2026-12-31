/**
 * Limite contra abuso estourado no banco (docs/06 §2, "Abuso").
 * - "limit_reached": teto de quantidade (ex.: 50 participantes por viagem).
 * - "rate_limited": ritmo demais em pouco tempo, ou erros demais seguidos (ex.: convites inválidos).
 * Os repositórios lançam este erro; a camada web transforma em mensagem.
 */
export type LimitKind = "limit_reached" | "rate_limited";

export class LimitError extends Error {
  constructor(readonly kind: LimitKind) {
    super(kind);
    this.name = "LimitError";
  }
}

export function isLimitError(error: unknown): error is LimitError {
  if (!(error instanceof Error) || error.name !== "LimitError") return false;
  const kind = (error as Partial<LimitError>).kind;
  return kind === "limit_reached" || kind === "rate_limited";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Identificadores vêm de formulários e URLs: tudo que não for UUID é tratado como "não existe". */
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
