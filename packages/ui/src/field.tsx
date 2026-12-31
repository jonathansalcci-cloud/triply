import type { ReactNode } from "react";

export const inputClasses =
  "block w-full min-h-11 rounded-md border border-line-strong bg-surface px-3 text-base text-fg " +
  "placeholder:text-fg-muted aria-[invalid=true]:border-danger";

/** Rótulo, ajuda e erro ligados ao campo. O campo usa `describedBy(id, …)` em aria-describedby. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-fg">
        {label}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${htmlFor}-hint`} className="text-xs text-fg-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function describedBy(id: string, options: { hint?: string | undefined; error?: string | undefined }): string | undefined {
  if (options.error) return `${id}-error`;
  if (options.hint) return `${id}-hint`;
  return undefined;
}
