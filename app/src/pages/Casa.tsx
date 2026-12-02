import {
  IonDatetime, IonDatetimeButton, IonIcon, IonInput, IonItem, IonItemOption, IonItemOptions, IonItemSliding, IonLabel,
  IonList, IonListHeader, IonModal, IonNote, IonSegment, IonSegmentButton, useIonActionSheet, useIonAlert, useIonToast,
} from '@ionic/react';
import { arrowForward, calendar, checkmarkCircle, pieChart, repeat as repeatIcon, sparkles } from 'ionicons/icons';
import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { iconOf, SheetShell } from '../components/Sheets';
import { api } from '../lib/api';
import { sysColor } from '../lib/colors';
import { isoDate, money, parseIso, timeAgo } from '../lib/format';
import { balances, shares, transfers } from '../lib/house';
import { useFamily, useLive } from '../lib/store';
import type { Bill } from '../lib/types';

const toNum = (v: string) => Number(v.replace(/\./g, '').replace(',', '.'));
const toTxt = (v: number) => v.toFixed(2).replace('.', ',');
const moneyInput = { inputmode: 'decimal' as const, placeholder: 'R$ 0,00' };

function dueText(due: string) {
  const days = Math.round((parseIso(due).getTime() - parseIso(isoDate(new Date())).getTime()) / 86400_000);
  if (days === 0) return { t: 'vence hoje', c: 'var(--sys-orange)' };
  if (days === 1) return { t: 'vence amanhã', c: 'var(--sys-orange)' };
  if (days < 0) return { t: `venceu há ${-days} dia${days === -1 ? '' : 's'}`, c: 'var(--sys-red)' };
  return { t: `vence em ${days} dias`, c: days <= 2 ? 'var(--sys-orange)' : 'var(--label2)' };
}

