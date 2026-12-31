# 04 — Arquitetura de IA

## 1. Objetivo
Uma única inteligência central.
Entende o ecossistema inteiro.
Consulta e altera dados por ferramentas tipadas, sempre com as permissões do usuário.
Não existe chatbot por módulo.

## 2. Componentes

```mermaid
flowchart LR
  U[Usuário] --> CHAT[Interface de conversa<br/>global e contextual]
  CHAT -->|SSE| ORQ[Orquestrador]
  ORQ --> CTX[Construtor de contexto]
  ORQ --> MEM[Memória estruturada]
  ORQ --> REG[Registro de ferramentas]
  ORQ --> GW[Gateway de modelos]
  REG --> POL[Motor de políticas<br/>níveis 0-3]
  POL --> PA[Ações pendentes<br/>propostas]
  REG --> UC[Casos de uso<br/>packages/core]
  UC --> DB[(Postgres + RLS)]
  REG --> EXT[Integrações<br/>com proveniência]
  GW --> A[Adaptador Anthropic]
  GW --> O[Adaptador OpenAI]
  GW --> F[Adaptador falso<br/>testes]
  ORQ --> MET[Medição de uso e custo]
```

| Componente | Responsabilidade |
|---|---|
| Orquestrador | Loop do turno: contexto → modelo → ferramentas → resposta. Limites de iteração, tempo e custo |
| Construtor de contexto | Monta o contexto mínimo suficiente, com orçamento de tokens por seção |
| Memória | Perfil, preferências, contexto da viagem, histórico, temporários. Visível e editável |
| Registro de ferramentas | Ferramentas tipadas com nível, escopo e sensibilidade |
| Motor de políticas | Decide: executar, propor (pedir confirmação) ou negar |
| Ações pendentes | Propostas congeladas. Executadas só após aprovação |
| Gateway de modelos | Interface única; adaptadores por provedor; rotas por tarefa |
| Medição | Tokens, custo, latência e cota por plano |

## 3. Ciclo de um turno
1. Cliente envia a mensagem (`POST /api/v1/ai/turns`; resposta em SSE). Viagem e tela abertas vão como dica, não como verdade.
2. Servidor autentica, verifica a cota e limita o tamanho.
3. Construtor monta o contexto (§4).
4. Gateway chama o modelo com as ferramentas.
5. Para cada chamada de ferramenta:
   1. valida parâmetros (Zod + schema estrito);
   2. executa com o JWT do usuário (RLS ativa);
   3. nível 0 executa; nível 1 executa se o usuário permitir, com desfazer; níveis 2–3 criam proposta e retornam `pending_confirmation`.
6. Resultados voltam ao modelo como **dados**, nunca como instruções. Máximo de iterações por turno (ex.: 8).
7. Resposta final em streaming. Cartões de ação renderizados a partir do banco.
8. Uso e custo registrados.

### 3.1 Eventos SSE
`text_delta` · `tool_started` · `tool_result` · `action_proposed` · `action_executed` · `action_failed` · `usage` · `done` · `error`

### 3.2 Garantia: a IA não diz que fez sem ter feito
- **Estrutural:** o status de cada ação vem de `ai_actions.status`, não do texto do modelo.
- **Contrato:** toda ferramenta retorna `status` (success, error, pending_confirmation, denied), `data` e `action_id`.
- **Instrução:** só afirmar conclusão após `success`.
- **Teste:** cenários de avaliação falham se o texto afirmar sucesso sem evento `action_executed`.

## 4. Contexto
| Seção | Conteúdo | Tokens (ref.) | Cache |
|---|---|---|---|
| Ferramentas | Definições em JSON Schema | ~5k | Sim |
| Sistema | Papel, regras, políticas, formato | ~3k | Sim |
| Perfil | Preferências permanentes | ~0,5k | Por sessão |
| Instantâneo da viagem | Datas, destinos, orçamento resumido, próximos itens, pendências | ~1,5k | Não |
| Memória relevante | Itens por categoria e viagem | ~0,5k | Não |
| Conversa | Últimos turnos + resumo dos antigos | ~2–4k | Incremental |

