# 00 — Auditoria do ambiente (Fase 0)

- **Data:** 2026-11-28
- **Escopo:** diretório de trabalho, repositórios GitHub, Supabase, ferramentas, rede e conectores.
- **Status:** Concluída.

## 1. Resumo executivo
- Projeto começa do zero. Não há código, dados ou design reaproveitáveis.
- Não há identidade visual existente. Nada a preservar ainda.
- O ambiente suporta desenvolvimento TypeScript completo.
- **Bloqueio crítico:** não há repositório. O ambiente é efêmero; trabalho não versionado se perde.

## 2. Inventário

### 2.1 Diretório de trabalho
| Item | Resultado |
|---|---|
| Arquivos | 0 |
| Repositório git | Não |
| Logos, imagens, referências de design | Nenhum |

### 2.2 Repositórios GitHub da conta conectada
| Repositório | Conteúdo | Relação com este produto |
|---|---|---|
| `concursos-frontend` | App Angular 20 (concursos públicos) | Nenhuma |
| `MAUI` | App .NET MAUI (quiz) | Nenhuma |

- Nenhum código reaproveitável.
- Ambos são públicos. **O repositório deste produto deve ser privado.**
- Indicam familiaridade com Angular e C#. Considerado na escolha de stack ([ADR-0001](adr/0001-stack-base.md)).

### 2.3 Supabase
| Projetos | Regiões | Status |
|---|---|---|
| 3 | 1 em ca-central-1, 2 em sa-east-1 | Todos pausados |

- Nenhum identificado como deste produto. **Pendente confirmação.**
- Projeto pausado não permite inspecionar o schema sem restaurá-lo. Nada foi restaurado.
- Pausa por inatividade sugere plano gratuito. Produção exigirá plano pago (sem pausa, backups, PITR).

### 2.4 Ferramentas do ambiente de desenvolvimento
| Ferramenta | Versão | Observação |
|---|---|---|
| Node.js | 22.23.5 | OK |
| pnpm | 10.28.0 | Gerenciador recomendado |
| npm, yarn, bun | 10.9.9, 1.22.22, 1.4.4 | Disponíveis |
| Python | 3.13.18 | Scripts auxiliares |
| PostgreSQL (servidor e psql) | 16.15 | Permite banco local de testes. Supabase usa 17 |
| Extensões PG locais | pgcrypto, uuid-ossp, citext, pg_trgm, btree_gist | Sem pgTAP e sem pgvector |
| Docker | 29.9.3 | Cliente e `dockerd` instalados; daemon parado; `supabase start` não testado |
| Supabase CLI | Ausente | Instalável via npm (3.4.0) |
| Vercel CLI | Ausente | Instalável quando houver deploy |
| Playwright + Chromium | Pré-instalados | Testes ponta a ponta |
| git, gh | 2.43.0, 2.89.0 | OK |
| Recursos | 4 CPU, 15 GB RAM, ~60 GB livres | Suficiente |

### 2.5 Versões atuais das bibliotecas-chave (npm, 2026-11-28)
| Pacote | Versão |
|---|---|
| next | 16.4.6 |
| react | 19.3.1 |
| tailwindcss | 4.3.5 |
| @supabase/supabase-js | 2.119.2 |
| @supabase/ssr | 0.12.7 |
| supabase (CLI) | 3.4.0 |
| @anthropic-ai/sdk | 1.14.0 |
| openai | 7.65.0 |
| zod | 4.6.7 |
| vitest | 5.1.2 |
| @playwright/test | 1.65.1 |
| next-intl | 4.16.2 |
| decimal.js | 10.6.0 |

