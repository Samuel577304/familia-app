import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonItemOption, IonItemOptions, IonItemSliding,
  IonLabel, IonList, IonListHeader, IonNote, IonPage, IonSegment, IonSegmentButton, IonTitle, IonToolbar, useIonActionSheet,
  useIonToast,
} from '@ionic/react';
import { add, checkmarkCircle, chevronBack, chevronForward, helpCircle, trendingUp } from 'ionicons/icons';
import { useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { iconOf } from '../components/Sheets';
import { api } from '../lib/api';
import { sysColor } from '../lib/colors';
import { dayLabel, isoDate, money, monthName, monthRange } from '../lib/format';
import { forecast, forgottenSubs } from '../lib/insights';
import { useFamily, useLive } from '../lib/store';
import { useUndo } from '../lib/undo';
import { BillSheet, ContasView, GoalSheet, MetasView } from './Casa';

type View = 'gastos' | 'contas' | 'metas';
const TITLES: Record<View, string> = { gastos: 'Gastos', contas: 'Contas', metas: 'Metas' };

export default function Gastos() {
  const { me, members, byId, categories, catById, openSheet } = useFamily();
  const [view, setView] = useState<View>('gastos');
  const [billSheet, setBillSheet] = useState<'conta' | 'fixo' | null>(null);
  const [goalSheet, setGoalSheet] = useState(false);
  const [actions] = useIonActionSheet();
  const onAdd = () => {
    if (view === 'gastos') openSheet('gasto');
    else if (view === 'metas') setGoalSheet(true);
    else actions({ header: 'Adicionar', buttons: [
      { text: 'Conta a vencer', handler: () => { setBillSheet('conta'); } },
      { text: 'Gasto fixo (todo mês)', handler: () => { setBillSheet('fixo'); } },
      { text: 'Cancelar', role: 'cancel' },
    ] });
  };
  const [ref, setRef] = useState(() => new Date());
  const [who, setWho] = useState<string | null>(null);
  const { from, to } = monthRange(ref);
  const [all] = useLive(['expenses'], () => api.expenses(from, to), [from, to]);
  const isThisMonth = ref.getMonth() === new Date().getMonth() && ref.getFullYear() === new Date().getFullYear();

  const [q, setQ] = useState('');
  const [catF, setCatF] = useState<string | null>(null);
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const list = useMemo(() => (all ?? []).filter((e) => !who || e.member_id === who), [all, who]);
  // busca e categoria só afetam a lista de dias (os totais continuam os do mês)
  const filtering = !!q.trim() || !!catF;
  const shown = useMemo(() => list.filter((e) => {
    if (catF && e.category_id !== catF) return false;
    const t = norm(q.trim()); if (!t) return true;
    return norm(`${e.note ?? ''} ${catById(e.category_id)?.name ?? ''} ${byId(e.member_id)?.name ?? ''}`).includes(t);
  }), [list, q, catF, catById, byId]);
  const total = list.reduce((s, e) => s + e.amount, 0);

  const byCat = categories.map((c) => ({ c, sum: list.filter((e) => e.category_id === c.id).reduce((s, e) => s + e.amount, 0) }))
    .filter((x) => x.sum > 0).sort((a, b) => b.sum - a.sum);
  const max = Math.max(1, ...byCat.map((x) => x.sum));

  const days = useMemo(() => {
    const map = new Map<string, typeof list>();
    shown.forEach((e) => map.set(e.spent_on, [...(map.get(e.spent_on) ?? []), e]));
    return [...map.entries()];
  }, [shown]);

  // previsão do mês e assinaturas esquecidas (só no mês atual, família toda)
  const [fixed] = useLive(['fixed_expenses'], api.fixed);
  const [answers] = useLive(['subscription_answers'], api.subAnswers);
  const subsFrom = isoDate(new Date(new Date().getFullYear(), new Date().getMonth() - 3, 1));
  const [last4] = useLive(['expenses'], () => api.expenses(subsFrom, isoDate(new Date())), [subsFrom]);
  const fc = isThisMonth && all && fixed ? forecast(all, fixed, categories) : null;
  const subs = useMemo(() => (fixed && answers && last4 ? forgottenSubs(last4, fixed, answers) : []), [fixed, answers, last4]);
  const [toast] = useIonToast();
  const undo = useUndo();
  const monthShort = (ym: string) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1)
    .toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  const keepSub = async (s: (typeof subs)[number]) => {
    await api.addFixed({ title: s.title, amount: s.amount, day: s.day, category_id: s.category_id, member_id: s.member_id });
    await api.answerSub(s.key, 'sim', me.id);
    toast({ message: `${s.title} virou gasto fixo`, duration: 1800, position: 'top', icon: checkmarkCircle });
  };
  const dropSub = async (s: (typeof subs)[number]) => {
    await api.answerSub(s.key, 'nao', me.id);
    await api.addTask({ title: `Cancelar ${s.title}`, kind: 'semanal', people: [me.id], repeat: false, createdBy: me.id });
    toast({ message: 'Lembrete criado em Tarefas', duration: 1800, position: 'top', icon: checkmarkCircle });
  };

  const move = (n: number) => setRef((d) => new Date(d.getFullYear(), d.getMonth() + n, 1));

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>{TITLES[view]}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onAdd} aria-label="Adicionar"><IonIcon aria-hidden icon={add} style={{ fontSize: 28 }} /></IonButton>
          </IonButtons>
        </IonToolbar>
        <IonToolbar>
          <IonSegment value={view} onIonChange={(e) => setView(e.detail.value as View)}>
            <IonSegmentButton value="gastos"><IonLabel>Gastos</IonLabel></IonSegmentButton>
            <IonSegmentButton value="contas"><IonLabel>Contas</IonLabel></IonSegmentButton>
            <IonSegmentButton value="metas"><IonLabel>Metas</IonLabel></IonSegmentButton>
          </IonSegment>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonHeader collapse="condense">
          <IonToolbar><IonTitle size="large" role="heading" aria-level={1}>{TITLES[view]}</IonTitle></IonToolbar>
        </IonHeader>

        {view === 'contas' && <ContasView />}
        {view === 'metas' && <MetasView />}
        {view === 'gastos' && <>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 8px' }} className="ui">
          <IonButton fill="clear" onClick={() => move(-1)} aria-label="Mês anterior"><IonIcon aria-hidden icon={chevronBack} /></IonButton>
          <b style={{ fontSize: '1.0625rem' }}>{monthName(ref)}</b>
          <IonButton fill="clear" disabled={isThisMonth} onClick={() => move(1)} aria-label="Próximo mês"><IonIcon aria-hidden icon={chevronForward} /></IonButton>
        </div>

        <div className="chips ui" style={{ flexWrap: 'nowrap', overflowX: 'auto', paddingBottom: 4 }}>
          <button className={`chip ${!who ? 'on' : ''}`} onClick={() => setWho(null)}>Todos</button>
          {members.map((m) => (
            <button key={m.id} className={`chip ${who === m.id ? 'on' : ''}`} onClick={() => setWho(m.id)}
              style={who === m.id ? { background: sysColor(m.color) } : undefined}>
              {m.emoji} {m.name}
            </button>
          ))}
        </div>

        <div className="stat" style={{ margin: '12px 16px 0' }}>
          <div className="t">{who ? `Total de ${byId(who)?.name}` : 'Total da família'}</div>
          <div className="v" style={{ fontSize: '2.125rem', letterSpacing: .37 }}>{money(total)}</div>
          {!who && (
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 8 }}>
              {members.map((m) => {
                const v = (all ?? []).filter((e) => e.member_id === m.id).reduce((s, e) => s + e.amount, 0);
                return <span key={m.id} className="s num" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.8125rem' }}>
                  <i style={{ width: 8, height: 8, borderRadius: 4, background: sysColor(m.color) }} />{m.name} {money(v)}
                </span>;
              })}
            </div>
          )}
        </div>

        {fc && !who && (
          <div className="stat" style={{ margin: '12px 16px 0' }}>
            <div className="t" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <IonIcon icon={trendingUp} aria-hidden />Previsão
            </div>
            {!fc.ready && <div className="s" style={{ marginTop: 4 }}>A previsão aparece a partir do dia 7, quando já dá para ver o seu ritmo.</div>}
            {fc.ready && <div style={{ fontSize: '1.0625rem', marginTop: 4 }}>Nesse ritmo, o mês fecha em <b className="num">{money(fc.total)}</b></div>}
            {fc.ready && fc.limits > 0 && (
              <div className="s num" style={{ marginTop: 4, color: fc.diff > 0 ? 'var(--sys-red)' : 'var(--sys-green)' }}>
                {fc.diff > 0 ? `${money(fc.diff)} acima` : `${money(-fc.diff)} abaixo`} da soma dos limites ({money(fc.limits)})
              </div>
            )}
          </div>
        )}

        {isThisMonth && !who && subs.length > 0 && (
          <IonList inset className="list-inset" style={{ marginTop: 16 }}>
            {subs.map((s, i) => (
              <IonItem key={s.key} lines={i === subs.length - 1 ? 'none' : 'inset'}>
                <span slot="start" className="sq" style={{ background: 'var(--sys-teal)' }}><IonIcon aria-hidden icon={helpCircle} /></span>
                <IonLabel className="ion-text-wrap">
                  <h2>Ainda usa {s.title}?</h2>
                  <p>{money(s.amount)} todo mês desde {monthShort(s.since)}.</p>
                  <div className="card-actions">
                    <button type="button" className="pill-btn fill" onClick={() => keepSub(s)}>Sim</button>
                    <button type="button" className="pill-btn" onClick={() => dropSub(s)}>Não</button>
                  </div>
                </IonLabel>
              </IonItem>
            ))}
          </IonList>
        )}

        {byCat.length > 0 && <>
          <IonListHeader><IonLabel>Por categoria</IonLabel></IonListHeader>
          <IonList inset className="list-inset">
            {byCat.map(({ c, sum }, i) => {
              const limit = !who ? c.monthly_limit : null;
              const pct = limit ? sum / limit : sum / max;
              const over = limit && sum > limit;
              const near = limit && !over && pct >= 0.8;
              return (
                <IonItem key={c.id} lines={i === byCat.length - 1 ? 'none' : 'inset'}>
                  <span slot="start" className="sq" style={{ background: sysColor(c.color) }}><IonIcon aria-hidden icon={iconOf(c.icon)} /></span>
                  <IonLabel>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span>{c.name}</span>
                      <span className="num" style={{ color: over ? 'var(--sys-red)' : 'var(--label)' }}>{money(sum)}</span>
                    </div>
                    <div className="bar" style={{ ['--c' as string]: over ? 'var(--sys-red)' : near ? 'var(--sys-orange)' : sysColor(c.color) }}>
                      <i style={{ width: `${Math.min(100, pct * 100)}%` }} />
                    </div>
                    {limit && <p style={{ fontSize: '0.75rem', marginTop: 4 }}>
                      {over ? `Passou ${money(sum - limit)} do limite` : `${Math.round(pct * 100)}% do limite de ${money(limit)}`}
                    </p>}
                  </IonLabel>
                </IonItem>
              );
            })}
          </IonList>
        </>}

        <IonListHeader><IonLabel>Buscar</IonLabel></IonListHeader>
        <div className="quick">
          <IonInput aria-label="Buscar gasto" placeholder="Farmácia, uber, nome…" value={q} clearInput
            onIonInput={(e) => setQ(e.detail.value ?? '')} />
        </div>
        <div className="chips ui" style={{ flexWrap: 'nowrap', overflowX: 'auto', paddingTop: 10, paddingBottom: 4 }}>
          <button className={`chip ${!catF ? 'on' : ''}`} onClick={() => setCatF(null)}>Todas</button>
          {categories.map((c) => (
            <button key={c.id} className={`chip ${catF === c.id ? 'on' : ''}`} onClick={() => setCatF(catF === c.id ? null : c.id)}
              style={catF === c.id ? { background: sysColor(c.color) } : undefined}>{c.name}</button>
          ))}
        </div>
        {filtering && <p className="footnote">{shown.length === 0 ? 'Nenhum gasto encontrado.' : `${shown.length} ${shown.length === 1 ? 'gasto' : 'gastos'} · ${money(shown.reduce((s, e) => s + e.amount, 0))}`}</p>}

        {days.map(([day, items]) => (
          <div key={day}>
            <IonListHeader>
              <IonLabel style={{ display: 'flex', justifyContent: 'space-between', paddingRight: 32 }}>
                <span>{dayLabel(day)}</span><span className="num">{money(items.reduce((s, e) => s + e.amount, 0))}</span>
              </IonLabel>
            </IonListHeader>
            <IonList inset className="list-inset">
              {items.map((e, i) => {
                const c = catById(e.category_id);
                const m = byId(e.member_id);
                return (
                  <IonItemSliding key={e.id} disabled={e.member_id !== me.id}>
                    <IonItem lines={i === items.length - 1 ? 'none' : 'inset'}>
                      <span slot="start" className="sq" style={{ background: sysColor(c?.color ?? 'gray') }}>
                        <IonIcon aria-hidden icon={iconOf(c?.icon ?? 'ellipsis-horizontal')} />
                      </span>
                      <IonLabel>
                        <h2>{e.note || c?.name || 'Gasto'}</h2>
                        <p style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Avatar m={m} size={16} />{m?.name} · {c?.name}{e.source === 'compras' ? ' · lista' : ''}{e.shared ? ' · casa' : ''}
                        </p>
                      </IonLabel>
                      <IonNote slot="end" className="num" style={{ color: 'var(--label)' }}>{money(e.amount)}</IonNote>
                    </IonItem>
                    <IonItemOptions side="end">
                      <IonItemOption color="danger" expandable onClick={() => { api.deleteExpense(e.id); undo('Gasto apagado', () => api.addExpense({ id: e.id, member_id: e.member_id, amount: e.amount, category_id: e.category_id, note: e.note, spent_on: e.spent_on, source: e.source, shared: e.shared })); }}>Apagar</IonItemOption>
                    </IonItemOptions>
                  </IonItemSliding>
                );
              })}
            </IonList>
          </div>
        ))}
        {all && list.length === 0 && !filtering && <div className="empty">Nenhum gasto neste mês.</div>}
        <p className="footnote">Arraste um gasto seu para a esquerda para apagar.</p>
        </>}
        <div className="pad-bottom" />
        <BillSheet open={!!billSheet} fixedMode={billSheet === 'fixo'} onClose={() => setBillSheet(null)} />
        <GoalSheet open={goalSheet} onClose={() => setGoalSheet(false)} />
      </IonContent>
    </IonPage>
  );
}
