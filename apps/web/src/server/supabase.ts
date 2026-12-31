import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv, supabaseSettings } from "@/lib/env";
import { sessionCookieOptions } from "@/lib/session-cookies";

/**
 * Cliente do Supabase com o cookie de sessão do usuário (chave publicável + JWT).
 * Toda consulta passa pela RLS. Nunca usa a chave secreta.
 */
export async function createSupabaseServerClient() {
  if (supabaseSettings === null) return null;
  const cookieStore = await cookies();
  return createServerClient(supabaseSettings.url, supabaseSettings.publishableKey, {
    cookieOptions: sessionCookieOptions(publicEnv.NEXT_PUBLIC_APP_URL),
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components não gravam cookie; o proxy renova a sessão.
        }
      },
    },
  });
}
