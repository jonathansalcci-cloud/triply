import { cn } from "@triply/ui";
import type { ReactNode } from "react";

const tones = {
  info: "border-info/30 bg-info-bg text-fg",
  success: "border-success/30 bg-success-bg text-fg",
  danger: "border-danger/30 bg-danger-bg text-fg",
  ai: "border-ai-border bg-ai-bg text-fg",
} as const;

/**
 * Aviso em linha. Erro usa role="alert"; o resto, role="status".
 * `result`: resposta a um envio. Recebe o foco (useResultFocus) para o leitor de tela ler na hora.
 */
export function Notice({
  tone = "info",
  title,
  result = false,
  children,
}: {
  tone?: keyof typeof tones;
  title?: string;
  result?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      tabIndex={result ? -1 : undefined}
      data-result={result ? "" : undefined}
      className={cn("rounded-md border px-4 py-3 text-sm", tones[tone])}
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      <div className={title ? "mt-1 text-fg-secondary" : undefined}>{children}</div>
    </div>
  );
}
