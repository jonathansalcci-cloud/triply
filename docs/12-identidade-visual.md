# 12 — Identidade visual Triply (brandbook v0.1)

- **Status:** Proposta. **Nome provisório** até a verificação de marca (§13).
- **Arquivos:** [`brand/`](../brand/README.md). Tokens em [`brand/tokens/`](../brand/tokens/tokens.json).

![Prova da identidade v0.1](../brand/preview/triply-brand-sheet-v0.1.png)

## 1. Conceito
**A IA orbita a sua viagem.**

| Elemento | Significa |
|---|---|
| Pino | A viagem: o lugar, o destino |
| Órbita | A inteligência que acompanha antes, durante e depois |
| Ponto laranja | O viajante em movimento. Ele lidera a órbita; a órbita é o rastro dele |

- **Nome:** Triply = *trip* + *-ly*. Também sugere três tempos: antes, durante e depois da viagem.
- **Slogan:** "Sonhe. Planeje. Explore. Viaje Melhor."

## 2. Posicionamento, personalidade e voz
**Posicionamento:** um companheiro inteligente que conhece a sua viagem e acompanha você do primeiro sonho até a volta para casa.

| Traço | Como aparece | O que evitar |
|---|---|---|
| Confiável | Fontes visíveis, estimativas rotuladas | Promessas exageradas |
| Tecnológica | Órbitas, luz, precisão nos dados | Clichês de robô e circuito |
| Aventureira | Gradientes e órbitas em momentos de descoberta | Decoração em telas de tarefa |
| Premium | Espaço generoso, tipografia firme | Excesso de efeitos |
| Intuitiva | Uma ação principal por tela | Jargão técnico |
| Jovem e internacional | Linguagem direta, ícones universais | Gírias e regionalismos |

**Tom de voz**
- Frases curtas. Verbos de ação. "Você".
- A IA fala em primeira pessoa e admite incerteza.
- A IA nunca diz que fez algo antes de o sistema confirmar.

| Faça | Evite |
|---|---|
| "Montei um rascunho. Nada foi salvo ainda." | "Pronto! Sua viagem está perfeita!" |
| "Estimativa da IA — não é cotação." | "Custa R$ 4.000." |
| "Não tenho certeza. Confira no site oficial." | Inventar um horário |

## 3. Símbolo
**Construção (grade de 256 unidades)**
- Cabeça do pino: círculo de raio 70 em (128, 100). Ponta arredondada em (128, 228). Furo de raio 26.
- Órbita: elipse de 118 × 38 girada −20°, traço 12, com um corte de 7 por onde passa na frente do pino.
- Ponto: raio 14, na ponta direita da órbita, com um respiro de 7.

| Versão | Arquivo | Uso |
|---|---|---|
| Colorida | `logo/triply-symbol.svg` | Padrão, fundo claro ou escuro |
| Pequena | `logo/triply-symbol-small.svg` | Até 48 px: órbita mais grossa, sem o arco de trás |
| Mono marinho | `logo/triply-symbol-mono-navy.svg` | Impressão em uma cor, fundos claros |
| Mono branco | `logo/triply-symbol-mono-white.svg` | Fundos escuros ou fotos |

**Por que não há avião:** pino com avião é o clichê mais repetido do setor e some em tamanho pequeno. O ponto em movimento comunica viagem sem desenhar o avião.

## 4. Logotipo
- **Wordmark:** Poppins Bold convertida em vetores (não depende de fonte instalada). Espacejamento de −1,5% e ajuste óptico em "Tr". O pingo do "i" é o ponto laranja da marca.
- **Versões:** horizontal (principal), vertical e só wordmark. Cada uma para fundo escuro, fundo claro e mono.

| Regra | Valor |
|---|---|
| Área de proteção | 2× o diâmetro do ponto laranja, em todos os lados |
| Mínimo: símbolo | 16 px (usar a versão pequena) |
| Mínimo: horizontal | 96 px de largura digital · 25 mm impresso |
| Mínimo: vertical | 64 px de largura digital · 18 mm impresso |

**Usos incorretos:** distorcer, girar, trocar ou reordenar as cores do gradiente, adicionar sombra ou contorno, aplicar sobre foto sem contraste, redigitar a wordmark com fonte, separar o ponto do "i", animar o símbolo fora das regras de movimento (§10).

## 5. Cores
| Cor | Hex | Papel |
|---|---|---|
| Roxo elétrico | `#7928FF` | Primária. Ações, foco no claro, marca |
| Azul-ciano | `#16B8FF` | Órbita, rotas, mapas, informação, foco no escuro |
| Laranja vibrante | `#FF913D` | Ponto da marca, destaques, atenção |
| Rosa | `#F52D91` | Gradientes, celebração |
| Azul-marinho profundo | `#08152E` | Base do tema escuro, texto no tema claro |
| Branco | `#FFFFFF` | Base do tema claro, texto no tema escuro |

**Proporção nas telas:** 60% marinho ou branco · 25% neutros · 10% roxo · 5% ciano, laranja e rosa.

