# DESIGN_APPLE: guia iOS 26 para PWA (Ionic React, modo iOS, UI em pt-BR)

Fonte e confiança: as páginas da HIG (developer.apple.com) são renderizadas por JS e o WebFetch devolveu só o título.
Valores abaixo = valores públicos conhecidos do UIKit/SwiftUI (iOS 17-26) + medidas da comunidade.
[V] = valor oficial estável (UIColor). [A] = aproximação para web (afinar a olho contra um iPhone real).
Unidade: 1 pt = 1 px CSS.

## 1. Cores de sistema (hex)

| Token | Light | Dark |
|---|---|---|
| systemBlue (tint padrão) | #007AFF | #0A84FF |
| systemGreen | #34C759 | #30D158 |
| systemRed | #FF3B30 | #FF453A |
| systemOrange | #FF9500 | #FF9F0A |
| systemYellow | #FFCC00 | #FFD60A |
| systemPink | #FF2D55 | #FF375F |
| systemPurple | #AF52DE | #BF5AF2 |
| systemTeal | #30B0C7 | #40C8E0 |
| systemIndigo | #5856D6 | #5E5CE6 |
| systemMint | #00C7BE | #63E6E2 |
| systemCyan | #32ADE6 | #64D2FF |
| systemBrown | #A2845E | #AC8E68 |
| systemGray | #8E8E93 | #8E8E93 |
| systemGray2 | #AEAEB2 | #636366 |
| systemGray3 | #C7C7CC | #48484A |
| systemGray4 | #D1D1D6 | #3A3A3C |
| systemGray5 | #E5E5EA | #2C2C2E |
| systemGray6 | #F2F2F7 | #1C1C1E |

Texto (alfa sobre o fundo, valores UIColor):
| Token | Light | Dark |
|---|---|---|
| label | #000000 | #FFFFFF |
| secondaryLabel | rgba(60,60,67,.60) | rgba(235,235,245,.60) |
| tertiaryLabel | rgba(60,60,67,.30) | rgba(235,235,245,.30) |
| quaternaryLabel | rgba(60,60,67,.18) | rgba(235,235,245,.16) |
| placeholderText | rgba(60,60,67,.30) | rgba(235,235,245,.30) |
| link | #007AFF | #0984FF |

Fundos:
| Token | Light | Dark |
|---|---|---|
| systemBackground | #FFFFFF | #000000 |
| secondarySystemBackground | #F2F2F7 | #1C1C1E |
| tertiarySystemBackground | #FFFFFF | #2C2C2E |
| systemGroupedBackground | #F2F2F7 | #000000 |
| secondarySystemGroupedBackground (cartão/célula) | #FFFFFF | #1C1C1E |
| tertiarySystemGroupedBackground | #F2F2F7 | #2C2C2E |
| separator (hairline) | rgba(60,60,67,.29) | rgba(84,84,88,.60) |
| opaqueSeparator | #C6C6C8 | #38383A |
| systemFill | rgba(120,120,128,.20) | rgba(120,120,128,.36) |
| secondarySystemFill | rgba(120,120,128,.16) | rgba(120,120,128,.32) |
| tertiarySystemFill (campo de busca) | rgba(118,118,128,.12) | rgba(118,118,128,.24) |
| quaternarySystemFill | rgba(116,116,128,.08) | rgba(118,118,128,.18) |

Regras: usar tokens semânticos, nunca hex fixo em componente. Texto sobre tint = branco. Cor nunca é o único sinal
(par com ícone/texto). Destrutivo = systemRed. Um só tint de marca (padrão systemBlue); família pode escolher tint,
mas manter vermelho = destruir, verde = sucesso/ligado.

## 2. Tipografia

