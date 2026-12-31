import { cn } from "./cn";

/** Cores com contraste de 4,5:1 ou mais para a inicial em branco. */
const palette = ["#7928FF", "#0074AD", "#B00F62", "#C2560A", "#15803D", "#3F0C94"];

function hash(text: string): number {
  let value = 0;
  for (const char of text) value = (value * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return value;
}

export function Avatar({ name, size = 36, className }: { name: string; size?: number; className?: string }) {
  const initial = (name.trim().charAt(0) || "?").toUpperCase();
  const color = palette[hash(name) % palette.length] ?? "#7928FF";
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-brand font-semibold text-white", className)}
      style={{ width: size, height: size, background: color, fontSize: Math.round(size * 0.4) }}
    >
      {initial}
    </span>
  );
}
