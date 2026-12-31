import { isInviteTokenFormat } from "@triply/core";
import { buttonClasses } from "@triply/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/form-controls";
import { Logo } from "@/components/logo";
import { Notice } from "@/components/notice";
import { message } from "@/lib/messages";
import { acceptInviteAction } from "@/server/actions/trips";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Convite", robots: { index: false } };

/** Entrar numa viagem pede um clique: abrir o link sozinho não muda nada. */
export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ erro?: string }>;
}) {
  const { token } = await params;
  const { erro } = await searchParams;
  // Link com formato impossível nem pede login: mostra logo que não vale.
  const wellFormed = isInviteTokenFormat(token);
  const error = wellFormed ? erro : "invite_invalid";
  const state = await getSession();
  if (!state.configured) redirect("/entrar");
  if (state.session === null && wellFormed) redirect(`/entrar?next=${encodeURIComponent(`/convite/${token}`)}`);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-6 px-5 py-10">
      <Logo />
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Convite para uma viagem</h1>
        <p className="text-fg-secondary">
          Alguém chamou você para planejar uma viagem na Triply. Ao entrar, você verá os destinos e as pessoas da viagem.
        </p>
      </div>
      {error ? (
        <Notice tone="danger">{message(error)}</Notice>
      ) : (
        <form action={acceptInviteAction}>
          <input type="hidden" name="token" value={token} />
          <SubmitButton block pendingLabel="Entrando…">
            Entrar na viagem
          </SubmitButton>
        </form>
      )}
      <Link href="/" className={buttonClasses({ variant: "ghost" })}>
        Agora não
      </Link>
    </main>
  );
}
