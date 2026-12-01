import { useEffect, useRef } from 'react';

// Fundo estilo papel de parede do iPhone (iOS 26): gradiente vivo com manchas que se movem devagar.
// Cores tiradas da logo (pintura dos gatos): azul-marinho, azul, violeta e o pêssego quente do pelo.
// É o mesmo para todos; a cor de cada pessoa fica nos botões e destaques.
// Só usa gradientes + transform (leve no iPhone). A mistura com branco/preto fica no liquid.css.
const LOGO: [string, string, string, string] = ['#14306E', '#2F74D8', '#7D4FD0', '#F0A868'];

/** converte qualquer cor CSS (inclusive color-mix/oklab) em #rrggbb */
function toHex(css: string) {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const g = c.getContext('2d')!; g.fillStyle = css; g.fillRect(0, 0, 1, 1);
  const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
  return '#' + [r, gr, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** barra de status do Android (e do navegador) com a cor do topo do papel de parede */
function syncBarColor(el: HTMLElement) {
  const probe = document.createElement('span');
  el.appendChild(probe);
  probe.style.color = 'var(--c1)';
  const hex = toHex(getComputedStyle(probe).color);
  probe.remove();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hex);
}

export function Wallpaper() {
  const p = LOGO;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    syncBarColor(el);
    // tema claro/escuro muda a classe do <html>
    const obs = new MutationObserver(() => syncBarColor(el));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={ref} className="wallpaper" aria-hidden
      style={{ ['--w1' as string]: p[0], ['--w2' as string]: p[1], ['--w3' as string]: p[2], ['--w4' as string]: p[3] }}>
      <i /><i /><i /><i />
    </div>
  );
}
