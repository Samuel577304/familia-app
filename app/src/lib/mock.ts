import type { Backend } from './backend';
import type {
  Bill, Category, CategoryRule, Expense, FamilyEvent, FixedExpense, Goal, GoalDeposit, Member, Post, Settlement, ShoppingItem,
  SplitShare, SubAnswer, Table, Task,
} from './types';
import { addDays, isoDate } from './format';
import { deviceLabel } from './device';

// Modo teste: tudo em memória, com dados de exemplo. Código da família: "teste". PIN de todos: 1234.
const uid = () => crypto.randomUUID();
const now = () => new Date();
const listeners = new Map<Table, Set<() => void>>();
const emit = (t: Table) => listeners.get(t)?.forEach((cb) => cb());
// simula a falta de internet nas gravações (para testar a fila do modo sem internet)
const net = () => { if (!navigator.onLine) throw new TypeError('Failed to fetch'); };

const members: Member[] = [
  { id: 'm1', name: 'Pessoa 1', color: 'blue', emoji: '🙂', theme: 'system', sort: 1 },
  { id: 'm2', name: 'Pessoa 2', color: 'pink', emoji: '🌷', theme: 'system', sort: 2 },
  { id: 'm3', name: 'Pessoa 3', color: 'green', emoji: '🐢', theme: 'system', sort: 3 },
  { id: 'm4', name: 'Pessoa 4', color: 'purple', emoji: '⭐', theme: 'system', sort: 4 },
];
const pins: Record<string, string> = { m1: '1234', m2: '1234', m3: '1234' };

const cat = (id: string, name: string, icon: string, color: string, sort: number, limit: number | null = null): Category =>
  ({ id, name, icon, color, sort, monthly_limit: limit });
const categories: Category[] = [
  cat('c1', 'Mercado', 'cart', 'green', 1, 1500), cat('c2', 'Alimentação', 'fast-food', 'orange', 2, 600),
  cat('c3', 'Transporte', 'car', 'blue', 3, 400), cat('c4', 'Casa', 'home', 'brown', 4),
  cat('c5', 'Saúde', 'medkit', 'red', 5), cat('c6', 'Lazer', 'game-controller', 'purple', 6, 300),
  cat('c7', 'Educação', 'school', 'indigo', 7), cat('c8', 'Roupas', 'shirt', 'pink', 8),
  cat('c9', 'Assinaturas', 'repeat', 'teal', 9), cat('c10', 'Outros', 'ellipsis-horizontal', 'gray', 10),
];
const rules: CategoryRule[] = [
  ['mercado', 'c1'], ['supermercado', 'c1'], ['padaria', 'c2'], ['ifood', 'c2'], ['lanche', 'c2'],
  ['pizza', 'c2'], ['uber', 'c3'], ['gasolina', 'c3'], ['onibus', 'c3'], ['farmacia', 'c5'],
  ['remedio', 'c5'], ['cinema', 'c6'], ['netflix', 'c9'], ['spotify', 'c9'], ['luz', 'c4'],
  ['agua', 'c4'], ['internet', 'c4'], ['aluguel', 'c4'], ['escola', 'c7'],
].map(([keyword, category_id]) => ({ keyword, category_id }));