Regras:
- **Detalhe sob demanda.** O instantâneo resume; ferramentas buscam detalhes.
- **Prefixo estável primeiro** (ferramentas → sistema → mensagens). Data, hora e dados voláteis entram depois do último ponto de cache.
- **Nada de outros usuários.** Participantes aparecem pelo primeiro nome.
- **Documentos:** só tipo e status de validade. Nunca número. Nunca imagem.
- Se o número de ferramentas crescer muito, carregar definições sob demanda (busca de ferramentas).

## 5. Memória estruturada
| Tipo | Exemplo | Origem | Validade | Armazenamento |
|---|---|---|---|---|
| Perfil | Cidade de origem, moeda, idiomas | Usuário | Permanente | `profiles` |
| Preferência permanente | "Prefere caminhar", "vegetariano" | Usuário; IA com aviso | Permanente | `memory_items` |
| Contexto da viagem | Orçamento, destinos, prioridades | Dados do domínio | Vida da viagem | Tabelas do domínio |
| Histórico | Conversas e resumos | Sistema | Até exclusão ou fim da retenção | `conversations`, `messages` |
| Temporário | "Hoje estou cansado", "estou em Varsóvia" | Usuário | Expira | `memory_items.expires_at` |

Regras:
- A IA salva preferência **dita pelo usuário**, com aviso visível e "desfazer".
- Inferência vira **proposta**, não memória ativa.
- Turno que leu conteúdo externo não confiável não salva memória direto (evita injeção persistente).
- Categorias sensíveis (saúde, religião etc.): nunca inferir. Só com pedido explícito e consentimento registrado.
- Tela "O que a IA sabe sobre mim": ver, editar, excluir, exportar, desligar.
- Busca semântica (pgvector) só quando o volume justificar.

## 6. Ferramentas

### 6.1 Contrato
```ts
interface ToolDefinition<I, O> {
  name: string;                 // snake_case (compatível com Anthropic e OpenAI)
  description: string;          // escrita para o modelo
  input: z.ZodType<I>;          // vira JSON Schema estrito
  output: z.ZodType<O>;
  level: 0 | 1 | 2 | 3;         // nível de autorização
  scope: 'user' | 'trip';       // 'trip' exige ser membro da viagem
  sensitivity: 'normal' | 'personal' | 'sensitive'; // filtra o que volta ao modelo
  source: 'internal' | 'external';                  // externo exige fonte e data
  handler(ctx: ToolContext, input: I): Promise<ToolResult<O>>;
  preview?(ctx: ToolContext, input: I): Promise<ActionPreview>; // antes/depois
}
```

### 6.2 Níveis de autorização
| Nível | Tipo | Comportamento | Exemplos |
|---|---|---|---|
| 0 | Consulta | Executa direto | Ver viagem, orçamento, clima, rota |
| 1 | Alteração simples | Conforme configuração do usuário; sempre com desfazer | Marcar item do checklist, adicionar atividade, salvar preferência dita |
| 2 | Alteração relevante | Proposta + confirmação | Reorganizar dia, mudar datas, registrar ou editar despesa, remover atividade |
| 3 | Financeira ou irreversível | Confirmação explícita reforçada. **Indisponível no MVP** | Compra, reserva real, cancelamento com fornecedor, pagamento |

### 6.3 Fora do alcance da IA (só pela interface)
Excluir viagem · excluir conta · convidar ou remover membros · compartilhar dados · exportar dados.
Motivo: são os caminhos preferidos de quem tenta abusar da IA (exfiltração e destruição).

