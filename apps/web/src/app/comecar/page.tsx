import { getProfile } from "@triply/db";
import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { OnboardingForm } from "@/components/onboarding-form";
import { DEFAULT_TIMEZONE } from "@/lib/format";
import { ONBOARDING_PATH, safeNext } from "@/lib/redirect";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Boas-vindas", robots: { index: false } };

/** Primeiro acesso (Fase 1, item 3): nome, moeda e fuso. Dá para pular; depois, tudo muda no Perfil. */
export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const { supabase, user } = await requireSession(`${ONBOARDING_PATH}?next=${encodeURIComponent(next)}`);
  const profile = await getProfile(supabase, user.id);
  if (profile?.onboardedAt) redirect(next);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-6 px-5 py-10">
      <Logo />
      <div className="flex items-center gap-4">
        <Image src="/brand/companion-feliz.svg" alt="" width={64} height={64} priority />
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold">Boas-vindas à Triply!</h1>
          <p className="text-fg-secondary">Três detalhes e você já pode planejar.</p>
        </div>
      </div>
      <OnboardingForm
        next={next}
        defaults={{
          displayName: profile?.displayName ?? "",
          homeCurrency: profile?.homeCurrency ?? "BRL",
          timezone: profile?.timezone ?? DEFAULT_TIMEZONE,
        }}
        timezones={Intl.supportedValuesOf("timeZone")}
      />
      <p className="text-xs text-fg-muted">Dá para mudar tudo depois, no Perfil.</p>
    </main>
  );
}
