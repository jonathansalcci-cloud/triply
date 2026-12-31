import { NextResponse, type NextRequest } from "next/server";
import { appUrl } from "@/lib/env";
import { safeNext } from "@/lib/redirect";
import { createSupabaseServerClient } from "@/server/supabase";

/** Link (e não formulário) para o Google: a CSP form-action continua restrita ao próprio app. */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  const supabase = await createSupabaseServerClient();
  if (supabase === null) return NextResponse.redirect(appUrl("/entrar"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: appUrl(`/auth/callback?next=${encodeURIComponent(next)}`) },
  });
  if (error || !data.url) return NextResponse.redirect(appUrl("/entrar?erro=google"));
  return NextResponse.redirect(data.url);
}
