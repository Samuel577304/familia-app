import {
  IonButton, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonItemOption, IonItemOptions, IonItemSliding,
  IonLabel, IonList, IonListHeader, IonPage, IonTitle, IonToolbar,
} from '@ionic/react';
import { arrowUpCircle, cart, checkmarkCircle, checkmarkDoneCircle, listCircle, wallet } from 'ionicons/icons';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { InstallCard } from '../components/InstallCard';
import { api } from '../lib/api';
import { dueLabel, money, monthRange, timeAgo } from '../lib/format';
import { useFamily, useLive } from '../lib/store';

export default function Home() {
  const { me, byId, openSheet } = useFamily();
  const { from, to } = monthRange(new Date());
  const [tasks] = useLive(['tasks'], api.tasks);
  const [expenses] = useLive(['expenses'], () => api.expenses(from, to), [from, to]);
  const [posts] = useLive(['posts'], api.posts);
  const [shopping] = useLive(['shopping_items'], api.shopping);
  const [text, setText] = useState('');

  const mine = (tasks ?? []).filter((t) => t.status === 'pendente' && t.assignee_id === me.id)
    .sort((a, b) => a.due_at.localeCompare(b.due_at));
  const total = (expenses ?? []).reduce((s, e) => s + e.amount, 0);
  const myTotal = (expenses ?? []).filter((e) => e.member_id === me.id).reduce((s, e) => s + e.amount, 0);
  const toBuy = (shopping ?? []).filter((s) => !s.bought_by).length;
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';

  const send = async () => { if (!text.trim()) return; await api.addPost(me.id, text.trim()); setText(''); };

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar><IonTitle>Início</IonTitle></IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonHeader collapse="condense">
          <IonToolbar><IonTitle size="large">{hello}, {me.name}</IonTitle></IonToolbar>
        </IonHeader>

        <div className="big-actions ui">
          <button onClick={() => openSheet('gasto')}>
            <span className="bubble" style={{ background: 'var(--sys-green)' }}><IonIcon icon={wallet} /></span>Gasto
          </button>
          <button onClick={() => openSheet('tarefa')}>
            <span className="bubble" style={{ background: 'var(--sys-blue)' }}><IonIcon icon={listCircle} /></span>Tarefa
          </button>
          <button onClick={() => openSheet('compra')}>
            <span className="bubble" style={{ background: 'var(--sys-orange)' }}><IonIcon icon={cart} /></span>Compra
          </button>
        </div>

        <InstallCard />

        <IonListHeader className="big"><IonLabel>Este mês</IonLabel></IonListHeader>
        <div className="stats">
          <div className="stat"><div className="t">Família</div><div className="v">{money(total)}</div>
            <div className="s">{(expenses ?? []).length} gastos</div></div>
          <div className="stat"><div className="t">Você</div><div className="v" style={{ color: 'var(--tint)' }}>{money(myTotal)}</div>
            <div className="s">{toBuy} {toBuy === 1 ? 'item' : 'itens'} na lista</div></div>
        </div>

        <IonListHeader className="big"><IonLabel>Suas tarefas</IonLabel></IonListHeader>
        {mine.length === 0 ? (
          <IonList inset className="list-inset">
            <IonItem lines="none">
              <IonIcon icon={checkmarkDoneCircle} slot="start" style={{ color: 'var(--sys-green)', fontSize: 28 }} />
              <IonLabel>Nada pendente. Tudo em dia!</IonLabel>
            </IonItem>
          </IonList>
        ) : (
          <IonList inset className="list-inset">
            {mine.map((t, i) => {
              const urgent = new Date(t.due_at).getTime() - Date.now() < 3 * 3600_000;
              return (
                <IonItemSliding key={t.id}>
                  <IonItem lines={i === mine.length - 1 ? 'none' : 'inset'} routerLink="/tarefas" detail={false}>
                    <IonLabel>
                      <h2>{t.title}</h2>
                      <p>Pedida por {byId(t.created_by)?.name ?? '—'}</p>
                    </IonLabel>
                    <span slot="end" className={`pill ${urgent ? 'warn' : ''}`}>{dueLabel(t.due_at)}</span>
                  </IonItem>
                  <IonItemOptions side="end">
                    <IonItemOption color="success" expandable onClick={() => api.completeTask(t.id, me.id)}>
                      <IonIcon slot="top" icon={checkmarkCircle} />Feita
                    </IonItemOption>
                  </IonItemOptions>
                </IonItemSliding>
              );
            })}
          </IonList>
        )}

        <IonListHeader className="big"><IonLabel>Mural</IonLabel></IonListHeader>
        <div className="quick">
          <IonInput aria-label="Novo recado" placeholder="Escreva um recado…" value={text} maxlength={500}
            onIonInput={(e) => setText(e.detail.value ?? '')} onKeyDown={(e) => e.key === 'Enter' && send()} />
          <IonButton fill="clear" disabled={!text.trim()} onClick={send} aria-label="Enviar recado">
            <IonIcon icon={arrowUpCircle} style={{ fontSize: 30 }} />
          </IonButton>
        </div>
        <IonList inset className="list-inset" style={{ marginTop: 12 }}>
          {(posts ?? []).slice(0, 15).map((p, i, arr) => {
            const who = byId(p.member_id);
            return (
              <IonItemSliding key={p.id} disabled={p.member_id !== me.id}>
                <IonItem lines={i === arr.length - 1 ? 'none' : 'inset'}>
                  <span slot="start" style={{ marginRight: 12 }}><Avatar m={who} size={34} /></span>
                  <IonLabel className="ion-text-wrap">
                    <p style={{ fontSize: 13 }}><b style={{ color: 'var(--label)' }}>{who?.name}</b> · {timeAgo(p.created_at)}</p>
                    <h3 style={{ fontSize: 17, marginTop: 2 }}>{p.body}</h3>
                  </IonLabel>
                </IonItem>
                <IonItemOptions side="end">
                  <IonItemOption color="danger" expandable onClick={() => api.deletePost(p.id)}>Apagar</IonItemOption>
                </IonItemOptions>
              </IonItemSliding>
            );
          })}
          {posts?.length === 0 && <IonItem lines="none"><IonLabel color="medium">Nenhum recado ainda.</IonLabel></IonItem>}
        </IonList>
        <div className="pad-bottom" />
      </IonContent>
    </IonPage>
  );
}
