import { readPublicEnv, requireHttpsOutsideLocalhost, supabaseConfig } from "@triply/config/env";
import { configuredAppUrl } from "./app-url";

// Referências literais: o Next só embute NEXT_PUBLIC_* escritas assim.
export const publicEnv = readPublicEnv({
  NEXT_PUBLIC_APP_URL: configuredAppUrl,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
});

if (process.env.NODE_ENV === "production") {
  // Na Vercel, sem endereço nenhum, o app acharia que mora em localhost: login e links quebrariam.
  if (process.env.VERCEL === "1" && configuredAppUrl === undefined) {
    throw new Error("Na Vercel, defina NEXT_PUBLIC_APP_URL (ou ligue as variáveis de sistema da Vercel).");
  }
  // docs/06, item 5 (HTTPS em tudo): build de produção com endereço http público nem sobe.
  requireHttpsOutsideLocalhost(publicEnv.NEXT_PUBLIC_APP_URL);
}

/** null enquanto o projeto Supabase não estiver ligado: o app mostra o aviso em vez de quebrar. */
export const supabaseSettings = supabaseConfig(publicEnv);

export const appUrl = (path: string) => new URL(path, publicEnv.NEXT_PUBLIC_APP_URL).toString();

/** Cookies só com Secure quando o app roda em https (localhost fica em http). */
export const secureCookies = publicEnv.NEXT_PUBLIC_APP_URL.startsWith("https://");
