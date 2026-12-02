import {
  IonButton, IonButtons, IonContent, IonDatetime, IonDatetimeButton, IonHeader, IonIcon, IonInput, IonItem,
  IonLabel, IonList, IonListHeader, IonModal, IonSegment, IonSegmentButton, IonTextarea, IonTitle, IonToggle, IonToolbar,
  useIonToast,
} from '@ionic/react';
import {
  car, cart, checkmarkCircle, ellipsisHorizontal, fastFood, flash, gameController, home, medkit, qrCode, repeat, school, shirt,
} from 'ionicons/icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { sysColor } from '../lib/colors';
import { isoDate, keywordOf, money, parseQuick } from '../lib/format';
import { parseNfce, storeName } from '../lib/house';
import { useFamily, type SheetKind } from '../lib/store';
import type { TaskKind } from '../lib/types';
import { PeopleChips } from './Avatar';
import { QrScan } from './QrScan';

const CAT_ICONS: Record<string, string> = {
  cart, 'fast-food': fastFood, car, home, medkit, 'game-controller': gameController, school, shirt, repeat,
  'ellipsis-horizontal': ellipsisHorizontal,
};
export const iconOf = (name: string) => CAT_ICONS[name] ?? ellipsisHorizontal;
const icons = { checkmarkCircle, flash };

export function SheetShell({ title, open, onClose, canSave, onSave, children }: {
  title: string; open: boolean; onClose: () => void; canSave: boolean; onSave: () => void; children: React.ReactNode;
}) {
  return (
    // estilo "cartão" do iOS: a tela de trás recua e o cartão fecha arrastando para baixo
    <IonModal isOpen={open} onDidDismiss={onClose} className="sheet" aria-label={title}
      presentingElement={(document.querySelector('ion-tabs') as HTMLElement) ?? undefined}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>Cancelar</IonButton></IonButtons>
          <IonTitle>{title}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={!canSave} onClick={onSave}>Salvar</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>{children}<div className="pad-bottom" /></IonContent>
    </IonModal>
  );
}

