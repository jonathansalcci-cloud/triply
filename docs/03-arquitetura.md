# 03 — Arquitetura de software

## 1. Stack recomendada
| Camada | Escolha | Alternativas avaliadas | Motivo |
|---|---|---|---|
| Linguagem | TypeScript `strict` | C#/.NET, Python | Uma linguagem do banco à UI; SDKs de IA maduros; contratação |
| Web | Next.js 16 (App Router) + React 19 | Angular 20, React Router, SvelteKit | Server Components e streaming; ecossistema de componentes |
| UI | Tailwind CSS 4 + shadcn/ui (Radix) | MUI, Chakra | Acessível; código próprio, sem lock-in; tokens |
| Dados e identidade | Supabase: Postgres 17, Auth, Storage, Realtime, Queues, Cron | Neon + Auth.js + S3; Firebase | Pouca operação; RLS; região São Paulo; open source. Postgres porque viagens, finanças e permissões são relacionais |
| IA | Gateway próprio + SDKs oficiais | Vercel AI SDK, LangChain, Managed Agents | Controle do loop, confirmações, custos e cache ([04](04-arquitetura-ia.md)) |
| Hospedagem web | Vercel, região `gru1` (fixada em `apps/web/vercel.json`), Root Directory `apps/web` | Cloudflare, Fly.io, container próprio | Menor operação; saída via build `standalone` |
| Mobile | PWA agora; Expo depois | .NET MAUI, Flutter | Reuso de domínio e validação em TS ([ADR-0005](adr/0005-web-pwa-primeiro.md)) |
| Testes | Vitest, Playwright, testes SQL de RLS | Jest, Cypress | Rápidos; Playwright já instalado |
| Observabilidade | Sentry + logs estruturados + métricas de IA no banco | Datadog | Custo inicial baixo |

**Sobre Angular:** seu repositório Angular mostra familiaridade. Angular é viável.
Escolhi Next.js por três motivos: streaming de IA com Server Components, ecossistema maior de componentes acessíveis e mais profissionais React no mercado.
Se você for manter o frontend sozinho e preferir Angular, backend e IA não mudam. A decisão é sua ([ADR-0001](adr/0001-stack-base.md)).

## 2. Visão geral

```mermaid
flowchart TB
  subgraph Clientes
    W[Web / PWA<br/>Next.js]
    M[App nativo<br/>Expo - futuro]
  end
  subgraph Servidor["Servidor (Next.js na Vercel, gru1)"]
    API[API /api/v1<br/>+ Server Actions]
    ORQ[Orquestrador de IA]
    APP[Casos de uso<br/>packages/core]
    POL[Políticas e permissões]
    INT[Adaptadores de integração]
    GW[Gateway de modelos]
  end
  subgraph Supabase["Supabase (sa-east-1)"]
    AUTH[Auth]
    DB[(Postgres + RLS)]
    ST[Storage privado]
    Q[Queues + Cron]
  end
  subgraph Externos
    LLM[Anthropic / OpenAI]
    MAPS[Mapas, lugares, rotas]
    WX[Clima]
    FX[Câmbio]
  end
  W --> API
  M -.-> API
  W --> AUTH
  API --> APP
  API --> ORQ
  ORQ --> GW --> LLM
  ORQ --> APP
  APP --> POL
  APP --> DB
  APP --> ST
  APP --> INT
  INT --> MAPS
  INT --> WX
  INT --> FX
  Q --> APP
```

## 3. Princípio central: um caminho por regra
A IA não tem regra de negócio própria. Cada ferramenta chama o mesmo caso de uso que a interface chama.

```text
Formulário (UI) ──┐
                  ├──> Caso de uso ──> Política ──> Repositório ──> Postgres (RLS)
Ferramenta (IA) ──┘
```

- Validação, permissão e auditoria iguais para pessoa e IA.
- Testar o caso de uso testa as duas portas.

## 4. Camadas
| Camada | Responsabilidade | Proibido |
|---|---|---|
| Apresentação (`apps/web`) | Telas, rotas, estado de interface | Regra de negócio |
| Interface HTTP (`apps/web/src/server`) | Autenticar, validar entrada, chamar caso de uso | Acessar o banco direto |
| Casos de uso (`packages/core`) | Regras de negócio | Conhecer Next.js ou provedor de IA |
| Domínio (`packages/core/domain`) | Entidades, value objects (`Money`, `LocalDateTime`), invariantes | Fazer I/O |
| IA (`packages/ai`) | Orquestrador, contexto, memória, ferramentas, gateway | Contornar casos de uso |
| Infraestrutura (`packages/db`, `packages/integrations`) | Repositórios, clientes externos, cache | Decidir regra de negócio |

## 5. Estrutura do repositório

