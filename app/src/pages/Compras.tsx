import {
  IonButton, IonCheckbox, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonItemOption, IonItemOptions,
  IonItemSliding, IonLabel, IonList, IonListHeader, IonPage, IonTitle, IonToolbar,
} from '@ionic/react';
import { addCircle, cartOutline, receipt, sparkles } from 'ionicons/icons';
import { useMemo, useState } from 'react';
import { restock, skip, skipped } from '../lib/insights';
import { ExpenseSheet } from '../components/Sheets';
import { api } from '../lib/api';
import { useFamily, useLive } from '../lib/store';

export default function Compras() {
  const { me, byId } = useFamily();
  const [items] = useLive(['shopping_items'], api.shopping);
  const [name, setName] = useState('');
  const [launch, setLaunch] = useState(false);
  const [history] = useLive(['shopping_items'], () => api.shoppingHistory(150));
  const [, setHidden] = useState(0);

  const toBuy = (items ?? []).filter((s) => !s.bought_by);
  const bought = (items ?? []).filter((s) => s.bought_by);

  // lista que se adianta: o que costuma acabar e ainda não está na lista
  const tips = useMemo(() => restock(history ?? [], toBuy), [history, toBuy]).filter((t) => !skipped(`lista.${t.key}`));

  const add = async () => {
    const n = name.trim(); if (!n) return;
    setName(''); await api.addShopping(n, null, me.id);
  };

  const preset = useMemo(() => ({
    source: 'compras' as const,
    note: bought.length <= 3 ? bought.map((b) => b.name).join(', ') : `Compras (${bought.length} itens)`,
    onSaved: (expenseId: string) => api.linkShopping(bought.map((b) => b.id), expenseId),
  }), [bought]);

  return (
    <IonPage>
      <IonHeader translucent><IonToolbar><IonTitle>Compras</IonTitle></IonToolbar></IonHeader>
      <IonContent fullscreen>
        <IonHeader collapse="condense"><IonToolbar><IonTitle size="large" role="heading" aria-level={1}>Compras</IonTitle></IonToolbar></IonHeader>

        <div className="quick">
          <IonInput aria-label="Adicionar item" placeholder="Adicionar item…" value={name}
            onIonInput={(e) => setName(e.detail.value ?? '')} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <IonButton fill="clear" disabled={!name.trim()} onClick={add} aria-label="Adicionar"><IonIcon aria-hidden icon={addCircle} style={{ fontSize: 30 }} /></IonButton>
        </div>

        {tips.length > 0 && (
          <IonList inset className="list-inset" style={{ marginTop: 16 }}>
            {tips.map((t, i) => (
              <IonItem key={t.key} lines={i === tips.length - 1 ? 'none' : 'inset'}>
                <span slot="start" className="sq" style={{ background: 'var(--sys-purple)' }}><IonIcon aria-hidden icon={sparkles} /></span>
                <IonLabel className="ion-text-wrap">
                  <h2>{t.name} costuma acabar a cada {t.every} dias.</h2>
                  <p>Adicionar à lista?</p>
                  <div className="card-actions">
                    <button type="button" className="pill-btn fill" onClick={() => api.addShopping(t.name, null, me.id)}>Adicionar</button>
                    <button type="button" className="pill-btn" onClick={() => { skip(`lista.${t.key}`, Math.max(2, Math.round(t.every / 2))); setHidden((x) => x + 1); }}>
                      Agora não
                    </button>
                  </div>
                </IonLabel>
              </IonItem>
            ))}
          </IonList>
        )}

        <IonListHeader><IonLabel>Para comprar · {toBuy.length}</IonLabel></IonListHeader>
        {toBuy.length === 0
          ? <div className="empty"><IonIcon aria-hidden icon={cartOutline} />A lista está vazia.</div>
          : (
            <IonList inset className="list-inset">
              {toBuy.map((s, i) => (
                <IonItemSliding key={s.id}>
                  <IonItem lines={i === toBuy.length - 1 ? 'none' : 'inset'}>
                    <IonCheckbox slot="start" checked={false} onIonChange={() => api.setBought(s.id, me.id)} aria-label={`Comprei ${s.name}`} />
                    <IonLabel>
                      <h2>{s.name}</h2>
                      <p>{s.qty ? `${s.qty} · ` : ''}pedido por {byId(s.added_by)?.name ?? '—'}</p>
                    </IonLabel>
                  </IonItem>
                  <IonItemOptions side="end">
                    <IonItemOption color="danger" expandable onClick={() => api.deleteShopping(s.id)}>Apagar</IonItemOption>
                  </IonItemOptions>
                </IonItemSliding>
              ))}
            </IonList>
          )}

        {bought.length > 0 && <>
          <IonListHeader><IonLabel>No carrinho · {bought.length}</IonLabel></IonListHeader>
          <IonList inset className="list-inset">
            {bought.map((s) => (
              <IonItem key={s.id}>
                <IonCheckbox slot="start" checked onIonChange={() => api.setBought(s.id, null)} aria-label={`Desmarcar ${s.name}`} />
                <IonLabel><h2 className="done-title">{s.name}</h2><p>{byId(s.bought_by)?.name} pegou</p></IonLabel>
              </IonItem>
            ))}
            <IonItem button detail={false} lines="none" onClick={() => setLaunch(true)}>
              <IonIcon aria-hidden icon={receipt} slot="start" style={{ color: 'var(--tint)' }} />
              <IonLabel color="primary">Terminei: lançar como gasto</IonLabel>
            </IonItem>
          </IonList>
          <p className="footnote">Põe o valor total da compra e os itens saem da lista.</p>
        </>}
        <div className="pad-bottom" />
        <ExpenseSheet open={launch} onClose={() => setLaunch(false)} preset={preset} />
      </IonContent>
    </IonPage>
  );
}
