# Liquid Glass (iOS 26) para Ionic React PWA (modo iOS forcado)

Fontes lidas: Apple Newsroom (jun/2025, so trechos da busca), WWDC25 "Meet Liquid Glass"/219 (transcricao, sem numeros), buscas sobre SVG refraction em Safari.
Valores numericos abaixo: Apple nao publica a maioria; tudo marcado [A] e estimativa (medida em capturas/uso do iOS 26). Ajustar a olho.

## 1. O que mudou vs iOS 18
- Liquid Glass: material translucido que refrata/reflete o fundo, adapta claro/escuro, so na camada de navegacao/controles (NAO em conteudo como listas/tabelas).
- Tab bar: capsula flutuante, solta das bordas, encolhe ao rolar para baixo (minimiza, so icone ativo + pill) e volta ao rolar para cima.
- Toolbars/nav bars: botoes de vidro individuais (circulos 44pt ou capsulas), sem barra opaca de fundo; titulo grande flutua sobre o conteudo.
- Scroll edge effect (soft): conteudo se dissolve suavemente sob o vidro, no lugar da barra com hairline. "Hard" so para headers fixos de colunas.
- Conteudo se estende por baixo das barras (edge to edge); safe-area vira apenas margem de rolagem.
- Concentricidade: cantos de controles = raio do container - padding. Raios maiores no geral; capsulas para botoes.
- Sheets: flutuam inset, cantos arredondados em todos os lados (nao so topo), fundo de vidro; ao expandir viram opacos/brancos e encostam nas bordas.
- Menus/popovers: "brotam" do botao tocado (morph de escala a partir do ponto de origem), vidro mais espesso, sombra mais funda.
- Controles: toggle, slider e segmented tem thumb de vidro que "levanta" ao toque (escala maior, refracao), repouso quieto/sutil.
- Busca: campo na parte de baixo (capsula de vidro, perto do polegar), as vezes integrado na tab bar como botao de busca separado.
- Regra: sem vidro sobre vidro (em cima de vidro usar preenchimento/vibrancy); Regular na maioria, Clear so sobre midia rica + camada de escurecimento; nunca misturar. Tint so no controle primario.
- Acessibilidade: Reduzir Transparencia = vidro mais fosco; Aumentar Contraste = quase preto/branco com borda; Reduzir Movimento = sem elasticidade.

