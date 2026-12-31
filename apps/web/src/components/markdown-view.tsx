import { Fragment, type ReactNode } from "react";
import { inlineText, type Block, type Inline } from "@/lib/simple-markdown";

function renderInline(items: Inline[]): ReactNode {
  return items.map((item, index) => {
    switch (item.kind) {
      case "text":
        return <Fragment key={index}>{item.text}</Fragment>;
      case "strong":
        return (
          <strong key={index} className="font-semibold text-fg">
            {renderInline(item.children)}
          </strong>
        );
      case "link":
        return (
          <a key={index} href={item.href} className="font-semibold text-link underline">
            {item.text}
          </a>
        );
      case "placeholder":
        // Campo a preencher fica destacado na prévia. Em produção, a página nem chega a ser gerada.
        return (
          <mark key={index} className="rounded-sm bg-warning-bg px-1 text-warning">
            {item.text}
          </mark>
        );
    }
  });
}

/** Texto legal (política de privacidade) a partir dos blocos de lib/simple-markdown. */
export function MarkdownView({ blocks }: { blocks: Block[] }) {
  return (
    <div className="flex flex-col gap-3">
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "heading": {
            const content = renderInline(block.content);
            if (block.level === 1) {
              return (
                <h1 key={index} className="text-2xl font-bold">
                  {content}
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2 key={index} className="mt-4 text-lg font-semibold">
                  {content}
                </h2>
              );
            }
            return (
              <h3 key={index} className="mt-2 font-semibold">
                {content}
              </h3>
            );
          }
          case "paragraph":
            return (
              <p key={index} className="text-sm leading-6 text-fg-secondary">
                {renderInline(block.content)}
              </p>
            );
          case "list":
            return (
              <ul key={index} className="flex list-disc flex-col gap-1 pl-5 text-sm leading-6 text-fg-secondary">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{renderInline(item)}</li>
                ))}
              </ul>
            );
          case "table":
            // Tabela de dados pode rolar para o lado em tela estreita (WCAG 1.4.10 permite).
            // A área recebe foco para quem usa teclado conseguir rolar.
            return (
              <div
                key={index}
                role="region"
                aria-label={`Tabela: ${block.header.map(inlineText).join(", ")}`}
                tabIndex={0}
                className="overflow-x-auto rounded-md border border-line"
              >
                <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                  <thead className="bg-bg-subtle">
                    <tr>
                      {block.header.map((cell, cellIndex) => (
                        <th key={cellIndex} scope="col" className="px-3 py-2 font-semibold text-fg">
                          {renderInline(cell)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex} className="border-t border-line align-top">
                        {row.map((cell, cellIndex) =>
                          cellIndex === 0 ? (
                            <th key={cellIndex} scope="row" className="px-3 py-2 font-semibold text-fg">
                              {renderInline(cell)}
                            </th>
                          ) : (
                            <td key={cellIndex} className="px-3 py-2 text-fg-secondary">
                              {renderInline(cell)}
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}