/* ================= Contas ================= */
export function ContasView() {
  const { me, members, byId, catById } = useFamily();
  const [split] = useLive(['house_split'], api.split);
  const [shared] = useLive(['expenses'], api.sharedExpenses);
  const [setts] = useLive(['settlements'], api.settlements);
  const [bills] = useLive(['bills'], api.bills);
  const [fixed] = useLive(['fixed_expenses'], api.fixed);
  const [sheet] = useIonActionSheet();
  const [alert] = useIonAlert();
  const [toast] = useIonToast();
  const [editSplit, setEditSplit] = useState(false);
  const say = (message: string) => toast({ message, duration: 1800, position: 'top', icon: checkmarkCircle });

  const parts = shares(members, split ?? []);
  const owes = useMemo(() => transfers(balances(members, split ?? [], shared ?? [], setts ?? [])),
    [members, split, shared, setts]);
  const open = (bills ?? []).filter((b) => !b.paid_at);
  const paid = (bills ?? []).filter((b) => b.paid_at).sort((a, b) => b.paid_at!.localeCompare(a.paid_at!));

  const settle = (o: { from: string; to: string; amount: number }) => alert({
    header: 'Registrar acerto',
    message: `${byId(o.from)?.name} pagou ${money(o.amount)} para ${byId(o.to)?.name}?`,
    buttons: [{ text: 'Cancelar', role: 'cancel' },
      { text: 'Sim, acertado', handler: () => { api.addSettlement(o.from, o.to, o.amount).then(() => say('Acerto registrado')); } }],
  });

  const pay = (b: Bill) => alert({
    header: `Pagar ${b.title}`,
    message: 'Confira o valor. A conta vira gasto da casa no seu nome e entra na divisão.',
    inputs: [{ name: 'v', type: 'text', value: toTxt(b.amount), attributes: { inputmode: 'decimal' } }],
    buttons: [{ text: 'Cancelar', role: 'cancel' }, {
      text: 'Paguei', handler: (x: { v: string }) => {
        const v = toNum(x.v);
        if (!(v > 0)) return false;
        api.payBill(b.id, me.id, v).then(() => say(`${b.title} paga`));
      },
    }],
  });

  const billActions = (b: Bill) => sheet({
    header: b.title, subHeader: `${money(b.amount)} · ${dueText(b.due_on).t}`,
    buttons: [
      { text: 'Eu paguei', handler: () => { pay(b); } },
      { text: 'Apagar conta', role: 'destructive', handler: () => { api.deleteBill(b.id); } },
      { text: 'Cancelar', role: 'cancel' },
    ],
  });

  return (
    <>
      <div className="stat" style={{ margin: '12px 16px 0' }}>
        <div className="t">Divisão da casa</div>
        {owes.length === 0
          ? <div className="v" style={{ fontSize: '1.25rem' }}>Tudo certo ✨</div>
          : owes.map((o) => (
            <div key={o.from + o.to} className="owe" style={{ marginTop: 10 }}>
              <Avatar m={byId(o.from)} size={26} />
              <span style={{ fontWeight: 600 }}>{byId(o.from)?.name}</span>
              <IonIcon aria-hidden icon={arrowForward} className="arrow" />
              <Avatar m={byId(o.to)} size={26} />
              <span style={{ flex: 1, fontWeight: 600 }}>{byId(o.to)?.name}</span>
              <b className="num">{money(o.amount)}</b>
            </div>
          ))}
        <div className="s" style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 150 }}>
            Partes: {parts.map((p) => `${byId(p.member_id)?.name} ${Math.round(p.pct)}%`).join(' · ')}
          </span>
        </div>
        <div className="chips ui" style={{ padding: 0, marginTop: 10 }}>
          <button className="pill-btn" onClick={() => setEditSplit(true)}><IonIcon aria-hidden icon={pieChart} />Partes</button>
          {owes.map((o) => (
            <button key={'s' + o.from + o.to} className="pill-btn fill" onClick={() => settle(o)}>
              Acertar {byId(o.from)?.name?.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      <IonListHeader><IonLabel>A vencer · {open.length}</IonLabel></IonListHeader>
      {open.length === 0
        ? <div className="empty" style={{ padding: '12px 32px' }}>Nenhuma conta em aberto.</div>
        : <IonList inset className="list-inset">
          {open.map((b, i) => {
            const d = dueText(b.due_on); const c = catById(b.category_id);
            return (
              <IonItem key={b.id} button detail={false} onClick={() => billActions(b)} lines={i === open.length - 1 ? 'none' : 'inset'}>
                <span slot="start" className="sq" style={{ background: sysColor(c?.color ?? 'brown') }}>
                  <IonIcon aria-hidden icon={b.fixed_id ? repeatIcon : iconOf(c?.icon ?? 'home')} />
                </span>
                <IonLabel>
                  <h2>{b.title}</h2>
                  <p style={{ color: d.c }}>{b.fixed_id ? 'fixo · confirme · ' : ''}{d.t}</p>
                </IonLabel>
                <IonNote slot="end" className="num" style={{ color: 'var(--label)' }}>{money(b.amount)}</IonNote>
              </IonItem>
            );
          })}
        </IonList>}

      <IonListHeader><IonLabel>Gastos fixos · todo mês</IonLabel></IonListHeader>
      {(fixed ?? []).length === 0
        ? <div className="empty" style={{ padding: '12px 32px' }}>Aluguel, internet, streaming… cadastre no +.</div>
        : <IonList inset className="list-inset">
          {(fixed ?? []).map((f, i, arr) => {
            const c = catById(f.category_id);
            return (
              <IonItemSliding key={f.id}>
                <IonItem lines={i === arr.length - 1 ? 'none' : 'inset'}>
                  <span slot="start" className="sq" style={{ background: sysColor(c?.color ?? 'teal') }}><IonIcon aria-hidden icon={calendar} /></span>
                  <IonLabel>
                    <h2>{f.title}</h2>
                    <p style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      todo dia {f.day}{f.member_id && <> · <Avatar m={byId(f.member_id)} size={16} />{byId(f.member_id)?.name}</>}
                    </p>
                  </IonLabel>
                  <IonNote slot="end" className="num" style={{ color: 'var(--label)' }}>{money(f.amount)}</IonNote>
                </IonItem>
                <IonItemOptions side="end">
                  <IonItemOption color="danger" expandable onClick={() => api.deleteFixed(f.id)}>Parar</IonItemOption>
                </IonItemOptions>
              </IonItemSliding>
            );
          })}
        </IonList>}
      <p className="footnote">
        No dia de cada gasto fixo, ele aparece em "A vencer" e quem paga recebe um aviso. Toque na conta e confirme o valor.
        Toda conta avisa 2 dias antes de vencer.
      </p>

      {paid.length > 0 && <>
        <IonListHeader><IonLabel>Pagas recentemente</IonLabel></IonListHeader>
        <IonList inset className="list-inset">
          {paid.slice(0, 8).map((b, i, arr) => (
            <IonItem key={b.id} lines={i === arr.length - 1 ? 'none' : 'inset'}>
              <span slot="start" style={{ marginRight: 12 }}><Avatar m={byId(b.paid_by)} size={29} /></span>
              <IonLabel>
                <h2>{b.title}</h2>
                <p>{byId(b.paid_by)?.name} pagou {timeAgo(b.paid_at!)}</p>
              </IonLabel>
              <IonNote slot="end" className="num" style={{ color: 'var(--label)' }}>{money(b.amount)}</IonNote>
            </IonItem>
          ))}
        </IonList>
      </>}
      <p className="footnote">
        Entram na divisão as contas pagas aqui e os gastos marcados como "Conta da casa". Quem pagou tem a receber;
        cada um deve a sua parte.
      </p>
      <SplitSheet open={editSplit} onClose={() => setEditSplit(false)} />
    </>
  );
}

/* ---------- Partes ---------- */
function SplitSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { members } = useFamily();
  const [mode, setMode] = useState<'igual' | 'pct'>('igual');
  const [on, setOn] = useState<string[]>([]);
  const [pct, setPct] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    api.split().then((rows) => {
      const act = rows.filter((r) => r.pct > 0);
      const ids = act.length ? act.map((r) => r.member_id) : members.map((m) => m.id);
      setOn(ids);
      const equal = act.length === 0 || act.every((r) => Math.abs(r.pct - act[0].pct) < 0.01);
      setMode(equal ? 'igual' : 'pct');
      setPct(Object.fromEntries(members.map((m) => [m.id, String(act.find((r) => r.member_id === m.id)?.pct ?? '')])));
    });
  }, [open, members]);

  const total = on.reduce((s, id) => s + (Number(pct[id]?.replace(',', '.')) || 0), 0);
  const ok = on.length > 0 && (mode === 'igual' || Math.abs(total - 100) < 0.01);
  const save = async () => {
    const eq = Math.round((100 / on.length) * 100) / 100;
    await api.setSplit(members.map((m) => ({
      member_id: m.id,
      pct: !on.includes(m.id) ? 0 : mode === 'igual' ? eq : Number(pct[m.id]?.replace(',', '.')) || 0,
    })));
    onClose();
  };
  const toggle = (id: string) => setOn((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));

  return (
    <SheetShell title="Partes da casa" open={open} onClose={onClose} canSave={ok} onSave={save}>
      <div style={{ padding: '20px 16px 0' }}>
        <IonSegment value={mode} onIonChange={(e) => setMode(e.detail.value as 'igual' | 'pct')}>
          <IonSegmentButton value="igual"><IonLabel>Igual</IonLabel></IonSegmentButton>
          <IonSegmentButton value="pct"><IonLabel>Porcentagem</IonLabel></IonSegmentButton>
        </IonSegment>
      </div>
      <IonListHeader>Quem divide</IonListHeader>
      <IonList inset className="list-inset">
        {members.map((m, i) => (
          <IonItem key={m.id} lines={i === members.length - 1 ? 'none' : 'inset'}>
            <button slot="start" className={`chip ${on.includes(m.id) ? 'on' : ''}`} onClick={() => toggle(m.id)}
              aria-pressed={on.includes(m.id)} style={{ margin: '6px 12px 6px 0' }}>
              <span>{m.emoji}</span>{m.name}
            </button>
            {on.includes(m.id) && (mode === 'igual'
              ? <IonNote slot="end" className="num">{Math.round(100 / on.length)}%</IonNote>
              : <IonInput slot="end" aria-label={`Parte de ${m.name}`} inputmode="decimal" placeholder="0" value={pct[m.id]}
                style={{ textAlign: 'right', maxWidth: 80 }} onIonInput={(e) => setPct((p) => ({ ...p, [m.id]: e.detail.value ?? '' }))} />)}
            {on.includes(m.id) && mode === 'pct' && <span slot="end">%</span>}
          </IonItem>
        ))}
      </IonList>
      <p className="footnote" style={mode === 'pct' && !ok ? { color: 'var(--sys-red)' } : undefined}>
        {mode === 'igual' ? 'Cada conta da casa é dividida igualmente entre as pessoas marcadas.'
          : `As partes precisam somar 100%. Agora: ${Math.round(total * 100) / 100}%.`}
        {' '}Mudar as partes recalcula o saldo de todas as contas.
      </p>
    </SheetShell>
  );
}

