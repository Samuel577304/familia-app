import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonItemOption, IonItemOptions, IonItemSliding,
  IonLabel, IonList, IonListHeader, IonPage, IonSegment, IonSegmentButton, IonTitle, IonToolbar, useIonActionSheet,
} from '@ionic/react';
import { add, checkmarkCircle, repeat as repeatIcon, trophy } from 'ionicons/icons';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { api } from '../lib/api';
import { dueLabel, timeAgo } from '../lib/format';
import { useFamily, useLive } from '../lib/store';
import type { Task } from '../lib/types';

type View = 'pendentes' | 'historico' | 'placar';

export default function Tarefas() {
  const { me, members, byId, openSheet } = useFamily();
  const [view, setView] = useState<View>('pendentes');
  const [tasks] = useLive(['tasks'], api.tasks);
  const [scores] = useLive(['tasks'], api.scores);
  const [sheet] = useIonActionSheet();

  const pending = (tasks ?? []).filter((t) => t.status === 'pendente').sort((a, b) => a.due_at.localeCompare(b.due_at));
  const history = (tasks ?? []).filter((t) => t.status !== 'pendente')
    .sort((a, b) => (b.done_at ?? b.due_at).localeCompare(a.done_at ?? a.due_at)).slice(0, 60);

  const actions = (t: Task) => {
    const owner = byId(t.assignee_id);
    sheet({
      header: t.title,
      subHeader: t.assignee_id === me.id ? 'Esta tarefa é sua' : `Tarefa de ${owner?.name}`,
      buttons: [
        { text: t.assignee_id === me.id ? 'Marcar como feita' : `Eu fiz por ${owner?.name}`,
          handler: () => { api.completeTask(t.id, me.id); } },
        ...(t.series_id ? [{ text: 'Parar de repetir e excluir', role: 'destructive',
          handler: () => { api.deleteTask(t.id, true); } }] : []),
        { text: 'Excluir tarefa', role: 'destructive', handler: () => { api.deleteTask(t.id, false); } },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
  };

  // pendentes agrupadas por dono, minhas primeiro
  const groups = [me, ...members.filter((m) => m.id !== me.id)]
    .map((m) => ({ m, list: pending.filter((t) => t.assignee_id === m.id) }))
    .filter((g) => g.list.length);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>Tarefas</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={() => openSheet('tarefa')} aria-label="Nova tarefa"><IonIcon icon={add} style={{ fontSize: 28 }} /></IonButton>
          </IonButtons>
        </IonToolbar>
        <IonToolbar>
          <IonSegment value={view} onIonChange={(e) => setView(e.detail.value as View)}>
            <IonSegmentButton value="pendentes"><IonLabel>Pendentes</IonLabel></IonSegmentButton>
            <IonSegmentButton value="historico"><IonLabel>Histórico</IonLabel></IonSegmentButton>
            <IonSegmentButton value="placar"><IonLabel>Placar</IonLabel></IonSegmentButton>
          </IonSegment>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        {view === 'pendentes' && (groups.length === 0
          ? <div className="empty"><IonIcon icon={checkmarkCircle} />Nenhuma tarefa pendente na família.</div>
          : groups.map(({ m, list }) => (
            <div key={m.id}>
              <IonListHeader>
                <IonLabel style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {m.id === me.id ? 'Suas' : `De ${m.name}`} · {list.length}
                </IonLabel>
              </IonListHeader>
              <IonList inset className="list-inset">
                {list.map((t, i) => {
                  const left = new Date(t.due_at).getTime() - Date.now();
                  return (
                    <IonItemSliding key={t.id}>
                      <IonItem button detail={false} onClick={() => actions(t)} lines={i === list.length - 1 ? 'none' : 'inset'}>
                        <span slot="start" style={{ marginRight: 12 }}><Avatar m={m} size={32} /></span>
                        <IonLabel>
                          <h2>{t.title} {t.series_id && <IonIcon icon={repeatIcon} style={{ fontSize: 14, color: 'var(--label2)', verticalAlign: -2 }} />}</h2>
                          <p>{t.kind === 'diaria' ? 'Diária' : 'Semanal'} · pedida por {byId(t.created_by)?.name ?? '—'}</p>
                        </IonLabel>
                        <span slot="end" className={`pill ${left < 3 * 3600_000 ? 'warn' : ''}`}>{dueLabel(t.due_at)}</span>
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
            </div>
          )))}

        {view === 'historico' && (
          <>
            <IonListHeader><IonLabel>Últimos 7 dias</IonLabel></IonListHeader>
            <IonList inset className="list-inset">
              {history.map((t, i) => {
                const owner = byId(t.assignee_id);
                const doer = byId(t.done_by);
                const helped = t.status === 'feita' && t.done_by !== t.assignee_id;
                return (
                  <IonItem key={t.id} lines={i === history.length - 1 ? 'none' : 'inset'}>
                    <span slot="start" style={{ marginRight: 12 }}><Avatar m={doer ?? owner} size={32} /></span>
                    <IonLabel>
                      <h2 className={t.status === 'feita' ? 'done-title' : ''}>{t.title}</h2>
                      <p>{t.status === 'feita'
                        ? helped ? `Feita por ${doer?.name} (era de ${owner?.name})` : `Feita por ${doer?.name}`
                        : `${owner?.name} não fez`} · {timeAgo(t.done_at ?? t.due_at)}</p>
                    </IonLabel>
                    <span slot="end" className={`pill ${t.status === 'feita' ? 'ok' : 'bad'}`}>
                      {t.status === 'feita' ? 'Feita' : 'Venceu'}
                    </span>
                  </IonItem>
                );
              })}
              {history.length === 0 && <IonItem lines="none"><IonLabel color="medium">Nada por aqui ainda.</IonLabel></IonItem>}
            </IonList>
          </>
        )}

        {view === 'placar' && (
          <>
            <IonListHeader><IonLabel>Esta semana</IonLabel></IonListHeader>
            <IonList inset className="list-inset">
              {members.map((m, i) => {
                const s = scores?.find((x) => x.member_id === m.id) ?? { feitas: 0, nao_feitas: 0, ajudou: 0 };
                const best = scores && Math.max(...scores.map((x) => x.feitas)) === s.feitas && s.feitas > 0;
                return (
                  <IonItem key={m.id} lines={i === members.length - 1 ? 'none' : 'inset'}>
                    <span slot="start" style={{ marginRight: 12 }}><Avatar m={m} size={40} /></span>
                    <IonLabel>
                      <h2 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {m.name}{best && <IonIcon icon={trophy} style={{ color: 'var(--sys-yellow)' }} aria-label="Quem mais fez" />}
                      </h2>
                      <div className="score" style={{ marginTop: 6 }}>
                        <div><b style={{ color: 'var(--sys-green)' }}>{s.feitas}</b><span>fez</span></div>
                        <div><b style={{ color: 'var(--sys-red)' }}>{s.nao_feitas}</b><span>não fez</span></div>
                        <div><b style={{ color: 'var(--sys-blue)' }}>{s.ajudou}</b><span>ajudou</span></div>
                      </div>
                    </IonLabel>
                  </IonItem>
                );
              })}
            </IonList>
            <p className="footnote">“Ajudou” conta tarefas de outra pessoa que você concluiu. Quem foi ajudado não perde ponto.</p>
          </>
        )}
        <div className="pad-bottom" />
      </IonContent>
    </IonPage>
  );
}
