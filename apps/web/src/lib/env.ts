import { readPublicEnv, requireHttpsOutsideLocalhost, supabaseConfig } from "@triply/config/env";

// Referências literais: o Next só embute NEXT_PUBLIC_* escritas assim.
export const publicEnv = readPublicEnv({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
});

// docs/06, item 5 (HTTPS em tudo): build de produção com endereço http público nem sobe.
if (process.env.NODE_ENV === "production") requireHttpsOutsideLocalhost(publicEnv.NEXT_PUBLIC_APP_URL);

/** null enquanto o projeto Supabase não estiver ligado: o app mostra o aviso em vez de quebrar. */
export const supabaseSettings = supabaseConfig(publicEnv);

export const appUrl = (path: string) => new URL(path, publicEnv.NEXT_PUBLIC_APP_URL).toString();

/** Cookies só com Secure quando o app roda em https (localhost fica em http). */
export const secureCookies = publicEnv.NEXT_PUBLIC_APP_URL.startsWith("https://");
