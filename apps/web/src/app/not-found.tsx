import { buttonClasses } from "@triply/ui";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col items-start justify-center gap-4 px-5">
      <h1 className="text-2xl font-bold">Página não encontrada</h1>
      <p className="text-fg-secondary">O endereço pode estar errado, ou você não tem acesso a esta viagem.</p>
      <Link href="/" className={buttonClasses()}>
        Voltar ao início
      </Link>
    </main>
  );
}