/* ---------------- Gasto ---------------- */
export function ExpenseSheet({ open, onClose, preset }: {
  open: boolean; onClose: () => void; preset?: { amount?: number; note?: string; source?: 'compras'; onSaved?: (id: string) => void };
}) {
  const { me, categories, rules, reloadRules } = useFamily();
  const [quick, setQuick] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [catTouched, setCatTouched] = useState(false);
  const [date, setDate] = useState(isoDate(new Date()));
  const [shared, setShared] = useState(false);
  const [fromQr, setFromQr] = useState(false);
  const [scan, setScan] = useState(false);
  const [toast] = useIonToast();

  useEffect(() => {
    if (!open) return;
    setQuick(''); setCatTouched(false); setDate(isoDate(new Date())); setShared(false); setFromQr(false);
    setAmount(preset?.amount ? String(preset.amount).replace('.', ',') : '');
    setNote(preset?.note ?? '');
    setCat(preset?.source === 'compras' ? categories.find((c) => c.name === 'Mercado')?.id ?? null : null);
  }, [open, preset, categories]);

  // digitação rápida: "mercado 45,90 ontem"
  const onQuick = (v: string) => {
    setQuick(v);
    const p = parseQuick(v, rules);
    setAmount(p.amount ? p.amount.toFixed(2).replace('.', ',') : '');
    setNote(p.note);
    setDate(p.date);
    if (!catTouched) setCat(p.categoryId);
  };
  // ao escrever a descrição, tenta adivinhar a categoria
  useEffect(() => {
    if (catTouched || !note) return;
    const p = parseQuick(note, rules);
    if (p.categoryId) setCat(p.categoryId);
  }, [note, rules, catTouched]);

  // QR da NFC-e: valor e data quando o QR traz; a loja pelo CNPJ da chave
  const onQr = useCallback(async (text: string) => {
    setScan(false);
    const n = parseNfce(text);
    if (!n) { toast({ message: 'Esse QR não é de nota fiscal (NFC-e)', duration: 2200, position: 'top' }); return; }
    setFromQr(true);
    if (n.amount) setAmount(n.amount.toFixed(2).replace('.', ','));
    if (n.date && n.date <= isoDate(new Date())) setDate(n.date);
    toast({ message: n.amount ? 'Nota lida' : 'Nota lida. Este QR não traz o valor: digite o total da nota.',
      duration: 2600, position: 'top', icon: icons.checkmarkCircle });
    if (n.cnpj) {
      const name = await storeName(n.cnpj);
      if (name) setNote((v) => v || name);
    }
  }, [toast]);
  const closeScan = useCallback(() => setScan(false), []);

  const value = Number(amount.replace(/\./g, '').replace(',', '.'));
  const ok = value > 0 && !!cat;

  const save = async () => {
    const row = await api.addExpense({ member_id: me.id, amount: value, category_id: cat, note: note || null,
      spent_on: date, source: preset?.source ?? (fromQr ? 'qr' : 'manual'), shared });
    // aprende: a 1ª palavra da descrição passa a apontar para esta categoria
    const kw = keywordOf(note);
    if (kw.length >= 3 && cat && !rules.some((r) => r.keyword === kw && r.category_id === cat)) {
      await api.learnRule(kw, cat); reloadRules();
    }
    preset?.onSaved?.(row.id);
    toast({ message: `Gasto de ${money(value)} salvo`, duration: 1600, position: 'top', icon: icons.checkmarkCircle });
    onClose();
  };

  return (
    <SheetShell title="Novo gasto" open={open} onClose={onClose} canSave={ok} onSave={save}>
      {!preset && <>
        <IonListHeader>Jeito rápido</IonListHeader>
        <IonList inset className="list-inset">
          <IonItem lines="none">
            <IonIcon aria-hidden icon={icons.flash} slot="start" style={{ color: 'var(--sys-orange)', marginRight: 12 }} />
            <IonInput aria-label="Digite o gasto" placeholder='Ex.: "mercado 45,90 ontem"' value={quick}
              onIonInput={(e) => onQuick(e.detail.value ?? '')} />
          </IonItem>
        </IonList>
        <p className="footnote">Escreva do jeito que fala. O app entende o valor, a data e a categoria.</p>
        <div className="chips ui" style={{ marginTop: 10 }}>
          <button type="button" className="pill-btn" onClick={() => setScan(true)}>
            <IonIcon aria-hidden icon={qrCode} />Ler QR da nota fiscal
          </button>
        </div>
        <QrScan open={scan} onClose={closeScan} onRead={onQr} />
      </>}

      <IonListHeader>Detalhes</IonListHeader>
      <IonList inset className="list-inset">
        <IonItem>
          <IonLabel>Valor</IonLabel>
          <IonInput aria-label="Valor" className="num" inputmode="decimal" placeholder="R$ 0,00" value={amount}
            style={{ textAlign: 'right' }} onIonInput={(e) => setAmount(e.detail.value ?? '')} />
        </IonItem>
        <IonItem>
          <IonLabel>Descrição</IonLabel>
          <IonInput aria-label="Descrição" placeholder="Opcional" value={note} style={{ textAlign: 'right' }}
            onIonInput={(e) => setNote(e.detail.value ?? '')} />
        </IonItem>
        <IonItem>
          <IonLabel>Data</IonLabel>
          <IonDatetimeButton datetime="exp-date" slot="end" />
        </IonItem>
        <IonItem lines="none">
          <IonToggle checked={shared} onIonChange={(e) => setShared(e.detail.checked)}>Conta da casa (dividir)</IonToggle>
        </IonItem>
      </IonList>
      {shared && <p className="footnote">Entra na divisão da casa: você pagou e cada um fica com a sua parte.</p>}
      <IonModal keepContentsMounted>
        <IonDatetime id="exp-date" presentation="date" locale="pt-BR" value={date} max={isoDate(new Date())}
          onIonChange={(e) => setDate(String(e.detail.value).slice(0, 10))} />
      </IonModal>

      <IonListHeader>Categoria</IonListHeader>
      <div className="chips ui">
        {categories.map((c) => (
          <button key={c.id} type="button" className={`chip ${cat === c.id ? 'on' : ''}`}
            style={cat === c.id ? { background: sysColor(c.color) } : undefined}
            onClick={() => { setCat(c.id); setCatTouched(true); }}>
            <IonIcon aria-hidden icon={iconOf(c.icon)} style={{ color: cat === c.id ? '#fff' : sysColor(c.color) }} />{c.name}
          </button>
        ))}
      </div>
    </SheetShell>
  );
}

