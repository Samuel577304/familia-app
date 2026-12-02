import { useEffect, useReducer } from 'react';
import type { Backend } from './backend';
import type { Expense, NewExpense, Post, ShoppingItem, Table } from './types';

/* Sem internet:
   - leituras: devolvem a última resposta guardada neste aparelho (o app abre e mostra os dados de antes);
   - gastos, compras e recados: entram numa fila local e são enviados quando a internet volta.
   Cada item da fila leva um id criado aqui, então reenviar não duplica. */

type Kind = 'addExpense' | 'addShopping' | 'setBought' | 'linkShopping' | 'addPost';
interface Job { id: string; kind: Kind; args: unknown[] }
const TABLE: Record<Kind, Table> = {
  addExpense: 'expenses', addShopping: 'shopping_items', setBought: 'shopping_items', linkShopping: 'shopping_items', addPost: 'posts',
};
const READS = ['members', 'categories', 'rules', 'expenses', 'tasks', 'scores', 'shopping', 'shoppingHistory', 'posts',
  'sharedExpenses', 'split', 'settlements', 'bills', 'fixed', 'goals', 'deposits', 'events', 'subAnswers'] as const;
const QKEY = 'familia.fila';
const CKEY = 'familia.cache.';
const FAM = 'familia.aparelho';
const FKEY = 'familia.falhas';  // itens que o banco recusou: ficam aqui, com aviso, em vez de sumir

const failed = (): Job[] => { try { return JSON.parse(localStorage.getItem(FKEY) ?? '[]'); } catch { return []; } };
const setFailed = (q: Job[]) => { try { localStorage.setItem(FKEY, JSON.stringify(q)); } catch { /* cheio */ } ping(); };
/** os "não enviados" voltam para a fila para tentar de novo */
export function retryFailed() { const f = failed(); if (!f.length) return; setFailed([]); setQueue([...queue(), ...f]); retryHook(); }
export function dropFailed() { setFailed([]); }
let retryHook: () => void = () => {};

/** erro de "sem internet" para ações que não entram na fila (concluir tarefa, pagar conta…) */
export class NeedsInternet extends Error {
  constructor() { super('Precisa de internet para isso. Tente de novo quando a conexão voltar.'); this.name = 'NeedsInternet'; }
}

const queue = (): Job[] => { try { return JSON.parse(localStorage.getItem(QKEY) ?? '[]'); } catch { return []; } };
const setQueue = (q: Job[]) => { try { localStorage.setItem(QKEY, JSON.stringify(q)); } catch { /* cheio */ } ping(); };
const getCache = (k: string): unknown => { try { const v = localStorage.getItem(CKEY + k); return v == null ? undefined : JSON.parse(v); } catch { return undefined; } };
const setCache = (k: string, v: unknown) => { try { localStorage.setItem(CKEY + k, JSON.stringify(v)); } catch { /* cheio */ } };

export const isNetError = (e: unknown) => !navigator.onLine
  || /failed to fetch|load failed|networkerror|network request failed|internet connection appears to be offline/i
    .test(String((e as Error)?.message ?? e));

/* ---------- estado para o aviso ---------- */
const watchers = new Set<() => void>();
function ping() { watchers.forEach((f) => f()); }
export function useNetStatus() {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    watchers.add(force);
    addEventListener('online', force); addEventListener('offline', force);
    return () => { watchers.delete(force); removeEventListener('online', force); removeEventListener('offline', force); };
  }, []);
  return { online: navigator.onLine, pending: queue().length, failed: failed().length };
}

/* ---------- o que está na fila aparece nas listas ---------- */
function overlay(name: string, args: unknown[], data: unknown): unknown {
  const q = queue();
  if (!q.length) return data;
  if (name === 'expenses') {
    const [from, to] = args as [string, string];
    const list = data as Expense[];
    const add = q.filter((j) => j.kind === 'addExpense').map((j) => j.args[0] as Expense)
      .filter((e) => e.spent_on >= from && e.spent_on <= to && !list.some((x) => x.id === e.id));
    return [...add, ...list];
  }
  if (name === 'shopping') {
    let list = [...(data as ShoppingItem[])];
    for (const j of q) {
      if (j.kind === 'addShopping') {
        const [n, qty, by, id] = j.args as [string, string | null, string, string];
        if (!list.some((x) => x.id === id)) {
          list = [{ id, name: n, qty, added_by: by, created_at: new Date().toISOString(), bought_by: null, bought_at: null, expense_id: null }, ...list];
        }
      } else if (j.kind === 'setBought') {
        const [id, by] = j.args as [string, string | null];
        list = list.map((x) => (x.id === id ? { ...x, bought_by: by, bought_at: by ? new Date().toISOString() : null } : x));
      } else if (j.kind === 'linkShopping') {
        const [ids] = j.args as [string[]];
        list = list.filter((x) => !ids.includes(x.id));
      }
    }
    return list;
  }
  if (name === 'posts') {
    const list = data as Post[];
    const add = q.filter((j) => j.kind === 'addPost').map((j) => {
      const [member_id, body, id] = j.args as [string, string, string];
      return { id, member_id, body, created_at: new Date().toISOString() };
    }).filter((p) => !list.some((x) => x.id === p.id)).reverse();
    return [...add, ...list];
  }
  return data;
}