## 2. Receitas CSS
Tokens (colocar em `:root`, tema Ionic via `--ion-*` ja existente):
```css
:root{
  --lg-blur: 20px; --lg-sat: 180%;
  --lg-bg: rgba(255,255,255,.34);           /* regular claro [A] */
  --lg-bg-clear: rgba(255,255,255,.12);     /* clear claro [A] */
  --lg-border: rgba(255,255,255,.55);
  --lg-spec: rgba(255,255,255,.9);
  --lg-shadow: 0 8px 32px rgba(20,30,60,.16), 0 1px 3px rgba(20,30,60,.10);
  --lg-dim: rgba(0,0,0,.18);                /* camada de escurecimento p/ clear */
}
@media (prefers-color-scheme: dark){ :root{
  --lg-bg: rgba(40,40,46,.42); --lg-bg-clear: rgba(30,30,34,.14);
  --lg-border: rgba(255,255,255,.18); --lg-spec: rgba(255,255,255,.55);
  --lg-shadow: 0 10px 36px rgba(0,0,0,.45), 0 1px 3px rgba(0,0,0,.35);
}}
```
Regular (base de tab bar, botoes, sheets, menus):
```css
.glass{
  position:relative; isolation:isolate;
  background: var(--lg-bg);
  -webkit-backdrop-filter: blur(var(--lg-blur)) saturate(var(--lg-sat));
  backdrop-filter: blur(var(--lg-blur)) saturate(var(--lg-sat));
  border-radius: 999px;
  box-shadow:
    var(--lg-shadow),
    inset 0 1px 0 var(--lg-spec),               /* brilho especular topo */
    inset 0 -1px 0 rgba(255,255,255,.12),       /* borda inferior suave */
    inset 0 0 0 1px var(--lg-border),           /* aro */
    inset 0 0 18px rgba(255,255,255,.10);       /* luz interna [A] */
}
/* Brilho de borda em gradiente (mais "vidro"): */
.glass::before{
  content:""; position:absolute; inset:0; border-radius:inherit; padding:1px; pointer-events:none;
  background: linear-gradient(145deg, rgba(255,255,255,.9), rgba(255,255,255,0) 35%, rgba(255,255,255,0) 65%, rgba(255,255,255,.5));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude;
}
```
Clear (so sobre foto/gradiente vivo; precisa dimming atras):
```css
.glass--clear{ background:var(--lg-bg-clear);
  -webkit-backdrop-filter: blur(6px) saturate(140%); backdrop-filter: blur(6px) saturate(140%); }
.glass--clear.dim::after{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--lg-dim);z-index:-1}
```
Tinted (acao primaria; cor mistura com o fundo, nao e chapada):
```css
.glass--tint{ --tint: 10,132,255;           /* iOS blue [A] */
  background: linear-gradient(rgba(var(--tint),.55), rgba(var(--tint),.38)); color:#fff;
  box-shadow: var(--lg-shadow), inset 0 1px 0 rgba(255,255,255,.55), inset 0 0 0 1px rgba(255,255,255,.25); }
```
Fallbacks e acessibilidade:
```css
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){
  .glass{ background: rgba(245,245,250,.92); } }
@media (prefers-reduced-transparency: reduce){
  .glass{ background:rgba(250,250,252,.94); -webkit-backdrop-filter:none; backdrop-filter:none; } }
@media (prefers-contrast: more){ .glass{ background:#fff; box-shadow:inset 0 0 0 1.5px #000; } }
```
Dica de perf: backdrop-filter em no maximo ~6-8 elementos visiveis; nao aninhar vidro dentro de vidro (cada um custa um passe).

Refracao SVG (OPCIONAL, so Chromium): `backdrop-filter:url(#lg-refract)` com feImage (mapa de deslocamento) + feDisplacementMap NAO funciona no Safari/iOS (falha silenciosa: parseia e nao renderiza; @supports mente; bugs WebKit abertos). Firefox tambem nao. Como o app e PWA no iPhone, tratar como enfeite de desktop:
```css
.glass.refract{ -webkit-backdrop-filter: blur(var(--lg-blur)) saturate(var(--lg-sat)); backdrop-filter: blur(var(--lg-blur)) saturate(var(--lg-sat)); }
@supports (backdrop-filter:url(#x)) and (not (-webkit-touch-callout:none)){  /* exclui iOS [A] */
  .glass.refract{ backdrop-filter: url(#lg-refract) blur(2px) saturate(var(--lg-sat)); } }
```
```html
<svg width="0" height="0" style="position:absolute"><filter id="lg-refract" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
 <feImage href="data:image/png;base64,..." result="map"/>   <!-- mapa: gradiente radial, vermelho/verde = dx/dy, neutro 128 no centro -->
 <feDisplacementMap in="SourceGraphic" in2="map" scale="40" xChannelSelector="R" yChannelSelector="G"/></filter></svg>
```
Em iOS a "refracao" sera so a borda especular + saturate: e o que da a leitura de vidro. Se o filtro SVG mudar, trocar o `id` (Safari/Chrome cacheiam por id).