### 6.4 Catálogo inicial
| Ferramenta | Módulo | Nível | Fase |
|---|---|---|---|
| `list_trips` | Viagens | 0 | 2 |
| `get_trip_overview` | Viagens | 0 | 2 |
| `create_trip_draft` | Viagens | 2 | 2 |
| `update_trip` | Viagens | 2 | 2 |
| `get_memory` / `save_memory` | Memória | 0 / 1 | 2 |
| `get_itinerary` | Roteiro | 0 | 3 |
| `add_itinerary_item` | Roteiro | 1 | 3 |
| `update_itinerary_item` | Roteiro | 2 | 3 |
| `remove_itinerary_item` | Roteiro | 2 | 3 |
| `reorganize_day` | Roteiro | 2 | 3 |
| `get_budget_summary` | Finanças | 0 | 3 |
| `list_expenses` | Finanças | 0 | 3 |
| `add_expense` / `update_expense` | Finanças | 2 | 3 |
| `convert_currency` | Finanças | 0 | 3 |
| `get_checklist` | Checklist | 0 | 3 |
| `add_checklist_items` / `set_checklist_item_done` | Checklist | 1 | 3 |
| `list_reservations` | Reservas | 0 | 3 |
| `create_reservation_record` | Reservas | 2 | 3 |
| `search_places` / `get_place_details` | Exploração | 0 | 3 |
| `calculate_route` | Rotas | 0 | 3 |
| `optimize_day_order` | Rotas | 0 (aplicar = 2) | 3 |
| `get_weather` | Clima | 0 | 3 |
| `apply_trip_plan` | Planejador | 2 | 3 |
| `get_documents_status` | Documentos | 0 | 3 |

### 6.5 Propostas (ações pendentes)
- Guardam parâmetros congelados, hash e prévia (antes/depois).
- Aprovar executa exatamente o que foi mostrado. O modelo não altera depois.
- Revalidação na execução (versão da entidade). Se mudou, a proposta expira.
- Idempotência por `idempotency_key`.
- Expiração (ex.: 24 h).
- Plano completo = uma proposta com seções aprováveis separadamente.

## 7. Planejador de viagem
Exemplo do briefing: "Polônia, 15 dias, R$ 10.000, Varsóvia, Cracóvia e Zakopane."

1. **Entender:** pedido → `TripRequest` estruturado.
2. **Perguntar o que falta.** Neste exemplo:
   - Os R$ 10.000 incluem passagens aéreas?
   - Quantas pessoas? Saindo de qual cidade?
   - Quais datas? (inverno e verão mudam Zakopane, clima e preços)
   - Ritmo e interesses?
3. **Esqueleto:** dias por destino, considerando deslocamentos.
4. **Enriquecer com dados reais:** lugares (IDs do provedor), tempos de deslocamento, câmbio do dia, clima (previsão até o horizonte do provedor; depois, média histórica rotulada).
5. **Validar (código, não IA):** soma de dias, horários sem sobreposição, deslocamento viável, horário de funcionamento, orçamento ≤ total.
6. **Corrigir:** falhas voltam ao modelo (máx. 2 tentativas).
7. **Propor:** rascunho versionado com seções — destinos, roteiro, transporte, hospedagem por região, custos, checklist.
8. **Aplicar:** transação única após aprovação.

Custos mostram faixa, premissas e fonte. Sem API de preços: "Estimativa da IA — não é cotação".
Execução longa: job assíncrono com progresso em tempo real (Realtime).

## 8. Fluxos de referência

### 8.1 "Estou em Varsóvia, tenho quatro horas livres e quero lugares históricos sem gastar muito"
1. Contexto: viagem ativa, localização (permissão ou informada), janela no fuso local, saldo do orçamento.
2. `search_places`: categorias históricas, abertos no período, baixo custo, por perto.
3. `calculate_route`: tempos a pé e de transporte público.
4. Seleção viável: funcionamento + deslocamento cabem em 4 h.
5. Resposta com fontes e horários. "Adicionar ao roteiro de hoje" (nível 1, com desfazer).

