import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findPlaceholders, inlineText, parseInline, parseMarkdown } from "../src/lib/simple-markdown";

describe("parseInline", () => {
  it("separa negrito, link e campo a preencher", () => {
    expect(parseInline("Escreva para **[e-mail]** ou veja [ANPD](https://www.gov.br/anpd).")).toEqual([
      { kind: "text", text: "Escreva para " },
      { kind: "strong", children: [{ kind: "placeholder", text: "[e-mail]" }] },
      { kind: "text", text: " ou veja " },
      { kind: "link", href: "https://www.gov.br/anpd", text: "ANPD" },
      { kind: "text", text: "." },
    ]);
  });

  it("não cria link perigoso nem para outro site por //", () => {
    for (const href of ["javascript:alert(1)", "//mal.com", "http://site.com", "data:text/html,x"]) {
      const parsed = parseInline(`[clique](${href})`);
      expect(parsed.some((item) => item.kind === "link")).toBe(false);
      expect(inlineText(parsed)).toBe(`[clique](${href})`);
    }
  });

  it("aceita caminho do próprio site e mailto", () => {
    expect(parseInline("[Política](/privacidade)")).toEqual([{ kind: "link", href: "/privacidade", text: "Política" }]);
    expect(parseInline("[e-mail](mailto:a@b.com)")).toEqual([{ kind: "link", href: "mailto:a@b.com", text: "e-mail" }]);
  });

  it("colchete com espaço antes do parêntese continua campo a preencher", () => {
    expect(parseInline("[nome] (CPF)")).toEqual([
      { kind: "placeholder", text: "[nome]" },
      { kind: "text", text: " (CPF)" },
    ]);
  });
});

describe("parseMarkdown", () => {
  it("lê títulos, listas, tabelas e parágrafos", () => {
    const blocks = parseMarkdown(["# Título", "", "- um", "- dois", "", "| A | B |", "|---|---|", "| 1 | 2 |", "", "Linha um", "linha dois"].join("\n"));
    expect(blocks.map((block) => block.kind)).toEqual(["heading", "list", "table", "paragraph"]);
    const paragraph = blocks[3];
    expect(paragraph?.kind === "paragraph" && inlineText(paragraph.content)).toBe("Linha um linha dois");
  });

  it("recusa tabela sem cabeçalho ou com colunas a menos", () => {
    expect(() => parseMarkdown("| A | B |\n| 1 | 2 |")).toThrow(/cabeçalho/);
    expect(() => parseMarkdown("| A | B |\n|---|---|\n| 1 |")).toThrow(/colunas/);
  });

  it("acha os campos a preencher, sem contar links", () => {
    const blocks = parseMarkdown("Fale com [e-mail]. Veja [ANPD](https://www.gov.br/anpd).\n\n| A | B |\n|---|---|\n| x | [7] dias |");
    expect(findPlaceholders(blocks)).toEqual(["[e-mail]", "[7]"]);
  });
});

describe("content/privacidade.md", () => {
  const source = readFileSync(fileURLToPath(new URL("../content/privacidade.md", import.meta.url)), "utf8");

  it("é lido sem erro e tem as seções da LGPD", () => {
    const blocks = parseMarkdown(source);
    const titles = blocks.flatMap((block) => (block.kind === "heading" ? [inlineText(block.content)] : []));
    for (const section of ["Quem cuida dos seus dados", "Seus direitos", "Por quanto tempo guardamos", "Com quem compartilhamos"]) {
      expect(titles.some((title) => title.includes(section))).toBe(true);
    }
  });
});