const today = isoDate(now());
const exp = (member_id: string, amount: number, category_id: string, note: string, daysAgo: number, shared = false): Expense => ({
  id: uid(), member_id, amount, category_id, note, spent_on: isoDate(addDays(now(), -daysAgo)),
  source: 'manual', shared, created_at: addDays(now(), -daysAgo).toISOString(),
});
let expenses: Expense[] = [
  exp('m1', 245.9, 'c1', 'Mercado do mês', 0, true), exp('m2', 32, 'c2', 'Padaria', 0), exp('m1', 18.5, 'c3', 'Uber', 1),
  exp('m3', 45, 'c6', 'Cinema', 2), exp('m2', 89.9, 'c5', 'Farmácia', 3), exp('m4', 25, 'c2', 'Lanche escola', 3),
  exp('m1', 55.9, 'c9', 'Netflix', 5, true), exp('m2', 410, 'c1', 'Atacadão', 8, true),
  exp('m3', 88, 'c2', 'iFood', 0),
  // histórico de 9 semanas (média para o alerta de fora do padrão)
  ...Array.from({ length: 9 }, (_, w) => [
    exp('m2', 38 + (w % 3) * 6, 'c2', 'Padaria', 7 * (w + 1) + 2), exp('m1', 22 + (w % 2) * 9, 'c3', 'Uber', 7 * (w + 1) + 4),
  ]).flat(),
];
// assinatura esquecida: mesmo gasto nos 3 meses anteriores e não é gasto fixo
for (let k = 1; k <= 3; k++) {
  const d = new Date(now().getFullYear(), now().getMonth() - k, 8);
  expenses.push({ id: uid(), member_id: 'm2', amount: k === 2 ? 21.9 : 19.9, category_id: 'c9', note: 'Spotify',
    spent_on: isoDate(d), source: 'manual', shared: false, created_at: d.toISOString() });
}

// ---------- Casa ----------
let split: SplitShare[] = [{ member_id: 'm1', pct: 50 }, { member_id: 'm2', pct: 50 }];
let settlements: Settlement[] = [];
const dayIn = (n: number) => isoDate(addDays(now(), n));
let fixed: FixedExpense[] = [
  ['Aluguel', 1800, 5, 'c4', 'm1'], ['Internet', 119.9, 12, 'c4', 'm2'], ['Netflix', 55.9, 20, 'c9', 'm1'],
].map(([title, amount, day, category_id, member_id]) => ({ id: uid(), title: title as string, amount: amount as number,
  day: day as number, category_id: category_id as string, member_id: member_id as string, active: true, last_month: null,
  created_at: now().toISOString() }));
let bills: Bill[] = [
  { title: 'Conta de luz', amount: 212.4, due_on: dayIn(2), category_id: 'c4', fixed_id: null, created_by: 'm2' },
  { title: 'Água', amount: 98.3, due_on: dayIn(9), category_id: 'c4', fixed_id: null, created_by: 'm1' },
  { title: 'Internet', amount: 119.9, due_on: dayIn(0), category_id: 'c4', fixed_id: fixed[1].id, created_by: 'm2' },
].map((b) => ({ ...b, id: uid(), paid_by: null, paid_at: null, expense_id: null, created_at: now().toISOString() }));
let goals: Goal[] = [
  { id: 'g1', name: 'Viagem de férias', target: 5000, emoji: '🏖️', created_by: 'm1', created_at: now().toISOString() },
  { id: 'g2', name: 'Reserva de emergência', target: 10000, emoji: '🛟', created_by: 'm2', created_at: now().toISOString() },
];
let deposits: GoalDeposit[] = [
  { id: uid(), goal_id: 'g1', member_id: 'm1', amount: 1200, created_at: hoursAgo(200) },
  { id: uid(), goal_id: 'g1', member_id: 'm2', amount: 800, created_at: hoursAgo(50) },
  { id: uid(), goal_id: 'g2', member_id: 'm2', amount: 2500, created_at: hoursAgo(300) },
];
function hoursAgo(h: number) { return new Date(Date.now() - h * 3600_000).toISOString(); }

const hours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const task = (title: string, assignee_id: string, created_by: string, kind: Task['kind'], dueH: number,
  status: Task['status'] = 'pendente', done_by: string | null = null): Task => ({
  id: uid(), title, notes: null, kind, assignee_id, created_by, series_id: null,
  created_at: hours(dueH - (kind === 'diaria' ? 24 : 168)), due_at: hours(dueH), status,
  done_by, done_at: status === 'feita' ? hours(-1) : null,
});
let tasks: Task[] = [
  task('Lavar a louça', 'm3', 'm2', 'diaria', 6), task('Tirar o lixo', 'm1', 'm2', 'diaria', 2),
  task('Arrumar o quarto', 'm4', 'm1', 'semanal', 70), task('Passear com o cachorro', 'm3', 'm1', 'diaria', 10),
  task('Pagar a conta de luz', 'm1', 'm2', 'semanal', 30),
  task('Varrer a sala', 'm4', 'm2', 'diaria', -5, 'feita', 'm2'), task('Lavar a louça', 'm4', 'm2', 'diaria', -20, 'feita', 'm4'),
  task('Estender a roupa', 'm3', 'm2', 'diaria', -2, 'vencida'),
];

