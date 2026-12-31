# Triply — nome provisório

Plataforma de viagens AI-First. Uma inteligência central planeja, organiza, acompanha e otimiza a viagem inteira.

**Status:** Fase 1 em andamento. Fundação do app pronta e testada; falta ligar o projeto Supabase.

- Documentação: [`docs/README.md`](docs/README.md)
- Kit de marca: [`brand/README.md`](brand/README.md)
- Decisões de arquitetura: [`docs/adr/`](docs/adr/README.md)
- Progresso: [`docs/11-progresso.md`](docs/11-progresso.md)

## Estrutura

| Pasta | O que tem |
|---|---|
| `apps/web` | App Next.js 16: telas, rotas, Server Actions, PWA |
| `packages/core` | Domínio e casos de uso em TypeScript puro (dinheiro, datas, viagens, permissões) |
| `packages/db` | Repositórios sobre o Supabase, sempre com o JWT do usuário |
| `packages/ui` | Design system: tokens Triply e componentes acessíveis |
| `packages/config` | tsconfig base e validação das variáveis de ambiente |
| `supabase/migrations` | Única fonte do schema, com RLS |
| `supabase/tests` | Testes de isolamento (RLS) em Postgres real |

## Rodar localmente

Requisitos: Node 22 e pnpm 10.

```bash
pnpm install
pnpm dev
```

Sem Supabase, o app abre as telas públicas e mostra o aviso de configuração. Para entrar e salvar viagens:

1. Crie um projeto Supabase (região São Paulo).
2. Aplique `supabase/migrations`.
3. Copie `.env.example` para `apps/web/.env.local` e preencha as variáveis públicas.

## Verificar

```bash
pnpm check            # tipos, lint e testes do domínio e do app
eval "$(bash scripts/db-local.sh)" && pnpm test:db   # migrações e RLS em Postgres local
pnpm build
```

## Convenções
- Documentação e interface: pt-BR.
- Código, identificadores e commits: inglês.
- Toda decisão estrutural vira ADR.
- Dinheiro só pelo `Money` (unidade menor em `bigint`); nunca `float`.
- Nenhum dado fictício na interface: sem integração, a tela diz que falta.
