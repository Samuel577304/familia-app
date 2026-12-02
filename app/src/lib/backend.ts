import type {
  Bill, Category, CategoryRule, Device, Dump, Expense, FixedExpense, Goal, GoalDeposit, Member, NewBill, NewExpense,
  NewEvent, NewFixed, NewTask, Post, FamilyEvent, SubAnswer, PushSub, Score, Settlement, ShoppingItem, SplitShare, Table, Task,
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
  addExpense(e: NewExpense): Promise<Expense>;
  deleteExpense(id: string): Promise<void>;

  tasks(): Promise<Task[]>;
  addTask(t: NewTask): Promise<void>;
  completeTask(id: string, by: string, photoPath?: string | null): Promise<void>;
  /** envia a foto (já comprimida) e devolve o caminho no Storage */
  uploadTaskPhoto(taskId: string, photo: Blob): Promise<string>;
  /** endereço temporário para ver a foto (null se já foi apagada) */
  photoUrl(path: string): Promise<string | null>;
  deleteTask(id: string, stopSeries: boolean): Promise<void>;
  /** desfaz "Feita" (só para tarefas que não se repetem) */
  reopenTask(id: string): Promise<void>;
  scores(): Promise<Score[]>;

  shopping(): Promise<ShoppingItem[]>;
  addShopping(name: string, qty: string | null, by: string, id?: string): Promise<void>;
  /** itens comprados nos últimos N dias (inclusive os já lançados como gasto) */
  shoppingHistory(days: number): Promise<ShoppingItem[]>;
  setBought(id: string, by: string | null): Promise<void>;
  deleteShopping(id: string): Promise<void>;
  /** marca os itens comprados como lançados num gasto */
  linkShopping(ids: string[], expenseId: string): Promise<void>;

  posts(): Promise<Post[]>;
  addPost(memberId: string, body: string, id?: string): Promise<void>;
  deletePost(id: string): Promise<void>;

  /** aparelhos conectados (máximo 4) */
  devices(): Promise<Device[]>;
  /** remove um aparelho; exige o PIN de quem está usando */
  removeDevice(id: string, memberId: string, pin: string): Promise<boolean>;

  /** chave pública VAPID (null se ainda não existe) */
  vapidPublic(): Promise<string | null>;
  savePush(sub: PushSub, memberId: string): Promise<void>;
  deletePush(endpoint: string): Promise<void>;

  /* ---------- Casa ---------- */
  /** todos os gastos da casa (entram na divisão) */
  sharedExpenses(): Promise<Expense[]>;
  split(): Promise<SplitShare[]>;
  setSplit(rows: SplitShare[]): Promise<void>;
  settlements(): Promise<Settlement[]>;
  addSettlement(from: string, to: string, amount: number): Promise<void>;
  /** contas em aberto + pagas nos últimos 45 dias */
  bills(): Promise<Bill[]>;
  addBill(b: NewBill): Promise<void>;
  /** marca como paga: vira gasto da casa no nome de quem pagou */
  payBill(id: string, payer: string, amount: number): Promise<void>;
  deleteBill(id: string): Promise<void>;
  fixed(): Promise<FixedExpense[]>;
  addFixed(f: NewFixed): Promise<void>;
  deleteFixed(id: string): Promise<void>;
  goals(): Promise<Goal[]>;
  addGoal(name: string, target: number, emoji: string, by: string): Promise<void>;
  deleteGoal(id: string): Promise<void>;
  deposits(): Promise<GoalDeposit[]>;
  addDeposit(goalId: string, memberId: string, amount: number): Promise<void>;
  /* ---------- Fase 3 ---------- */
  events(): Promise<FamilyEvent[]>;
  addEvent(e: NewEvent): Promise<void>;
  updateEvent(id: string, e: NewEvent): Promise<void>;
  deleteEvent(id: string): Promise<void>;
  subAnswers(): Promise<SubAnswer[]>;
  answerSub(key: string, answer: 'sim' | 'nao', by: string): Promise<void>;
  /** cria um link novo do calendário (.ics) desta pessoa; o anterior deixa de valer. null no modo teste */
  newCalendarLink(memberId: string): Promise<string | null>;

  /** cópia de segurança: tudo da família */
  dump(): Promise<Dump>;

  /** avisa quando a tabela muda (outro aparelho ou este) */
  subscribe(table: Table, cb: () => void): () => void;
}