## 3. Raios e tamanhos (todos [A], em pt/px CSS)
- Tab bar: capsula flutuante, altura 62-64, raio 999 (=32), margem lateral 21-25, a ~8-12 acima do safe-area bottom (`bottom: max(env(safe-area-inset-bottom),8px)`). Largura = 100vw - 2*21.
- Item selecionado: pill de vidro interno altura ~54 (padding 4 da barra), raio 999; icone 24-26 + label 10-10.5pt semibold; selecionado em tint (azul/cor do app), demais em `label` secundario.
- Tab bar minimizada (rolando): altura ~48, largura ~ icones (some labels), so pill ativa; volta no scroll-up.
- Botoes de nav (voltar, acao): circulo 44x44 (visual ~40-44), icone SF-like 20-22, gap 8-12 entre botoes, margem 16-20 da borda. Agrupar 2+ acoes numa unica capsula de vidro 44 de altura.
- Botao primario grande: capsula altura 50-52 (raio 999), texto 17 semibold; secundario "glass" mesma altura; botao pequeno altura 34-36.
- Sheet: raio 38-44 (iOS 26 segue raio do display ~ 47-55 em iPhone); inset lateral 8 e inferior 8 quando em detent medio (flutuante); ao expandir total: raio ~38-44 no topo, bordas encostam. Handle opcional 36x5 centrado. Fundo: vidro regular + 80-90% de opacidade para conteudo.
- Cards/listas: inset grouped raio 26 [A] (era 10 no iOS 18; no 26 vi ~24-28); celula com padding 16; separador inset 16, hairline .33. Cards maiores/hero raio 28-34. Concentricidade: raio interno = raio externo - padding (ex.: card 28 com padding 12 => thumb 16).
- Search bottom: capsula altura 44-48, raio 999, lupa 17, placeholder 17.
- Segmented: capsula altura 32-36, thumb de vidro altura 28-32 com inset 2, raio 999. Toggle: 51x31 (igual), thumb vidro 28x(~37 ao pressionar) [A]. Slider: trilho 4-6, thumb capsula 36x24 [A].
- Menu: raio 22-26 [A], largura 250-270, itens altura 44, sombra funda.
- Tipografia: SF Pro (`-apple-system`), titulo grande 34 bold, titulo nav 17 semibold, corpo 17, secundario 15, legenda 12-13.
- Ionic: tab bar = `ion-tab-bar` com `--background:transparent`, posicionar `position:fixed` e aplicar `.glass`; `ion-toolbar{--background:transparent;--border-width:0}`; `ion-content{--padding-bottom:calc(env(safe-area-inset-bottom)+96px)}` p/ conteudo passar sob a barra; `ion-header::after`/`ion-footer::before` com `mask-image:linear-gradient` p/ scroll edge (ver abaixo).
```css
.edge-top{position:fixed;top:0;left:0;right:0;height:calc(env(safe-area-inset-top)+56px);pointer-events:none;z-index:9;
 -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
 -webkit-mask-image:linear-gradient(#000 40%,transparent);mask-image:linear-gradient(#000 40%,transparent);
 background:linear-gradient(var(--ion-background-color) 0%,transparent 100%);} /* scroll edge soft [A] */
```

## 4. Movimento
Springs via `linear()` (Chrome/Safari 17.2+; fallback `cubic-bezier`):
```css
:root{
 /* mola suave (UI, ~ SwiftUI .smooth) */
 --spring-smooth: linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017 19.4%,1.077 22.4%,1.121 25.9%,1.149 29.7%,1.152 33%,1.108 40%,1.054 47%,1.014 54%,.995 61%,.99 68%,1);
 /* com bounce (press release, toggle, tab pill) */
 --spring-bounce: linear(0,.178 2.3%,.563 5.9%,.941 10.3%,1.139 14.3%,1.211 17.5%,1.16 22%,1.02 29%,.975 36%,.99 45%,1.003 58%,1);
 --ease-out: cubic-bezier(.2,.8,.2,1);   /* fallback */
}
```
(aproximacoes [A]; gerar curvas finais em linear-easing-generator se precisar.)
- Press: `scale(.96)` em ~120ms ease-out ao tocar; soltar com `--spring-bounce` ~450ms. Controles de vidro "levantam": scale 1.08 + sombra maior + brilho especular mais forte (thumb de toggle/slider/segmented).
- Troca de tab: pill selecionada desliza (translateX) 350-450ms `--spring-smooth`; icone troca com scale .9->1; conteudo cross-fade 200ms (nao deslizar tudo).
- Minimizar tab bar no scroll: 300ms `--spring-smooth`, `transform: translateY` + `scale(.92)` + labels opacity 0; gatilho por scroll delta > 12px [A].
- Lista aparece: itens com translateY(12px)+opacity 0 -> normal, stagger 30-40ms, max 8 itens, 400ms smooth.
- Sheet: sobe 450-500ms `--spring-smooth`; morph de menu: `transform-origin` no ponto do botao, scale .3 -> 1 + opacity, 350ms bounce suave; o botao de origem some (fade) durante.
- Reduced motion:
```css
@media (prefers-reduced-motion: reduce){ *{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important} }
```
  (manter so fades curtos 150ms, sem mola/escala).
