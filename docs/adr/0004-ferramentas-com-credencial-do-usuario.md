# ADR-0004 — Ferramentas da IA com a credencial do usuário

- **Status:** Proposta
- **Data:** 2026-11-28

## Contexto
A IA nunca pode ler ou alterar dados de outro usuário.
Injeção de prompt é risco real.
Um bug no código de permissão não pode vazar dados.

## Decisão
- Toda ferramenta chama casos de uso com cliente Supabase autenticado pelo JWT do usuário. RLS sempre ativa.
- Jobs assíncronos agem como o usuário: transação com role `authenticated` e claims do usuário.
- Chave secreta (service role) só em tarefas de sistema, com escopo explícito e auditoria.
- Níveis de autorização 0–3. Níveis 2–3 geram proposta congelada (parâmetros + hash), executada só após aprovação.
- Fora do alcance da IA: excluir viagem ou conta, gerenciar membros, compartilhar e exportar dados.

## Alternativas
| Opção | Por que não |
|---|---|
| Chave secreta + checagem no código | Um bug vaza todos os dados |
| Confirmar tudo | Fricção excessiva; o usuário passa a aprovar sem ler |

## Consequências
- ✅ Isolamento garantido pelo banco, não só pelo código.
- ✅ Auditoria por ator (user, ai, system).
- ⚠️ Interface de revisão de propostas é obrigatória.
- ⚠️ Pequeno custo de latência por consulta com RLS.
