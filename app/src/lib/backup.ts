import { api } from './api';
import { isoDate } from './format';
import type { Category, Member } from './types';

const LAST_KEY = 'familia.copia';
export const lastBackup = () => { try { return localStorage.getItem(LAST_KEY); } catch { return null; } };

/** baixa um .xlsx com tudo da família. O arquivo fica só no aparelho de quem exportou. */
export async function exportSpreadsheet(members: Member[], categories: Category[]) {
  const [XLSX, d] = await Promise.all([import('xlsx'), api.dump()]);
  const who = (id: string | null | undefined) => members.find((m) => m.id === id)?.name ?? '';
  const cat = (id: string | null | undefined) => categories.find((c) => c.id === id)?.name ?? '';
  const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('pt-BR') : '');
  const goalName = (id: string) => d.goals.find((g) => g.id === id)?.name ?? '';

  const sheets: [string, Record<string, unknown>[]][] = [
    ['Gastos', d.expenses.map((e) => ({ Data: e.spent_on, Pessoa: who(e.member_id), Valor: e.amount, Categoria: cat(e.category_id),
      Descrição: e.note ?? '', 'Da casa': e.shared ? 'sim' : '', Origem: e.source }))],
    ['Tarefas', d.tasks.map((t) => ({ Tarefa: t.title, Tipo: t.kind, Dono: who(t.assignee_id), Situação: t.status,
      Prazo: when(t.due_at), 'Feita por': who(t.done_by), 'Feita em': when(t.done_at), Observação: t.notes ?? '' }))],
    ['Compras', d.shopping.map((s) => ({ Item: s.name, Quantidade: s.qty ?? '', 'Pedido por': who(s.added_by),
      'Comprado por': who(s.bought_by), 'Comprado em': when(s.bought_at), Lançado: s.expense_id ? 'sim' : '' }))],
    ['Recados', d.posts.map((p) => ({ Quando: when(p.created_at), Pessoa: who(p.member_id), Recado: p.body }))],
    ['Contas', d.bills.map((b) => ({ Conta: b.title, Valor: b.amount, Vencimento: b.due_on, Categoria: cat(b.category_id),
      Fixa: b.fixed_id ? 'sim' : '', 'Pago por': who(b.paid_by), 'Pago em': when(b.paid_at) }))],
    ['Gastos fixos', d.fixed.map((f) => ({ Nome: f.title, Valor: f.amount, Dia: f.day, Categoria: cat(f.category_id),
      Responsável: who(f.member_id), Ativo: f.active ? 'sim' : 'não' }))],
    ['Divisão', [
      ...d.split.map((s) => ({ Tipo: 'parte', Pessoa: who(s.member_id), Para: '', 'Valor ou %': s.pct, Quando: '' })),
      ...d.settlements.map((s) => ({ Tipo: 'acerto', Pessoa: who(s.from_member), Para: who(s.to_member), 'Valor ou %': s.amount,
        Quando: when(s.created_at) })),
    ]],
    ['Metas', [
      ...d.goals.map((g) => ({ Meta: g.name, Tipo: 'alvo', Pessoa: who(g.created_by), Valor: g.target, Quando: when(g.created_at) })),
      ...d.deposits.map((x) => ({ Meta: goalName(x.goal_id), Tipo: x.amount > 0 ? 'depósito' : 'retirada', Pessoa: who(x.member_id),
        Valor: x.amount, Quando: when(x.created_at) })),
    ]],
  ];

  const wb = XLSX.utils.book_new();
  for (const [name, rows] of sheets) {
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ '': 'sem dados' }]);
    ws['!cols'] = Object.keys(rows[0] ?? { '': '' }).map((k) => ({ wch: Math.max(10, k.length + 2) }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  const file = `familia-copia-${isoDate(new Date())}.xlsx`;
  const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

  // no iPhone instalado, o "Compartilhar" deixa salvar em Arquivos/iCloud; nos outros, download comum
  const f = new File([blob], file, { type: blob.type });
  if (navigator.canShare?.({ files: [f] }) && /iPhone|iPad/.test(navigator.userAgent)) {
    await navigator.share({ files: [f], title: 'Cópia da família' });
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  try { localStorage.setItem(LAST_KEY, new Date().toISOString()); } catch { /* sem armazenamento */ }
  return file;
}
