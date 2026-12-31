# 05 — Modelo de dados

## 1. Convenções
- Chave primária `uuid` (`gen_random_uuid()`).
- `created_at` e `updated_at` (`timestamptz`) em todas as tabelas.
- `deleted_at` (exclusão lógica) onde houver "desfazer" ou restauração.
- `version integer` para concorrência otimista (edição em grupo e propostas da IA).
- RLS habilitada em todas as tabelas. Negar por padrão.
- Nomes em inglês, `snake_case`.
- Schema só por migração versionada (`supabase/migrations`).

## 2. Dinheiro ([ADR-0002](adr/0002-dinheiro-unidades-menores.md))
- Valor em unidade menor: `amount_minor bigint` (centavos, groszy).
- Moeda: `currency char(3)` (ISO 4217) + tabela de expoentes (BRL 2, JPY 0, KWD 3).
- Taxa de câmbio: `numeric(20,10)`, trafegada como texto.
- Cada despesa congela: valor original, taxa, fonte, data da taxa e valor na moeda base da viagem. Hoje (2026-12-29) a taxa é a que a pessoa informa; fonte e data entram com a cotação automática ([07 §4](07-integracoes.md#4-câmbio)).
- Custo efetivo: spread e IOF por meio de pagamento, parametrizados. Alíquotas mudam por decreto; nunca fixas no código.
- Divisão: maior resto em unidade menor. Invariante: soma das partes = total.
- Cálculo monetário só pelo value object `Money`. Proibido `float`.

Por que não `numeric` nos valores? A API REST do Supabase serializa `numeric` como número JSON, que vira ponto flutuante no JavaScript. Inteiro em unidade menor é exato até 2^53.

## 3. Tempo e fuso horário
- Instantes em `timestamptz` (UTC).
- Eventos guardam o fuso IANA local (`tz`, ex.: `Europe/Warsaw`).
- Dia do roteiro = data local do destino, não do celular do usuário.
- Voo: partida e chegada com fusos próprios.
- Testes cobrem virada de fuso e horário de verão.

## 4. Diagrama

```mermaid
erDiagram
  profiles ||--o{ trip_members : participa
  trips ||--o{ trip_members : tem
  trips ||--o{ trip_participants : inclui
  trips ||--o{ trip_stops : destinos
  trips ||--o{ itinerary_items : roteiro
  trips ||--o| trip_budgets : orcamento
  trips ||--o{ expenses : gastos
  expenses ||--o{ expense_shares : divide
  trips ||--o{ reservations : reservas
  trips ||--o{ checklist_items : checklist
  trips ||--o{ journal_entries : diario
  profiles ||--o{ travel_documents : possui
  places ||--o{ itinerary_items : local
  profiles ||--o{ conversations : conversa
  conversations ||--o{ messages : contem
  conversations ||--o{ ai_actions : propoe
  profiles ||--o{ memory_items : memoria
  profiles ||--o{ ai_usage_events : consome
  profiles ||--o| subscriptions : assina
```

## 5. Tabelas

### 5.1 Identidade e acesso
| Tabela | Campos-chave | Observação |
|---|---|---|
| `profiles` | `id` (= `auth.users.id`), `display_name`, `locale`, `home_currency`, `timezone`, `onboarded_at` | 1:1 com o usuário. `onboarded_at` nulo = ainda não passou pelas boas-vindas |
| `trips` | `owner_id`, `title`, `status` (draft, planned, ongoing, completed, archived), `start_date`, `end_date`, `base_currency`, `version` | Raiz do agregado |
| `trip_members` | `trip_id`, `user_id`, `role` (owner, editor, viewer), `status` | Quem **acessa** a viagem |
| `trip_participants` | `trip_id`, `name`, `user_id` (opcional), `is_minor` | Quem **viaja**. Base da divisão de gastos |
| `trip_invites` | `trip_id`, `role` (editor, viewer), `token_hash`, `created_by`, `expires_at` (até 30 dias), `revoked_at`, `uses` | Convite por link. Só o hash SHA-256 do token fica no banco. Aceite pela função `accept_trip_invite` |

Membro ≠ participante. Uma criança viaja sem acessar o app.

### 5.2 Planejamento e roteiro
| Tabela | Campos-chave | Observação |
|---|---|---|
| `trip_stops` | `trip_id`, `name`, `country_code`, `place_id` (Fase 3b), `arrive_on`, `leave_on`, `position` | Destinos da viagem. Na Fase 1, nome e país digitados; o lugar real vem com a integração de mapas |
| `itinerary_items` | `trip_id`, `local_date`, `start_time`, `end_time`, `tz`, `title`, `place_id`, `category`, `priority`, `status` (planned, done, skipped), `position`, `source` (user, ai, import), `version` | Atividades por dia. **Feito (2026-12-29):** `trip_id`, `local_date`, `start_time`, `end_time`, `title`, `notes`, `position`, `version`. Ficam para depois: `tz` (Modo Hoje e reservas), `category`, `priority`, `status` (Modo Hoje), `source` (assistente), `place_id` (Fase 3b) |
| `places` | `provider`, `provider_place_id`, `name`, `lat`, `lng`, `country_code`, `fetched_at`, `attribution` | Cache dentro dos termos do provedor |
| `travel_legs` | `from_item_id`, `to_item_id`, `mode`, `distance_m`, `duration_s`, `provider`, `computed_at` | Sempre com proveniência |

### 5.3 Finanças
| Tabela | Campos-chave |
|---|---|
| `trip_budgets` | `trip_id`, `amount_minor` (na moeda da viagem), `version` |
| `budget_categories` | `trip_id`, `category`, `planned_minor` |
| `expenses` | `trip_id`, `kind` (expense, settlement), `description`, `amount_minor`, `currency`, `fx_rate`, `fx_source`, `fx_as_of`, `base_amount_minor`, `fees_minor`, `category`, `spent_on`, `paid_by`, `payment_method_id`, `source`, `version` |
| `expense_shares` | `expense_id`, `participant_id`, `share_minor` |
| `exchange_rates` | `base`, `quote`, `rate`, `source`, `as_of` |
| `payment_methods` | `user_id`, `kind` (credit_card, prepaid_card, cash, global_account), `fx_spread_bps`, `tax_rate_bps` |

**Feito (2026-12-29):** `trip_budgets` (um valor por viagem); `expenses` com `kind`, `description`, `category` (lodging, transport, food, activities, shopping, other), `spent_on`, `amount_minor`, `currency`, `fx_rate`, `base_amount_minor`, `paid_by`, `version`; `expense_shares` só com quem divide (divisão igual; as partes saem do `Money`, pelo maior resto, na ordem do id). Um acerto (`settlement`) anota que uma pessoa pagou a outra: entra nos saldos, não no total gasto. Ficam para depois: `fx_source`, `fx_as_of` e `exchange_rates` (cotação automática), `fees_minor` e `payment_methods` (custo efetivo), `budget_categories`, divisão por valor ou porcentagem (`share_minor`), `source` (importação).

### 5.4 Reservas, documentos, checklist e diário
| Tabela | Campos-chave | Observação |
|---|---|---|
| `reservations` | `trip_id`, `type` (flight, train, bus, lodging, car, tour, ticket, restaurant), `provider_name`, `confirmation_code`, `starts_at`, `ends_at`, `start_tz`, `end_tz`, `details` (jsonb validado por tipo), `price_minor`, `currency`, `status`, `source` (manual, email_import, integration) | Registro de reserva feita fora. Não é reserva real |
| `travel_documents` | `owner_id`, `holder_participant_id`, `type`, `issuing_country`, `number_last4`, `number_encrypted` (opcional), `expires_on`, `file_path` | Pertence à pessoa, não à viagem |
| `trip_documents` | `trip_id`, `document_id` | Vínculo com a viagem |
| `checklists`, `checklist_items` | `trip_id`, `title`, `category`, `assignee_participant_id`, `due_on`, `done_at`, `source` | — |
| `journal_entries`, `media` | `trip_id`, `author_id`, `local_date`, `place_id`, `text`, `rating` · `storage_path`, `kind`, `taken_at` | Localização EXIF removida no upload |

### 5.5 IA, uso, conta e conformidade
| Tabela | Campos-chave | Observação |
|---|---|---|
| `conversations` | `user_id`, `trip_id`, `title`, `summary` | — |
| `messages` | `conversation_id`, `role`, `content` (jsonb: blocos completos), `provider`, `model` | Append-only |
| `ai_actions` | `conversation_id`, `tool`, `params`, `params_hash`, `level`, `status` (proposed, approved, rejected, executed, failed, expired), `preview`, `idempotency_key`, `result`, `decided_at` | Propostas e execuções |
| `memory_items` | `user_id`, `trip_id`, `category`, `content`, `source` (user, ai_inferred), `status` (proposed, active, archived), `sensitivity`, `expires_at` | Memória visível ao usuário |
| `ai_usage_events` | `user_id`, `conversation_id`, `provider`, `model`, `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_write_tokens`, `cost_usd_micros`, `latency_ms` | Sem conteúdo |
| `plans`, `subscriptions`, `usage_counters` | Limites, status, período | — |
| `audit_log` | `actor` (user, ai, system), `user_id`, `action`, `entity`, `entity_id`, `diff` (mínimo) | Append-only |
| `notifications` | `user_id`, `type`, `payload`, `read_at` | — |
| `consents` | `user_id`, `purpose`, `policy_version`, `granted_at`, `revoked_at` | LGPD |

## 6. RLS
- Função `is_trip_member(trip_id, min_role)`: `security definer`, `search_path` vazio, `stable`.
- Ler: membro ativo. Escrever: `editor` ou acima. Administrar: `owner`.
- Dados pessoais (`travel_documents`, `memory_items`, `consents`, `payment_methods`): só o dono.
- `ai_usage_events` e `audit_log`: inserção pelo servidor; leitura do próprio usuário.
- Storage: caminhos `{user_id}/…` ou `{trip_id}/…`, com políticas equivalentes; URLs assinadas curtas.
- Cada tabela tem teste automatizado de isolamento.

### 6.1 Implementado na Fase 1 (`supabase/migrations/20261129200000_fase1_base.sql`)
- Tabelas: `currencies`, `profiles`, `trips`, `trip_members`, `trip_participants`, `trip_stops`, `trip_invites` (e `itinerary_items`, `expenses`, `expense_shares` e `trip_budgets`, abaixo).
- Visão `my_trips` (`security_invoker`): viagens do usuário com o papel dele.
- Funções: `is_trip_member`, `trip_member_list` (só o nome de exibição dos membros), `accept_trip_invite`, `duplicate_trip` e, nas finanças, `save_expense`.
- Gatilhos: perfil criado no cadastro; dono vira membro `owner`; `version` sobe a cada mudança; `owner_id` imutável; só o dono arquiva.
- Schema `private`, fora da API: funções auxiliares, limites, `audit_log` e `invite_attempts`. O usuário só executa `private.is_trip_member` (pela RLS).
- Privilégios mínimos: tudo revogado, depois GRANT por coluna. Ninguém altera `owner_id`, `version`, `uses` ou `user_id` pela API; `token_hash` nem é lido. Entrar numa viagem só por convite ou criando a viagem.
- Limites contra abuso (`private.limit_of`; erro `PT409` = teto, `PT429` = ritmo, com trava para pedidos simultâneos):

  | Limite | Valor |
  |---|---|
  | Viagens por dono / por pessoa (como membro) | 200 / 500 |
  | Viagens criadas por hora | 20 |
  | Membros e participantes por viagem | 50 cada |
  | Destinos por viagem | 100 |
  | Atividades do roteiro por viagem | 500 |
  | Gastos e acertos por viagem | 1.000 |
  | Convites ativos por viagem / criados por hora | 20 / 20 |
  | Convites errados antes do bloqueio de 15 min | 10 |

- Trilha de auditoria (`private.audit_log`, por gatilho): viagem criada, editada (só os nomes dos campos), arquivada, restaurada, apagada; membro entrou, saiu, mudou de papel; convite criado, revogado, errado. Sem conteúdo pessoal. `private.purge_security_data()` apaga tentativas com mais de 1 dia e auditoria com mais de 400 dias.
- Boas-vindas (`20261208120000_onboarding.sql`): coluna `profiles.onboarded_at`. Cada pessoa grava só a própria (GRANT por coluna + RLS do perfil). Só muda a experiência; não dá acesso a nada.
- LGPD (`20261228120000_lgpd_conta.sql`): sem `profiles.home_city` (nenhuma tela usava). Gatilho `on_auth_user_deleted`, depois de apagar em `auth.users`: a trilha perde o id da pessoa (vira nulo) e as tentativas de convite dela somem. Quem sai porque a conta ou a viagem foi apagada não gera `member.left`. Nenhuma função nova na API. Fluxo completo em [06 §4.2](06-seguranca-privacidade.md#42-exclusão-de-conta).
- Roteiro (`20261229120000_roteiro.sql`): tabela `itinerary_items`, com as mesmas regras de destinos (leitor lê; editor e dono escrevem). Horário de relógio local, sem fuso; fim só com início e depois dele; título de 1 a 120 caracteres; notas até 1.000. `version` sobe a cada mudança (salvar sobre versão velha não grava); `trip_id` não muda. Teto de 500 atividades por viagem. Sem coluna de autor: nada a limpar ao apagar a conta. "Dentro das datas da viagem" é regra do app; se a viagem mudar de data, o que ficou fora aparece à parte. `duplicate_trip` copia o roteiro (permissões da função mantidas).
- Finanças (`20261229200000_financas.sql`): `expenses`, `expense_shares` e `trip_budgets`, com as regras do roteiro (leitor lê; editor e dono escrevem; `version`; `trip_id` não muda). A função `save_expense` (`security invoker`: a RLS vale) grava o lançamento e a divisão juntos. O banco calcula `base_amount_minor` com o mesmo arredondamento do `Money` (meio para longe do zero) e põe cotação 1 quando o gasto já está na moeda da viagem; a API não grava esse valor. Regras conferidas na confirmação (gatilhos adiados): todo gasto tem ao menos uma pessoa na divisão; um acerto vai de uma pessoa para exatamente outra. Chaves compostas `(id, trip_id)` prendem quem pagou e quem divide à mesma viagem; quem aparece num gasto não sai de "quem viaja" (erro `23503`, a tela explica). A moeda da viagem trava depois do primeiro gasto ou do orçamento. Teto de 1.000 lançamentos por viagem; a lista vem em páginas de 500 (o Supabase corta respostas em 1.000 linhas). `duplicate_trip` copia o orçamento, não os gastos. Sem coluna de autor.
- Testes: `supabase/tests/rls.test.ts` (39 cenários: isolamento, papéis, colunas protegidas, convites, bloqueio por erros, limites, auditoria, privilégios do catálogo, acesso anônimo, boas-vindas, apagar a conta, roteiro, finanças).

## 7. Índices iniciais
`trip_members(user_id)` · `itinerary_items(trip_id, local_date, position)` · `expenses(trip_id, spent_on, created_at)` · `reservations(trip_id, starts_at)` · `messages(conversation_id, created_at)` · `ai_usage_events(user_id, created_at)` · `memory_items(user_id, status)`

## 8. Desfazer e histórico
- Mudança feita pela IA grava o estado anterior no `audit_log`. Base do "desfazer".
- Exclusão lógica com janela de restauração (ex.: 30 dias).
