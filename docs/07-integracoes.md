# 07 — Integrações externas

## 1. Regras
- Todo dado externo carrega `source`, `fetched_at` e, se houver, `valid_until` ([ADR-0006](adr/0006-dados-externos-com-proveniencia.md)).
- A interface mostra fonte e atualização. "Tempo real" só quando for.
- Cache só dentro dos termos de cada provedor.
- Adaptador por provedor atrás de interface comum: `PlacesProvider`, `RoutesProvider`, `WeatherProvider`, `FxProvider`.
- Sem credencial: recurso aparece como "integração pendente". Nunca simulado.
- Orçamento e alerta de gasto em cada console de API.

## 2. Mapas, lugares e rotas
| Opção | Pontos fortes | Riscos |
|---|---|---|
| Google Maps Platform (Places, Routes, Maps JS) | Melhor cobertura de lugares; transporte público; horário de funcionamento | Custo por requisição após a faixa gratuita mensal; termos limitam cache e uso do conteúdo com mapas não-Google |
| Mapbox | Mapas customizáveis; preço competitivo | Busca de lugares mais fraca; transporte público limitado |
| OpenStreetMap (MapLibre + roteadores abertos) | Sem licença; sem lock-in | Dados de lugares desiguais; transporte público exige GTFS; operação própria |
| Foursquare Places | Bons dados de lugares | Sem rotas; combinar com outro |

- **Recomendação:** Google Maps Platform para lugares, rotas e mapa. Motivo: dados reais e transporte público, exigidos pelo briefing.
- **Consequência:** mapa também Google, por termos de uso.
- **Controles:** field masks, tokens de sessão no autocomplete, cache só do permitido (ex.: `place_id`), cotas diárias no console.
- **Avaliar também:** modelos com grounding nativo em dados de mapas (ex.: Gemini + Google Maps). Verificar termos e custo.

## 3. Clima
| Opção | Observação |
|---|---|
| Open-Meteo | Gratuito só para uso não comercial; plano pago para uso comercial |
| OpenWeather | Faixa gratuita diária; depois, por chamada |
| Google Weather API | Mesma conta do Maps; verificar cobertura e preço |

Regra: previsão só dentro do horizonte do provedor (cerca de 10–16 dias). Além disso, "média histórica", rotulada.

## 4. Câmbio
| Opção | Observação |
|---|---|
| Banco Central do Brasil — PTAX (API Olinda) | Oficial, gratuita, diária. Referência para BRL |
| Frankfurter (taxas de referência do BCE) | Gratuita, diária, inclui BRL |
| Provedores intradiários pagos | Para cotação mais frequente, se necessário |

Regra: taxa de referência ≠ taxa paga. Custo efetivo = taxa + spread + IOF do meio de pagamento. Mostrar a diferença.

Hoje (2026-12-29): a pessoa informa a cotação em cada gasto em outra moeda (a do recibo do cartão ou da casa de câmbio). O formulário sugere a última usada na viagem para aquela moeda e diz isso; nada é apresentado como cotação oficial. Com PTAX ou BCE liberados, a sugestão passa a ser a taxa de referência do dia, com fonte e data guardadas no gasto.

## 5. Transporte (Fase 4)
- Exige parcerias (APIs de busca e reserva) ou afiliados.
- Avaliar: APIs de voos (ex.: Duffel), agregadores com afiliados, parceiros ferroviários e rodoviários europeus (ex.: Omio, Trainline).
- Vender passagem implica obrigações de agência (Cadastur, CDC). Afiliado primeiro.

## 6. Hospedagem, passeios e eventos (Fase 4)
- Hospedagem: programas de afiliados ou APIs de parceiros (ex.: Booking.com, Expedia). Exigem aprovação comercial.
- Passeios e ingressos: APIs de parceiros (ex.: GetYourGuide, Viator).
- Eventos: APIs de descoberta (ex.: Ticketmaster).
- Afiliados sempre sinalizados. Recomendação da IA não pode ser comprada.

