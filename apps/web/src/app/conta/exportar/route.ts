import { getProfile, SupabaseTripRepository } from "@triply/db";
import { NextResponse } from "next/server";
import { buildDataExport, type ExportTrip } from "@/lib/data-export";
import { appUrl } from "@/lib/env";
import { getSession } from "@/server/session";

/** Viagens lidas de 10 em 10: quem tem muitas não dispara centenas de consultas de uma vez. */
const BATCH = 10;

/** 303: o navegador abre a página seguinte com GET, sem reenviar o formulário. */
const goTo = (path: string) => NextResponse.redirect(appUrl(path), 303);

/**
 * Perfil > Privacidade > Baixar meus dados.
 * POST, não GET: pré-carregamento ou <img> de outro site não dispara o download, e o proxy barra POST de outro site.
 * Lê com o JWT da própria pessoa: a RLS garante que só sai o que ela já vê no app.
 */
export async function POST(): Promise<Response> {
  const state = await getSession();
  if (!state.configured) return goTo("/entrar");
  if (state.session === null) return goTo("/entrar?next=%2Fperfil");
  const { supabase, user } = state.session;

  try {
    const repository = new SupabaseTripRepository(supabase);
    const [profile, summaries] = await Promise.all([getProfile(supabase, user.id), repository.list()]);
    const trips: ExportTrip[] = [];
    for (let start = 0; start < summaries.length; start += BATCH) {
      const batch = await Promise.all(
        summaries.slice(start, start + BATCH).map(async (summary) => {
          const [trip, activities, expenses, budget] = await Promise.all([
            repository.get(summary.id),
            repository.listActivities(summary.id),
            repository.listExpenses(summary.id, summary.baseCurrency),
            repository.getBudget(summary.id, summary.baseCurrency),
          ]);
          return trip === null ? null : { ...trip, activities, expenses, budget };
        }),
      );
      for (const trip of batch) if (trip !== null) trips.push(trip);
    }

    const now = new Date();
    return new Response(JSON.stringify(buildDataExport({ user, profile, trips, now }), null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="triply-meus-dados-${now.toISOString().slice(0, 10)}.json"`,
        "cache-control": "no-store",
      },
    });
  } catch {
    return goTo("/perfil?erro=exportar");
  }
}
