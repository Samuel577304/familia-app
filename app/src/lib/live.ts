import { createClient } from '@supabase/supabase-js';
import type { Backend } from './backend';
import { deviceLabel } from './device';
import { isoDate } from './format';
import type { FamilyEvent, Table } from './types';

const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

// as linhas vêm do banco sem tipo; o formato é garantido pela migração
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function must(r: { data: unknown; error: { message: string } | null }): any {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

// numeric do Postgres chega como texto
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const nums = (rows: any[], ...keys: string[]) => rows.map((r) => {
  const x = { ...r };
  keys.forEach((k) => { if (x[k] != null) x[k] = Number(x[k]); });
  return x;
});
const ym = (d: Date) => isoDate(d).slice(0, 7);

export const live: Backend = {
  mode: 'live',
  async start() {
    const { data } = await sb.auth.getSession();
    if (data.session) {
      // a sessão guardada pode ser de um usuário que não existe mais (ex.: aparelho removido)
      const { data: u, error } = await sb.auth.getUser();
      // só descarta com resposta 4xx do servidor (usuário apagado/token inválido); sem internet, mantém
      const gone = error ? (error.status ?? 0) >= 400 && (error.status ?? 0) < 500 : !u.user;
      if (gone) await sb.auth.signOut({ scope: 'local' });
    }
    if (!(await sb.auth.getSession()).data.session) must(await sb.auth.signInAnonymously());
    const fam = must(await sb.rpc('is_family')) as boolean;
    if (fam) sb.rpc('touch_device', { label: deviceLabel() }).then(() => {});
    return fam;
  },
  async joinFamily(code) {
    let r = await sb.rpc('join_family', { code });
    if (r.error?.message.includes('sessão deste aparelho expirou')) {
      // usuário anônimo apagado no meio do caminho: cria outro e tenta de novo
      await sb.auth.signOut({ scope: 'local' });
      must(await sb.auth.signInAnonymously());
      r = await sb.rpc('join_family', { code });
    }
    const ok = must(r) as boolean;
    // o tempo real só passa a receber os dados da família numa conexão nova
    if (ok) location.reload();
    return ok;
  },

  async members() { return must(await sb.from('members').select('id,name,color,emoji,theme,sort,welcome').order('sort')); },
  async updateMember(id, patch) { must(await sb.from('members').update(patch).eq('id', id)); },
  async hasPin(id) { return must(await sb.rpc('member_has_pin', { member: id })) as boolean; },
  async verifyPin(id, pin) { return must(await sb.rpc('verify_pin', { member: id, pin })) as boolean; },
  async setPin(id, oldPin, newPin) {
    return must(await sb.rpc('set_pin', { member: id, old_pin: oldPin, new_pin: newPin })) as boolean;
  },

  async categories() { return must(await sb.from('categories').select('*').order('sort')); },
  async rules() { return must(await sb.from('category_rules').select('*')); },
  async learnRule(keyword, category_id) { must(await sb.from('category_rules').upsert({ keyword, category_id })); },

  async expenses(from, to) {
    return nums(must(await sb.from('expenses').select('*').gte('spent_on', from).lte('spent_on', to)
      .order('spent_on', { ascending: false }).order('created_at', { ascending: false })), 'amount');
  },
  async addExpense(e) {
    const row = must(await sb.from('expenses').insert(e).select().single());
    return { ...row, amount: Number(row.amount) };
  },
  async deleteExpense(id) { must(await sb.from('expenses').delete().eq('id', id)); },

  async tasks() {
    const since = new Date(Date.now() - 8 * 86400_000).toISOString();
    return must(await sb.from('tasks').select('*').or(`status.eq.pendente,due_at.gte.${since}`).order('due_at'));
  },
  async addTask(t) {
    const hours = t.kind === 'diaria' ? 24 : 168;
    if (t.repeat) {
      const s = must(await sb.from('task_series').insert({
        title: t.title, notes: t.notes ?? null, kind: t.kind, rotation: t.people, created_by: t.createdBy,
      }).select('id').single());
      must(await sb.rpc('start_series', { s: s.id }));
    } else {
      must(await sb.from('tasks').insert({
        title: t.title, notes: t.notes ?? null, kind: t.kind, assignee_id: t.people[0], created_by: t.createdBy,
        due_at: new Date(Date.now() + hours * 3600_000).toISOString(),
      }));
    }
  },
  async completeTask(id, by, photoPath) {
    must(await sb.from('tasks').update({ status: 'feita', done_by: by, done_at: new Date().toISOString(),
      ...(photoPath ? { photo_path: photoPath } : {}) }).eq('id', id).eq('status', 'pendente'));
  },
  async uploadTaskPhoto(taskId, photo) {
    const path = `${taskId}-${crypto.randomUUID().slice(0, 8)}.jpg`;
    must(await sb.storage.from('task-photos').upload(path, photo, { contentType: 'image/jpeg', upsert: false }));
    return path;
  },
  async photoUrl(path) {
    const { data } = await sb.storage.from('task-photos').createSignedUrl(path, 3600);
    return data?.signedUrl ?? null;
  },
  async reopenTask(id) {
    must(await sb.from('tasks').update({ status: 'pendente', done_by: null, done_at: null }).eq('id', id).eq('status', 'feita'));
  },
  async deleteTask(id, stopSeries) {
    if (stopSeries) {
      const t = must(await sb.from('tasks').select('series_id').eq('id', id).single());
      if (t.series_id) must(await sb.from('task_series').update({ active: false }).eq('id', t.series_id));
    }
    must(await sb.from('tasks').delete().eq('id', id));
  },
  async scores() {
    return must(await sb.from('task_scores').select('*'))
      .map((s: Record<string, string | number>) => ({ member_id: String(s.member_id), feitas: Number(s.feitas),
        nao_feitas: Number(s.nao_feitas), ajudou: Number(s.ajudou) }));
  },

  async shopping() { return must(await sb.from('shopping_items').select('*').is('expense_id', null).order('created_at', { ascending: false })); },
  async addShopping(name, qty, by, id) { must(await sb.from('shopping_items').insert({ name, qty, added_by: by, ...(id ? { id } : {}) })); },
  async shoppingHistory(days) {
    const since = new Date(Date.now() - days * 86400_000).toISOString();
    return must(await sb.from('shopping_items').select('*').gte('bought_at', since).order('bought_at'));
  },
  async setBought(id, by) {
    must(await sb.from('shopping_items').update({ bought_by: by, bought_at: by ? new Date().toISOString() : null }).eq('id', id));
  },
  async deleteShopping(id) { must(await sb.from('shopping_items').delete().eq('id', id)); },
  async linkShopping(ids, expenseId) { must(await sb.from('shopping_items').update({ expense_id: expenseId }).in('id', ids)); },

  async posts() { return must(await sb.from('posts').select('*').order('created_at', { ascending: false }).limit(50)); },
  async addPost(member_id, body, id) { must(await sb.from('posts').insert({ member_id, body, ...(id ? { id } : {}) })); },
  async deletePost(id) { must(await sb.from('posts').delete().eq('id', id)); },

  async devices() { return must(await sb.rpc('list_devices')); },
  async removeDevice(id, memberId, pin) {
    return must(await sb.rpc('remove_device', { device: id, member: memberId, pin })) as boolean;
  },

  async vapidPublic() { return must(await sb.rpc('vapid_public')) as string | null; },
  async savePush(sub, memberId) {
    const { data } = await sb.auth.getSession();
    must(await sb.from('push_subscriptions').upsert({ ...sub, member_id: memberId, device_id: data.session?.user.id ?? null }));
  },
  async deletePush(endpoint) { must(await sb.from('push_subscriptions').delete().eq('endpoint', endpoint)); },

  async sharedExpenses() {
    return nums(must(await sb.from('expenses').select('*').eq('shared', true).order('spent_on', { ascending: false })), 'amount');
  },
  async split() { return nums(must(await sb.from('house_split').select('*')), 'pct'); },
  async setSplit(rows) { must(await sb.from('house_split').upsert(rows)); },
  async settlements() { return nums(must(await sb.from('settlements').select('*').order('created_at', { ascending: false })), 'amount'); },
  async addSettlement(from_member, to_member, amount) { must(await sb.from('settlements').insert({ from_member, to_member, amount })); },

  async bills() {
    const since = new Date(Date.now() - 45 * 86400_000).toISOString();
    return nums(must(await sb.from('bills').select('*').or(`paid_at.is.null,paid_at.gte.${since}`).order('due_on')), 'amount');
  },
  async addBill(b) { must(await sb.from('bills').insert(b)); },
  async payBill(id, payer, amount) { must(await sb.rpc('pay_bill', { bill: id, payer, amount })); },
  async deleteBill(id) { must(await sb.from('bills').delete().eq('id', id)); },

  async fixed() { return nums(must(await sb.from('fixed_expenses').select('*').eq('active', true).order('day')), 'amount'); },
  async addFixed(f) {
    // o lançamento automático sai às 7h do dia; se o dia já passou neste mês, começa no mês que vem
    const t = new Date();
    const isToday = f.day === t.getDate();
    const row = must(await sb.from('fixed_expenses').insert({ ...f, last_month: f.day <= t.getDate() ? ym(t) : null })
      .select('id').single());
    if (isToday) {
      must(await sb.from('bills').insert({ title: f.title, amount: f.amount, due_on: isoDate(t), category_id: f.category_id,
        fixed_id: row.id, created_by: f.member_id }));
    }
  },
  async deleteFixed(id) { must(await sb.from('fixed_expenses').update({ active: false }).eq('id', id)); },

  async goals() { return nums(must(await sb.from('goals').select('*').order('created_at')), 'target'); },
  async addGoal(name, target, emoji, by) { must(await sb.from('goals').insert({ name, target, emoji, created_by: by })); },
  async deleteGoal(id) { must(await sb.from('goals').delete().eq('id', id)); },
  async deposits() { return nums(must(await sb.from('goal_deposits').select('*').order('created_at', { ascending: false })), 'amount'); },
  async addDeposit(goal_id, member_id, amount) { must(await sb.from('goal_deposits').insert({ goal_id, member_id, amount })); },

  async events() {
    return (must(await sb.from('events').select('id,title,kind,on_date,at_time,member_id,created_by,created_at').order('on_date')) as
      FamilyEvent[]).map((e) => ({ ...e, at_time: e.at_time ? e.at_time.slice(0, 5) : null }));
  },
  async addEvent(e) { must(await sb.from('events').insert(e)); },
  async updateEvent(id, e) { must(await sb.from('events').update(e).eq('id', id)); },
  async deleteEvent(id) { must(await sb.from('events').delete().eq('id', id)); },
  async newCalendarLink(member) {
    const t = must(await sb.rpc('calendar_new_token', { member })) as string;
    return `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/calendario?t=${t}`;
  },
  async subAnswers() { return must(await sb.from('subscription_answers').select('*')); },
  async answerSub(key, answer, by) {
    must(await sb.from('subscription_answers').upsert({ key, answer, answered_by: by, answered_at: new Date().toISOString() }));
  },

  async dump() {
    const all = async (t: string, ...k: string[]) => nums(must(await sb.from(t).select('*').limit(10000)), ...k);
    const [expenses, tasks, shopping, posts, bills, fixed, goals, deposits, settlements, split] = await Promise.all([
      all('expenses', 'amount'), all('tasks'), all('shopping_items'), all('posts'), all('bills', 'amount'),
      all('fixed_expenses', 'amount'), all('goals', 'target'), all('goal_deposits', 'amount'),
      all('settlements', 'amount'), all('house_split', 'pct'),
    ]);
    return { expenses, tasks, shopping, posts, bills, fixed, goals, deposits, settlements, split };
  },

  subscribe(table: Table, cb) {
    const ch = sb.channel(`rt-${table}-${Math.random()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, () => cb())
      .subscribe();
    return () => { sb.removeChannel(ch); };
  },
};