**Acessibilidade (medida, não presumida)**
- Ciano, laranja e rosa puros **não servem como texto sobre branco**: 2,25:1, 2,24:1 e 3,71:1. Use os tokens de texto (ex.: `info` `#0074AD`).
- Roxo puro **reprova como texto sobre marinho** (3,08:1). Use `link` `#B48BFF` no escuro.
- Todos os 31 pares semânticos dos dois temas passam no WCAG AA. Relatório: [`brand/tokens/contrast-report.md`](../brand/tokens/contrast-report.md).

**Gradientes**
| Nome | Composição | Uso |
|---|---|---|
| `brand` | 135°: roxo → rosa (55%) → laranja | Símbolo, ícone do app, botão central da IA |
| `orbit` | 120°: ciano → roxo | Órbitas, progresso, rotas |
| `text-on-dark` | roxo-300 → rosa-300 → laranja-300 | Títulos de 24 px ou mais, só sobre marinho |

Nunca: texto corrido sobre gradiente; gradiente em botões comuns; mais de um gradiente de destaque por tela (marketing é exceção).

## 6. Tipografia
| Família | Papel | Pesos |
|---|---|---|
| Poppins | Marca, títulos, botões, rótulos | 500, 600, 700 |
| Inter | Texto corrido, listas densas, números | 400, 500, 600, 700 |

**Por que duas famílias:** Poppins é larga e geométrica. É ótima em títulos e cansa em parágrafos pequenos no celular. Inter foi desenhada para tela e tem algarismos tabulares, que alinham valores em colunas. Os arquivos web da Poppins testados não trazem recursos OpenType (nem kerning nem algarismos tabulares).

| Estilo | Família | Tamanho/entrelinha | Peso |
|---|---|---|---|
| display | Poppins | 34/40 | 700 |
| h1 | Poppins | 28/34 | 700 |
| h2 | Poppins | 22/28 | 600 |
| h3 | Poppins | 18/24 | 600 |
| title-sm | Poppins | 16/22 | 600 |
| body-lg | Inter | 17/26 | 400 |
| body | Inter | 15/22 | 400 |
| body-sm | Inter | 13/18 | 400 |
| caption | Inter | 12/16 | 500 |
| overline | Poppins | 11/16, +0,08em, caixa alta | 600 |
| button | Poppins | 15/20 | 600 |
| money-lg | Inter, `tabular-nums` | 30/36 | 700 |
| money | Inter, `tabular-nums` | 16/22 | 600 |

Regras: texto corrido com 13 px ou mais; 11 px só em rótulos curtos (overline, navegação inferior, créditos de foto). Valores sempre com moeda (R$ 1.234,56 · zł 145,00) e alinhados à direita em tabelas.

## 7. Elementos gráficos
- **Órbitas:** elipses finas inclinadas −14°, opacidade de 5% a 10%. Fundos de marketing, onboarding e estados vazios. Arquivo: `graphics/orbit-pattern.svg`.
- **Ponto laranja:** marca destino ou novidade. Um por composição.
- **Brilho roxo:** halo radial atrás do símbolo (ícone do app) e no botão da IA.
- **Fotografia (a produzir):** luz natural, pessoas reais em movimento, cidades ao entardecer. Evitar banco de imagens genérico. Sobre foto, véu marinho de 40% a 60% para garantir contraste.

