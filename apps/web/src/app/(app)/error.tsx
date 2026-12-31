"use client";

import { Button } from "@triply/ui";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-line bg-surface p-5">
      <h1 className="text-lg font-semibold">Algo deu errado</h1>
      <p className="text-sm text-fg-secondary">Não conseguimos carregar esta parte agora. Nada foi alterado.</p>
      <Button onClick={reset}>Tentar de novo</Button>
    </div>
  );
}
