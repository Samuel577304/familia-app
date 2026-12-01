export type ThemeMode = 'system' | 'light' | 'dark';

export interface Member {
  id: string;
  name: string;
  color: string; // nome de cor do sistema (blue, pink…)
  emoji: string;
  theme: ThemeMode;
  sort: number;
  /** saudação da tela de boas-vindas */
  welcome?: 'Bem-vindo' | 'Bem-vinda';
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  monthly_limit: number | null;
  sort: number;
}

export interface CategoryRule {
  keyword: string;
  category_id: string;
}

export interface Expense {
  id: string;
  member_id: string;
  amount: number;
  category_id: string | null;
  note: string | null;
  spent_on: string; // YYYY-MM-DD
  source: 'manual' | 'qr' | 'fixo' | 'compras';
  created_at: string;
}

export type TaskKind = 'diaria' | 'semanal';
export type TaskStatus = 'pendente' | 'feita' | 'vencida';

export interface Task {
  id: string;
  title: string;
  notes: string | null;
  kind: TaskKind;
  assignee_id: string;
  created_by: string | null;
  series_id: string | null;
  created_at: string;
  due_at: string;
  status: TaskStatus;
  done_by: string | null;
  done_at: string | null;
}

export interface NewTask {
  title: string;
  notes?: string;
  kind: TaskKind;
  /** 1 pessoa = dono; várias (com repeat) = rodízio nessa ordem */
  people: string[];
  repeat: boolean;
  createdBy: string;
}

export interface Score {
  member_id: string;
  feitas: number;
  nao_feitas: number;
  ajudou: number;
}

export interface ShoppingItem {
  id: string;
  name: string;
  qty: string | null;
  added_by: string | null;
  created_at: string;
  bought_by: string | null;
  bought_at: string | null;
  expense_id: string | null;
}

export interface Post {
  id: string;
  member_id: string;
  body: string;
  created_at: string;
}

export type Table = 'expenses' | 'tasks' | 'shopping_items' | 'posts' | 'members';

export interface Device {
  id: string;
  label: string | null;
  joined_at: string;
  last_seen: string;
  is_me: boolean;
}

export interface PushSub { endpoint: string; p256dh: string; auth: string }
