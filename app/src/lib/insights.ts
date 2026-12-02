import { addDays, isoDate, parseIso } from './format';
import type { Category, Expense, FixedExpense, ShoppingItem, SubAnswer } from './types';

/** texto comparável: sem acento, minúsculo, espaços simples */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** contas e gastos fixos têm data marcada; não entram em ritmo nem em média */
const variable = (e: Expense) => e.source !== 'fixo' && e.source !== 'conta';
const sum = (l: { amount: number }[]) => l.reduce((s, x) => s + x.amount, 0);
const dayDiff = (a: string, b: string) => Math.round((parseIso(a).getTime() - parseIso(b).getTime()) / 86400_000);

/* ---------- Previsão do mês ----------
   gastos do dia a dia no ritmo atual + contas/fixos já lançados + fixos que ainda vão entrar */
export function forecast(month: Expense[], fixed: FixedExpense[], categories: Category[], today = new Date()) {
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const day = today.getDate();
  const ym = isoDate(today).slice(0, 7);
  const rhythm = (sum(month.filter(variable)) / day) * days;
  const scheduled = sum(month.filter((e) => !variable(e)));
  const coming = sum(fixed.filter((f) => f.active && f.last_month !== ym && f.day > day));
  const total = rhythm + scheduled + coming;
  const limits = categories.reduce((s, c) => s + (c.monthly_limit ?? 0), 0);
  // nos primeiros dias o ritmo de 1 dia vezes 31 assusta à toa: só prevê a partir do dia 7
  return { total, limits, diff: total - limits, ready: day >= 7 };
}

/* ---------- Fora do padrão ----------
   categoria na semana (seg-dom) >= 2x a média das 8 semanas anteriores. Igual a public.spending_alerts():
   a média conta só as semanas desde o 1º gasto (mínimo 4) e a semana precisa passar de R$ 50. */
export function weekStart(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return addDays(x, -((x.getDay() + 6) % 7));
}
export function anomalies(list: Expense[], categories: Category[], today = new Date()) {
  if (!list.length) return [];
  const w0 = isoDate(weekStart(today));
  const first = list.reduce((m, e) => (e.spent_on < m ? e.spent_on : m), w0);
  const weeks = Math.min(8, Math.floor(dayDiff(w0, first) / 7));
  if (weeks < 4) return [];
  const from = isoDate(addDays(parseIso(w0), -7 * weeks));
  const vars = list.filter(variable);
  return categories.map((c) => {
    const cur = sum(vars.filter((e) => e.category_id === c.id && e.spent_on >= w0));
    const avg = sum(vars.filter((e) => e.category_id === c.id && e.spent_on >= from && e.spent_on < w0)) / weeks;
    return { category: c, week: w0, cur, avg };
  }).filter((x) => x.avg > 0 && x.cur >= 2 * x.avg && x.cur >= 50);
}

/* ---------- Assinaturas esquecidas ----------
   mesma descrição, uma vez por mês, 3 meses seguidos, valor parecido (até 15%), que não é gasto fixo */
export interface ForgottenSub { key: string; title: string; amount: number; day: number; category_id: string | null; member_id: string; since: string }
export function forgottenSubs(list: Expense[], fixed: FixedExpense[], answers: SubAnswer[], today = new Date()) {
  const groups = new Map<string, Expense[]>();
  for (const e of list) {
    if (!variable(e) || !e.note) continue;
    const k = norm(e.note);
    if (k.length < 3) continue;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const ym = (back: number) => isoDate(new Date(today.getFullYear(), today.getMonth() - back, 1)).slice(0, 7);
  const out: ForgottenSub[] = [];
  for (const [key, es] of groups) {
    if (answers.some((a) => a.key === key)) continue;
    if (fixed.some((f) => f.active && (norm(f.title).includes(key) || key.includes(norm(f.title))))) continue;
    for (const start of [0, 1]) {
      const months = [ym(start + 2), ym(start + 1), ym(start)];
      const per = months.map((m) => es.filter((e) => e.spent_on.startsWith(m)));
      if (per.some((p) => p.length !== 1)) continue;
      const vals = per.map((p) => p[0].amount);
      if (Math.max(...vals) > Math.min(...vals) * 1.15) continue;
      const last = per[2][0];
      out.push({ key, title: last.note!, amount: last.amount, day: parseIso(last.spent_on).getDate(),
        category_id: last.category_id, member_id: last.member_id, since: months[0] });
      break;
    }
  }
  return out;
}

/* ---------- Lista que se adianta ----------
   item comprado 3+ vezes com intervalo regular (cada intervalo a até 35% da média) e que já deve estar acabando */
export function restock(history: ShoppingItem[], toBuy: ShoppingItem[], today = new Date()) {
  const t = isoDate(today);
  const groups = new Map<string, { name: string; days: string[] }>();
  for (const s of history) {
    if (!s.bought_at) continue;
    const k = norm(s.name);
    const g = groups.get(k) ?? { name: s.name, days: [] };
    const d = isoDate(new Date(s.bought_at));
    if (!g.days.includes(d)) g.days.push(d);
    g.name = s.name;
    groups.set(k, g);
  }
  const listed = new Set(toBuy.map((s) => norm(s.name)));
  const out: { key: string; name: string; every: number }[] = [];
  for (const [key, g] of groups) {
    if (listed.has(key) || g.days.length < 3) continue;
    const days = [...g.days].sort();
    const gaps = days.slice(1).map((d, i) => dayDiff(d, days[i]));
    const mean = gaps.reduce((s, x) => s + x, 0) / gaps.length;
    if (mean < 2 || gaps.some((x) => Math.abs(x - mean) > mean * 0.35)) continue;
    const every = Math.round(mean);
    const since = dayDiff(t, days[days.length - 1]);
    if (since >= every - 1 && since <= every * 2.5) out.push({ key, name: g.name, every });
  }
  return out;
}

/* ---------- "Agora não" guardado neste aparelho ---------- */
export function skipped(key: string) {
  try { const until = localStorage.getItem(`familia.pular.${key}`); return !!until && until >= isoDate(new Date()); } catch { return false; }
}
export function skip(key: string, days: number) {
  try { localStorage.setItem(`familia.pular.${key}`, isoDate(addDays(new Date(), days))); } catch { /* sem espaço */ }
}
