import { EmptyState } from "@triply/ui";
import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = { title: "Explorar" };

export default function ExplorePage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Explorar</h1>
      <EmptyState
        illustration={<Image src="/brand/companion-pensando.svg" alt="" width={72} height={72} />}
        title="Em construção"
        description="Lugares, horários, rotas e mapas chegam na Fase 3, sempre com dados reais e a fonte de cada informação."
      />
    </>
  );
}
