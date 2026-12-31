/**
 * Endereço público do app (links, retorno do login, cookies Secure).
 * NEXT_PUBLIC_APP_URL manda. Sem ela, na Vercel, vale o endereço que a própria Vercel dá:
 * o de produção do projeto (o domínio próprio, quando houver) ou, na prévia, o da branch.
 * Fora da Vercel e sem ela: undefined, e o app usa http://localhost:3000.
 */
export type AppUrlSource = {
  NEXT_PUBLIC_APP_URL?: string | undefined;
  NEXT_PUBLIC_VERCEL_ENV?: string | undefined;
  NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL?: string | undefined;
  NEXT_PUBLIC_VERCEL_BRANCH_URL?: string | undefined;
};

const filled = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? undefined : trimmed;
};

export function appUrlFromEnv(source: AppUrlSource): string | undefined {
  const explicit = filled(source.NEXT_PUBLIC_APP_URL);
  if (explicit) return explicit;

  const vercelEnv = filled(source.NEXT_PUBLIC_VERCEL_ENV);
  const host =
    vercelEnv === "production"
      ? filled(source.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL)
      : vercelEnv === "preview"
        ? filled(source.NEXT_PUBLIC_VERCEL_BRANCH_URL)
        : undefined;
  // A Vercel manda só o host, sem o https://.
  return host ? `https://${host.replace(/^https?:\/\//i, "")}` : undefined;
}
