/** Resultado tipado: erros de domínio viajam como valores, nunca como exceções genéricas. */
export type Result<T, E extends string = string> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });

export const err = <E extends string>(error: E): Result<never, E> => ({ ok: false, error });
