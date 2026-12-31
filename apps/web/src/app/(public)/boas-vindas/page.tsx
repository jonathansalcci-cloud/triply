import { buttonClasses } from "@triply/ui";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { LegalLinks } from "@/components/legal-links";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Boas-vindas" };

export default function WelcomePage() {
  return (
    <main className="relative flex min-h-dvh flex-col justify-end overflow-hidden bg-tp-navy-950 text-white">
      <Image
        src="/photos/boas-vindas-morskie-oko.jpg"
        alt="Lago Morskie Oko e os Montes Tatra ao amanhecer"
        fill
        priority
        sizes="100vw"
        className="object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(8,21,46,0.55) 0%, rgba(8,21,46,0.05) 26%, rgba(8,21,46,0.3) 48%, rgba(8,21,46,0.97) 78%)",
        }}
      />
      <div className="relative mx-auto flex w-full max-w-[480px] flex-col items-center gap-5 px-6 pt-24 pb-8 text-center">
        <h1>
          <Logo variant="vertical" className="h-36 w-auto" />
        </h1>
        <p className="font-brand text-xl leading-7 font-semibold">
          Sonhe. Planeje. Explore.
          <br />
          <span style={{ background: "var(--tp-gradient-text-on-dark)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
            Viaje Melhor.
          </span>
        </p>
        <div className="flex w-full flex-col gap-2.5">
          <Link href="/entrar" className={buttonClasses({ block: true, className: "min-h-13" })}>
            Criar conta grátis
          </Link>
          <Link
            href="/entrar"
            className={buttonClasses({ variant: "secondary", block: true, className: "border-tp-navy-600 bg-transparent text-white hover:bg-white/10" })}
          >
            Já tenho conta
          </Link>
        </div>
        <p className="text-[11px] text-tp-ink-300">Foto: Aneta Pawska · CC BY 3.0 · Wikimedia Commons</p>
        <LegalLinks color="text-tp-ink-300" />
      </div>
    </main>
  );
}
