import type {
  Category, CategoryRule, Expense, Member, NewTask, Post, Score, ShoppingItem, Table, Task,
} from './types';

/** Tudo que as telas usam. Duas implementações: Supabase (live) e memória (teste). */
export interface Backend {
  mode: 'live' | 'teste';
  /** garante sessão do aparelho; retorna se o aparelho já é da família */
  start(): Promise<boolean>;
  joinFamily(code: string): Promise<boolean>;

  members(): Promise<Member[]>;
  updateMember(id: string, patch: Partial<Pick<Member, 'color' | 'emoji' | 'theme'>>): Promise<void>;
  hasPin(id: string): Promise<boolean>;
  verifyPin(id: string, pin: string): Promise<boolean>;
  setPin(id: string, oldPin: string | null, newPin: string): Promise<boolean>;

  categories(): Promise<Category[]>;
  rules(): Promise<CategoryRule[]>;
  learnRule(keyword: string, categoryId: string): Promise<void>;

  expenses(from: string, to: string): Promise<Expense[]>;
  addExpense(e: Omit<Expense, 'id' | 'created_at'>): Promise<Expense>;
  deleteExpense(id: string): Promise<void>;

  tasks(): Promise<Task[]>;
  addTask(t: NewTask): Promise<void>;
  completeTask(id: string, by: string): Promise<void>;
  deleteTask(id: string, stopSeries: boolean): Promise<void>;
  scores(): Promise<Score[]>;

  shopping(): Promise<ShoppingItem[]>;
  addShopping(name: string, qty: string | null, by: string): Promise<void>;
  setBought(id: string, by: string | null): Promise<void>;
  deleteShopping(id: string): Promise<void>;
  /** marca os itens comprados como lançados num gasto */
  linkShopping(ids: string[], expenseId: string): Promise<void>;

  posts(): Promise<Post[]>;
  addPost(memberId: string, body: string): Promise<void>;
  deletePost(id: string): Promise<void>;

  /** avisa quando a tabela muda (outro aparelho ou este) */
  subscribe(table: Table, cb: () => void): () => void;
}
