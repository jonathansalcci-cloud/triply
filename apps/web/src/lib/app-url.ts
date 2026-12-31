import { appUrlFromEnv } from "@triply/config/app-url";

/**
 * Endereço público do app, ou undefined fora da Vercel sem NEXT_PUBLIC_APP_URL.
 * Referências literais: o Next só embute NEXT_PUBLIC_* escritas assim.
 * Sem Zod de propósito: o proxy também usa.
 */
export const configuredAppUrl = appUrlFromEnv({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_VERCEL_ENV: process.env.NEXT_PUBLIC_VERCEL_ENV,
  NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL,
  NEXT_PUBLIC_VERCEL_BRANCH_URL: process.env.NEXT_PUBLIC_VERCEL_BRANCH_URL,
});