/* ---------- Nova conta a vencer / novo gasto fixo ---------- */
export function BillSheet({ open, onClose, fixedMode }: { open: boolean; onClose: () => void; fixedMode: boolean }) {
  const { me, members, categories } = useFamily();
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState(isoDate(new Date()));
  const [day, setDay] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [who, setWho] = useState<string | null>(me.id);
  const [toast] = useIonToast();
  useEffect(() => {
    if (!open) return;
    setTitle(''); setAmount(''); setDue(isoDate(new Date())); setDay(''); setWho(me.id);
    setCat(categories.find((c) => c.name === 'Casa')?.id ?? null);
  }, [open, categories, me.id]);

  const v = toNum(amount); const d = Number(day);
  const ok = !!title.trim() && v > 0 && (!fixedMode || (d >= 1 && d <= 31));
  const save = async () => {
    if (fixedMode) await api.addFixed({ title: title.trim(), amount: v, day: d, category_id: cat, member_id: who });
    else await api.addBill({ title: title.trim(), amount: v, due_on: due, category_id: cat, created_by: me.id });
    toast({ message: fixedMode ? 'Gasto fixo salvo' : 'Conta salva', duration: 1600, position: 'top', icon: checkmarkCircle });
    onClose();
  };

  return (
    <SheetShell title={fixedMode ? 'Novo gasto fixo' : 'Nova conta'} open={open} onClose={onClose} canSave={ok} onSave={save}>
      <IonList inset className="list-inset" style={{ marginTop: 20 }}>
        <IonItem>
          <IonInput aria-label="Nome" placeholder={fixedMode ? 'Ex.: aluguel, internet' : 'Ex.: conta de luz'} value={title}
            onIonInput={(e) => setTitle(e.detail.value ?? '')} />
        </IonItem>
        <IonItem>
          <IonLabel>Valor</IonLabel>
          <IonInput aria-label="Valor" className="num" {...moneyInput} value={amount} style={{ textAlign: 'right' }}
            onIonInput={(e) => setAmount(e.detail.value ?? '')} />
        </IonItem>
        {fixedMode
          ? <IonItem lines="none">
            <IonLabel>Todo dia</IonLabel>
            <IonInput aria-label="Dia do mês" className="num" inputmode="numeric" placeholder="1 a 31" value={day} maxlength={2}
              style={{ textAlign: 'right' }} onIonInput={(e) => setDay(e.detail.value ?? '')} />
          </IonItem>
          : <IonItem lines="none">
            <IonLabel>Vencimento</IonLabel>
            <IonDatetimeButton datetime="bill-date" slot="end" />
          </IonItem>}
      </IonList>
      {!fixedMode && <IonModal keepContentsMounted>
        <IonDatetime id="bill-date" presentation="date" locale="pt-BR" value={due}
          onIonChange={(e) => setDue(String(e.detail.value).slice(0, 10))} />
      </IonModal>}
      {fixedMode && <>
        <IonListHeader>Quem costuma pagar</IonListHeader>
        <div className="chips ui">
          {members.map((m) => (
            <button key={m.id} type="button" className={`chip ${who === m.id ? 'on' : ''}`} onClick={() => setWho(m.id)}>
              <span>{m.emoji}</span>{m.name}
            </button>
          ))}
        </div>
      </>}
      <IonListHeader>Categoria</IonListHeader>
      <div className="chips ui">
        {categories.map((c) => (
          <button key={c.id} type="button" className={`chip ${cat === c.id ? 'on' : ''}`}
            style={cat === c.id ? { background: sysColor(c.color) } : undefined} onClick={() => setCat(c.id)}>
            <IonIcon aria-hidden icon={iconOf(c.icon)} style={{ color: cat === c.id ? '#fff' : sysColor(c.color) }} />{c.name}
          </button>
        ))}
      </div>
      <p className="footnote">
        {fixedMode ? 'Todo mês, nesse dia, o gasto entra em "A vencer" e a pessoa recebe um aviso para confirmar.'
          : 'A família recebe um aviso 2 dias antes. Quando alguém pagar, a conta vira gasto da casa.'}
      </p>
    </SheetShell>
  );
}