```text
travel-platform/
├─ apps/
│  └─ web/                 # Next.js: UI, rotas, API, Server Actions
├─ packages/
│  ├─ core/                # domínio + casos de uso (TS puro)
│  ├─ ai/                  # orquestrador, ferramentas, memória, gateway
│  ├─ db/                  # cliente Supabase, tipos gerados, repositórios
│  ├─ integrations/        # mapas, clima, câmbio (adaptadores + cache + proveniência)
│  ├─ ui/                  # design system: tokens + componentes
│  └─ config/              # tsconfig, eslint, schema de variáveis (zod)
├─ supabase/
│  ├─ migrations/          # única fonte do schema
│  ├─ tests/               # testes de RLS e funções
│  └─ seed.sql             # dados de desenvolvimento, explicitamente fictícios
├─ docs/
└─ .github/workflows/
```

Regras ([ADR-0007](adr/0007-monorepo.md)):
- `core` não depende de nenhum pacote. `web` compõe tudo.
- Nenhum app vazio criado antecipadamente (`apps/mobile` só quando começar).
- Turborepo só quando o tempo de build justificar.

## 6. Fluxos

### 6.1 Ação pela interface
1. Usuário autenticado (cookie httpOnly via @supabase/ssr).
2. Server Action ou rota `/api/v1` valida a entrada (Zod).
3. Caso de uso recebe `ctx`: `userId` + cliente Supabase com o JWT do usuário.
4. Política verifica o papel na viagem.
5. Repositório grava; RLS confirma o isolamento.
6. Auditoria registra a mudança.

### 6.2 Conversa com a IA
SSE → orquestrador → modelo → ferramentas (JWT do usuário) → propostas → confirmação → execução.
Detalhes em [04 §3](04-arquitetura-ia.md#3-ciclo-de-um-turno).

### 6.3 Trabalho assíncrono
Exemplos: plano completo, importação de e-mail, resumo de conversa, alertas de validade.
- Fila: Supabase Queues (pgmq) + Cron.
- Worker: rota protegida acionada por cron ou fila; serviço dedicado se a duração exigir.
- Identidade: job de usuário roda como o usuário (role `authenticated` + claims na transação). A RLS continua valendo.
- Reavaliar Inngest ou Trigger.dev se os fluxos ficarem complexos.

## 7. Ambientes
| Ambiente | Banco | App | Uso |
|---|---|---|---|
| Local | Postgres local (ou Supabase local) | `pnpm dev` | Desenvolvimento |
| Preview | Branch do Supabase | Preview da Vercel por PR | Revisão |
| Staging | Projeto Supabase próprio | Vercel | Testes finais com dados sintéticos |
| Produção | Supabase pago, com PITR | Vercel | Usuários reais |

Migrações só pelo CI; produção com aprovação. Nada de alteração manual no painel.

## 8. Planos e limites
- `plans` com limites tipados.
- `entitlements.check(userId, feature)` no servidor, dentro dos casos de uso.
- `usage_counters` por período, com incremento atômico.
- Provedor de pagamento só atualiza `subscriptions` ([07 §8](07-integracoes.md#8-pagamentos-fase-5)).

## 9. Observabilidade
| Sinal | Ferramenta | Regra |
|---|---|---|
| Erros | Sentry | Sem PII; sem conteúdo de conversa |
| Logs | JSON estruturado com `requestId` | Campos sensíveis redigidos |
| Métricas de IA | `ai_usage_events` + painel | Tokens, custo, latência e ferramentas por turno |
| Saúde | Checagem de disponibilidade + advisors do Supabase | Alertas |
| Rastreamento de IA | Spans por turno (contexto, modelo, ferramenta) | Conteúdo fica no banco do usuário, não no fornecedor |

## 10. Escalabilidade
- Camada web sem estado. Escala horizontal automática.
- Postgres: índices por `trip_id` e `user_id`; upgrade de compute; réplicas de leitura quando necessário.
- Tabelas de crescimento contínuo (mensagens, uso, auditoria): particionamento mensal quando o volume justificar.
- Cache de integrações dentro dos termos de uso.
- Gargalo previsto: custo e limite de taxa dos provedores de IA, não a infraestrutura ([04 §9](04-arquitetura-ia.md#9-custos-de-ia)).

## 11. Plano de saída
| Dependência | Saída |
|---|---|
| Vercel | Next.js `output: "standalone"` em container |
| Supabase | Postgres padrão + dump; Auth exportável; Storage compatível com S3; open source |
| Provedor de IA | Gateway com adaptadores; troca por configuração + benchmark |
| Mapas | Adaptador por provedor; atenção a termos que proíbem cache |

## 12. Padrões de código
- TypeScript `strict`. Sem `any` implícito.
- Zod em toda fronteira: HTTP, ferramentas de IA, integrações, variáveis de ambiente.
- Erros de domínio tipados. Nenhuma exceção genérica atravessa camadas.
- Componentes reutilizáveis em `packages/ui`.
- Testes obrigatórios: regras de negócio, permissões, finanças, ferramentas de IA.
- CI: tipos, lint, testes, varredura de segredos, auditoria de dependências.