Font stack:
```css
--font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui,
        "Helvetica Neue", Roboto, "Segoe UI", Arial, sans-serif;
```
- iOS/macOS: `-apple-system` usa SF Pro real (optical sizes automáticos: Text <20pt, Display >=20pt). Não declarar `@font-face` de SF.
- Licença: SF é licenciada só para desenvolver software para plataformas Apple; NÃO embutir/hospedar os arquivos
  SF Pro na web. No Android/Windows cai em Roboto/Segoe: aceitável. Se quiser consistência: Inter (OFL), `font-feature-settings: "cv11","ss03"`; é o lookalike mais próximo.
- `font-synthesis: none; -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;`

Escala (tamanho / peso / line-height em pt; tracking SF Pro Text/Display, em px) — base "Large" (padrão):
| Estilo | Size | Peso | LH | Tracking |
|---|---|---|---|---|
| Large Title | 34 | 400 (Bold 700 em títulos de nav grandes) | 41 | +0.37 |
| Title 1 | 28 | 400 | 34 | +0.36 |
| Title 2 | 22 | 400 | 28 | +0.35 |
| Title 3 | 20 | 400 | 25 | +0.38 |
| Headline | 17 | 600 | 22 | -0.41 |
| Body | 17 | 400 | 22 | -0.41 |
| Callout | 16 | 400 | 21 | -0.32 |
| Subheadline | 15 | 400 | 20 | -0.24 |
| Footnote | 13 | 400 | 18 | -0.08 |
| Caption 1 | 12 | 400 | 16 | 0 |
| Caption 2 | 11 | 400 | 13 | +0.07 |
Uso: título de nav pequeno = 17/600; título de tab = 10/500; botão de nav = 17/400; rodapé de seção = Footnote;
cabeçalho de seção agrupada = Footnote em CAIXA ALTA, secondaryLabel, tracking -0.08 (iOS 26 usa Subheadline 15/600 sem caixa alta em alguns contextos novos; manter caixa alta por fidelidade ao Ionic).
Dynamic Type: usar `rem`/`clamp`; `html{font-size:100%}`, `-webkit-text-size-adjust:100%`. Aceitar escala até ~xxxLarge (Body 23-28) sem quebrar layout; nunca `maximum-scale`/`user-scalable=no`.
Em Ionic: `--ion-dynamic-font: -apple-system-body;` habilita Dynamic Type no Safari/PWA iOS.
Números tabulares em valores/horários: `font-variant-numeric: tabular-nums`.

## 3. Espaçamento e layout

- Grade 4/8. Margem lateral de conteúdo: 16 pt (iPhone); listas agrupadas insetadas: 16 pt cada lado (iOS 26: 20 pt em telas largas/Plus-Max). iPad: readable width max ~672 pt centralizado.
- Safe areas: `env(safe-area-inset-top|bottom|left|right)`; `viewport-fit=cover` + `apple-mobile-web-app-status-bar-style=black-translucent`.
- Tap target mínimo 44x44 pt (bordas invisíveis valem); espaço entre alvos >= 8 pt.
- Espaço entre seções agrupadas: 35 pt acima do cabeçalho; cabeçalho a célula 8; célula a rodapé 8 (ver §6).
- Padding interno de cartões: 16 pt; entre elementos relacionados 8 pt; entre blocos 20-24 pt.
- Viewport alvo: 390x844 (iPhone 14/15/16), 402x874 (16 Pro), 440x956 (16 Pro Max / 17 Pro Max).