let shopping: ShoppingItem[] = [
  ['Pão de forma', null, 'm3'], ['Detergente', null, 'm2'], ['Banana', '1 dúzia', 'm4'],
].map(([name, qty, by]) => ({ id: uid(), name: name!, qty, added_by: by, created_at: now().toISOString(),
  bought_by: null, bought_at: null, expense_id: null }));
// histórico de compras: leite a cada ~7 dias, café a cada ~15 (a lista se adianta)
const boughtAgo = (name: string, d: number): ShoppingItem => ({ id: uid(), name, qty: null, added_by: 'm2',
  created_at: addDays(now(), -d - 1).toISOString(), bought_by: 'm2', bought_at: addDays(now(), -d).toISOString(), expense_id: 'x' });
const history: ShoppingItem[] = [
  ...[7, 14, 22, 28].map((d) => boughtAgo('Leite', d)), ...[3, 18, 33].map((d) => boughtAgo('Café', d)),
  ...[5, 40].map((d) => boughtAgo('Azeite', d)),
];

let posts: Post[] = [
  { id: uid(), member_id: 'm2', body: 'Janta hoje às 19h 🍝', created_at: hours(-1) },
  { id: uid(), member_id: 'm3', body: 'Alguém viu meu carregador?', created_at: hours(-3) },
];

const series = new Map<string, { people: string[]; next: number }>();
const photos = new Map<string, string>();
let answers: SubAnswer[] = [];
// agenda de exemplo: compromisso na próxima quinta 15h, reunião em 5 dias, aniversário em 10 dias
const nextThu = addDays(now(), ((4 - now().getDay() + 7) % 7) || 7);
const ev = (title: string, kind: FamilyEvent['kind'], on: Date, at: string | null, member: string | null): FamilyEvent =>
  ({ id: uid(), title, kind, on_date: isoDate(on), at_time: at, member_id: member, created_by: 'm2', created_at: now().toISOString() });
let events: FamilyEvent[] = [
  ev('Dentista', 'compromisso', nextThu, '15:00', 'm3'), ev('Reunião da escola', 'compromisso', addDays(now(), 5), '19:30', null),
  ev('Pessoa 2', 'aniversario', new Date(1988, addDays(now(), 10).getMonth(), addDays(now(), 10).getDate()), null, 'm2'),
  ev('Vó', 'aniversario', new Date(1950, addDays(now(), 40).getMonth(), addDays(now(), 40).getDate()), null, null),
];
const wait = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 60));

