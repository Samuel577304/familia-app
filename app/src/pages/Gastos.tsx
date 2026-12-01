import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonItemOption, IonItemOptions, IonItemSliding,
  IonLabel, IonList, IonListHeader, IonNote, IonPage, IonSegment, IonSegmentButton, IonTitle, IonToolbar, useIonActionSheet,
} from '@ionic/react';
import { add, chevronBack, chevronForward } from 'ionicons/icons';
import { useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { iconOf } from '../components/Sheets';
import { api } from '../lib/api';
import { sysColor } from '../lib/colors';
import { dayLabel, money, monthName, monthRange } from '../lib/format';
import { useFamily, useLive } from '../lib/store';
import { BillSheet, ContasView, GoalSheet, MetasView } from './Casa';

type View = 'gastos' | 'contas' | 'metas';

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

  const list = useMemo(() => (all ?? []).filter((e) => !who || e.member_id === who), [all, who]);
  const total = list.reduce((s, e) => s + e.amount, 0);

  const byCat = categories.map((c) => ({ c, sum: list.filter((e) => e.category_id === c.id).reduce((s, e) => s + e.amount, 0) }))
    .filter((x) => x.sum > 0).sort((a, b) => b.sum - a.sum);
  const max = Math.max(1, ...byCat.map((x) => x.sum));

  const days = useMemo(() => {
    const map = new Map<string, typeof list>();
    list.forEach((e) => map.set(e.spent_on, [...(map.get(e.spent_on) ?? []), e]));
    return [...map.entries()];
  }, [list]);

  const move = (n: number) => setRef((d) => new Date(d.getFullYear(), d.getMonth() + n, 1));

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>Gastos</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onAdd} aria-label="Adicionar"><IonIcon icon={add} style={{ fontSize: 28 }} /></IonButton>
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
          <IonToolbar><IonTitle size="large">Gastos</IonTitle></IonToolbar>
        </IonHeader>

        {view === 'contas' && <ContasView />}
        {view === 'metas' && <MetasView />}
        {view === 'gastos' && <>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 8px' }} className="ui">
          <IonButton fill="clear" onClick={() => move(-1)} aria-label="Mês anterior"><IonIcon icon={chevronBack} /></IonButton>
          <b style={{ fontSize: 17 }}>{monthName(ref)}</b>
          <IonButton fill="clear" disabled={isThisMonth} onClick={() => move(1)} aria-label="Próximo mês"><IonIcon icon={chevronForward} /></IonButton>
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
          <div className="v" style={{ fontSize: 34, letterSpacing: .37 }}>{money(total)}</div>
          {!who && (
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 8 }}>
              {members.map((m) => {
                const v = (all ?? []).filter((e) => e.member_id === m.id).reduce((s, e) => s + e.amount, 0);
                return <span key={m.id} className="s num" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                  <i style={{ width: 8, height: 8, borderRadius: 4, background: sysColor(m.color) }} />{m.name} {money(v)}
                </span>;
              })}
            </div>
          )}
        </div>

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
                  <span slot="start" className="sq" style={{ background: sysColor(c.color) }}><IonIcon icon={iconOf(c.icon)} /></span>
                  <IonLabel>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span>{c.name}</span>
                      <span className="num" style={{ color: over ? 'var(--sys-red)' : 'var(--label)' }}>{money(sum)}</span>
                    </div>
                    <div className="bar" style={{ ['--c' as string]: over ? 'var(--sys-red)' : near ? 'var(--sys-orange)' : sysColor(c.color) }}>
                      <i style={{ width: `${Math.min(100, pct * 100)}%` }} />
                    </div>
                    {limit && <p style={{ fontSize: 12, marginTop: 4 }}>
                      {over ? `Passou ${money(sum - limit)} do limite` : `${Math.round(pct * 100)}% do limite de ${money(limit)}`}
                    </p>}
                  </IonLabel>
                </IonItem>
              );
            })}
          </IonList>
        </>}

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
                        <IonIcon icon={iconOf(c?.icon ?? 'ellipsis-horizontal')} />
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
                      <IonItemOption color="danger" expandable onClick={() => api.deleteExpense(e.id)}>Apagar</IonItemOption>
                    </IonItemOptions>
                  </IonItemSliding>
                );
              })}
            </IonList>
          </div>
        ))}
        {all && list.length === 0 && <div className="empty">Nenhum gasto neste mês.</div>}
        <p className="footnote">Arraste um gasto seu para a esquerda para apagar.</p>
        </>}
        <div className="pad-bottom" />
        <BillSheet open={!!billSheet} fixedMode={billSheet === 'fixo'} onClose={() => setBillSheet(null)} />
        <GoalSheet open={goalSheet} onClose={() => setGoalSheet(false)} />
      </IonContent>
    </IonPage>
  );
}
