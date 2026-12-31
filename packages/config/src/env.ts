import { z } from "zod";

/**
 * Variáveis públicas (vão para o navegador). Nada secreto aqui.
 * Valor vazio conta como ausente, para o app abrir sem Supabase configurado.
 */
const PublicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20).optional(),
});

export type PublicEnv = z.infer<typeof PublicEnvSchema>;

export type PublicEnvSource = {
  NEXT_PUBLIC_APP_URL?: string | undefined;
  NEXT_PUBLIC_SUPABASE_URL?: string | undefined;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string | undefined;
};

const blankToUndefined = (value: string | undefined) => (value === undefined || value.trim() === "" ? undefined : value.trim());

export function readPublicEnv(source: PublicEnvSource): PublicEnv {
  return PublicEnvSchema.parse({
    NEXT_PUBLIC_APP_URL: blankToUndefined(source.NEXT_PUBLIC_APP_URL),
    NEXT_PUBLIC_SUPABASE_URL: blankToUndefined(source.NEXT_PUBLIC_SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: blankToUndefined(source.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  });
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Fora do computador local, o app só roda em https (docs/06, item 5).
 * Lança erro na subida, para a configuração errada não chegar às pessoas.
 */
export function requireHttpsOutsideLocalhost(appUrl: string): void {
  const url = new URL(appUrl);
  if (url.protocol === "https:") return;
  if (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname)) return;
  throw new Error("NEXT_PUBLIC_APP_URL precisa usar https fora do computador local.");
}

/** Configuração do Supabase, ou null quando o projeto ainda não foi ligado. */
export function supabaseConfig(env: PublicEnv): { url: string; publishableKey: string } | null {
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return null;
  return { url: env.NEXT_PUBLIC_SUPABASE_URL, publishableKey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
}