## 4. Raios de canto (concêntricos em iOS 26: raio interno = externo - padding)
| Elemento | Raio |
|---|---|
| Lista agrupada insetada / cartão | 10 (iOS <=18) -> 26 grande em widgets; para app usar 12 [A]; iOS 26 tende a 16-20 [A]. Recomendado: **12** padrão, tokenizado |
| Botão preenchido grande (tinted/filled) | cápsula (radius = h/2) em iOS 26; iOS 18: 14 |
| Botão pequeno / chip / tag | cápsula (999px) |
| Campo de texto | 10 (inset) ou cápsula na busca (h 36, r 10 em iOS 18; cápsula iOS 26) |
| Folha (sheet) | 38-40 topo (iOS 26 ~ 38-44 por device) [A]; recomendado **38**; fundo da tela 0 |
| Alerta | 14 (iOS 18) / 26 (iOS 26) [A]; recomendado **20** |
| Action sheet | 14 / 26 [A]; botão Cancelar separado com mesmo raio |
| Ícone de app | 22.37% do lado (superelipse; usar `border-radius:22.37%` só para prévia, o iOS aplica a máscara: enviar PNG quadrado sem cantos) |
| Segmented control | 9 externo, 7 do segmento (cápsula iOS 26) |
| Toggle | cápsula |
Use `corner-shape: squircle` quando suportado (`@supports (corner-shape: squircle)`), senão `border-radius`.

## 5. Barra de navegação (navigation bar)

- Altura de conteúdo 44 pt (padrão) + safe-area-top (47-62 pt no iPhone, ex. 59 pt em 15 Pro): total ~103 pt com título grande ausente.
- Título pequeno centralizado, 17/600. Botões de ação à esquerda/direita, 17/400 tint, alvos 44x44.
- Título grande: altura extra 52 pt (34 pt bold, 41 LH), alinhado à esquerda com margem 16 (20 em iOS 26). Total expandido ~96 pt + safe area.
- Comportamento: ao rolar, título grande colapsa para o título pequeno no centro (fade-in do pequeno quando o grande passa ~ 40% do scroll); fundo da barra vazio (transparente) com conteúdo no topo; ao rolar, fundo ganha blur + hairline inferior (separator) ou, no iOS 26, o "scroll edge effect" (fade suave sem linha).
- Botão voltar: chevron `<` + título da tela anterior (ou "Voltar" em pt-BR), tint; swipe-from-left-edge (borda de 20 pt) volta com transição interativa.
- iOS 26: botões de barra dentro de cápsulas de vidro (grupos), sem fundo de barra sólido; no mínimo 44 pt.
- Ionic: `<IonHeader collapse="condense">` + `<IonTitle size="large">`.