export function withOffline(b: Backend): Backend {
  const local = new Map<Table, Set<() => void>>();
  const emit = (t: Table) => local.get(t)?.forEach((cb) => cb());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = (k: string, args: unknown[]) => (b as any)[k](...args) as Promise<unknown>;

  let flushing = false;
  async function flush() {
    if (flushing || !navigator.onLine || !queue().length) return;
    flushing = true;
    try {
      for (let j = queue()[0]; j; j = queue()[0]) {
        try { await call(j.kind, j.args); } catch (e) {
          if (isNetError(e)) break;
          // já enviado antes (mesmo id) ou recusado de vez: tira da fila para não travar o resto
          // recusado de vez: vai para "não enviados" (aviso na tela) em vez de sumir calado
          if (!/duplicate key/i.test(String((e as Error).message))) { console.error('fila: item recusado', j, e); setFailed([...failed(), j]); }
        }
        setQueue(queue().filter((x) => x.id !== j.id));
        emit(TABLE[j.kind]);
      }
    } finally { flushing = false; }
  }
  retryHook = () => { flush(); };
  addEventListener('online', () => { flush(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) flush(); });
  setTimeout(flush, 1500);

  /** tenta enviar; sem internet (ou com fila andando, para manter a ordem) guarda na fila */
  async function send(kind: Kind, args: unknown[]) {
    if (!queue().length) {
      try { return { sent: true, value: await call(kind, args) }; } catch (e) { if (!isNetError(e)) throw e; }
    }
    setQueue([...queue(), { id: crypto.randomUUID(), kind, args }]);
    emit(TABLE[kind]);
    flush();
    return { sent: false, value: undefined };
  }

  const w: Backend = { ...b };
  // ações que não entram na fila: sem internet, o erro vem em português (e não "Failed to fetch")
  for (const k of Object.keys(b) as (keyof Backend)[]) {
    if (typeof b[k] !== 'function' || (READS as readonly string[]).includes(k) || ['start', 'subscribe'].includes(k)) continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (w as any)[k] = async (...args: unknown[]) => { try { return await call(k, args); } catch (e) { throw isNetError(e) ? new NeedsInternet() : e; } };
  }
  for (const name of READS) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (w as any)[name] = async (...args: unknown[]) => {
      const key = name + JSON.stringify(args);
      try {
        const r = await call(name, args);
        setCache(key, r);
        return overlay(name, args, r);
      } catch (e) {
        const c = getCache(key);
        if (!isNetError(e) || c === undefined) throw e;
        return overlay(name, args, c);
      }
    };
  }

  w.start = async () => {
    try {
      const r = await b.start();
      try { localStorage.setItem(FAM, r ? '1' : '0'); } catch { /* */ }
      return r;
    } catch (e) {
      if (isNetError(e) && localStorage.getItem(FAM) === '1') return true;
      throw e;
    }
  };
  w.addExpense = async (e: NewExpense) => {
    const row = { ...e, id: e.id ?? crypto.randomUUID() };
    const r = await send('addExpense', [row]);
    return (r.value as Expense | undefined)
      ?? { ...row, shared: row.shared ?? false, created_at: new Date().toISOString() } as Expense;
  };
  w.addShopping = async (name, qty, by, id) => { await send('addShopping', [name, qty, by, id ?? crypto.randomUUID()]); };
  w.setBought = async (id, by) => { await send('setBought', [id, by]); };
  w.linkShopping = async (ids, expenseId) => { await send('linkShopping', [ids, expenseId]); };
  w.addPost = async (memberId, body, id) => { await send('addPost', [memberId, body, id ?? crypto.randomUUID()]); };
  w.subscribe = (table, cb) => {
    if (!local.has(table)) local.set(table, new Set());
    local.get(table)!.add(cb);
    const off = b.subscribe(table, cb);
    return () => { local.get(table)!.delete(cb); off(); };
  };
  return w;
}
