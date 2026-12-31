# Triply — kit de marca v0.1 (nome provisório)

Regras de uso: [`docs/12-identidade-visual.md`](../docs/12-identidade-visual.md).

## Conteúdo
```text
brand/
├─ logo/                 símbolo, logotipos horizontal/vertical, wordmark (SVG)
│  └─ png/               exportações em PNG (fundo transparente)
├─ icon/                 ícones do app, favicon.svg, favicon.ico (16/32/48)
│  └─ png/               iOS 1024, Play 512, Android adaptativo, PWA, apple-touch
├─ mascot/               companheiro da IA: 5 expressões + avatar (SVG)
│  └─ png/               exportações em PNG
├─ graphics/             padrão de órbitas
├─ social/               OG 1200×630, Instagram 1080, YouTube 2560×1440, avatar 800
│  └─ src/               modelos editáveis (HTML)
├─ tokens/               tokens.json (DTCG) · tokens.css · tailwind-theme.css · contrast-report.md
├─ fonts/poppins/        Poppins 500/600/700 (woff2) + licença OFL
└─ preview/              prova visual da identidade
```

## Logotipos — qual usar
| Situação | Arquivo |
|---|---|
| Padrão em fundo escuro | `logo/triply-logo-horizontal-dark-bg.svg` |
| Padrão em fundo claro | `logo/triply-logo-horizontal-light-bg.svg` |
| Espaço estreito | `logo/triply-logo-vertical-*.svg` |
| Uma cor | `logo/triply-logo-*-mono-navy.svg` ou `-mono-white.svg` |
| Só o símbolo | `logo/triply-symbol.svg` (≤ 48 px: `triply-symbol-small.svg`) |

## Web: favicon, PWA e tema
Copiar para `apps/web/public/`: `icon/favicon.ico`, `icon/favicon.svg`, `icon/png/apple-touch-icon-180.png` (como `apple-touch-icon.png`), `icon/png/pwa-*.png`, `social/og-image-1200x630.png`.

```html
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#08152E">
<meta property="og:image" content="/og-image-1200x630.png">
```

```json
{
  "name": "Triply",
  "short_name": "Triply",
  "background_color": "#08152E",
  "theme_color": "#08152E",
  "display": "standalone",
  "icons": [
    { "src": "/pwa-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/pwa-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/pwa-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

## Tokens no código
```css
@import "tailwindcss";
@import "../../brand/tokens/tokens.css";
@import "../../brand/tokens/tailwind-theme.css";
```
- Escalas: `bg-tp-violet-500`, `text-tp-cyan-700`…
- Semânticos (mudam com o tema): `bg-bg`, `bg-surface`, `text-fg`, `text-fg-secondary`, `bg-action`, `text-link`, `border-line`, `bg-ai-bg`…
- Tema: o padrão segue o sistema. Para fixar: `<html data-theme="dark">` ou `data-theme="light"`.
- Fontes: Poppins (local em `fonts/poppins/` ou Google Fonts) e Inter (Google Fonts). Ambas com licença OFL.

## Regenerar
Os SVGs saem de um script único de geometria (símbolo, lockups, ícones, mascote). Os PNGs são exportados a partir dos SVGs. Ao mudar uma cor ou proporção, regenerar tudo — nunca editar um PNG à mão.