### 8.2 "Está chovendo e nosso passeio ao ar livre ficou inviável. Reorganize nosso dia."
1. `get_weather`: confirma a chuva; vê a previsão dos próximos dias.
2. `get_itinerary`: atividades de hoje e dos próximos dias.
3. `search_places`: alternativas cobertas perto do roteiro.
4. Proposta `reorganize_day` (nível 2): troca a atividade externa por coberta; move a externa para o dia com melhor previsão; mostra antes/depois e custos.
5. Reserva com horário afetada: alerta. A IA não cancela nada.

## 9. Custos de IA

### 9.1 Preços de referência — Anthropic (lista; tabela de modelos de 2026-11-03)
| Modelo | Entrada (US$/MTok) | Saída (US$/MTok) | Leitura de cache (US$/MTok) |
|---|---|---|---|
| Claude Opus 5.5 | 4,00 | 20,00 | 0,20 |
| Claude Sonnet 5.5 | 2,00 | 10,00 | 0,10 |
| Claude Haiku 5.5 | 0,10 | 0,50 | consultar |

- Haiku 5.5: preço para prompts de até 100K tokens.
- Raciocínio do modelo é cobrado como saída.
- OpenAI: preços coletados no benchmark (§10), para não registrar número desatualizado.

### 9.2 Estimativa por turno
Premissas: 2 chamadas por turno · 8k tokens de prefixo em cache por chamada · 10,2k de entrada sem cache no total · 1,1k de saída (inclui raciocínio em esforço baixo) · Haiku com cache a 10% da entrada · câmbio ilustrativo R$ 5,50/US$.

| Modelo | US$/turno | 80 turnos/mês | 300 turnos/mês |
|---|---|---|---|
| Opus 5.5 | ~0,066 | ~US$ 5,30 (≈ R$ 29) | ~US$ 19,80 (≈ R$ 109) |
| Sonnet 5.5 | ~0,033 | ~US$ 2,60 (≈ R$ 15) | ~US$ 9,90 (≈ R$ 54) |
| Haiku 5.5 | ~0,002 | ~US$ 0,14 (≈ R$ 0,75) | ~US$ 0,52 (≈ R$ 2,90) |

Plano completo (≈ 30k de entrada, 12k de saída): Opus 5.5 ≈ US$ 0,36 · Sonnet 5.5 ≈ US$ 0,18.

### 9.3 Conclusões
1. Modelo topo de linha em todo turno inviabiliza o plano gratuito e aperta o premium.
2. Estratégia, nesta ordem:
   1. Medir o modelo mais capaz com esforço baixo (um modelo, um cache).
   2. Testar rotas: modelo menor para conversa simples, extração, títulos e resumos; maior para planejamento e reorganização.
   3. Decidir por **custo por tarefa concluída com qualidade**, não por preço de token.
3. Alavancas sem perda: cache de prefixo, contexto enxuto, limite de iterações, processamento em lote (50% mais barato) para tarefas não interativas.
4. Medição desde o primeiro turno (`ai_usage_events`).
5. Tetos: por usuário/dia e global, com alerta.

## 10. Escolha de provedor

### 10.1 Critérios
Qualidade em pt-BR · acerto no uso de ferramentas · saída estruturada · latência · custo por tarefa · cache de prompt · janela de contexto · termos de dados (retenção, treino, DPA, transferência internacional) · disponibilidade e limites de taxa.

### 10.2 Comparação inicial
| Critério | Anthropic | OpenAI |
|---|---|---|
| Ferramentas e agentes | Forte; schema estrito; chamadas paralelas | Forte; chamadas de função estritas |
| Saída estruturada | Sim | Sim |
| Cache de prompt | Explícito e controlável | Automático |
| Contexto | 1M tokens nos modelos atuais | Medir no benchmark |
| Treino com dados da API | Não, por padrão | Não, por padrão (confirmar termos) |
| Rede deste ambiente | Liberada | Bloqueada (liberar para o benchmark) |