/* ================= Metas ================= */
const GOAL_EMOJIS = ['🎯', '🏖️', '🛟', '🚗', '🏠', '🎓', '🎁', '✈️', '💻', '🐶'];

export function MetasView() {
  const { me, byId } = useFamily();
  const [goals] = useLive(['goals'], api.goals);
  const [deps] = useLive(['goal_deposits', 'goals'], api.deposits);
  const [sheet] = useIonActionSheet();
  const [alert] = useIonAlert();

  const move = (goalId: string, sign: 1 | -1, name: string) => alert({
    header: sign > 0 ? `Guardar em ${name}` : `Retirar de ${name}`,
    inputs: [{ name: 'v', type: 'text', placeholder: 'R$ 0,00', attributes: { inputmode: 'decimal' } }],
    buttons: [{ text: 'Cancelar', role: 'cancel' }, {
      text: sign > 0 ? 'Guardar' : 'Retirar', handler: (x: { v: string }) => {
        const v = toNum(x.v);
        if (!(v > 0)) return false;
        api.addDeposit(goalId, me.id, sign * v);
      },
    }],
  });

  const list = (goals ?? []).map((g) => {
    const mine = (deps ?? []).filter((d) => d.goal_id === g.id);
    const saved = mine.reduce((s, d) => s + d.amount, 0);
    return { g, saved, last: mine[0], pct: Math.max(0, Math.min(1, saved / g.target)) };
  });
  const total = list.reduce((s, x) => s + x.saved, 0);

  return (
    <>
      {list.length > 0 && <div className="stat" style={{ margin: '12px 16px 0' }}>
        <div className="t">Guardado nas metas</div>
        <div className="v" style={{ fontSize: '2.125rem', letterSpacing: .37 }}>{money(total)}</div>
      </div>}
      {list.length === 0
        ? <div className="empty"><IonIcon aria-hidden icon={sparkles} />Crie uma meta no + (viagem, reserva, presente…).</div>
        : <IonList inset className="list-inset" style={{ marginTop: 16 }}>
          {list.map(({ g, saved, last, pct }, i) => (
            <IonItem key={g.id} button detail={false} lines={i === list.length - 1 ? 'none' : 'inset'} onClick={() => sheet({
              header: `${g.emoji} ${g.name}`, subHeader: `${money(saved)} de ${money(g.target)}`,
              buttons: [
                { text: 'Guardar dinheiro', handler: () => { move(g.id, 1, g.name); } },
                { text: 'Retirar', handler: () => { move(g.id, -1, g.name); } },
                { text: 'Apagar meta', role: 'destructive', handler: () => { api.deleteGoal(g.id); } },
                { text: 'Cancelar', role: 'cancel' },
              ],
            })}>
              <span slot="start" className="goal-ring">{g.emoji}</span>
              <IonLabel style={{ padding: '8px 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <b style={{ fontWeight: 600 }}>{g.name}</b>
                  <span className="num" style={{ color: pct >= 1 ? 'var(--sys-green)' : 'var(--label)' }}>{Math.round(pct * 100)}%</span>
                </div>
                <div className="bar" style={{ ['--c' as string]: pct >= 1 ? 'var(--sys-green)' : 'var(--tint)', height: 8, borderRadius: 4 }}>
                  <i style={{ width: `${pct * 100}%` }} />
                </div>
                <p className="num" style={{ fontSize: '0.8125rem', marginTop: 4 }}>
                  {money(saved)} de {money(g.target)}
                  {last ? ` · ${byId(last.member_id)?.name} ${last.amount > 0 ? '+' : '−'}${money(Math.abs(last.amount))} ${timeAgo(last.created_at)}` : ''}
                </p>
              </IonLabel>
            </IonItem>
          ))}
        </IonList>}
      <p className="footnote">Toque numa meta para guardar ou retirar dinheiro. Todos veem e todos podem guardar.</p>
    </>
  );
}

export function GoalSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me } = useFamily();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [emoji, setEmoji] = useState('🎯');
  useEffect(() => { if (open) { setName(''); setTarget(''); setEmoji('🎯'); } }, [open]);
  const v = toNum(target);
  const save = async () => { await api.addGoal(name.trim(), v, emoji, me.id); onClose(); };
  return (
    <SheetShell title="Nova meta" open={open} onClose={onClose} canSave={!!name.trim() && v > 0} onSave={save}>
      <IonList inset className="list-inset" style={{ marginTop: 20 }}>
        <IonItem>
          <IonInput aria-label="Nome da meta" placeholder="Ex.: viagem de férias" value={name} onIonInput={(e) => setName(e.detail.value ?? '')} />
        </IonItem>
        <IonItem lines="none">
          <IonLabel>Quanto juntar</IonLabel>
          <IonInput aria-label="Valor alvo" className="num" {...moneyInput} value={target} style={{ textAlign: 'right' }}
            onIonInput={(e) => setTarget(e.detail.value ?? '')} />
        </IonItem>
      </IonList>
      <IonListHeader>Ícone</IonListHeader>
      <div className="chips ui">
        {GOAL_EMOJIS.map((e) => (
          <button key={e} className={`chip ${emoji === e ? 'on' : ''}`} style={{ fontSize: '1.375rem', padding: '6px 10px' }}
            onClick={() => setEmoji(e)} aria-label={`Ícone ${e}`}>{e}</button>
        ))}
      </div>
    </SheetShell>
  );
}