## 7. Importação de reservas (Fase 3c)
Alto valor, baixa dependência de parceiros.
- Usuário encaminha o e-mail de confirmação ou envia o PDF.
- IA extrai dados estruturados → proposta de reserva → usuário confirma.
- E-mail e PDF são conteúdo não confiável: extração sem ferramentas de escrita.
- Infra: e-mail com recebimento (inbound), ex.: Postmark, SendGrid ou Amazon SES.

## 8. Pagamentos (Fase 5)
| Opção | Observação |
|---|---|
| Stripe | Assinaturas maduras; verificar Pix e boleto no Brasil |
| PSPs brasileiros (Pagar.me, Mercado Pago, Asaas, Iugu) | Pix e boleto; verificar Pix Automático para recorrência |
| Lojas de apps (Apple, Google) | Assinatura dentro do app nativo paga comissão da loja |

Decidir após o modelo comercial. Webhooks idempotentes. Regra de plano fica no nosso banco, não no provedor.

## 9. Serviços de apoio
| Serviço | Uso | Fase |
|---|---|---|
| E-mail transacional (Resend ou Postmark) | Autenticação e notificações. O SMTP padrão do Supabase serve só para testes | 1 |
| Sentry | Erros | 1 |
| Analytics de produto (ex.: PostHog) | Com consentimento | Beta |
| Push (Web Push; FCM/APNs no app) | Alertas | 3 |

## 10. Imagens e fotos
| Onde aparece | Fonte | Custo | Regras |
|---|---|---|---|
| Capa da viagem e dos destinos | Unsplash (API, chave gratuita); Pexels como alternativa | Grátis | Usar o link da própria Unsplash; crédito ao fotógrafo; registrar o download pela API |
| Pontos turísticos específicos | Wikimedia Commons (sem chave) | Grátis | Licença por foto (CC BY, CC BY-SA, domínio público): crédito com autor, licença e link; checar cada arquivo |
| Lugares no Explorar | Google Places (fotos do lugar) | Pago após a cota gratuita | Atribuição obrigatória; cache limitado pelos termos |
| Diário, recibos, avatar | Upload do usuário (Supabase Storage, bucket privado) | Armazenamento | Redimensionar; remover EXIF de localização; URL assinada curta |
| Abertura, onboarding, marketing | Fotos licenciadas, ensaio próprio ou arte gerada por IA | Variável | IA só como ilustração, nunca como "foto real" de um lugar |

- **Guardar a referência, não o arquivo** (para Unsplash e Google): `provider`, `external_id`, `url`, `width`, `height`, `blurhash`, `author`, `author_url`, `license`, `source_url`, `fetched_at`.
- **Exibição:** miniatura borrada enquanto carrega; véu marinho para legibilidade; recorte consistente (16:9 capas, 1:1 miniaturas); padrão de órbitas quando não houver foto.
- **Crédito sempre visível** junto da foto ou em "ⓘ" acessível.
- **Rede deste ambiente:** `commons.wikimedia.org` e `upload.wikimedia.org` liberados em 2026-11-28 (miniaturas vêm de `thumb.wikimedia.org`, que também responde pelo `upload`).

## 11. Status
| Integração | Status | Credencial necessária | Rede deste ambiente |
|---|---|---|---|
| Anthropic | Pendente | Chave de API | Já alcançável |
| OpenAI | Pendente (benchmark) | Chave de API | Liberar `api.openai.com` |
| Supabase | Pendente | Projeto + chaves | Liberar `<ref>.supabase.co` |
| Google Maps Platform | Pendente | Projeto GCP com faturamento + chaves restritas | Já alcançável |
| Clima | Pendente (escolher provedor) | Chave | Liberar host do provedor |
| Câmbio (PTAX, BCE) | Pendente | Nenhuma | Liberar `olinda.bcb.gov.br` e host do Frankfurter |
| E-mail | Pendente | Chave ou SMTP | Liberar host do provedor |
