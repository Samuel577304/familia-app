// Fundo estilo papel de parede do iPhone (iOS 26): gradiente vivo de várias cores com manchas que se movem
// devagar. As duas primeiras cores são da pessoa (dominantes); as outras duas são complementares.
// Só usa gradientes + transform (leve no iPhone). A mistura com branco/preto fica no liquid.css.
const PALETTES: Record<string, [string, string, string, string]> = {
  blue: ['#3FA9FF', '#0047FF', '#B04BFF', '#FF6FB5'],
  indigo: ['#5E5CE6', '#2E1BFF', '#FF5FA8', '#33C7FF'],
  purple: ['#BF5AF2', '#7A1FFF', '#FF4F7B', '#FFA43A'],
  pink: ['#FF4F8B', '#FF2D55', '#B04BFF', '#FFB03A'],
  red: ['#FF453A', '#E0102F', '#FF9F0A', '#B04BFF'],
  orange: ['#FF9F0A', '#FF5A1F', '#FF2D7A', '#FFD60A'],
  yellow: ['#FFD60A', '#FF9F0A', '#30D158', '#FF5FA8'],
  green: ['#30D158', '#00A88F', '#3FA9FF', '#D4F06A'],
  mint: ['#3FE0D0', '#00B37E', '#0A84FF', '#B04BFF'],
  teal: ['#40C8E0', '#0A6CFF', '#30D158', '#7A5CFF'],
  cyan: ['#4FD8FF', '#0A84FF', '#7A5CFF', '#3FE0D0'],
  brown: ['#D9A066', '#B5651D', '#FF9F0A', '#FF5F6D'],
  gray: ['#8E9BB0', '#4A5A78', '#AF52DE', '#5AC8FA'],
};

export function Wallpaper({ color }: { color: string }) {
  const p = PALETTES[color] ?? PALETTES.blue;
  return (
    <div className="wallpaper" aria-hidden
      style={{ ['--w1' as string]: p[0], ['--w2' as string]: p[1], ['--w3' as string]: p[2], ['--w4' as string]: p[3] }}>
      <i /><i /><i /><i />
    </div>
  );
}
