import type { Backend } from './backend';
import type { Category, CategoryRule, Expense, Member, Post, ShoppingItem, Table, Task } from './types';
import { addDays, isoDate } from './format';
import { deviceLabel } from './device';

// Modo teste: tudo em memória, com dados de exemplo. Código da família: "teste". PIN de todos: 1234.
const uid = () => crypto.randomUUID();
const now = () => new Date();
const listeners = new Map<Table, Set<() => void>>();
const emit = (t: Table) => listeners.get(t)?.forEach((cb) => cb());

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
const exp = (member_id: string, amount: number, category_id: string, note: string, daysAgo: number): Expense => ({
  id: uid(), member_id, amount, category_id, note, spent_on: isoDate(addDays(now(), -daysAgo)),
  source: 'manual', created_at: addDays(now(), -daysAgo).toISOString(),
});
let expenses: Expense[] = [
  exp('m1', 245.9, 'c1', 'Mercado do mês', 0), exp('m2', 32, 'c2', 'Padaria', 0), exp('m1', 18.5, 'c3', 'Uber', 1),
  exp('m3', 45, 'c6', 'Cinema', 2), exp('m2', 89.9, 'c5', 'Farmácia', 3), exp('m4', 25, 'c2', 'Lanche escola', 3),
  exp('m1', 55.9, 'c9', 'Netflix', 5), exp('m2', 410, 'c1', 'Atacadão', 8),
];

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
  ['Leite', '2 caixas', 'm2'], ['Pão de forma', null, 'm3'], ['Detergente', null, 'm2'], ['Banana', '1 dúzia', 'm4'],
].map(([name, qty, by]) => ({ id: uid(), name: name!, qty, added_by: by, created_at: now().toISOString(),
  bought_by: null, bought_at: null, expense_id: null }));

let posts: Post[] = [
  { id: uid(), member_id: 'm2', body: 'Janta hoje às 19h 🍝', created_at: hours(-1) },
  { id: uid(), member_id: 'm3', body: 'Alguém viu meu carregador?', created_at: hours(-3) },
];

const series = new Map<string, { people: string[]; next: number }>();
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
    const row: Expense = { ...e, id: uid(), created_at: now().toISOString() };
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
  async completeTask(id, by) {
    const t = tasks.find((x) => x.id === id)!;
    Object.assign(t, { status: 'feita', done_by: by, done_at: now().toISOString() }); emit('tasks');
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
  async addShopping(name, qty, by) {
    shopping = [{ id: uid(), name, qty, added_by: by, created_at: now().toISOString(), bought_by: null,
      bought_at: null, expense_id: null }, ...shopping];
    emit('shopping_items');
  },
  async setBought(id, by) {
    Object.assign(shopping.find((s) => s.id === id)!, { bought_by: by, bought_at: by ? now().toISOString() : null });
    emit('shopping_items');
  },
  async deleteShopping(id) { shopping = shopping.filter((s) => s.id !== id); emit('shopping_items'); },
  async linkShopping(ids, expenseId) {
    shopping.forEach((s) => { if (ids.includes(s.id)) s.expense_id = expenseId; }); emit('shopping_items');
  },

  posts: () => wait([...posts].sort((a, b) => b.created_at.localeCompare(a.created_at))),
  async addPost(member_id, body) {
    posts = [{ id: uid(), member_id, body, created_at: now().toISOString() }, ...posts]; emit('posts');
  },
  async deletePost(id) { posts = posts.filter((p) => p.id !== id); emit('posts'); },

  devices: () => wait([{ id: 'd1', label: deviceLabel(), joined_at: now().toISOString(), last_seen: now().toISOString(), is_me: true }]),
  async removeDevice(_id, memberId, pin) { return pins[memberId] === pin; },
  vapidPublic: async () => null,
  async savePush() {},
  async deletePush() {},

  subscribe(table, cb) {
    if (!listeners.has(table)) listeners.set(table, new Set());
    listeners.get(table)!.add(cb);
    return () => listeners.get(table)!.delete(cb);
  },
};

void today;
