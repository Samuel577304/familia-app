import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import { applyTheme } from './colors';
import { syncPush } from './push';
import type { Category, CategoryRule, Member, Table } from './types';

interface Family {
  members: Member[];
  me: Member;
  byId: (id: string | null | undefined) => Member | undefined;
  categories: Category[];
  catById: (id: string | null | undefined) => Category | undefined;
  rules: CategoryRule[];
  reloadRules: () => void;
  switchPerson: () => void;
  openSheet: (s: SheetKind) => void;
  openWelcome: () => void;
}
export type SheetKind = 'gasto' | 'tarefa' | 'compra' | null;

const Ctx = createContext<Family | null>(null);
export const useFamily = () => useContext(Ctx)!;

export function FamilyProvider({ meId, members, onSwitch, openSheet, openWelcome, children }: {
  meId: string; members: Member[]; onSwitch: () => void; openSheet: (s: SheetKind) => void; openWelcome: () => void;
  children: ReactNode;
}) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const reloadRules = useCallback(() => { api.rules().then(setRules); }, []);
  useEffect(() => { api.categories().then(setCategories); reloadRules(); }, [reloadRules]);

  const me = members.find((m) => m.id === meId)!;
  useEffect(() => { applyTheme(me.theme, me.color); }, [me.theme, me.color]);
  useEffect(() => { syncPush(meId).catch(() => {}); }, [meId]);

  const value: Family = {
    members, me, categories, rules, reloadRules, openSheet, openWelcome,
    byId: (id) => members.find((m) => m.id === id),
    catById: (id) => categories.find((c) => c.id === id),
    switchPerson: onSwitch,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** carrega dados e recarrega sozinho quando a tabela muda (tempo real) */
export function useLive<T>(tables: Table[], load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(() => { load().then(setData).catch(console.error); }, deps);
  useEffect(() => {
    reload();
    const offs = tables.map((t) => api.subscribe(t, reload));
    return () => offs.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);
  return [data, reload] as const;
}
