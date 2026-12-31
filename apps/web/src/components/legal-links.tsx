import { cn } from "@triply/ui";
import Link from "next/link";
import { POLICY_PATH, PRIVACY_EMAIL } from "@/lib/legal";

/**
 * Política e canal de privacidade (LGPD, art. 9º e 41), no pé das telas públicas.
 * `color` troca a cor do texto; em fundo escuro (boas-vindas): color="text-tp-ink-300".
 * `policy={false}` quando a tela já tem o link da política no texto.
 */
export function LegalLinks({ color = "text-fg-muted", policy = true }: { color?: string; policy?: boolean }) {
  return (
    <p className={cn("text-xs", color)}>
      {policy ? (
        <>
          <Link href={POLICY_PATH} className="underline">
            Política de privacidade
          </Link>
          {" · "}
        </>
      ) : null}
      {"Contato de privacidade: "}
      <a href={`mailto:${PRIVACY_EMAIL}`} className="underline">
        {PRIVACY_EMAIL}
      </a>
    </p>
  );
}
