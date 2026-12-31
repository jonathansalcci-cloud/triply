# 02 — Experiência e interface

## 1. Diretrizes
- Transmitir organização, liberdade, descoberta e confiança.
- Não parecer painel administrativo.
- Celular primeiro para uso na viagem; desktop rico para planejar.
- IA acessível em todo lugar, sem ocupar a tela.
- Toda ação com feedback visual. Ações reversíveis com "desfazer".
- Acessibilidade WCAG 2.2 AA.

## 2. Identidade visual
- Marca **Triply** (nome provisório), v0.1: [12 — Identidade visual](12-identidade-visual.md).
- Tokens prontos para o código em `brand/tokens/` (temas claro e escuro).
- Até o registro do nome, tudo é trocável sem refatorar componentes: telas usam só tokens semânticos.

## 3. Navegação
**Celular — barra inferior:** Início · Explorar · **IA** (botão central) · Viagem · Perfil
("Viagem" reúne Roteiro, Gastos, Reservas, Documentos, Checklist e Diário em abas.)

**Desktop:** barra lateral com as mesmas seções + painel da IA recolhível à direita.

**Dentro de uma viagem:** Visão geral · Roteiro · Mapa · Calendário · Gastos · Reservas · Checklist · Documentos · Diário.
Hoje existem Visão geral, Roteiro e Gastos: links com endereço próprio e `aria-current`, não abas ARIA (`components/trip-header.tsx`).

## 4. Assistente de IA
| Aspecto | Decisão |
|---|---|
| Acesso | Botão flutuante no celular (abre folha inferior). Painel lateral e atalho Ctrl/⌘+K no desktop |
| Contexto | Sabe a viagem e a tela abertas. Mostra isso: "Falando sobre: Polônia · Dia 3" |
| Entrada | Texto. Voz em fase posterior |
| Resposta | Streaming. Mostra ferramentas em uso ("Consultando orçamento…") |
| Propostas | Cartões com resumo, antes/depois e impacto (custo, horário). Aprovar · Editar · Recusar |
| Origem | Selo em tudo que a IA criou. Histórico e desfazer |
| Fontes | Dado externo mostra fonte e horário ("Clima: provedor X, 14:05") |

## 5. Telas principais
| Tela | Conteúdo essencial |
|---|---|
| Início (dashboard) | Próxima viagem, destino, partida, contagem regressiva, preparação, orçamento × gasto × saldo, próximas atividades e reservas, pendências, sugestões da IA |
| Visão geral da viagem | Resumo, linha do tempo, alertas |
| Roteiro | Dias em lista ou colunas; arrastar e soltar; deslocamento entre itens. **Feito (2026-12-29):** dias em lista, cada um com número e dia da semana; atividade com título, início e fim opcionais e notas; sem horário fica no topo do dia; "Hoje" marcado e atalho "Ir para hoje"; o que ficou fora das datas aparece à parte. Falta: arrastar e soltar, colunas, deslocamento |
| Mapa | Destinos e atividades do dia; rotas |
| Calendário | Mês e semana, com reservas e atividades |
| Gastos | Orçamento por categoria, despesas, moedas, divisão, "quem deve a quem". **Feito (2026-12-29):** total gasto na moeda da viagem, por categoria e orçamento da viagem (quanto foi usado e quanto falta ou passou); lançar gasto com valor, moeda e cotação informada (vem a última usada para a moeda, com aviso; prévia do valor convertido); divisão igual entre quem viaja; saldos e "Como acertar" com poucas transferências; registrar pagamento entre pessoas (o app só anota, não movimenta dinheiro); lista por dia. Falta: cotação automática, orçamento por categoria, divisão por valor ou porcentagem, custo efetivo (spread e IOF), foto do recibo |
| Reservas | Cartões por tipo e data; anexos; códigos |
| Documentos | Status de validade e alertas |
| Checklist | Por categoria e pessoa; progresso |
| Diário | Linha do tempo por data e destino |

Dashboard personalizável: blocos reordenáveis e ocultáveis.

## 6. Estados honestos
| Estado | Comportamento |
|---|---|
| Vazio | Explica e oferece ação ("Adicione o primeiro gasto ou peça à IA") |
| Integração pendente | Rótulo explícito. Nenhum dado simulado |
| Estimativa | Selo "Estimativa" + premissas |
| Offline | Indica dados em cache e hora da última sincronização |
| Erro | Mensagem clara, sem jargão, com próxima ação |

## 7. Movimento e feedback
- Animações curtas (150–250 ms). Respeitar `prefers-reduced-motion`.
- Atualização otimista, com reversão em caso de erro.
- Toast com "desfazer" para ações simples da IA.

## 8. Acessibilidade e idioma
- Teclado completo; foco visível; contraste AA; rótulos para leitor de tela; alvo de toque ≥ 44 px.
- pt-BR primeiro. Textos externalizados (next-intl). Datas, números e moedas via `Intl`.

### 8.1 Revisão básica (2026-12-08)
**Como:** axe-core 4.14.1 (regras WCAG 2.2 A/AA e boas práticas) em 20 telas, tema claro e escuro, a 390 px e a 320 px. Tab em todas as telas. Contraste medido pixel a pixel sobre foto e gradiente. Envio de cada formulário, olhando o foco e o que o leitor de tela recebe. Rodou contra um Supabase simulado no computador local, com dados de teste.

**Resultado:** nenhuma violação do axe. Sem rolagem lateral a 320 px. Anel de foco em todas as paradas. Texto sobre foto e gradiente acima de 4,5:1 (menor medido: 5,9:1, "Viaje Melhor.").

| Problema encontrado | WCAG | Correção |
|---|---|---|
| Botão de envio desabilitado tirava o foco: teclado e leitor de tela perdiam o lugar | 2.4.3 | `aria-disabled` e bloqueio de clique repetido (`SubmitButton`) |
| Erro e confirmação de formulário não eram anunciados | 3.3.1, 4.1.3 | Foco vai ao aviso ou ao campo com erro (`useResultFocus`); acerto em área `status` fixa |
| Campo focado ficava atrás da barra de navegação fixa | 2.4.11 | `scroll-padding-bottom` na página |
| Toda viagem com o título "Viagem"; 404 sem título | 2.4.2 | Aba com o nome da viagem; "Página não encontrada" |
| Vários botões "Desativar" com o mesmo nome | 2.4.6 | Nome acessível diz qual link cada um desativa |
| Nome longo cortado com "…" em tela estreita | 1.4.10 | Nome quebra linha |
| Botão sem contorno no alto contraste do Windows | 1.4.11 | Borda transparente em todas as variantes |
| Link do WhatsApp abre outra aba sem avisar | 3.2.5 | Aviso para leitor de tela |
| Dica das datas solta do campo | 1.3.1 | `aria-describedby` nas duas datas |
| Classe `text-tp-ink-300` não existia no tema (texto saía branco) | — | Escala `ink` no tema do Tailwind |

**Falta:** testar com leitores de tela de verdade (VoiceOver no iPhone, TalkBack no Android, NVDA no Windows), que pedem aparelho. Pôr a varredura do axe no CI quando houver testes de ponta a ponta com o Supabase real.
