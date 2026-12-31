import { cn } from "@triply/ui";
import Image from "next/image";

/** Logotipo com a versão certa para cada tema (claro: texto azul-marinho; escuro: texto branco). */
export function Logo({ variant = "horizontal", className }: { variant?: "horizontal" | "symbol" | "vertical"; className?: string }) {
  if (variant === "symbol") {
    return <Image src="/brand/triply-symbol.svg" alt="Triply" width={40} height={40} className={className} />;
  }
  if (variant === "vertical") {
    return <Image src="/brand/triply-logo-vertical-dark-bg.svg" alt="Triply" width={128} height={160} className={className} priority />;
  }
  return (
    <span className={cn("inline-flex", className)}>
      <Image src="/brand/triply-logo-horizontal-light-bg.svg" alt="Triply" width={121} height={40} className="h-10 w-auto dark:hidden" />
      <Image src="/brand/triply-logo-horizontal-dark-bg.svg" alt="Triply" width={121} height={40} className="hidden h-10 w-auto dark:block" />
    </span>
  );
}