- Animar apenas `transform` e `opacity`; nunca animar `backdrop-filter` blur (caro e pisca no Safari).

## 5. Fundo (mesh gradient estilo wallpaper iOS 26)
Wallpapers padrao do iOS 26: gradientes suaves e saturados, manchas grandes de 2-4 cores (azul/roxo/rosa/laranja/ciano), sem detalhe fino; claros tem tons pasteis luminosos, escuros tem azul-marinho profundo com brilhos de cor [A, de memoria do visual]. Ideal: fundo vivo e liso para o vidro ter o que refratar.

Receita A (estatica, mais leve, claro):
```css
body{background:
 radial-gradient(60% 45% at 15% 10%, #8ec5ff 0%, transparent 70%),
 radial-gradient(55% 45% at 90% 20%, #ffb3d9 0%, transparent 70%),
 radial-gradient(60% 50% at 80% 90%, #ffd9a0 0%, transparent 70%),
 radial-gradient(60% 50% at 10% 85%, #b9a6ff 0%, transparent 70%), #eef2fb;}
```
Receita B (animada, blobs; claro/escuro por variaveis):
```css
:root{--b1:#7cb7ff;--b2:#ff9fcf;--b3:#ffd08a;--b4:#a98bff;--bgbase:#eef2fb}
@media (prefers-color-scheme:dark){:root{--b1:#1f5bd6;--b2:#8a2be2;--b3:#e0457b;--b4:#0aa5c9;--bgbase:#070b1a}}
.mesh{position:fixed;inset:0;z-index:-1;background:var(--bgbase);overflow:hidden;contain:strict}
.mesh i{position:absolute;width:70vmax;height:70vmax;border-radius:50%;filter:blur(60px);opacity:.75;will-change:transform;
 animation:drift 28s ease-in-out infinite alternate}
.mesh i:nth-child(1){background:var(--b1);left:-20%;top:-15%}
.mesh i:nth-child(2){background:var(--b2);right:-25%;top:5%;animation-duration:34s;animation-delay:-8s}
.mesh i:nth-child(3){background:var(--b3);left:10%;bottom:-30%;animation-duration:40s;animation-delay:-15s}
.mesh i:nth-child(4){background:var(--b4);right:-15%;bottom:-20%;animation-duration:31s;animation-delay:-3s}
@keyframes drift{to{transform:translate3d(12vmax,-8vmax,0) scale(1.15) rotate(25deg)}}
@media (prefers-reduced-motion:reduce){.mesh i{animation:none}}
```
Receita C (escuro, aurora): base `#05070f` + 3 radial-gradients (`#1b3fff55`, `#a21cff44`, `#ff2d8a33`) em `background-size:200% 200%` animando `background-position` 40s [A]; mais barata mas pode dar banding: somar `body::after` com ruido SVG `feTurbulence` opacity .04.
Performance (iPhone Safari):
- 4 blobs ja e o teto; `filter:blur` em elemento grande e caro: preferir radial-gradient sem filter (receita A) e animar so `transform`. Evitar `mix-blend-mode`.
- `contain:strict`, `will-change:transform` so nos blobs, `transform:translate3d`. Pausar animacao quando `document.hidden` e em Economia de Energia (`prefers-reduced-motion` ou matchMedia + visibilitychange).
- Banding em gradiente escuro: ruido sutil. Cor do status bar: `<meta name="theme-color">` igual ao topo do fundo.
- Vidro por cima de fundo animado re-computa blur a cada frame: se travar, congelar fundo (animation-play-state:paused) durante scroll.

## Referencias
- apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/
- developer.apple.com/videos/play/wwdc2025/219/ (Meet Liquid Glass); HIG Materials; Adopting Liquid Glass (nao lidos)
- dev.to/devyatov/liquid-glass-on-the-web-6-ways-to-build-it-with-css-and-svg; WebKit bug 313914 (url() em backdrop-filter)
