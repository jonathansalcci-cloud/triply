import { buttonClasses } from "@triply/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Conta apagada", robots: { index: false, follow: false } };

export default function AccountDeletedPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center gap-4 px-5">
      <Logo />
      <h1 className="text-2xl font-bold">Sua conta foi apagada</h1>
      <p className="text-fg-secondary">Seus dados saíram do nosso banco agora. As cópias de segurança são substituídas em poucos dias.</p>
      <p className="text-sm text-fg-secondary">
        Se você entrava com o Google, também pode tirar o acesso da Triply na sua conta Google, em{" "}
        <a href="https://myaccount.google.com/connections" className="underline">
          myaccount.google.com/connections
        </a>
        .
      </p>
      <Link href="/boas-vindas" className={buttonClasses({ variant: "secondary" })}>
        Voltar ao início
      </Link>
    </main>
  );
}
