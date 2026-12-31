# ADR-0006 — Dados externos com proveniência

- **Status:** Proposta
- **Data:** 2026-11-28

## Contexto
O briefing proíbe dados inventados e "tempo real" falso.
Termos de provedores limitam cache e exibição.

## Decisão
- Toda resposta de integração usa envelope: `data`, `source`, `fetched_at`, `valid_until` (opcional), `attribution`.
- A interface exibe fonte e atualização.
- Cache por provedor, dentro dos termos.
- Previsão do tempo e média histórica rotuladas de forma distinta.
- Estimativa da IA sempre rotulada, com premissas.

## Alternativas
| Opção | Por que não |
|---|---|
| Dados externos sem metadados | Impede auditoria e engana o usuário sobre atualidade |
| Deixar a IA responder de memória | Alucinação de horários, preços e distâncias |

## Consequências
- ✅ Confiança e auditoria.
- ⚠️ Mais campos e mais interface.
- ⚠️ Algumas respostas mais lentas por limite de cache.
