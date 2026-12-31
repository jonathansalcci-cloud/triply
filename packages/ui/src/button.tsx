import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 font-brand text-sm font-semibold " +
  "transition-colors duration-150 select-none disabled:cursor-not-allowed disabled:opacity-60";

// Toda variante tem borda, nem que transparente: no modo de alto contraste do Windows ela vira o contorno do botão.
const variants: Record<ButtonVariant, string> = {
  primary: "border border-transparent bg-action text-on-action hover:bg-action-hover active:bg-action-pressed",
  secondary: "border border-line-strong bg-surface text-fg hover:bg-bg-subtle",
  ghost: "border border-transparent text-fg-secondary hover:bg-bg-subtle hover:text-fg",
  danger: "border border-danger bg-surface text-danger hover:bg-danger-bg",
};

/** Classes de botão, para usar também em links (ex.: <Link className={buttonClasses()}>). Altura mínima de 44 px. */
export function buttonClasses(options: { variant?: ButtonVariant; block?: boolean; className?: string } = {}): string {
  const { variant = "primary", block = false, className } = options;
  return cn(base, variants[variant], block && "w-full", className);
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; block?: boolean };

export function Button({ variant, block, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses({ variant, block, className })} {...props} />;
}