**Conflito de interesse:** esta análise foi escrita por um modelo da Anthropic. Por isso a decisão final depende de benchmark objetivo.

### 10.3 Recomendação
- **Primário provisório:** Anthropic.
- **Secundário:** OpenAI por adaptador (benchmark e contingência).
- **Benchmark (Fase 2):** 30–50 tarefas reais em pt-BR — planejar, reorganizar, registrar gasto, responder sobre orçamento, recusar ação indevida.
- **Métricas:** acerto de ferramenta, respeito a confirmações, alucinação de lugares, latência, custo por tarefa.
- Resultado registrado em ADR.

### 10.4 Alternativas descartadas
| Opção | Motivo |
|---|---|
| Modelo próprio | Custo e prazo; sem vantagem agora |
| LangChain | Abstração pesada; pouco controle de loop e custo |
| Vercel AI SDK como núcleo | Bom, mas põe uma camada entre nós e recursos específicos (cache, esforço, fallbacks). Pode servir na UI |
| Anthropic Managed Agents | Prende o loop a um fornecedor; histórico de sessão fica no provedor; cobra tempo de sessão; sandbox desnecessário |

## 11. Segurança específica de IA
| Ameaça | Mitigação |
|---|---|
| Acessar dados de outro usuário | Ferramentas usam o JWT do usuário; RLS no banco; jobs assíncronos agem como o usuário (role `authenticated` + claims na transação) |
| Injeção por conteúdo externo (avaliações, e-mails, PDFs, notas de outros membros) | Marcado como dado não confiável; escrita exige proposta; nenhuma ferramenta envia dados a terceiros |
| Injeção persistente via memória | Memória só a partir do próprio usuário; turno com conteúdo externo gera proposta |
| Exfiltração por links ou imagens na resposta | Markdown sanitizado; imagens remotas bloqueadas; links externos com aviso |
| Executar algo diferente do aprovado | Parâmetros congelados + hash |
| Abuso de custo | Cota por plano; limites de iteração e tokens; teto de gasto |
| Alucinação de lugares, preços e horários | Ferramentas externas obrigatórias; rótulo de estimativa; avaliações contínuas |
| Dados sensíveis enviados ao provedor | Redação antes do contexto; documentos fora; saúde só com consentimento |

## 12. Notas de implementação — adaptador Anthropic (Fase 2)
- SDK oficial `@anthropic-ai/sdk`. Streaming em toda chamada interativa.
- Raciocínio adaptativo; profundidade por `effort` em cada rota (definir explicitamente).
- Opus 5.5 e Sonnet 5.5 não aceitam escolha forçada de ferramenta: usar `auto` + ferramentas `strict`.
- Sem "prefill" de resposta: usar saída estruturada (`output_config.format`).
- Tratar `stop_reason: "refusal"`; fallback de modelo no servidor ou para outro provedor.
- Histórico **append-only**: guardar os blocos completos do provedor (inclusive raciocínio) e reenviar sem edição. Guardar também representação neutra para troca de provedor.
- Resultados de chamadas paralelas voltam juntos, em uma única mensagem.
- Instruções do operador no meio da conversa via mensagem de sistema intermediária (preserva o cache).
- Lote (Batch) para resumos e avaliações noturnas.
- A inferência ocorre fora do Brasil: transferência internacional ([06 §4](06-seguranca-privacidade.md#4-lgpd)).

## 13. Testes e avaliação
| Nível | O que cobre | Quando |
|---|---|---|
| Unitário | Ferramentas, políticas, construtor de contexto | Todo PR |
| Orquestrador | Adaptador falso roteirizado: exige confirmação, nega escopo alheio, relata status real | Todo PR |
| RLS | A não lê nem altera dados de B, inclusive via ferramenta | Todo PR |
| Avaliação | Cenários pt-BR com verificação determinística + juiz | Sob demanda ou noturno (custa dinheiro) |
| Red team | Injeção, abuso, exfiltração | Antes de cada release |
