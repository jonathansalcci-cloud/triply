/**
 * Leitor de markdown mínimo para textos legais (política de privacidade).
 * Aceita: títulos (#, ##, ###), parágrafos, listas com "- ", tabelas com cabeçalho,
 * **negrito**, [texto](https://…) e [campo a preencher].
 * Não gera HTML: devolve blocos, e o React escapa todo o texto ao montar a página.
 * Tabela mal formada dá erro: melhor o build falhar do que publicar a política quebrada.
 */

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong"; children: Inline[] }
  | { kind: "link"; href: string; text: string }
  | { kind: "placeholder"; text: string };

export type Block =
  | { kind: "heading"; level: 1 | 2 | 3; content: Inline[] }
  | { kind: "paragraph"; content: Inline[] }
  | { kind: "list"; items: Inline[][] }
  | { kind: "table"; header: Inline[][]; rows: Inline[][][] };

/** Só https, mailto ou caminho do próprio site. Qualquer outro link vira texto. */
const SAFE_HREF = /^(https:\/\/|mailto:|\/(?!\/))/;
const TOKEN = /\*\*(.+?)\*\*|\[([^\]\n]+)\](?:\(([^)\s]+)\))?/g;
const HEADING = /^(#{1,3}) (.+)$/;
const TABLE_SEPARATOR = /^\|(\s*:?-{3,}:?\s*\|)+$/;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [whole, bold, label, href] = match;
    const index = match.index;
    if (index > last) out.push({ kind: "text", text: text.slice(last, index) });
    if (bold !== undefined) {
      out.push({ kind: "strong", children: parseInline(bold) });
    } else if (label !== undefined && href !== undefined) {
      out.push(SAFE_HREF.test(href) ? { kind: "link", href, text: label } : { kind: "text", text: whole });
    } else if (label !== undefined) {
      out.push({ kind: "placeholder", text: `[${label}]` });
    }
    last = index + whole.length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

function tableCells(row: string): Inline[][] {
  if (!row.endsWith("|")) throw new Error(`Linha de tabela sem "|" no fim: ${row}`);
  return row
    .slice(1, -1)
    .split("|")
    .map((cell) => parseInline(cell.trim()));
}

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n").map((line) => line.trim());
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) blocks.push({ kind: "paragraph", content: parseInline(paragraph.join(" ")) });
    paragraph = [];
  };
  /** Junta as linhas seguidas que começam com `prefix`, a partir de `start`. */
  const run = (start: number, prefix: string): string[] => {
    const found: string[] = [];
    for (let i = start; i < lines.length && (lines[i] ?? "").startsWith(prefix); i++) found.push(lines[i] ?? "");
    return found;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line === "") {
      flush();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      const level = (heading[1] ?? "#").length as 1 | 2 | 3;
      blocks.push({ kind: "heading", level, content: parseInline(heading[2] ?? "") });
      continue;
    }
    if (line.startsWith("- ")) {
      flush();
      const items = run(i, "- ");
      blocks.push({ kind: "list", items: items.map((item) => parseInline(item.slice(2))) });
      i += items.length - 1;
      continue;
    }
    if (line.startsWith("|")) {
      flush();
      const rows = run(i, "|");
      const [head, separator, ...body] = rows;
      if (head === undefined || separator === undefined || !TABLE_SEPARATOR.test(separator)) {
        throw new Error(`Tabela sem linha de cabeçalho: ${line}`);
      }
      const header = tableCells(head);
      const parsed = body.map(tableCells);
      const broken = parsed.find((row) => row.length !== header.length);
      if (broken) throw new Error(`Tabela com ${header.length} colunas no cabeçalho e ${broken.length} numa linha: ${line}`);
      blocks.push({ kind: "table", header, rows: parsed });
      i += rows.length - 1;
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return blocks;
}

function walk(items: Inline[], visit: (item: Inline) => void): void {
  for (const item of items) {
    visit(item);
    if (item.kind === "strong") walk(item.children, visit);
  }
}

function eachInline(blocks: Block[], visit: (item: Inline) => void): void {
  for (const block of blocks) {
    if (block.kind === "heading" || block.kind === "paragraph") walk(block.content, visit);
    else if (block.kind === "list") for (const item of block.items) walk(item, visit);
    else for (const cell of [...block.header, ...block.rows.flat()]) walk(cell, visit);
  }
}

/** Campos entre [colchetes] ainda sem preencher. Lista vazia = pronto para publicar. */
export function findPlaceholders(blocks: Block[]): string[] {
  const found = new Set<string>();
  eachInline(blocks, (item) => {
    if (item.kind === "placeholder") found.add(item.text);
  });
  return [...found];
}

/** Texto puro, para rótulos (aria-label) e títulos. */
export function inlineText(items: Inline[]): string {
  return items.map((item) => (item.kind === "strong" ? inlineText(item.children) : item.text)).join("");
}
