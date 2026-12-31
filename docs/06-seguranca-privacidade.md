# 06 — Segurança e privacidade

## 1. Princípios
Defesa em profundidade · menor privilégio · minimização de dados · segurança testada, não presumida.

## 2. Controles
| Área | Controle |
|---|---|
| Autenticação | Supabase Auth: e-mail (link mágico ou senha forte) e Google; Apple quando houver app iOS. MFA (TOTP) opcional. CAPTCHA no cadastro |
| Sessão | Cookies httpOnly, Secure (em https) e SameSite=Lax, configurados à mão: o padrão do `@supabase/ssr` deixa o JavaScript ler o token. Token curto com renovação no proxy. Revogação de sessões |
| Autorização | RLS em todas as tabelas + verificação nos casos de uso. Papéis por viagem |
| Isolamento da IA | Ferramentas com o JWT do usuário. Chave secreta só em tarefas de sistema, com escopo e auditoria |
| Segredos | Só no servidor e no gestor de segredos. Nunca com prefixo `NEXT_PUBLIC_`. Varredura no CI, que também barra `sb_secret_` no código do navegador |
| Entradas | Zod em toda fronteira. Limites de tamanho. Upload: tipo real (assinatura do arquivo), tamanho, imagem reprocessada |
| Saídas | Markdown sanitizado; sem HTML cru; imagens remotas bloqueadas no chat |
| Cabeçalhos | CSP com nonce (`connect-src 'self'`), HSTS, `frame-ancestors 'none'`, nosniff, Referrer-Policy, Permissions-Policy, COOP e CORP `same-origin`. Fora da produção, `X-Robots-Tag: noindex` |
| Pedidos forjados | Proxy recusa POST de outro site (Sec-Fetch-Site ou Origin × Host, regra do Go) com 403 e log. Server Actions do Next conferem de novo |
| Abuso | Tetos e ritmo no banco (`private.limit_of`, ver [05 §6.1](05-modelo-dados.md#61-implementado-na-fase-1-supabasemigrations20261129200000_fase1_basesql)); bloqueio de 15 min após 10 convites errados; limites do Supabase Auth; cotas de IA; firewall da hospedagem |
| Storage | Buckets privados; URLs assinadas de minutos; caminho por dono |
| Criptografia | TLS em trânsito; repouso pelo provedor; campos sensíveis com AES-256-GCM na aplicação, chave fora do banco, rotação |
| Logs | JSON estruturado; sem PII, tokens ou conteúdo de conversa; retenção curta. Eventos de segurança (`apps/web/src/server/security-log.ts`) e alerta por webhook dos graves, só com o tipo do evento. Trilha de auditoria no banco (`private.audit_log`, 400 dias) |
| Backup | Backup diário do Postgres; PITR em produção. O backup do banco não inclui os arquivos do Storage: estratégia própria. Teste de restauração trimestral |
| Dependências | Dependabot semanal; versão nova só depois de 7 dias (`minimumReleaseAge` do pnpm e `cooldown` do Dependabot); `pnpm audit` no CI (inclui ferramentas de desenvolvimento); ações do CI fixadas por commit; lockfile obrigatório |

## 3. Documentos de viagem
- **Minimização:** padrão é tipo, país, validade e 4 últimos dígitos. Número completo é opcional e criptografado.
- **Arquivos (scans):** só com o cofre pronto (Fase 3c). Bucket privado, URL curta, nunca enviados à IA.
- **Alertas de validade:** calculados no servidor, sem IA.
- **Requisitos de entrada** (vistos, autorizações eletrônicas como EES/ETIAS na Europa, validade mínima do passaporte): mudam. Só exibir com fonte oficial e data.

## 4. LGPD
| Tema | Aplicação |
|---|---|
| Bases legais | Execução de contrato (serviço); consentimento (marketing, dados sensíveis); legítimo interesse (segurança, analytics mínimo) com opção de recusa |
| Dados sensíveis (art. 11) | Saúde: medicamentos, alergias, tipo sanguíneo, acessibilidade. Consentimento específico e destacado. Fora da IA por padrão |
| Crianças e adolescentes (art. 14) | Participante menor: dados mínimos; consentimento do responsável. Avaliar o ECA Digital (Lei 15.211/2025) com jurídico. Hoje: caixa opcional "Menor de 18 anos", só para o selo na lista, explicada no campo e na política (decisão de 2026-12-29) |
| Transferência internacional (art. 33) | IA, hospedagem e observabilidade fora do Brasil. Cláusulas-padrão da ANPD (Res. CD/ANPD 19/2024) nos contratos; transparência na política |
| Direitos do titular (art. 18) | Feito (2026-12-28): Perfil > Privacidade baixa os dados (JSON) e apaga a conta, na hora ([§4.2](#42-exclusão-de-conta)). Outros pedidos pelo e-mail de privacidade, em até 15 dias. Storage e memória da IA entram na exclusão quando existirem |
| Encarregado (DPO) | Nomear ou justificar dispensa. IA + dados sensíveis tende a "alto risco" (Res. CD/ANPD 2/2022), o que afasta dispensas de pequeno porte |
| Incidentes | Plano de resposta ([§8.3](#83-plano-de-incidente)). Comunicar ANPD e titulares em 3 dias úteis, 6 para pequeno porte (Res. CD/ANPD 15/2024) |
| RIPD | Relatório de impacto antes do beta |
| Subprocessadores | Lista pública e DPA com cada um |

### 4.1 Retenção proposta
| Dado | Retenção |
|---|---|
| Conta e viagens | Enquanto a conta existir |
| Conversas com IA | Até o usuário excluir; exclusão após 24 meses de inatividade |
| Arquivos de documentos | Opção de exclusão automática após a viagem |
| Logs técnicos | 30–90 dias |
| Eventos de uso de IA (sem conteúdo) | 24 meses |
| Backups | Janela do provedor |
| Trilha de auditoria | 400 dias. Ao apagar a conta, perde o id da pessoa |
| Tentativas de convite | 1 dia. Somem com a conta |
| Histórico de login no banco (`auth.audit_log_entries`) | Desligado ([§8.1](#81-configuração-do-supabase-ao-criar-o-projeto)) |

Validar com jurídico. Este documento não é parecer legal.

### 4.2 Exclusão de conta
1. Em Perfil > Privacidade > Apagar minha conta (`/perfil/apagar-conta`), a pessoa vê o que some e digita APAGAR.
2. O servidor chama `auth.admin.deleteUser` com a `SUPABASE_SECRET_KEY` (`apps/web/src/server/admin.ts`, só no servidor).
3. No banco, na mesma transação: a cascata apaga o perfil, as viagens que a pessoa criou (destinos, roteiro, gastos, orçamento, quem viaja, membros, convites) e a participação dela nas viagens dos outros. Na lista de quem viaja dos outros, o nome digitado fica, sem vínculo com a conta, com os gastos ligados a ele. O gatilho `on_auth_user_deleted` tira o id dela da trilha e apaga as tentativas de convite.
4. A sessão sai do navegador e `/conta-apagada` confirma.

- **Falha:** nada é apagado. A tela avisa e o evento `account_delete_failed` vai ao alerta.
- **Token já emitido:** vale até expirar, mas não abre nada. O servidor confere a conta em todo pedido, e o navegador não fala com o Supabase.
- **Pelo painel do Supabase:** apagar alguém lá segue o mesmo caminho (cascata e gatilho).
- **Storage, quando existir:** apagar os arquivos da pessoa antes do `deleteUser`. O Supabase não apaga quem é dono de arquivos.
- **Fora do banco:** backups somem na janela do provedor. Pedido por e-mail: até 15 dias.
- **Baixar os dados:** `POST /conta/exportar` lê com o JWT da pessoa (a RLS limita) e copia uma lista fixa de campos, sem ids de outras pessoas (`apps/web/src/lib/data-export.ts`).
- **Testes:** 5 cenários em `supabase/tests/rls.test.ts`. Fluxo no navegador contra um Supabase simulado (2026-12-29). Falta repetir com o Supabase real.

## 5. IA e privacidade
- API comercial, sem treino com dados por padrão. Conferir termos e DPA.
- Avaliar retenção zero (ZDR) com o provedor. Nem todo modelo ou recurso é elegível.
- Redigir antes de enviar: sem CPF, número de documento ou dados de cartão.
- Memória da IA desligável.
- Conversas apagadas com a conta.

## 6. Ameaças (STRIDE + IA)
| Ameaça | Exemplo | Mitigação |
|---|---|---|
| Falsificação de identidade | Sequestro de sessão | Cookies seguros, MFA, revogação |
| Adulteração | Alterar viagem alheia | RLS + papéis + testes |
| Repúdio | "Não fui eu" | `audit_log` com ator (user, ai, system) |
| Vazamento | Passaporte exposto | Minimização, criptografia, URL curta, IA sem acesso |
| Negação de serviço ou custo | Script consumindo IA | Cotas, limite de taxa, teto de gasto |
| Elevação de privilégio | Leitor vira editor via IA | Política no caso de uso + RLS |
| Injeção na IA | E-mail malicioso importado | Dado não confiável, proposta obrigatória, sem canal de envio |

## 7. Antes do lançamento
Pentest externo · revisão de RLS · teste de restauração · revisão jurídica (termos, privacidade, DPAs, RIPD) · varredura de dependências · revisão de cabeçalhos · simulação de incidente.

## 8. Checklist dos 20 itens (2026-12-07)
Revisão feita a partir da lista "20 coisas para nenhum hacker invadir o seu app". Status real, com teste quando dá para testar.

| # | Item | Status | Como |
|---|---|---|---|
| 1 | Tire a senha padrão | Feito | Login sem senha (link mágico ou Google). Nenhum usuário padrão. Senha do site de teste com 16+ caracteres; fraca deixa o site fechado. Banco local de teste só em `localhost` |
| 2 | Duas etapas no admin | Não se aplica no app | Não há painel admin: papéis por viagem. Duas etapas nas contas de serviço ([§8.2](#82-contas-com-duas-etapas-você)) |
| 3 | Banco fora da internet | Parte feita | App só fala com o banco pela API, com RLS. Anônimo não acessa nada além de moedas. Schema `private` fora da API. Rede e SSL na [§8.1](#81-configuração-do-supabase-ao-criar-o-projeto) |
| 4 | Servidor só com chave | Não se aplica | Sem servidor próprio (Vercel e Supabase gerenciados). GitHub com chave SSH ou passkey |
| 5 | Force HTTPS em tudo | Feito | HSTS de 2 anos, `upgrade-insecure-requests`, cookies Secure. Build de produção com URL `http` pública falha (testado) |
| 6 | Senha no site de teste | Feito | `STAGING_BASIC_AUTH` no proxy, inclusive para prefetch forjado (testado). Fora da produção: `noindex` e `robots.txt` fechado. Na Vercel, ligar também a Deployment Protection, que cobre os arquivos estáticos |
| 7 | Desligue o modo debug | Feito | Produção sem source maps no navegador, sem `X-Powered-By`, página de erro genérica. Conferido no build |
| 8 | Login não entrega e-mail | Feito | Mesma resposta para e-mail novo ou cadastrado. Erro genérico |
| 9 | Link de senha com prazo | Feito no app | Convite: 1 a 30 dias, revogável, só o hash no banco. Link mágico: prazo do Supabase ([§8.1](#81-configuração-do-supabase-ao-criar-o-projeto)). Não há senha para redefinir |
| 10 | Assinatura do token | Feito | Servidor usa `getUser` (o Supabase valida a assinatura), nunca `getSession`. O banco valida o JWT em toda consulta |
| 11 | Admin checado no servidor | Feito | Papel conferido no caso de uso e de novo na RLS. Colunas protegidas por GRANT. 19 testes em Postgres real |
| 12 | Barre pedidos forjados | Feito | Proxy recusa POST de outro site (403 e log). Cookies SameSite=Lax. Testado com `curl` |
| 13 | Sem redirecionar à toa | Corrigido | O parâmetro `next` aceitava `/\t/site.com` e `/.//site.com`. Agora só caminhos do app (`apps/web/src/lib/redirect.ts`, 22 ataques testados) |
| 14 | Impeça resgate em dobro | Feito | Convite conta uso uma vez por pessoa (linha travada). Viagem com versão otimista. Travas nos limites. Testado |
| 15 | Pagamento no servidor | Não se aplica ainda | Sem cobrança até a Fase 5. Regra: preço e status só no servidor, webhook com assinatura, idempotência |
| 16 | Limite nas listagens | Feito | Teto em toda listagem (`LIST_LIMITS`) e no banco |
| 17 | Cabeçalhos de segurança | Feito | Lista na §2. Conferidos na resposta do servidor |
| 18 | Atualize as bibliotecas | Feito | Atualizadas, `pnpm audit` sem vulnerabilidades, gitleaks sem segredos. Dependabot com espera de 7 dias |
| 19 | Bloqueie quem erra muito | Feito | 10 convites errados em 15 min bloqueiam (testado). Ritmo por hora para criar viagens e convites. Login: limites do Supabase e CAPTCHA (§8.1) |
| 20 | Alerta de algo estranho | Feito | Eventos de segurança em JSON no log. Graves vão ao webhook (`SECURITY_ALERT_WEBHOOK_URL`), um por tipo a cada 10 min. Trilha no banco |

### 8.1 Configuração do Supabase (ao criar o projeto)
Projeto `triply` criado em 2026-12-31, com as 5 migrações de `supabase/migrations`. No histórico do Supabase, os nomes batem com os arquivos; as versões têm a data do dia. Antes de usar `supabase db push`, alinhar com `supabase migration repair`.

- [x] Projeto em São Paulo (`sa-east-1`).
- [x] Isolamento conferido no banco real (2026-12-31): permissões de `anon` e `authenticated` iguais às das migrações; duas pessoas de teste, 13 verificações (B não vê, não altera e não apaga nada de A; sem login, só as moedas). Tudo desfeito no fim.
- [ ] Senha do banco gerada (32+ caracteres), guardada no gerenciador de senhas. Hoje: gerada pelo Supabase na criação, ninguém viu, o app não usa. Para conectar direto ao banco, gerar outra no painel e guardar.
- [ ] Network Restrictions: conexão direta ao Postgres só de IPs autorizados. SSL obrigatório.
- [ ] Auth → expiração do link mágico (OTP) em 900 s (15 min).
- [ ] Auth → limites de taxa no padrão ou menores.
- [ ] Auth → CAPTCHA (Cloudflare Turnstile). Pede mudança no app: widget no login e liberação na CSP.
- [ ] Auth → Site URL e Redirect URLs só do app, sem curinga amplo.
- [ ] Auth → SMTP próprio, com SPF, DKIM e DMARC no domínio.
- [ ] Auth → Audit Logs: desligar "Write audit logs to the database". Ligado, `auth.audit_log_entries` guarda o histórico de login sem prazo, até de contas apagadas.
- [ ] Auth → "Secure email change" ligado.
- [ ] Auth → provedores: só e-mail e Google. Telefone, anônimo e outros desligados.
- [ ] JWT signing keys assimétricas. Pela documentação do Supabase, é o padrão de projetos novos; conferir em JWT Keys.
- [ ] API: só o schema `public` exposto. `pg_graphql` não está instalado (conferido em 2026-12-31); falta conferir os schemas expostos no painel.
- [x] `pg_cron`: `private.purge_security_data()` uma vez por dia. Agendado em 2026-12-31 (`triply-limpeza-seguranca`, 06:17 UTC). Comando, para outro projeto: `select cron.schedule('triply-limpeza-seguranca', '17 6 * * *', $$select private.purge_security_data()$$);`
- [x] Security Advisor revisado em 2026-12-31. Ficam só os esperados: 2 avisos (`accept_trip_invite` e `trip_member_list` são security definer de propósito, conferem a pessoa por dentro e têm testes) e 2 informações (`private.audit_log` e `private.invite_attempts` sem política, logo fechadas).

### 8.2 Contas com duas etapas (você)
GitHub · Supabase · Vercel · Google (conta do login social) · provedor de e-mail · registro do domínio · Sentry · gerenciador de senhas. Prefira passkey ou app autenticador; SMS só em último caso.

### 8.3 Plano de incidente
Quem decide: [nome]. Substituto: [nome].
1. **Conter.** Revogar o que vazou: girar `SUPABASE_SECRET_KEY`, chaves JWT e senha do banco; encerrar sessões; tirar do ar a rota afetada.
2. **Registrar desde o início.** O que houve, quando soube, dados e pessoas afetadas, o que foi feito. Guardar por 5 anos.
3. **Avaliar o risco.** Pesa mais: dados sensíveis, de crianças, adolescentes ou idosos, financeiros, de login, protegidos por sigilo, ou muitas pessoas.
4. **Comunicar, se houver risco ou dano relevante.** ANPD (canal em gov.br/anpd) e pessoas afetadas em até 3 dias úteis (6 para pequeno porte). Texto simples: o que houve, quais dados, riscos, o que fizemos, o que a pessoa pode fazer, contato.
5. **Corrigir a causa** e criar o teste que pega a volta do problema.
6. **Revisar em 2 semanas** e atualizar este plano.

Base: Resolução CD/ANPD nº 15/2024. Validar com o advogado.

### 8.4 Vercel (ao criar o projeto)
- [ ] Root Directory `apps/web`. A região `gru1` vem de `apps/web/vercel.json`. `NEXT_PUBLIC_APP_URL` pode ficar vazia: o app usa o endereço que a Vercel dá.
- [ ] Site de teste: `APP_ENV=teste` e `STAGING_BASIC_AUTH` (senha com 16+ caracteres). Para lançar: política preenchida, `APP_ENV=production` (ou apagar `APP_ENV`) e `STAGING_BASIC_AUTH` vazia.
- [ ] Variáveis da [10](10-variaveis-ambiente.md). `SUPABASE_SECRET_KEY` como Sensitive; a de produção só em Production.
- [ ] Deployment Protection na prévia.
- [ ] Cabeçalhos conferidos no domínio final (HTTPS, HSTS, CSP).
- [ ] Produção só builda com os [colchetes] da política preenchidos (de propósito).
