const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const money = (v: number) => brl.format(v);

export const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const parseIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

export const monthRange = (ref: Date) => {
  const from = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const to = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
  return { from: isoDate(from), to: isoDate(to) };
};
export const monthName = (d: Date) =>
  d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());

export function dayLabel(iso: string) {
  const today = isoDate(new Date());
  if (iso === today) return 'Hoje';
  if (iso === isoDate(addDays(new Date(), -1))) return 'Ontem';
  return parseIso(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' })
    .replace(/^./, (c) => c.toUpperCase());
}

/** "vence em 5 h", "venceu há 2 dias" */
export function dueLabel(dueIso: string) {
  const ms = new Date(dueIso).getTime() - Date.now();
  const abs = Math.abs(ms);
  const h = Math.round(abs / 3600_000);
  const txt = abs < 3600_000 ? `${Math.max(1, Math.round(abs / 60_000))} min`
    : h < 48 ? `${h} h` : `${Math.round(h / 24)} dias`;
  return ms >= 0 ? `vence em ${txt}` : `venceu há ${txt}`;
}

export function timeAgo(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  return `há ${Math.round(h / 24)} d`;
}

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const keywordOf = (note: string) => strip(note.trim().split(/\s+/)[0] ?? '');

/**
 * Entende "mercado 45,90", "uber 18 ontem", "32,50 padaria".
 * Devolve valor, descrição, data e a categoria pelas regras aprendidas.
 */
export function parseQuick(text: string, rules: { keyword: string; category_id: string }[]) {
  let rest = ` ${text} `;
  let date = new Date();
  if (/\sontem\s/i.test(rest)) { date = addDays(date, -1); rest = rest.replace(/\sontem\s/i, ' '); }
  else if (/\santeontem\s/i.test(rest)) { date = addDays(date, -2); rest = rest.replace(/\santeontem\s/i, ' '); }
  rest = rest.replace(/\shoje\s/i, ' ');
  // todos os números do texto; "1.234" é mil duzentos e trinta e quatro, "12,50" tem centavos
  const nums = [...rest.matchAll(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi)];
  // vale o número com vírgula (é o preço); sem vírgula, o último ("2 pães 12" = 12)
  const m = nums.find((x) => x[1].includes(',')) ?? nums[nums.length - 1];
  let amount: number | null = null;
  if (m) {
    const raw = m[1].includes(',') ? m[1].replace(/\./g, '').replace(',', '.')
      : /^\d{1,3}(\.\d{3})+$/.test(m[1]) ? m[1].replace(/\./g, '') : m[1];
    amount = Number(raw);
    rest = rest.replace(m[0], ' ');
  }
  const note = rest.replace(/\s+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase());
  const words = note.split(' ').map(strip);
  const rule = rules.find((r) => words.includes(r.keyword));
  return { amount, note, date: isoDate(date), categoryId: rule?.category_id ?? null };
}