## 6. Listas e tabelas (insetGrouped é o estilo padrão de apps de configuração/família)
- Célula: altura mínima **44 pt** (1 linha); 2 linhas (título+subtítulo) ~ 60; com ícone 29x29 (raio 6.5) e inset 16 + 29 + 16 = 60 para separador.
- Padding horizontal da célula 16 pt; vertical 11 pt (Body 17/22 -> 44 pt).
- Separador: hairline 0.5 pt (`1px` com `transform:scaleY(.5)` ou `0.5px` em DPR>=2), cor separator; inset esquerdo = 16 (sem ícone) ou 60 (com ícone); termina à direita sem inset (insetGrouped: termina na borda do cartão com inset direito 0). Último item sem separador.
- Cartão do grupo: cor secondarySystemGroupedBackground sobre systemGroupedBackground, margens laterais 16, raio ~12 [A].
- Cabeçalho de seção: Footnote 13 CAIXA ALTA secondaryLabel, padding-left 32 (16 + 16 do inset do cartão), 35 pt acima, 8 abaixo; rodapé: Footnote secondaryLabel, 8 acima, 16 abaixo.
- Disclosure: chevron `>` 13x? cor tertiaryLabel (#C4C4C7 light / #48484A dark; Ionic `chevron-forward`), 7 pt de largura, 16 pt de margem à direita.
- Valor à direita: Body secondaryLabel. Toque: fundo `systemGray4` (light #D1D1D6 / dark #3A3A3C) instantâneo ao pressionar, fade-out 250ms.
- Swipe actions: botões de 74 pt de largura mínimo, cores semânticas, destrutiva à direita (vermelho "Excluir"), swipe completo executa.
- Listas simples (plain): fundo systemBackground, sem cartão, separador full-bleed inset 16.

## 7. Barra de abas (tab bar)
- Altura 49 pt + safe-area-bottom (34 pt em iPhone sem botão home) -> total 83 pt. Ícones 25x25 [24-28], rótulo 10 pt/500, espaçamento ícone-rótulo ~2-3 pt.
- 3 a 5 abas no iPhone ("Mais" a partir de 6). Selecionada = tint; não selecionada = secondaryLabel (#8E8E93).
- Fundo (<=iOS 18): blur `backdrop-filter: saturate(180%) blur(20px)` sobre rgba(249,249,249,.94) light / rgba(29,29,29,.94) dark; hairline superior (separator).
- iOS 26 (Liquid Glass): barra flutuante em cápsula, inset ~ 21 pt laterais e ~ 25 pt do rodapé [A]; altura ~ 62-64; selecionada com bolha de vidro destacada; encolhe ao rolar para baixo (`tabBarMinimizeBehavior`) e reexpande ao rolar para cima. Opção PWA: fiel ao iOS 26 só se aguentar o custo de blur; senão usar a barra clássica.
- Nunca esconder abas em telas internas de nível 1; badges: círculo vermelho #FF3B30, texto branco 13 pt, min 18 pt.

## 8. Materiais, blur e Liquid Glass
CSS de materiais (iOS <=18 "thin/regular/thick material"):
```css
.material-regular { background: rgba(255,255,255,.72); backdrop-filter: saturate(180%) blur(20px); -webkit-backdrop-filter: saturate(180%) blur(20px); }
.material-thick   { background: rgba(255,255,255,.85); backdrop-filter: saturate(180%) blur(30px); }
.material-thin    { background: rgba(255,255,255,.50); backdrop-filter: saturate(160%) blur(14px); }
/* dark: rgba(28,28,30,.72/.85/.50) */
```
Liquid Glass (iOS 26) - aproximação web [A], usar só em camada de navegação/controles flutuantes, NUNCA em conteúdo/listas:
```css
.glass { background: rgba(255,255,255,.22); backdrop-filter: blur(24px) saturate(180%) brightness(1.05);
  border: .5px solid rgba(255,255,255,.55);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.65), inset 0 -1px 0 rgba(255,255,255,.12), 0 8px 32px rgba(0,0,0,.12); }
/* dark: bg rgba(40,40,44,.35), borda rgba(255,255,255,.18) */
```
Regras: vidro não empilha em vidro; contraste de texto >= 4.5:1 mesmo sobre conteúdo variável (adicionar scrim sutil); usar `@media (prefers-reduced-transparency: reduce)` -> fundo sólido; `prefers-contrast: more` -> borda forte. Performance: limitar a <= 3 camadas blur na tela; testar em iPhone antigo (iPhone 11).

## 9. Sombras e elevação
iOS usa pouca sombra; hierarquia vem de cor/material.
- Cartão em lista agrupada: sem sombra.
- Sheet/popover/menu: `0 10px 40px rgba(0,0,0,.18)` (dark: `0 10px 40px rgba(0,0,0,.5)`).
- Botão flutuante/vidro: `0 4px 16px rgba(0,0,0,.12)`.
- Elevação em dark = fundo mais claro (systemBackground -> secondary -> tertiary), não sombra.

## 10. Botões
- Tipos: Filled (fundo tint, texto branco, 17/600), Tinted (fundo tint 15% , texto tint), Gray (secondarySystemFill, texto tint), Plain (só texto tint, 17/400).
- Alturas: grande 50 (raio cápsula), médio 44 [iOS 26 padrão cápsula], pequeno 34-36 (min tap 44 via padding invisível), mini 28.
- Padding horizontal 20 (grande/médio) / 14 (pequeno). Largura total em ações primárias de tela: margem 16/20.
- Estados: pressionado = opacidade .6 (plain) ou escurece 12% (filled); desabilitado = opacidade .3 (iOS: tertiary). Transição 100 ms ease-out ao pressionar, 250 ms ao soltar.
- Destrutivo: tint = systemRed. Um botão primário por tela.

## 11. Sheets, alertas, action sheets, menus
- Sheet (modal card): sobe do rodapé, topo com raio ~38, fundo do conteúdo secondarySystemGroupedBackground/systemGroupedBackground; "grabber" 36x5 pt, raio 2.5, cor `rgba(60,60,67,.3)` a 5 pt do topo; detents: medium (~50%) e large (quase tela cheia, margem superior = safe-top + ~10 pt e a tela de trás recua com escala .92 e dim); fecha com arrasto/toque fora; botão Concluído/Cancelar na barra do sheet.
- Dim/scrim: `rgba(0,0,0,.4)` (dark: `rgba(0,0,0,.6)`).
- Alerta: largura 270 (iOS 18) / ~ 300 [A] iOS 26, título 17/600 centrado, mensagem 13/400, botões em linha 44 pt com hairline, ação preferida peso 600, destrutiva vermelha; máx 2-3 botões; fundo material thick. Poucos textos: pergunta clara + verbos específicos ("Excluir tarefa", não "OK").
- Action sheet (iPhone): bloco de ações agrupado, 57 pt por linha (17 pt), tint; destrutiva vermelha no topo; Cancelar bloco separado abaixo 8 pt, peso 600; margem 8 laterais.
- Menu de contexto / pull-down: material regular, raio 14, linha 44, ícones à direita, sombra de sheet. Usar `IonPopover`/`IonActionSheet` em iOS mode.

## 12. Campos de texto, toggles, segmentados
- Campo: altura 44 (em lista = a própria célula, rótulo à esquerda 17, valor à direita). Isolado: fundo tertiarySystemFill, raio 10, padding 11x12, placeholder = placeholderText. Foco: cursor tint (`caret-color`), sem anel azul de contorno (usar `outline:none` mas manter indicação por caret). Botão limpar (x) 17 pt. Fonte >= 16 px para evitar zoom do Safari.
- Busca: altura 36, cápsula/raio 10, ícone lupa + placeholder "Buscar", botão "Cancelar" tint ao focar; fundo tertiarySystemFill.
- Toggle (Switch): 51x31, thumb 27 branco com sombra `0 3px 8px rgba(0,0,0,.15), 0 3px 1px rgba(0,0,0,.06)`; ligado #34C759 (dark #30D158), desligado fill #E9E9EA (dark #39393D); transição 250 ms spring.
- Segmented: altura 32 (iOS 26 ~ 36), fundo tertiarySystemFill, thumb branco (dark #636366) raio 7 com sombra leve, texto 13/500 (selecionado 600). 2-5 segmentos, rótulos curtos.
- Stepper, Picker rodinha (altura 216, linhas 32), DatePicker compacto/inline: usar componentes Ionic.

## 13. Ícones
- SF Symbols: licença só para apps em plataformas Apple (e design mockups); NÃO usar em PWA/web. 
- Melhor substituto open: **Ionicons v7 (MIT)** já vem com Ionic, tem variantes `outline`/`filled`/`sharp` e estilo iOS nativo, ótimo para tab bar (par outline não selecionada / filled selecionada). Segunda opção: **Lucide** (ISC; traço 2 px uniforme, mais "linha fina", menos SF-like). Para pesos e variedade maior: Phosphor (MIT, 6 pesos) é o que mais lembra os pesos do SF, mas Ionicons é o mais fiel de graça. Recomendação: Ionicons + Lucide para lacunas.
- Tamanhos: tab 25-28, nav 22-24, lista 20-22 (ícone em quadrado colorido 29x29 raio 6.5, ícone branco 17-18), traço ~ 1.5-2 px alinhado ao peso do texto (regular).
- Ícones de app (PWA): `apple-touch-icon` 180x180 PNG sem transparência e sem cantos (iOS arredonda); 1024x1024 mestre; ícone limpo, fundo cheio, sem texto pequeno. iOS 26 aceita ícones em camadas (Icon Composer) só em nativo; no PWA usar plano. `theme-color` por esquema: `<meta name="theme-color" content="#F2F2F7" media="(prefers-color-scheme: light)">` / `#000000` dark.

## 14. Modo escuro
- Seguir `prefers-color-scheme`; permitir override Claro/Escuro/Automático (`data-theme`/classe `.ion-palette-dark`).
- Fundo base preto puro (#000) em agrupados e systemBackground; células #1C1C1E; elevação = mais claro (#2C2C2E, #3A3A3C).
- Cores de sistema têm versão dark mais clara (tabela §1); não inverter cores à mão.
- Imagens: reduzir brilho levemente (`filter: brightness(.9)`), evitar fundos brancos puros; sombras quase invisíveis.
- Separadores mais escuros (#38383A opaco). `color-scheme: light dark;` no `:root` para controles nativos.

## 15. Movimento e háptico
- Durações: toque/realce 100-150 ms; push de navegação 350 ms; sheet 400-500 ms; alerta 250 ms; fade 200 ms.
- Curvas: push nav `cubic-bezier(0.36, 0.66, 0.04, 1)` (iOS 7+ ease-out forte) ~ 350-500 ms; ease padrão `cubic-bezier(0.25, 0.1, 0.25, 1)`; spring aproximada: `cubic-bezier(0.32, 0.72, 0, 1)` 500 ms (sheet/drawer; é a curva usada por vaul/Sheets web); spring CSS `linear()` com damping ~ 0.8 (resposta 0.4-0.5 s) se disponível. Bounce moderado, nada exagerado.
- Gestos: interruptível e acompanhando o dedo (swipe-back, arrastar sheet); rubber-band no overscroll (`overscroll-behavior` padrão do Safari).
- Navegação push: tela nova entra da direita; a anterior move ~ 30% para a esquerda com dim; título faz crossfade.
- `prefers-reduced-motion: reduce` -> trocar slides por fade 150 ms, sem parallax/bounce.
- Háptico: Web não tem API em iOS Safari (`navigator.vibrate` não existe no iOS). Truque: `<input type="checkbox" switch>` do Safari 17.4+ gera háptico leve nativo no toggle; não depender disso. Não prometer háptico.

## 16. Acessibilidade
- Contraste: texto >= 4.5:1 (>= 3:1 para >= 18 pt bold / ícones); secondaryLabel sobre branco = ~ 4.6:1 (ok), tertiaryLabel só decorativo/placeholder. Verificar tint sobre vidro.
- Dynamic Type (ver §2); layouts que reflowem (HStack vira VStack) em tamanhos grandes; sem truncar sem necessidade; nunca fixar altura de linha em px.
- Alvos 44x44; `aria-label` em botões de ícone (pt-BR: "Voltar", "Adicionar", "Fechar", "Mais"); foco visível para teclado (`:focus-visible`); VoiceOver: ordem lógica, `role` corretos, headings.
- Respeitar `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`, `forced-colors`.
- Idioma `<html lang="pt-BR">`, datas `Intl.DateTimeFormat('pt-BR')`, "Excluir/Cancelar/Concluído/Voltar/Buscar/Editar/Salvar" (verbos da Apple em pt-BR).

## 17. Ionic: o que sobrescrever (modo iOS forçado)
```ts
setupIonicReact({ mode: 'ios', rippleEffect: false, swipeBackEnabled: true });
```
```css
:root {
  --ion-font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, Roboto, sans-serif;
  --ion-dynamic-font: -apple-system-body;
  --ion-color-primary: #007AFF; --ion-color-primary-rgb: 0,122,255; --ion-color-primary-contrast: #fff;
  --ion-color-success: #34C759; --ion-color-warning: #FF9500; --ion-color-danger: #FF3B30;
  --ion-background-color: #FFFFFF; --ion-text-color: #000000;
  --ion-item-background: #FFFFFF;                  /* célula agrupada */
  --ion-item-border-color: rgba(60,60,67,.29);
  --ion-toolbar-background: rgba(249,249,249,.94); --ion-toolbar-border-color: rgba(60,60,67,.29);
  --ion-tab-bar-background: rgba(249,249,249,.94); --ion-tab-bar-color: #8E8E93; --ion-tab-bar-color-selected: #007AFF;
  --ion-card-background: #FFFFFF; --ion-safe-area-top: env(safe-area-inset-top);
  --ion-margin: 16px; --ion-padding: 16px;
}
ion-content.grouped { --background: #F2F2F7; }          /* IonList inset */
ion-header ion-toolbar, ion-tab-bar { backdrop-filter: saturate(180%) blur(20px); }
@media (prefers-color-scheme: dark) {
  :root {
    --ion-background-color: #000; --ion-text-color: #fff; --ion-item-background: #1C1C1E;
    --ion-color-primary: #0A84FF; --ion-color-success: #30D158; --ion-color-warning: #FF9F0A; --ion-color-danger: #FF453A;
    --ion-toolbar-background: rgba(29,29,29,.94); --ion-tab-bar-background: rgba(29,29,29,.94);
    --ion-item-border-color: rgba(84,84,88,.6); --ion-card-background: #1C1C1E;
  }
  ion-content.grouped { --background: #000; }
}
```
Pontos de ajuste adicionais: `ion-list[inset]` com `border-radius:12px`; `ion-item --min-height:44px; --padding-start:16px`;
`ion-title` large 34/700; `ion-searchbar` altura 36 / raio 10 / fundo `--background: rgba(118,118,128,.12)`;
`ion-modal` sheet via `breakpoints=[0,.5,1] initialBreakpoint=.5` + `handle` (grabber), `--border-radius:38px 38px 0 0`;
`ion-alert`/`ion-action-sheet --border-radius:14px`; `ion-toggle` já tem 51x31 em iOS mode;
`ion-segment` usa iOS mode; `ion-ripple-effect` desligado. Desativar callout/seleção: `-webkit-touch-callout:none; -webkit-tap-highlight-color:transparent; user-select:none` em UI (não em texto de conteúdo).
Meta PWA: `apple-mobile-web-app-capable`, `viewport-fit=cover`, manifest `display:"standalone"`, `background_color` por esquema.

## 18. Skills de agente (HIG) encontradas, regras úteis
Nenhuma é da Apple; todas comunitárias e não verificadas por mim (não li os arquivos):
raintree-technology/apple-hig-skills, ehmo/platform-design-skills (README sem números), dickwu/apple-design-skill,
ebuntario/apple-hig, wshobson/agents (mobile-ios-design). Regras gerais que repetem: um primário por tela, alvos 44 pt,
hierarquia por tipografia/peso, Liquid Glass só na camada de navegação, rótulos de ação com verbos, suportar Dynamic Type/Reduce Motion.
Nada concreto novo além deste arquivo.

## 19. Checklist rápida de fidelidade
1. Fundo agrupado #F2F2F7 / #000 e cartões brancos / #1C1C1E, sem sombra.
2. Texto 17/22 SF, títulos grandes 34 bold colapsáveis, tint único #007AFF.
3. Células 44+ pt, separador hairline inset 16, chevron cinza.
4. Tab bar 49+34, ícones Ionicons outline/filled, rótulo 10.
5. Sheets com grabber e detents; alertas centrados 270-300 de largura.
6. Blur só em barras/sheets; tema escuro verdadeiro (#000); animações 350-500 ms com curva spring.
7. Testar em iPhone real (Safari standalone), com texto grande e Reduce Motion.
