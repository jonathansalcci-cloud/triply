import { buttonClasses } from "@triply/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LegalLinks } from "@/components/legal-links";
import { LoginForm } from "@/components/login-form";
import { Logo } from "@/components/logo";
import { Notice } from "@/components/notice";
import { SetupNotice } from "@/components/setup-notice";
import { POLICY_PATH } from "@/lib/legal";
import { safeNext } from "@/lib/redirect";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Entrar" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; erro?: string }> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const state = await getSession();
  if (state.configured && state.session) redirect(next);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-6 px-5 py-10">
      <Logo />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Entrar na Triply</h1>
        <p className="text-sm text-fg-secondary">Sem senha: enviamos um link de acesso para o seu e-mail.</p>
      </div>
      {params.erro === "link" ? <Notice tone="danger">O link de acesso venceu ou já foi usado. Peça um novo.</Notice> : null}
      {params.erro === "google" ? <Notice tone="danger">Não foi possível entrar com o Google agora. Tente pelo e-mail.</Notice> : null}
      {state.configured ? (
        <>
          <LoginForm next={next} />
          <div className="flex items-center gap-3 text-xs text-fg-muted">
            <span className="h-px flex-1 bg-line" />
            ou
            <span className="h-px flex-1 bg-line" />
          </div>
          <a href={`/auth/google?next=${encodeURIComponent(next)}`} className={buttonClasses({ variant: "secondary", block: true })}>
            Entrar com Google
          </a>
        </>
      ) : (
        <SetupNotice />
      )}
      <div className="flex flex-col gap-2 text-xs text-fg-muted">
        <p>
          Ao continuar, você confirma que tem 18 anos ou mais e que leu a{" "}
          <Link href={POLICY_PATH} className="underline">
            Política de privacidade
          </Link>
          .
        </p>
        <p>Só você e as pessoas que você convidar veem as suas viagens.</p>
        <LegalLinks policy={false} />
      </div>
    </main>
  );
}
