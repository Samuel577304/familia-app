import { addDays, isoDate, pad, parseIso } from './format';
import type { FamilyEvent } from './types';

/** próxima vez que acontece (aniversário repete todo ano; 29/02 cai em 28/02 nos outros anos) */
export function nextDate(e: FamilyEvent, today = new Date()): Date {
  const d = parseIso(e.on_date);
  if (e.kind === 'compromisso') return d;
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const at = (y: number) => {
    const x = new Date(y, d.getMonth(), d.getDate());
    return x.getMonth() !== d.getMonth() ? new Date(y, 1, 28) : x;
  };
  const x = at(t.getFullYear());
  return x < t ? at(t.getFullYear() + 1) : x;
}

export const daysUntil = (d: Date, today = new Date()) =>
  Math.round((d.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86400_000);

export function timeLabel(t: string | null) {
  if (!t) return '';
  const [h, m] = t.split(':');
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

/** "Hoje", "Amanhã", "em 5 dias", "quinta, 3 de dez." */
export function whenLabel(d: Date, today = new Date()) {
  const n = daysUntil(d, today);
  if (n === 0) return 'Hoje';
  if (n === 1) return 'Amanhã';
  if (n < 7) return d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace(/-feira$/, '').replace(/^./, (c) => c.toUpperCase());
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
}

/** idade que a pessoa faz (só se o ano guardado for real) */
export function age(e: FamilyEvent, on: Date) {
  const y = Number(e.on_date.slice(0, 4));
  return e.kind === 'aniversario' && y > 1900 && y < on.getFullYear() ? on.getFullYear() - y : null;
}

/** próximos (compromissos que não passaram + aniversários), em ordem */
export function upcoming(events: FamilyEvent[], withinDays = 3650, today = new Date()) {
  const now = new Date();
  return events
    .map((e) => ({ e, d: nextDate(e, today) }))
    .filter(({ e, d }) => {
      const n = daysUntil(d, today);
      if (n < 0 || n > withinDays) return false;
      // compromisso de hoje que já passou há mais de 1 h some da lista
      if (e.kind === 'compromisso' && n === 0 && e.at_time) {
        const [h, m] = e.at_time.split(':').map(Number);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h + 1, m) > now;
      }
      return true;
    })
    .sort((a, b) => a.d.getTime() - b.d.getTime() || (a.e.at_time ?? '').localeCompare(b.e.at_time ?? ''));
}

const WEEK = ['domingo', 'segunda', 'ter[cç]a', 'quarta', 'quinta', 'sexta', 's[aá]bado'];

/**
 * Entende "dentista quinta 15h", "reunião amanhã 19:30", "vacina 12/12 9h".
 * Devolve o título, a data (YYYY-MM-DD) e a hora (HH:MM) quando acha.
 */
export function parseEvent(text: string, today = new Date()) {
  let rest = ` ${text} `;
  let date: Date | null = null;
  let time: string | null = null;
  const cut = (m: RegExpMatchArray) => { rest = rest.replace(m[0], ' '); };

  const tm = rest.match(/\s(?:[àa]s\s+)?(\d{1,2})(?:h(\d{2})?|:(\d{2}))(?=\s)/i);
  if (tm) {
    const h = Number(tm[1]); const mi = Number(tm[2] ?? tm[3] ?? 0);
    if (h < 24 && mi < 60) { time = `${pad(h)}:${pad(mi)}`; cut(tm); }
  }
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let m: RegExpMatchArray | null;
  if ((m = rest.match(/\sdepois\s+de\s+amanh[aã]\s/i))) { date = addDays(base, 2); cut(m); }
  else if ((m = rest.match(/\samanh[aã]\s/i))) { date = addDays(base, 1); cut(m); }
  else if ((m = rest.match(/\shoje\s/i))) { date = base; cut(m); }
  else if ((m = rest.match(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s/))) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : base.getFullYear();
    let d = new Date(y, Number(m[2]) - 1, Number(m[1]));
    if (!m[3] && d < base) d = new Date(y + 1, Number(m[2]) - 1, Number(m[1]));
    if (d.getDate() === Number(m[1])) { date = d; cut(m); }
  } else {
    for (let i = 0; i < 7 && !date; i++) {
      const w = rest.match(new RegExp(`\\s(?:(?:n[ao]|pr[oó]xim[ao])\\s+)?${WEEK[i]}(?:-feira)?\\s`, 'i'));
      if (w) { date = addDays(base, ((i - base.getDay() + 7) % 7) || 7); cut(w); }
    }
  }
  const title = rest.replace(/\s(?:dia|[àa]s|n[ao])\s*$/i, ' ').replace(/\s+/g, ' ').trim();
  return { title: title.replace(/^./, (c) => c.toUpperCase()), date: date ? isoDate(date) : null, time };
}
