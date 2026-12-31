# 09 — Riscos

Escala: P = probabilidade, I = impacto (B baixo, M médio, A alto).

| # | Risco | Tipo | P | I | Mitigação |
|---|---|---|---|---|---|
| R1 | Escopo grande demais adia o lançamento | Produto | A | A | MVP definido; beta ao fim da Fase 3b; critério de saída por fase |
| R2 | Custo de IA por usuário supera a receita | Financeiro | A | A | Medição desde a Fase 2; cotas; rotas por tarefa; cache; teto de gasto |
| R3 | IA inventa lugares, preços ou horários | Confiança | A | A | Ferramentas com dados reais; rótulo de estimativa; avaliação contínua |
| R4 | Injeção de prompt causa ação indevida | Segurança | M | A | Propostas; menor privilégio; sem canais de envio; RLS |
| R5 | Vazamento de documentos ou dados sensíveis | Segurança/LGPD | B | A | Minimização; criptografia; IA sem acesso; pentest |
| R6 | Não conformidade com a LGPD (transferência, saúde, menores) | Legal | M | A | Jurídico antes do beta; RIPD; DPAs |
| R7 | Custo de mapas cresce com o uso | Financeiro | M | M | Field masks; cache permitido; cotas e alertas |
| R8 | Termos de provedores limitam cache e exibição | Legal/Técnico | M | M | Adaptadores; revisão de termos antes de integrar |
| R9 | Dependência de fornecedores (Supabase, Vercel, IA) | Estratégico | M | M | Padrões abertos; plano de saída ([03 §11](03-arquitetura.md#11-plano-de-saída)) |
| R10 | PWA limitado no iOS | Produto | M | M | Offline mínimo; app nativo na Fase 5 |
| R11 | Erros de fuso horário e moeda | Técnico | M | A | Value objects; testes de propriedade |
| R12 | Reservas reais exigem parcerias e registro (Cadastur) | Negócio/Legal | A | M | Importação e afiliados antes de booking |
| R13 | Troca ou descontinuação de modelos de IA | Técnico | M | M | Modelo fixado por versão; avaliação a cada troca |
| R14 | Perda de trabalho (ambiente efêmero, sem repositório) | Operacional | A | A | Repositório privado antes de codar |
| R15 | Equipe pequena; conhecimento concentrado | Operacional | A | M | ADRs; docs; CI rígido; revisão de código |
| R16 | Conflito de interesse com afiliados | Reputação | M | M | Sinalização; recomendação independente de comissão |
| R17 | Limite de taxa do provedor de IA em picos | Técnico | M | M | Filas; fallback de modelo; degradação elegante |

## Indicadores financeiros mensais
Custo de IA por usuário ativo · custo de mapas por usuário ativo · custo de infraestrutura · margem por plano.