/* ---------------- Tarefa ---------------- */
export function TaskSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me, members } = useFamily();
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [kind, setKind] = useState<TaskKind>('diaria');
  const [people, setPeople] = useState<string[]>([]);
  const [repeat, setRepeat] = useState(false);
  const [rotate, setRotate] = useState(false);
  const [toast] = useIonToast();

  useEffect(() => {
    if (open) { setTitle(''); setNotes(''); setKind('diaria'); setPeople([me.id]); setRepeat(false); setRotate(false); }
  }, [open, me.id]);

  const toggle = (id: string) => {
    if (!rotate) { setPeople([id]); return; }
    setPeople((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };
  const ok = title.trim().length > 0 && people.length >= (rotate ? 2 : 1);

  const save = async () => {
    await api.addTask({ title: title.trim(), notes: notes.trim() || undefined, kind, people, repeat: repeat || rotate,
      createdBy: me.id });
    const who = members.find((m) => m.id === people[0])?.name;
    toast({ message: rotate ? 'Rodízio criado' : `Tarefa enviada para ${who}`, duration: 1600, position: 'top',
      icon: icons.checkmarkCircle });
    onClose();
  };

  return (
    <SheetShell title="Nova tarefa" open={open} onClose={onClose} canSave={ok} onSave={save}>
      <IonList inset className="list-inset" style={{ marginTop: 20 }}>
        <IonItem>
          <IonInput aria-label="Tarefa" placeholder="O que precisa ser feito?" value={title}
            onIonInput={(e) => setTitle(e.detail.value ?? '')} />
        </IonItem>
        <IonItem lines="none">
          <IonTextarea aria-label="Observação" placeholder="Observação (opcional)" autoGrow rows={1} value={notes}
            onIonInput={(e) => setNotes(e.detail.value ?? '')} />
        </IonItem>
      </IonList>

      <IonListHeader>Prazo</IonListHeader>
      <div style={{ padding: '0 16px' }}>
        <IonSegment value={kind} onIonChange={(e) => setKind(e.detail.value as TaskKind)}>
          <IonSegmentButton value="diaria"><IonLabel>Diária · 24 h</IonLabel></IonSegmentButton>
          <IonSegmentButton value="semanal"><IonLabel>Semanal · 7 dias</IonLabel></IonSegmentButton>
        </IonSegment>
      </div>

      <IonListHeader>{rotate ? 'Rodízio (toque na ordem)' : 'Para quem'}</IonListHeader>
      <PeopleChips members={members} selected={people} onToggle={toggle} />

      <IonListHeader>Repetição</IonListHeader>
      <IonList inset className="list-inset">
        <IonItem>
          <IonToggle checked={repeat || rotate} disabled={rotate} onIonChange={(e) => setRepeat(e.detail.checked)}>
            Repetir {kind === 'diaria' ? 'todo dia' : 'toda semana'}
          </IonToggle>
        </IonItem>
        <IonItem lines="none">
          <IonToggle checked={rotate} onIonChange={(e) => { setRotate(e.detail.checked); setPeople(people.slice(0, 1)); }}>
            Rodízio entre pessoas
          </IonToggle>
        </IonItem>
      </IonList>
      <p className="footnote">
        {rotate
          ? 'A cada repetição a tarefa passa para a próxima pessoa da ordem.'
          : 'Qualquer pessoa da família pode concluir, mas a tarefa fica no nome de quem você escolher.'}
      </p>
    </SheetShell>
  );
}

/* ---------------- Item de compra ---------------- */
export function ShoppingSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me } = useFamily();
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  useEffect(() => { if (open) { setName(''); setQty(''); } }, [open]);
  const save = async () => { await api.addShopping(name.trim(), qty.trim() || null, me.id); onClose(); };
  return (
    <SheetShell title="Adicionar à lista" open={open} onClose={onClose} canSave={!!name.trim()} onSave={save}>
      <IonList inset className="list-inset" style={{ marginTop: 20 }}>
        <IonItem>
          <IonInput aria-label="Item" placeholder="Ex.: leite" value={name} onIonInput={(e) => setName(e.detail.value ?? '')}
            onKeyDown={(e) => e.key === 'Enter' && name.trim() && save()} />
        </IonItem>
        <IonItem lines="none">
          <IonInput aria-label="Quantidade" placeholder="Quantidade (opcional)" value={qty}
            onIonInput={(e) => setQty(e.detail.value ?? '')} />
        </IonItem>
      </IonList>
    </SheetShell>
  );
}

export function GlobalSheets({ sheet, close }: { sheet: SheetKind; close: () => void }) {
  return useMemo(() => (
    <>
      <ExpenseSheet open={sheet === 'gasto'} onClose={close} />
      <TaskSheet open={sheet === 'tarefa'} onClose={close} />
      <ShoppingSheet open={sheet === 'compra'} onClose={close} />
    </>
  ), [sheet, close]);
}