### 2.6 Rede do ambiente (política "limited")
| Destino | Resultado do teste | Impacto |
|---|---|---|
| Registros de pacotes (npm, PyPI) | Liberado | Instalação de dependências OK |
| api.anthropic.com | Alcançável | Fase 2 viável; falta credencial |
| *.googleapis.com | Alcançável | Mapas viáveis; falta credencial |
| api.openai.com | Bloqueado | Benchmark exige liberar o host |
| api.supabase.com | Bloqueado | A URL do projeto (`<ref>.supabase.co`) precisará ser liberada para o app local |
| api.open-meteo.com, olinda.bcb.gov.br | Bloqueados | Clima e câmbio exigem liberar hosts |

### 2.7 Conectores disponíveis na sessão
Supabase, GitHub, Figma, Miro, Google Drive e Notion.
Drive, Notion e Figma **não** foram vasculhados sem indicação. Se houver material de marca ou de produto, informe o link.

## 3. Diagnóstico
| # | Constatação | Consequência |
|---|---|---|
| D1 | Greenfield | Sem dívida técnica; liberdade de arquitetura |
| D2 | Sem identidade visual aprovada | Tokens neutros na Fase 1; marca só com aprovação |
| D3 | Ambiente efêmero e sem repositório | Criar repositório privado antes de qualquer código |
| D4 | Rede restrita | Cada integração exige liberação de host e credencial |
| D5 | Docker sem daemon | Testes de banco com Postgres local; Supabase local opcional |
| D6 | Supabase sem projeto deste produto | Criar projeto dedicado em sa-east-1 |

## 4. Análise crítica do briefing

### 4.1 O que está certo
- Uma IA central com ferramentas, não chatbots por módulo.
- Confirmação para operações sensíveis.
- Proibição de dados fictícios e de "tempo real" falso.
- Desenvolvimento em fases.
- Segurança e LGPD desde o início.

### 4.2 Onde discordo
| # | Ponto do briefing | Problema | Recomendação |
|---|---|---|---|
| 1 | Integrações só na Fase 4 | Exploração e rotas (Fase 3) dependem de dados reais. Sem integração, a IA inventa. | Lugares, rotas, câmbio e clima entram com os módulos que dependem deles (Fase 3). Fase 4 fica com transporte, hospedagem e eventos. |
| 2 | Dez módulos antes de lançar | Escopo de produto maduro. Risco de nunca lançar. | Beta fechado após o núcleo: viagens, roteiro, finanças, checklist, reservas manuais, exploração, planejador e IA. |
| 3 | Documentos sensíveis cedo | Passaporte e saúde exigem controles maduros. | Cofre de arquivos após endurecimento de segurança. Antes disso, só validade e últimos dígitos. |
| 4 | IA "estima custos" | Sem API de preços, é estimativa de memória. | Rotular como estimativa, com premissas. Nunca como cotação. |
| 5 | IA executa ações amplas | Amplia o dano de erros e de injeção de prompt. | Menor privilégio: a IA não exclui viagens, não compartilha dados, não paga nada. |
| 6 | Central de reservas | Reserva real exige parcerias; venda exige obrigações de agência (Cadastur, CDC). | Registro manual e importação de e-mail/PDF. Afiliados antes de booking. |
| 7 | "Excelente experiência mobile" desde já | App nativo antes de validar o produto custa caro. | Web responsiva + PWA primeiro. App nativo (Expo) depois. |
| 8 | Planos com IA generosa | Custo de IA por usuário pode superar a receita. | Medir custo desde a Fase 2. Limites por plano. Ver [04 §9](04-arquitetura-ia.md#9-custos-de-ia). |
| 9 | Exemplo "Polônia, 15 dias, R$ 10.000" | Falta dado crítico: passagens incluídas? Quantas pessoas? Saindo de onde? Quando? | A IA pergunta antes de planejar ([04 §7](04-arquitetura-ia.md#7-planejador-de-viagem)). |

## 5. Próximas ações
1. Criar repositório privado.
2. Criar projeto Supabase dedicado (sa-east-1; gratuito para desenvolvimento).
3. Definir nome provisório e, depois, a marca.
4. Aprovar a arquitetura e o roadmap revisado.
5. Iniciar a Fase 1 ([08](08-roadmap.md)).
