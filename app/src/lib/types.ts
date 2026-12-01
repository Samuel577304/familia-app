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
  source: 'manual' | 'qr' | 'fixo' | 'compras' | 'conta';
  /** gasto da casa: entra na divisão (quem lançou é quem pagou) */
  shared: boolean;
  created_at: string;
}
export type NewExpense = Omit<Expense, 'id' | 'created_at' | 'shared'> & { shared?: boolean; id?: string };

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
  /** foto opcional da tarefa feita (Storage privado; apagada após 30 dias) */
  photo_path?: string | null;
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

export type Table = 'expenses' | 'tasks' | 'shopping_items' | 'posts' | 'members'
  | 'house_split' | 'settlements' | 'fixed_expenses' | 'bills' | 'goals' | 'goal_deposits'
  | 'events' | 'subscription_answers';

/* ---------- Fase 3 ---------- */
export type EventKind = 'aniversario' | 'compromisso';
export interface FamilyEvent {
  id: string; title: string; kind: EventKind;
  /** YYYY-MM-DD (aniversário: vale dia e mês; o ano, se real, dá a idade) */
  on_date: string;
  /** HH:MM ou null */
  at_time: string | null;
  member_id: string | null; created_by: string | null; created_at: string;
}
export type NewEvent = Pick<FamilyEvent, 'title' | 'kind' | 'on_date' | 'at_time' | 'member_id' | 'created_by'>;
export interface SubAnswer { key: string; answer: 'sim' | 'nao'; answered_by: string | null; answered_at: string }

/* ---------- Casa (Fase 2) ---------- */
/** parte de cada pessoa nas contas da casa, em % (0 = não divide) */
export interface SplitShare { member_id: string; pct: number }

export interface Settlement { id: string; from_member: string; to_member: string; amount: number; created_at: string }

export interface FixedExpense {
  id: string; title: string; amount: number; day: number; category_id: string | null; member_id: string | null;
  active: boolean; last_month: string | null; created_at: string;
}

export interface Bill {
  id: string; title: string; amount: number; due_on: string; category_id: string | null; fixed_id: string | null;
  created_by: string | null; paid_by: string | null; paid_at: string | null; expense_id: string | null; created_at: string;
}
export type NewBill = Pick<Bill, 'title' | 'amount' | 'due_on' | 'category_id' | 'created_by'>;
export type NewFixed = Pick<FixedExpense, 'title' | 'amount' | 'day' | 'category_id' | 'member_id'>;

export interface Goal { id: string; name: string; target: number; emoji: string; created_by: string | null; created_at: string }
export interface GoalDeposit { id: string; goal_id: string; member_id: string; amount: number; created_at: string }

/** tudo para a cópia de segurança */
export interface Dump {
  expenses: Expense[]; tasks: Task[]; shopping: ShoppingItem[]; posts: Post[]; bills: Bill[];
  fixed: FixedExpense[]; goals: Goal[]; deposits: GoalDeposit[]; settlements: Settlement[]; split: SplitShare[];
}

export interface Device {
  id: string;
  label: string | null;
  joined_at: string;
  last_seen: string;
  is_me: boolean;
}

export interface PushSub { endpoint: string; p256dh: string; auth: string }
