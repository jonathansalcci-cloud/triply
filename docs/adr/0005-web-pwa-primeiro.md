# ADR-0005 — Web responsiva + PWA primeiro

- **Status:** Proposta
- **Data:** 2026-11-28

## Contexto
O planejamento acontece muito no computador.
O uso durante a viagem é no celular.
Equipe pequena precisa iterar rápido.

## Decisão
- Next.js responsivo + PWA (instalável, offline do dia, Web Push).
- API independente de framework, pronta para app nativo.
- App nativo com Expo após validação, reaproveitando domínio, validação e tokens.

## Alternativas
| Opção | Por que não |
|---|---|
| Expo universal desde o início | Web inferior; lojas e builds atrasam a iteração |
| .NET MAUI | Familiar, mas não reaproveita o código TypeScript |
| Flutter | Outra linguagem; sem reuso |

## Consequências
- ✅ Velocidade; um deploy; sem revisão de loja.
- ⚠️ iOS: push só com o app na tela inicial; armazenamento offline limitado.
- ⚠️ Sem presença em lojas no início.