## 8. Iconografia
- **Interface:** [Lucide](https://lucide.dev) (licença ISC). Traço de 1,75 a 2 px, cantos arredondados, grade de 24 px, cor `currentColor`.
- **Funcionalidades e marketing:** os mesmos ícones com traço em gradiente `orbit` ou `brand`.
- Nunca emoji como ícone.

## 9. Personagem da IA
![Expressões do companheiro](../brand/mascot/png/companion-feliz-512.png)

- **Conceito:** companheiro compacto com visor, olhos de luz ciano e a órbita da marca ao redor. A órbita é a IA. Sem braços nem pernas: maduro, discreto, não infantil.
- **Nome — recomendação:** a IA se chama **Triply** ("Pergunte ao Triply"). Um segundo nome dividiria o reconhecimento e exigiria outro registro de marca. Se quiser um nome próprio, testar 3 opções com usuários e verificar marca.

| Expressão | Arquivo | Quando |
|---|---|---|
| Feliz | `mascot/companion-feliz.svg` | Padrão, boas-vindas, sucesso confirmado |
| Neutro | `mascot/companion-neutro.svg` | Ouvindo, aguardando |
| Pensando | `mascot/companion-pensando.svg` | Processando (pode animar a órbita) |
| Alerta | `mascot/companion-alerta.svg` | Pendência ou atenção |
| Offline | `mascot/companion-offline.svg` | Sem conexão ou IA indisponível |
| Avatar | `mascot/companion-avatar.svg` | Chat e notificações, 32–40 px |

**Regras**
- Nunca maior que o logotipo na mesma peça. Nunca substitui o símbolo.
- Não aparece em telas de tarefa sem motivo.
- Não usar a expressão feliz para erros.
- A expressão segue o estado real do sistema, nunca o texto do modelo.
- **Próximo passo:** versão 3D para marketing a partir deste modelo, com aprovação de custo.

## 10. Design system
**Tokens:** [`tokens.json`](../brand/tokens/tokens.json) (formato DTCG, fonte da verdade) → [`tokens.css`](../brand/tokens/tokens.css) (variáveis e temas) → [`tailwind-theme.css`](../brand/tokens/tailwind-theme.css) (Tailwind v4).

**Temas:** claro e escuro completos. O padrão segue o sistema; o usuário pode fixar um tema (`data-theme`).

| Componente | Especificação |
|---|---|
| Botão | Primário: fundo `action`, texto `on-action`, altura 48, raio `md`, Poppins 600 15. Secundário: contorno `border-strong`. Fantasma. Destrutivo: `danger`. Estados: hover, pressionado, foco (anel de 2 px `focus`, recuo de 2 px), desabilitado (40%), carregando |
| Campo | Altura 48, raio `md`, borda `border-strong`. Rótulo sempre visível acima. Ajuda ou erro abaixo, com ícone. Foco com anel `focus` |
| Card | Fundo `surface`, raio `lg`, padding 16–20. Borda `border` no escuro; sombra `md` no claro |
| Modal e folha inferior | Fundo `surface-raised`, raio `xl` no topo, foco preso, fecha com Esc ou gesto |
| Navegação inferior | 5 itens: ícone 24 + rótulo 11–12 px. Centro: assistente em círculo de 56 com gradiente `brand` e sombra `ai`. Ativo: cor `link` + indicador |
| Cabeçalho | Título h2, ações em alvos de 44 × 44 |
| Progresso | Barra de 8 px, trilho `border`, preenchimento `orbit`. Sempre com rótulo em texto ("8 de 18") |
| Gráficos financeiros | Cores por categoria: roxo, ciano, laranja, rosa, verde, cinza-400. Sempre com rótulo e valor, nunca só cor |
| Mapa | Estilo escuro no tema escuro. Pinos com o símbolo pequeno. Rota em `orbit`. Atribuição do provedor sempre visível |
| Lista, calendário, checklist | Linhas de 56 px. Caixa de seleção de 24 px. Item concluído riscado, em `text-muted` |
| Notificação e toast | Fundo `surface-raised`, ícone de status, "Desfazer" quando reversível, 5 s, região `aria-live` |
| Elementos da IA | Selo "IA" (`ai-bg` + `ai`). Cartão de proposta com borda `ai-border`, antes/depois e Aprovar · Editar · Recusar. Indicador "pensando". Fontes no rodapé |

**Movimento:** 120, 200 e 320 ms; curva `standard`. A órbita só anima no estado "pensando". `prefers-reduced-motion` zera as durações.

## 11. Ícone do app e presença digital
| Canal | Arquivo | Especificação |
|---|---|---|
| iOS | `icon/png/app-icon-ios-1024.png` | 1024 px, sem transparência; o iOS aplica a máscara |
| Android | `icon/png/android-adaptive-foreground-432.png` + `background` | 108 dp @4x; símbolo dentro da área segura de 66 dp |
| Google Play | `icon/png/play-store-512.png` | 512 px |
| PWA | `icon/png/pwa-192.png`, `pwa-512.png`, `pwa-maskable-512.png` | Maskable com área segura de 80% |
| Web | `icon/favicon.svg`, `icon/favicon.ico` (16/32/48), `icon/png/apple-touch-icon-180.png` | Versão pequena do símbolo |
| Compartilhamento | `social/og-image-1200x630.png` | Open Graph e cartões de link |
| Instagram | `social/instagram-post-1080.png`, `social/profile-avatar-800.png` | Post de apresentação; avatar com recorte circular |
| YouTube | `social/youtube-banner-2560x1440.png`, `social/profile-avatar-800.png` | Conteúdo dentro da área segura de 1546 × 423 |
| Apresentações e anúncios | Logotipo horizontal + `graphics/orbit-pattern.svg` | Uma mensagem por slide |

Modelos editáveis em `social/src/` (HTML com as fontes locais).

## 12. Arquivos
Inventário completo e trechos prontos (favicon, manifest, tokens): [`brand/README.md`](../brand/README.md).

## 13. Pendências e riscos
| Item | Risco | Ação |
|---|---|---|
| Nome "Triply" | Já há ao menos uma empresa de software com esse nome (plataforma de dados, Holanda). Possíveis apps homônimos | Busca no INPI (classes 9, 39 e 42), EUIPO/USPTO, lojas de apps, domínios e perfis — com advogado de marcas |
| Símbolo | Pino com anel pode ter anterioridade | Pesquisa de marcas figurativas antes do registro |
| Wordmark | Gerada de arquivo web da Poppins, sem kerning nativo; ajuste óptico manual | Revisão por designer de tipos antes do registro |
| Mascote 3D, motion, fotografia | Ainda não produzidos | Próxima etapa, com orçamento aprovado |
| Biblioteca no Figma | Não criada | Opcional: gerar a partir destes tokens |
