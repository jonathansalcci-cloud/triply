# 08 — Roadmap

## 1. Mudanças em relação ao briefing
1. Lugares, rotas, câmbio e clima entram junto dos módulos que dependem deles (Fase 3).
2. Beta fechado após o núcleo, antes de diário, cofre de arquivos e integrações comerciais.
3. Medição de custo de IA começa na Fase 2, não na 5.
4. Segurança e LGPD têm marcos em todas as fases.

## 2. Fases

### Fase 0 — Auditoria e planejamento ✅
Auditoria, diagnóstico, arquitetura, riscos, roadmap e ADRs.

### Fase 1 — Fundação
1. Repositório privado; monorepo pnpm; TypeScript strict; lint; CI (tipos, testes, varredura de segredos).
2. Projeto Supabase (sa-east-1); migrações; RLS com testes de isolamento.
3. Autenticação (e-mail + Google); sessão SSR; onboarding de perfil.
4. Domínio: `Money`, datas locais com fuso, agregado `Trip`, papéis. Com testes.
5. Viagens: criar, editar, duplicar, arquivar; destinos; participantes; membros (convite pela UI).
6. Shell do app: navegação, layout responsivo, PWA instalável, i18n pt-BR.
7. Design system v0: tokens neutros + componentes acessíveis.
8. Dashboard v0 com dados reais: próxima viagem, destino, contagem regressiva. Blocos de módulos futuros ausentes, não falsos.
9. Observabilidade e cabeçalhos de segurança.

**Saída:** CI verde · testes de RLS provando isolamento · preview publicado · docs atualizados · revisão de acessibilidade básica.

### Fase 2 — Inteligência central
1. Gateway de modelos: Anthropic + adaptador falso; OpenAI para benchmark.
2. Orquestrador, eventos SSE, limites.
3. Registro de ferramentas, motor de políticas, propostas com prévia e aprovação.
4. Ferramentas sobre viagens, destinos e participantes.
5. Conversas append-only; resumo de histórico.
6. Memória estruturada + tela "O que a IA sabe sobre mim".
7. Medição de uso e custo; cotas por plano (sem cobrança).
8. Assistente global na UI.
9. Conjunto de avaliação + benchmark de provedores.

**Saída:** IA cria e altera viagem só com aprovação · teste prova que a IA não acessa outra conta · custo por turno medido · ADR de provedor registrado.

### Fase 3 — Ecossistema
| Etapa | Entregas |
|---|---|
| 3a — núcleo | Roteiro por dia (feito em 2026-12-29, sem arrastar e soltar) → Finanças (feito em 2026-12-29: orçamento, despesas multimoeda com cotação informada, divisão igual e acertos; falta a cotação automática PTAX/BCE) → Checklist inteligente → Reservas manuais |
| 3b — exploração | Lugares e rotas (Google) e mapa → Planejador completo ([04 §7](04-arquitetura-ia.md#7-planejador-de-viagem)) → Clima |
| 3c — profundidade | Importação de reservas por e-mail/PDF → Cofre de documentos → Modo viagem (offline do dia, replanejamento) → Diário com mídia |

**Marco:** beta fechado ao fim da 3b.

### Fase 4 — Integrações comerciais
Transporte, hospedagem, passeios e eventos. Afiliados antes de reservas reais. Parecer jurídico (Cadastur, CDC) antes de vender.

### Fase 5 — Comercialização
Assinaturas, planos, analytics com consentimento, pentest, otimização de custo, app nativo (Expo) se validado, lançamento.

## 3. Pronto para começar (sem credencial externa)
- Monorepo, CI, domínio e testes.
- Schema e RLS em Postgres local.
- UI e design system neutro.
- Orquestrador com adaptador falso.

## 4. Depende de você ou de terceiros
| Item | Responsável | Quando |
|---|---|---|
| Repositório GitHub: público, por escolha sua (feito em 2026-12-31) | Você (ou autoriza a criação) | Antes da Fase 1 |
| Nome provisório; depois, marca | Você | Fase 1 (tokens neutros até lá) |
| Projeto Supabase dedicado (criado em 2026-12-31, em São Paulo) | Você autoriza (gratuito em dev) | Fase 1 |
| Conta Vercel | Você | Fase 1 (deploy) |
| E-mail transacional | Você | Fase 1 (antes de convidar testadores) |
| Chave Anthropic (e OpenAI para benchmark) | Você | Fase 2 |
| Google Cloud com faturamento | Você | Fase 3b |
| Jurídico: privacidade, termos, DPAs, RIPD | Advogado | Antes do beta |
| Provedor de pagamento | Você | Fase 5 |
| Liberação de hosts na rede do ambiente | Você aprova | A cada integração |

## 5. Definição de pronto
Testes passando · RLS testada · sem segredos no código · acessibilidade básica · docs e [11-progresso](11-progresso.md) atualizados · nenhum dado fictício na interface.
