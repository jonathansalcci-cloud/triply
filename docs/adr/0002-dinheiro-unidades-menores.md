# ADR-0002 — Dinheiro em unidades menores

- **Status:** Proposta
- **Data:** 2026-11-28

## Contexto
Viagens internacionais, várias moedas, divisão de gastos.
O briefing proíbe ponto flutuante em finanças.
A API REST do Supabase serializa `numeric` como número JSON, que vira ponto flutuante no JavaScript.

## Decisão
- `amount_minor bigint` + `currency char(3)` (ISO 4217) + tabela de expoentes por moeda.
- Taxas em `numeric(20,10)`, trafegadas como texto. Conversões com biblioteca decimal (decimal.js) dentro do value object `Money`.
- Cada despesa congela taxa, fonte e data.
- Divisão pelo método do maior resto. Invariante testada: soma das partes = total.
- Spread e IOF parametrizados por meio de pagamento.

## Alternativas
| Opção | Por que não |
|---|---|
| `numeric(19,4)` em todos os valores | Perda de precisão na serialização JSON, salvo cuidado extra em cada consulta |
| `float` | Proibido; erro de arredondamento |

## Consequências
- ✅ Somas exatas em SQL e em TypeScript.
- ✅ Conversões auditáveis.
- ⚠️ Exibição sempre via `Money` (moedas com 0 ou 3 casas).
- ⚠️ Testes de propriedade obrigatórios para conversão e divisão.
