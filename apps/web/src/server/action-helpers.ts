import "server-only";
import { err, isLimitError, type LimitKind, type Result } from "@triply/core";
import { securityEvent } from "./security-log";

/** Campo de formulário como texto. Arquivo ou campo ausente vira "". */
export const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * Limite do banco estourado (docs/06: tetos por lista, ritmo por hora, erros seguidos)
 * vira código de erro com mensagem na tela, em vez da página de erro, e fica no log.
 * Outros erros seguem adiante, inclusive o redirect do Next.
 */
export async function withLimits<T, E extends string>(action: string, run: () => Promise<Result<T, E>>): Promise<Result<T, E | LimitKind>> {
  try {
    return await run();
  } catch (error) {
    if (!isLimitError(error)) throw error;
    await securityEvent(error.kind, { action });
    return err(error.kind);
  }
}
