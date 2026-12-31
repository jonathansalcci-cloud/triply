import { EmptyState } from "@triply/ui";
import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = { title: "Assistente" };

export default function AssistantPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Assistente</h1>
      <EmptyState
        illustration={<Image src="/brand/companion-avatar.svg" alt="" width={72} height={72} />}
        title="Em construção"
        description="O assistente chega na Fase 2. Ele vai propor mudanças na viagem e só agir com a sua aprovação."
      />
    </>
  );
}
