# ADR-0007 — Monorepo com casos de uso compartilhados

- **Status:** Proposta
- **Data:** 2026-11-28

## Contexto
UI e IA devem usar as mesmas regras de negócio.
Haverá app nativo no futuro.

## Decisão
- pnpm workspaces: `apps/web`; `packages/core`, `ai`, `db`, `integrations`, `ui`, `config`.
- `core` não depende de nenhum pacote. `web` compõe tudo.
- Sem Turborepo até o tempo de build justificar.
- Nenhum app vazio criado antecipadamente.

## Alternativas
| Opção | Por que não |
|---|---|
| App único | Mais simples hoje; extrair depois é caro |
| Vários repositórios | Sincronização difícil para equipe pequena |

## Consequências
- ✅ Fronteiras claras; reuso direto no app nativo.
- ⚠️ Configuração inicial um pouco maior.
