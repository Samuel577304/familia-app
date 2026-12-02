import {
  IonButton, IonButtons, IonCheckbox, IonModal, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonItemOption, IonItemOptions,
  IonItemSliding, IonLabel, IonList, IonListHeader, IonPage, IonTitle, IonToolbar, useIonToast,
} from '@ionic/react';
import { addCircle, cartOutline, expandOutline, receipt, shareOutline, sparkles } from 'ionicons/icons';
import { useEffect, useMemo, useState } from 'react';
import { restock, skip, skipped } from '../lib/insights';
import { ExpenseSheet } from '../components/Sheets';
import { api } from '../lib/api';
import { useFamily, useLive } from '../lib/store';
import { useUndo } from '../lib/undo';

export default function Compras() {
  const { me, byId } = useFamily();
  const undo = useUndo();
  const [items] = useLive(['shopping_items'], api.shopping);
  const [name, setName] = useState('');
  const [launch, setLaunch] = useState(false);
  const [history] = useLive(['shopping_items'], () => api.shoppingHistory(150));
  const [, setHidden] = useState(0);
  const [market, setMarket] = useState(false);
  const [toast] = useIonToast();

  const toBuy = (items ?? []).filter((s) => !s.bought_by);
  const bought = (items ?? []).filter((s) => s.bought_by);

  // lista que se adianta: o que costuma acabar e ainda não está na lista
  const tips = useMemo(() => restock(history ?? [], toBuy), [history, toBuy]).filter((t) => !skipped(`lista.${t.key}`));

  const add = async () => {
    const n = name.trim(); if (!n) return;
    setName(''); await api.addShopping(n, null, me.id);
  };

  // compartilhar a lista pelo menu do celular (WhatsApp etc.); sem menu, copia o texto
  const share = async () => {
    const text = 'Lista de compras:\n' + toBuy.map((s) => `• ${s.name}${s.qty ? ` (${s.qty})` : ''}`).join('\n');
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast({ message: 'Lista copiada', duration: 1600, position: 'top' }); }
    } catch (e) { if ((e as Error).name !== 'AbortError') toast({ message: 'Não consegui compartilhar a lista.', duration: 2200, position: 'top' }); }
  };

  // modo "no mercado": letras grandes e tela sempre acesa enquanto está aberto
  useEffect(() => {
    if (!market) return;
    type Lock = { release: () => Promise<void> };
    let lock: Lock | null = null; let off = false;
    const get = () => (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock
      ?.request('screen').then((l) => { if (off) l.release(); else lock = l; }).catch(() => {});
    get();
    const vis = () => { if (!document.hidden) get(); };  // a tela apagada solta o bloqueio; ao voltar, pede de novo
    document.addEventListener('visibilitychange', vis);
    return () => { off = true; document.removeEventListener('visibilitychange', vis); lock?.release().catch(() => {}); };
  }, [market]);

  const preset = useMemo(() => ({
    source: 'compras' as const,
    note: bought.length <= 3 ? bought.map((b) => b.name).join(', ') : `Compras (${bought.length} itens)`,
    onSaved: (expenseId: string) => api.linkShopping(bought.map((b) => b.id), expenseId),
  }), [bought]);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>Compras</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={() => setMarket(true)} disabled={toBuy.length === 0} aria-label="Modo no mercado"><IonIcon aria-hidden icon={expandOutline} /></IonButton>
            <IonButton onClick={share} disabled={toBuy.length === 0} aria-label="Compartilhar a lista"><IonIcon aria-hidden icon={shareOutline} /></IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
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
                    <IonCheckbox slot="start" checked={false} onIonChange={() => { api.setBought(s.id, me.id); undo(`${s.name} no carrinho`, () => api.setBought(s.id, null)); }} aria-label={`Comprei ${s.name}`} />
                    <IonLabel>
                      <h2>{s.name}</h2>
                      <p>{s.qty ? `${s.qty} · ` : ''}pedido por {byId(s.added_by)?.name ?? '—'}</p>
                    </IonLabel>
                  </IonItem>
                  <IonItemOptions side="end">
                    <IonItemOption color="danger" expandable onClick={() => { api.deleteShopping(s.id); undo(`${s.name} apagado`, () => api.addShopping(s.name, s.qty, s.added_by ?? me.id, s.id)); }}>Apagar</IonItemOption>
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
        <IonModal isOpen={market} onDidDismiss={() => setMarket(false)} className="sheet market">
          <IonHeader>
            <IonToolbar>
              <IonTitle>No mercado</IonTitle>
              <IonButtons slot="end"><IonButton strong onClick={() => setMarket(false)}>Pronto</IonButton></IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent>
            {toBuy.length === 0
              ? <div className="empty"><IonIcon aria-hidden icon={cartOutline} />Tudo no carrinho!</div>
              : <ul className="market-list">
                {toBuy.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => { api.setBought(s.id, me.id); undo(`${s.name} no carrinho`, () => api.setBought(s.id, null)); }}>
                      <span className="mk-dot" aria-hidden />
                      <span className="mk-name">{s.name}{s.qty && <small>{s.qty}</small>}</span>
                    </button>
                  </li>
                ))}
              </ul>}
            <p className="footnote">Toque no item quando pegar. A tela fica acesa.</p>
          </IonContent>
        </IonModal>
        <ExpenseSheet open={launch} onClose={() => setLaunch(false)} preset={preset} />
      </IonContent>
    </IonPage>
  );
}