export const mock: Backend = {
  mode: 'teste',
  start: () => wait(localStorage.getItem('familia.teste.joined') === '1'),
  async joinFamily(code) {
    const ok = code.trim().toLowerCase() === 'teste';
    if (ok) localStorage.setItem('familia.teste.joined', '1');
    return wait(ok);
  },

  members: () => wait([...members].sort((a, b) => a.sort - b.sort)),
  async updateMember(id, patch) { Object.assign(members.find((m) => m.id === id)!, patch); emit('members'); },
  hasPin: (id) => wait(!!pins[id]),
  verifyPin: (id, pin) => wait(pins[id] === pin),
  async setPin(id, oldPin, newPin) {
    if (pins[id] && pins[id] !== oldPin) return false;
    pins[id] = newPin; return true;
  },

  categories: () => wait(categories),
  rules: () => wait(rules),
  async learnRule(keyword, category_id) {
    const r = rules.find((x) => x.keyword === keyword);
    if (r) r.category_id = category_id; else rules.push({ keyword, category_id });
  },

  expenses: (from, to) => wait(expenses.filter((e) => e.spent_on >= from && e.spent_on <= to)
    .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at))),
  async addExpense(e) {
    net();
    const row: Expense = { ...e, shared: e.shared ?? false, id: e.id ?? uid(), created_at: now().toISOString() };
    expenses = [row, ...expenses]; emit('expenses'); return row;
  },
  async deleteExpense(id) { expenses = expenses.filter((e) => e.id !== id); emit('expenses'); },

  tasks: () => wait(tasks),
  async addTask(t) {
    const base = Date.now();
    const due = new Date(base + (t.kind === 'diaria' ? 24 : 168) * 3600_000).toISOString();
    let series_id: string | null = null;
    if (t.repeat) { series_id = uid(); series.set(series_id, { people: t.people, next: 1 }); }
    tasks = [{ id: uid(), title: t.title, notes: t.notes ?? null, kind: t.kind, assignee_id: t.people[0],
      created_by: t.createdBy, series_id, created_at: new Date(base).toISOString(), due_at: due,
      status: 'pendente', done_by: null, done_at: null }, ...tasks];
    emit('tasks');
  },
  async completeTask(id, by, photoPath) {
    const t = tasks.find((x) => x.id === id)!;
    Object.assign(t, { status: 'feita', done_by: by, done_at: now().toISOString(), photo_path: photoPath ?? null }); emit('tasks');
  },
  async uploadTaskPhoto(taskId, photo) {
    const url = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(photo); });
    const path = `${taskId}.jpg`; photos.set(path, url); return path;
  },
  photoUrl: async (path) => photos.get(path) ?? null,
  async reopenTask(id) {
    const t = tasks.find((x) => x.id === id); if (!t) return;
    Object.assign(t, { status: 'pendente', done_by: null, done_at: null }); emit('tasks');
  },
  async deleteTask(id, stopSeries) {
    const t = tasks.find((x) => x.id === id);
    if (t?.series_id && stopSeries) series.delete(t.series_id);
    tasks = tasks.filter((x) => x.id !== id); emit('tasks');
  },
  async scores() {
    const weekAgo = addDays(now(), -7).toISOString();
    return members.map((m) => {
      const recent = tasks.filter((t) => t.created_at >= weekAgo);
      return {
        member_id: m.id,
        feitas: recent.filter((t) => t.done_by === m.id).length,
        nao_feitas: recent.filter((t) => t.assignee_id === m.id && t.status === 'vencida').length,
        ajudou: recent.filter((t) => t.done_by === m.id && t.assignee_id !== m.id).length,
      };
    });
  },

  shopping: () => wait(shopping.filter((s) => !s.expense_id)),
  shoppingHistory: (days) => wait([...history, ...shopping].filter((s) => s.bought_at && s.bought_at >= addDays(now(), -days).toISOString())
    .sort((a, b) => a.bought_at!.localeCompare(b.bought_at!))),
  async addShopping(name, qty, by, id) {
    net();
    shopping = [{ id: id ?? uid(), name, qty, added_by: by, created_at: now().toISOString(), bought_by: null,
      bought_at: null, expense_id: null }, ...shopping];
    emit('shopping_items');
  },
  async setBought(id, by) {
    net();
    Object.assign(shopping.find((s) => s.id === id)!, { bought_by: by, bought_at: by ? now().toISOString() : null });
    emit('shopping_items');
  },
  async deleteShopping(id) { shopping = shopping.filter((s) => s.id !== id); emit('shopping_items'); },
  async linkShopping(ids, expenseId) {
    net();
    shopping.forEach((s) => { if (ids.includes(s.id)) s.expense_id = expenseId; }); emit('shopping_items');
  },

  posts: () => wait([...posts].sort((a, b) => b.created_at.localeCompare(a.created_at))),
  async addPost(member_id, body, id) {
    net();
    posts = [{ id: id ?? uid(), member_id, body, created_at: now().toISOString() }, ...posts]; emit('posts');
  },
  async deletePost(id) { posts = posts.filter((p) => p.id !== id); emit('posts'); },

  devices: () => wait([{ id: 'd1', label: deviceLabel(), joined_at: now().toISOString(), last_seen: now().toISOString(), is_me: true }]),
  async removeDevice(_id, memberId, pin) { return pins[memberId] === pin; },
  vapidPublic: async () => null,
  async savePush() {},
  async deletePush() {},

  sharedExpenses: () => wait(expenses.filter((e) => e.shared)),
  split: () => wait(split),
  async setSplit(rows) { split = rows.filter((r) => r.pct > 0); emit('house_split'); },
  settlements: () => wait(settlements),
  async addSettlement(from_member, to_member, amount) {
    settlements = [{ id: uid(), from_member, to_member, amount, created_at: now().toISOString() }, ...settlements];
    emit('settlements');
  },
  bills: () => wait([...bills].sort((a, b) => a.due_on.localeCompare(b.due_on))),
  async addBill(b) {
    bills = [...bills, { ...b, id: uid(), fixed_id: null, paid_by: null, paid_at: null, expense_id: null,
      created_at: now().toISOString() }];
    emit('bills');
  },
  async payBill(id, payer, amount) {
    const b = bills.find((x) => x.id === id);
    if (!b || b.paid_at) return;
    const row: Expense = { id: uid(), member_id: payer, amount, category_id: b.category_id, note: b.title,
      spent_on: isoDate(now()), source: b.fixed_id ? 'fixo' : 'conta', shared: true, created_at: now().toISOString() };
    expenses = [row, ...expenses];
    Object.assign(b, { paid_by: payer, paid_at: now().toISOString(), expense_id: row.id, amount });
    emit('bills'); emit('expenses');
  },
  async deleteBill(id) { bills = bills.filter((b) => b.id !== id); emit('bills'); },
  fixed: () => wait(fixed.filter((f) => f.active).sort((a, b) => a.day - b.day)),
  async addFixed(f) {
    fixed = [...fixed, { ...f, id: uid(), active: true, last_month: null, created_at: now().toISOString() }];
    emit('fixed_expenses');
  },
  async deleteFixed(id) { fixed = fixed.filter((f) => f.id !== id); emit('fixed_expenses'); },
  goals: () => wait(goals),
  async addGoal(name, target, emoji, by) {
    goals = [...goals, { id: uid(), name, target, emoji, created_by: by, created_at: now().toISOString() }]; emit('goals');
  },
  async deleteGoal(id) { goals = goals.filter((g) => g.id !== id); deposits = deposits.filter((d) => d.goal_id !== id); emit('goals'); },
  deposits: () => wait([...deposits].sort((a, b) => b.created_at.localeCompare(a.created_at))),
  async addDeposit(goal_id, member_id, amount) {
    deposits = [{ id: uid(), goal_id, member_id, amount, created_at: now().toISOString() }, ...deposits]; emit('goal_deposits');
  },
  events: () => wait([...events].sort((a, b) => a.on_date.localeCompare(b.on_date))),
  async addEvent(e) { events = [...events, { ...e, id: uid(), created_at: now().toISOString() }]; emit('events'); },
  async updateEvent(id, e) { Object.assign(events.find((x) => x.id === id)!, e); emit('events'); },
  async deleteEvent(id) { events = events.filter((x) => x.id !== id); emit('events'); },
  newCalendarLink: () => wait(null),
  subAnswers: () => wait(answers),
  async answerSub(key, answer, by) {
    answers = [...answers.filter((a) => a.key !== key), { key, answer, answered_by: by, answered_at: now().toISOString() }];
    emit('subscription_answers');
  },
  dump: () => wait({ expenses, tasks, shopping, posts, bills, fixed, goals, deposits, settlements, split }),

  subscribe(table, cb) {
    if (!listeners.has(table)) listeners.set(table, new Set());
    listeners.get(table)!.add(cb);
    return () => listeners.get(table)!.delete(cb);
  },
};

void today;
