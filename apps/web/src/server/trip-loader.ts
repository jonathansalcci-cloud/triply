import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CurrencyCode } from "@triply/core";
import { SupabaseTripRepository } from "@triply/db";
import { cache } from "react";

/** Uma leitura da viagem por requisição: a página e o título da aba (generateMetadata) usam a mesma. */
export const loadTrip = cache((supabase: SupabaseClient, id: string) => new SupabaseTripRepository(supabase).get(id));

/** Atividades do roteiro, uma leitura por requisição. A RLS devolve lista vazia a quem não é da viagem. */
export const loadActivities = cache((supabase: SupabaseClient, id: string) => new SupabaseTripRepository(supabase).listActivities(id));

/** Gastos e acertos da viagem, uma leitura por requisição. */
export const loadExpenses = cache((supabase: SupabaseClient, id: string, baseCurrency: CurrencyCode) =>
  new SupabaseTripRepository(supabase).listExpenses(id, baseCurrency),
);

export const loadBudget = cache((supabase: SupabaseClient, id: string, baseCurrency: CurrencyCode) =>
  new SupabaseTripRepository(supabase).getBudget(id, baseCurrency),
);
