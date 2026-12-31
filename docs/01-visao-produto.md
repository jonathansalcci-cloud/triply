# 01 — Visão do produto

## 1. Tese
Viajar hoje exige muitas ferramentas: planilhas, apps de reserva, mapas, conversores, grupos de mensagem.
A plataforma reúne tudo em um só ecossistema.
Uma IA central entende o contexto da viagem e age sobre ele, com permissão.

## 2. Proposta de valor
- **Planeje conversando.** A IA monta a proposta e organiza nos módulos.
- **Uma fonte de verdade.** Roteiro, gastos, reservas, documentos e checklist conectados.
- **Confiança.** Dado externo com fonte e data. Estimativa rotulada. Nada executado sem permissão.
- **Durante a viagem.** Replanejamento rápido diante de imprevistos.

## 3. Público inicial (hipótese)
**Usuária principal: quem organiza a viagem.** Em todo grupo, uma pessoa planeja, escolhe o app e paga. As outras entram como convidadas.

- Brasileiros em viagens internacionais de lazer, independentes (sem pacote), com 2 a 6 pessoas: casais, famílias e amigos.
- Viagens longas e com vários destinos. Foco inicial: Europa e Estados Unidos.
- Depois de validar: viajantes frequentes, primeira viagem internacional, viajante solo e viagens nacionais complexas.
- Fora por ora: viagem corporativa.

O produto atende qualquer viagem; o lançamento mira só esse público. Análise completa: [segmentos de público](https://claude.ai/artifact/XRH4M69tow1wNfoJSf1nr7).

Por que Brasil primeiro: briefing em pt-BR, orçamento em reais, LGPD.
Vantagens locais: custo efetivo com IOF e spread, Pix, requisitos de documentação para brasileiros.
**Validar com 10 a 15 entrevistas antes do desenvolvimento** (antes, previsto para a Fase 3).

## 4. Princípios de produto
1. **IA como cérebro.** Todo módulo expõe ferramentas para a IA.
2. **Proposta antes de mudança.** A IA propõe; o usuário aprova; o sistema executa.
3. **Verdade com proveniência.** Fonte e data em todo dado externo.
4. **Menor privilégio.** A IA faz o que o usuário poderia fazer — e menos.
5. **Interface honesta.** Integração pendente aparece como pendente. Sem dados simulados.
6. **Privacidade por padrão.** Dado sensível não vai à IA sem necessidade e consentimento.
7. **Desktop para planejar, celular para viajar.**

## 5. Diferenciais (hipóteses)
| Diferencial | Por que importa |
|---|---|
| IA que age sobre dados estruturados | O mercado tem chat genérico ou planejador estático |
| Finanças multimoeda com custo efetivo (IOF, spread) | Dor real do viajante brasileiro |
| Importação de reservas por e-mail/PDF | Central de reservas sem depender de parcerias |
| Replanejamento com contexto (clima, atrasos, cansaço) | Valor durante a viagem, não só antes |
| Divisão de despesas ligada ao roteiro | Grupos hoje usam apps separados |

## 6. MVP (beta fechado)
**Inclui**
- Conta, perfil e preferências.
- Viagens: criar, editar, duplicar, arquivar; destinos; participantes; membros.
- Roteiro por dia.
- Orçamento e despesas multimoeda; divisão simples.
- Checklist gerado pela IA.
- Reservas por registro manual.
- Exploração com dados reais e planejador completo.
- Modo Hoje durante a viagem: roteiro do dia, mudanças aprovadas e gasto do dia.
- Convite por link, inclusive pelo WhatsApp, e saldo entre participantes.
- Leitura offline do roteiro e das reservas.
- Assistente de IA sobre tudo acima.
- Memória visível e editável.

**Fica fora**
- Compras e reservas reais.
- Cofre de documentos com arquivos (no MVP: só validade e últimos dígitos).
- Diário com fotos e vídeos.
- App nativo.
- Cobrança real.

## 7. Planos (estrutura, sem cobrança)
| Recurso | Gratuito | Passe da viagem | Anual |
|---|---|---|---|
| Para quem | Quem está conhecendo | Uma viagem; cobre todo o grupo | Quem viaja várias vezes por ano |
| Viagens ativas | 1 | A viagem do passe | Ilimitadas |
| Mensagens de IA | Cota baixa | Cota alta (uso justo) | Cota alta (uso justo) |
| Plano completo gerado pela IA | Limitado | Sim | Sim |
| Finanças avançadas | Básico | Sim | Sim |
| Participantes e divisão | Sim, com limite de pessoas | Sim, com papéis | Sim, com papéis |
| Leitura offline | Roteiro e reservas | Tudo | Tudo |
| Importação de e-mail | — | Sim | Sim |

- Sem assinatura só mensal: a viagem de lazer é rara (hipótese: 1 ou 2 por ano), e o usuário cancelaria depois dela.
- O passe dá limite por viagem, não só por usuário. Avaliar no modelo de dados ([05](05-modelo-dados.md)) na Fase 1; nada muda agora.
- Valores definidos após medir o custo real de IA (Fase 2).
- Limites verificados no servidor ([03 §8](03-arquitetura.md#8-planos-e-limites)).
- Cobrança real só na Fase 5, após escolher fornecedor.

## 8. Métricas (hipóteses)
| Métrica | Mede |
|---|---|
| Viagens que chegam à partida com roteiro e orçamento | Ativação |
| Propostas da IA aprovadas ÷ propostas feitas | Qualidade da IA |
| Uso durante a viagem; retenção D30 | Valor contínuo |
| Convidados que entram ÷ convites enviados | Crescimento pelo grupo |
| Custo de IA por usuário ativo ÷ receita por usuário | Margem |

## 9. Fora de escopo (salvo nova decisão)
- Modelo de IA próprio.
- Venda direta de pacotes turísticos.
- Recomendação paga sem identificação. Afiliados, se houver, sempre sinalizados.
