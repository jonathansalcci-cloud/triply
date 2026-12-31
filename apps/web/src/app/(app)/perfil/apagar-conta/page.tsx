import { SupabaseTripRepository } from "@triply/db";
import { buttonClasses } from "@triply/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { DeleteAccountForm } from "@/components/delete-account-form";
import { POLICY_PATH, PRIVACY_EMAIL } from "@/lib/legal";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Apagar conta" };

const trips = (count: number) => (count === 1 ? "1 viagem" : `${count} viagens`);

/** Antes de apagar, mostra o que some e o que fica (LGPD, art. 9º: informação clara). */
export default async function DeleteAccountPage() {
  const { supabase } = await requireSession("/perfil/apagar-conta");
  const all = await new SupabaseTripRepository(supabase).list();
  const owned = all.filter((trip) => trip.myRole === "owner");
  const joined = all.length - owned.length;

  return (
    <>
      <BackLink href="/perfil">Perfil</BackLink>
      <h1 className="text-2xl font-bold">Apagar conta</h1>

      <section aria-labelledby="o-que-acontece" className="flex flex-col gap-2">
        <h2 id="o-que-acontece" className="text-lg font-semibold">
          O que acontece
        </h2>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-6 text-fg-secondary">
          <li>Seu login, seu perfil e suas preferências são apagados na hora.</li>
          {owned.length > 0 ? (
            <li>
              Você criou {trips(owned.length)}. Elas são apagadas também para quem você convidou:
              <ul className="mt-1 list-[circle] pl-5">
                {owned.map((trip) => (
                  <li key={trip.id} className="break-words">
                    {trip.title}
                  </li>
                ))}
              </ul>
            </li>
          ) : null}
          {joined > 0 ? (
            <li>
              Você sai de {trips(joined)} de outras pessoas. O nome que o organizador digitou na lista de quem viaja continua
              lá; você pode pedir a remoção.
            </li>
          ) : null}
          <li>
            As cópias de segurança são substituídas em poucos dias. Detalhes na{" "}
            <Link href={POLICY_PATH} className="underline">
              Política de privacidade
            </Link>
            .
          </li>
        </ul>
      </section>

      <form method="post" action="/conta/exportar">
        <button type="submit" className={buttonClasses({ variant: "secondary", block: true })}>
          Baixar meus dados antes
        </button>
      </form>

      <DeleteAccountForm />
      <p className="text-xs text-fg-muted">
        Se não der certo, peça por e-mail:{" "}
        <a href={`mailto:${PRIVACY_EMAIL}`} className="underline">
          {PRIVACY_EMAIL}
        </a>
        . Apagamos em até 15 dias.
      </p>
    </>
  );
}
