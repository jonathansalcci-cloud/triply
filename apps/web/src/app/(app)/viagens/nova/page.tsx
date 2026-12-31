import { getProfile } from "@triply/db";
import { Card } from "@triply/ui";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { TripForm } from "@/components/trip-forms";
import { createTripAction } from "@/server/actions/trips";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Nova viagem" };

export default async function NewTripPage() {
  const { supabase, user } = await requireSession("/viagens/nova");
  const profile = await getProfile(supabase, user.id);
  return (
    <>
      <BackLink href="/viagens">Viagens</BackLink>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Nova viagem</h1>
        <p className="text-sm text-fg-secondary">Destinos e pessoas você adiciona em seguida.</p>
      </div>
      <Card>
        <TripForm
          action={createTripAction}
          defaults={{ title: "", startDate: "", endDate: "", baseCurrency: profile?.homeCurrency ?? "BRL" }}
          submitLabel="Criar viagem"
        />
      </Card>
    </>
  );
}
