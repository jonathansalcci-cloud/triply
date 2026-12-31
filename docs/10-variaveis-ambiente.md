# 10 — Variáveis de ambiente (planejadas)

Validadas na inicialização com Zod (`packages/config/src/env.ts`). Valor inválido = falha imediata.
Na Fase 1, as variáveis públicas do Supabase são opcionais: sem elas, o app abre as telas públicas e mostra o aviso de configuração.

| Variável | Exposição | Fase | Uso |
|---|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Pública | 1 | URL base. Em produção, `https` obrigatório: o build falha com `http` fora do computador local. Na Vercel é opcional: sem ela, vale o endereço que a Vercel dá (o de produção do projeto, ou o da branch na prévia; `packages/config/src/app-url.ts`). Se nem isso existir, o build na Vercel falha avisando |
| `APP_ENV` | Servidor (não secreta) | 1 | `production` só na produção. Fora dela, o site pede para não ser indexado. Na Vercel, sem ela, vale `VERCEL_ENV`. Enquanto a política tiver [colchetes], use `teste` na Vercel: o build de produção com [colchetes] falha de propósito |
| `STAGING_BASIC_AUTH` | **Servidor** | 1 | `usuario:senha` fecha o site de teste. Senha com 16+ caracteres; mais curta deixa o site fechado. Vazia = aberto |
| `SECURITY_ALERT_WEBHOOK_URL` | **Servidor** | 1 | Webhook `https` (Slack ou Discord) para alertas de segurança. Vazia = só log |
| `NEXT_PUBLIC_SUPABASE_URL` | Pública | 1 | API do projeto |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Pública | 1 | Chave publicável; respeita RLS |
| `SUPABASE_SECRET_KEY` | **Servidor** | 1 | Só tarefas de sistema: hoje, apagar a conta (`apps/web/src/server/admin.ts`, único uso). Começa com `sb_secret_`; sem ela, apagar a conta mostra erro e avisa a equipe. Na Vercel, Sensitive; a de produção só em Production. Nunca nas ferramentas da IA |
| `SUPABASE_DB_URL` | **Servidor e CI** | 1 | Migrações e jobs com identidade do usuário |
| `TEST_DATABASE_URL` | Local e CI | 1 | Postgres descartável dos testes de RLS (`scripts/db-local.sh` ou serviço do CI) |
| `NEXT_PUBLIC_SENTRY_DSN` | Pública | 1 | Erros no cliente |
| `SENTRY_AUTH_TOKEN` | CI | 1 | Source maps |
| `EMAIL_API_KEY` | **Servidor** | 1 | E-mail transacional (e inbound na 3c) |
| `ANTHROPIC_API_KEY` | **Servidor** | 2 | Provedor primário |
| `OPENAI_API_KEY` | **Servidor** | 2 | Benchmark e contingência |
| `AI_MODEL_ROUTES` | Servidor (não secreta) | 2 | Mapa tarefa → provedor e modelo |
| `AI_DAILY_SPEND_LIMIT_USD` | Servidor (não secreta) | 2 | Teto global de gasto |
| `CRON_SECRET` | **Servidor** | 2 | Protege rotas de jobs |
| `APP_ENCRYPTION_KEY` (ou KMS) | **Servidor** | 3c | Criptografia de campos sensíveis |
| `GOOGLE_MAPS_SERVER_KEY` | **Servidor** | 3b | Places e Routes; restrita por API |
| `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` | Pública | 3b | Mapa; restrita por domínio e API |
| `WEATHER_API_KEY` | **Servidor** | 3b | Clima |

## Regras
- Nada secreto com prefixo `NEXT_PUBLIC_`.
- `.env.example` versionado, sem valores.
- Segredos no gestor da hospedagem e do CI. Nunca no repositório.
- Rotação documentada. Chave vazada: revogar primeiro, investigar depois.
- Neste ambiente de desenvolvimento, chaves entram pelo cofre de segredos do ambiente. Nunca coladas no chat.
