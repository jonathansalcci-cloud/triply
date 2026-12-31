import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  illustration,
  action,
}: {
  title: string;
  description?: string;
  illustration?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface px-6 py-10 text-center">
      {illustration}
      <h2 className="font-brand text-lg font-semibold text-fg">{title}</h2>
      {description ? <p className="max-w-sm text-sm text-fg-secondary">{description}</p> : null}
      {action}
    </div>
  );
}
