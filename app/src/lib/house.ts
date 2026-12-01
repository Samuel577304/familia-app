import type { Expense, Member, Settlement, SplitShare } from './types';

/** partes em % normalizadas; sem nenhuma parte definida, divide igual entre todos */
export function shares(members: Member[], split: SplitShare[]) {
  const on = split.filter((s) => s.pct > 0 && members.some((m) => m.id === s.member_id));
  if (!on.length) return members.map((m) => ({ member_id: m.id, pct: 100 / members.length }));
  const total = on.reduce((s, x) => s + x.pct, 0);
  return on.map((s) => ({ member_id: s.member_id, pct: (s.pct / total) * 100 }));
}

/** saldo de cada pessoa: positivo = tem a receber; negativo = deve */
export function balances(members: Member[], split: SplitShare[], expenses: Expense[], settlements: Settlement[]) {
  const net = new Map(members.map((m) => [m.id, 0]));
  const add = (id: string, v: number) => net.set(id, (net.get(id) ?? 0) + v);
  const parts = shares(members, split);
  for (const e of expenses) {
    add(e.member_id, e.amount);
    for (const p of parts) add(p.member_id, -(e.amount * p.pct) / 100);
  }
  for (const s of settlements) { add(s.from_member, s.amount); add(s.to_member, -s.amount); }
  return net;
}

/** menor lista de "quem paga quem" para zerar os saldos */
export function transfers(net: Map<string, number>) {
  const round = (v: number) => Math.round(v * 100) / 100;
  const debt = [...net].filter(([, v]) => v < -0.009).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v);
  const cred = [...net].filter(([, v]) => v > 0.009).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
  const out: { from: string; to: string; amount: number }[] = [];
  let i = 0; let j = 0;
  while (i < debt.length && j < cred.length) {
    const x = Math.min(debt[i].v, cred[j].v);
    if (round(x) >= 0.01) out.push({ from: debt[i].id, to: cred[j].id, amount: round(x) });
    debt[i].v -= x; cred[j].v -= x;
    if (debt[i].v < 0.009) i++;
    if (cred[j].v < 0.009) j++;
  }
  return out;
}

/* ---------- QR da NFC-e ----------
   Formatos do QR (Manual de Especificações da NFC-e):
   - v2 online:  ...?p=CHAVE|2|AMB|IDCSC|HASH                 → sem valor nem data
   - v2 offline: ...?p=CHAVE|2|AMB|DIA|VALOR|DIGVAL|IDCSC|HASH → dia do mês e valor
   - v1:         ...?chNFe=CHAVE&...&dhEmi=HEX&vNF=VALOR...    → data e valor
   A chave (44 dígitos) traz sempre o ano/mês e o CNPJ da loja. Os itens só saem da página da Sefaz,
   que muda por estado e bloqueia leitura direta pelo navegador (CORS). */
export interface NfceInfo { amount: number | null; date: string | null; cnpj: string | null; month: string | null }

export function parseNfce(text: string): NfceInfo | null {
  let url: URL;
  try { url = new URL(text.trim()); } catch { return null; }
  const q = url.searchParams;
  const p = q.get('p');
  const key = (p?.split('|')[0] ?? q.get('chNFe') ?? '').replace(/\D/g, '');
  if (key.length !== 44) return null;
  const yy = Number(key.slice(2, 4)); const mm = Number(key.slice(4, 6));
  const month = mm >= 1 && mm <= 12 ? `20${String(yy).padStart(2, '0')}-${String(mm).padStart(2, '0')}` : null;
  const cnpj = key.slice(6, 20);
  let amount: number | null = null; let date: string | null = null;
  if (p) {
    const f = p.split('|');
    if (f[1] === '2' && f.length >= 8) {          // offline
      const day = Number(f[3]); amount = Number(f[4]) || null;
      if (month && day >= 1 && day <= 31) date = `${month}-${String(day).padStart(2, '0')}`;
    }
  } else {
    amount = Number(q.get('vNF')) || null;
    const hex = q.get('dhEmi');
    if (hex && /^[0-9a-f]+$/i.test(hex)) {
      const s = hex.match(/../g)!.map((h) => String.fromCharCode(parseInt(h, 16))).join('');
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) date = s.slice(0, 10);
    }
  }
  return { amount, date, cnpj: /^\d{14}$/.test(cnpj) ? cnpj : null, month };
}

/** nome da loja pelo CNPJ (BrasilAPI, aberta e sem chave). Envia só o CNPJ da loja. */
export async function storeName(cnpj: string): Promise<string | null> {
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return null;
    const j = await r.json() as { nome_fantasia?: string; razao_social?: string };
    const n = (j.nome_fantasia || j.razao_social || '').trim();
    return n ? n.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : null;
  } catch { return null; }
}
