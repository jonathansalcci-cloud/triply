# ADR-0003 — Gateway de IA próprio com adaptadores

- **Status:** Proposta (provedor primário confirmado após o benchmark da Fase 2)
- **Data:** 2026-11-28

## Contexto
O briefing exige trocar de provedor sem reconstruir o produto.
O loop da IA — confirmações, auditoria, custo e cache — é o núcleo do produto.

## Decisão
- Interface própria `ModelGateway`.
- Adaptadores sobre SDKs oficiais: Anthropic (primário provisório), OpenAI (secundário) e falso (testes).
- Rotas lógicas por tarefa (`chat`, `plan`, `extract`, `summarize`, `title`), configuráveis sem mudar código.
- Ferramentas definidas uma vez (Zod → JSON Schema) e traduzidas por adaptador.
- Histórico em formato neutro + blocos brutos do provedor.

## Alternativas
| Opção | Por que não |
|---|---|
| Vercel AI SDK como núcleo | Camada extra entre nós e recursos específicos (cache, esforço, fallbacks) |
| LangChain | Abstração pesada; pouco controle |
| Anthropic Managed Agents | Prende o loop a um fornecedor; histórico de sessão no provedor; custo de sessão |
| Um provedor, sem abstração | Viola o briefing |

## Consequências
- ✅ Controle total; testes determinísticos com adaptador falso; troca por configuração.
- ⚠️ Manter dois adaptadores.
- ⚠️ Trocar de provedor muda o comportamento: exige rodar a avaliação.

## Conflito de interesse
Este ADR foi redigido por um modelo da Anthropic. Por isso a escolha do primário depende de benchmark objetivo.
