# ADR-0001 — Stack base

- **Status:** Proposta
- **Data:** 2026-11-28

## Contexto
Projeto do zero. Equipe pequena.
Requisitos: streaming de IA, dados relacionais (viagens, finanças, permissões), autenticação, arquivos, LGPD, região no Brasil.
A conta GitHub mostra experiência com Angular e .NET MAUI.

## Decisão
- TypeScript `strict` de ponta a ponta.
- Next.js 16 (App Router) + React 19 + Tailwind CSS 4 + shadcn/ui.
- Supabase (Postgres 17, Auth, Storage, Realtime, Queues, Cron) em sa-east-1.
- Vercel na região gru1.

## Alternativas
| Opção | Por que não |
|---|---|
| Angular + .NET | Viável e familiar. Duas linguagens; menos reuso entre web, mobile e backend; menos componentes prontos para interfaces de IA |
| Firebase | NoSQL complica finanças e permissões relacionais |
| Backend próprio (Node + Postgres gerenciado + Auth.js + S3) | Mais controle, mais operação. Reavaliar em escala |

## Consequências
- ✅ Pouca operação; RLS como segunda barreira; região São Paulo; saída possível (Postgres e open source).
- ⚠️ RLS exige disciplina e testes.
- ⚠️ Acoplamento ao Supabase Auth: isolar atrás de um módulo `auth` próprio.
- ⚠️ Custo da Vercel em escala: saída via container `standalone`.
