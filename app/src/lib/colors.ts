// Cores de sistema iOS (claro, escuro). Fonte: docs/DESIGN_APPLE.md §1
export const SYSTEM_COLORS: Record<string, [string, string, string]> = {
  blue: ['#007AFF', '#0A84FF', 'Azul'],
  indigo: ['#5856D6', '#5E5CE6', 'Índigo'],
  purple: ['#AF52DE', '#BF5AF2', 'Roxo'],
  pink: ['#FF2D55', '#FF375F', 'Rosa'],
  red: ['#FF3B30', '#FF453A', 'Vermelho'],
  orange: ['#FF9500', '#FF9F0A', 'Laranja'],
  yellow: ['#FFCC00', '#FFD60A', 'Amarelo'],
  green: ['#34C759', '#30D158', 'Verde'],
  mint: ['#00C7BE', '#63E6E2', 'Menta'],
  teal: ['#30B0C7', '#40C8E0', 'Azul-petróleo'],
  cyan: ['#32ADE6', '#64D2FF', 'Ciano'],
  brown: ['#A2845E', '#AC8E68', 'Marrom'],
  gray: ['#8E8E93', '#8E8E93', 'Cinza'],
};
export const MEMBER_COLORS = ['blue', 'indigo', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'mint', 'teal', 'brown'];

/** var CSS que já troca sozinha entre claro/escuro */
export const sysColor = (name: string) => `var(--sys-${SYSTEM_COLORS[name] ? name : 'gray'})`;

export function applyTint(name: string) {
  const [l, d] = SYSTEM_COLORS[name] ?? SYSTEM_COLORS.blue;
  const root = document.documentElement;
  const dark = root.classList.contains('ion-palette-dark');
  const hex = dark ? d : l;
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
  root.style.setProperty('--ion-color-primary', hex);
  root.style.setProperty('--ion-color-primary-rgb', rgb);
  root.style.setProperty('--ion-color-primary-shade', hex);
  root.style.setProperty('--ion-color-primary-tint', hex);
  root.style.setProperty('--tint', hex);
}

let media: MediaQueryList | null = null;
export function applyTheme(mode: 'system' | 'light' | 'dark', tint: string) {
  media ??= window.matchMedia('(prefers-color-scheme: dark)');
  const set = () => {
    const dark = mode === 'dark' || (mode === 'system' && media!.matches);
    document.documentElement.classList.toggle('ion-palette-dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#05070F' : '#EEF2FB');
    applyTint(tint);
  };
  media.onchange = set;
  set();
}
