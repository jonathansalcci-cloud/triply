import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { MarkdownView } from "@/components/markdown-view";
import { isProductionDeploy } from "@/lib/deploy";
import { PRIVACY_EMAIL } from "@/lib/legal";
import { findPlaceholders, parseMarkdown } from "@/lib/simple-markdown";

export const metadata: Metadata = { title: "Política de privacidade" };

/*
 * Um só texto: content/privacidade.md. Advogado e equipe editam o arquivo, não o código.
 * Lido uma vez, quando o servidor carrega esta página; o next.config.ts põe o arquivo no pacote do deploy.
 * A página é dinâmica, como as outras: a CSP com nonce e o tema escolhido no Perfil dependem do pedido.
 */
const blocks = parseMarkdown(readFileSync(path.join(process.cwd(), "content", "privacidade.md"), "utf8"));

// Campos a preencher ([colchetes]) não vão ao ar: em produção, o build falha aqui (e a página também).
// A mensagem diz o que fazer: preencher, ou marcar o deploy como site de teste.
const pending = [...findPlaceholders(blocks), ...(PRIVACY_EMAIL.includes("[") ? ["PRIVACY_EMAIL em lib/legal.ts"] : [])];
if (pending.length > 0 && isProductionDeploy()) {
  throw new Error(
    `Política de privacidade com campos a preencher: ${pending.join(", ")}. ` +
      "Preencha antes de lançar. Site de teste? Defina APP_ENV=teste na Vercel (docs/06 §8.4).",
  );
}

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-5 py-10">
      <BackLink href="/">Início</BackLink>
      <MarkdownView blocks={blocks} />
    </main>
  );
}
