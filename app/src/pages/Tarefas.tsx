import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonItemOption, IonItemOptions, IonItemSliding,
  IonLabel, IonList, IonListHeader, IonModal, IonPage, IonSegment, IonSegmentButton, IonSpinner, IonTitle, IonToolbar,
  useIonActionSheet, useIonToast,
} from '@ionic/react';
import { add, camera, checkmarkCircle, repeat as repeatIcon, trophy } from 'ionicons/icons';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { api } from '../lib/api';
import { dueLabel, timeAgo } from '../lib/format';
import { compressPhoto } from '../lib/photo';
import { useUndo } from '../lib/undo';
import { useFamily, useLive } from '../lib/store';
import type { Task } from '../lib/types';

type View = 'pendentes' | 'historico' | 'placar';

export default function Tarefas() {
  const { me, members, byId, openSheet } = useFamily();
  // a notificação de tarefa feita com foto abre em ?ver=historico
  const search = useLocation().search;
  const [view, setView] = useState<View>(() => (new URLSearchParams(search).get('ver') === 'historico' ? 'historico' : 'pendentes'));
  useEffect(() => { if (new URLSearchParams(search).get('ver') === 'historico') setView('historico'); }, [search]);
  const [toast] = useIonToast();
  const undo = useUndo();
  const fileRef = useRef<HTMLInputElement>(null);
  const photoFor = useRef<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);

  // foto opcional: diminui no celular (até 300 KB), envia e conclui a tarefa
  const onPhoto = async (file: File | undefined) => {
    const id = photoFor.current; photoFor.current = null;
    if (!file || !id) return;
    try {
      toast({ message: 'Enviando a foto…', duration: 1500, position: 'top' });
      const path = await api.uploadTaskPhoto(id, await compressPhoto(file));
      await api.completeTask(id, me.id, path);
      toast({ message: 'Tarefa feita, com foto', duration: 1600, position: 'top', icon: checkmarkCircle });
    } catch (e) {
      toast({ message: `Não deu para enviar a foto: ${(e as Error).message}`, duration: 3000, position: 'top' });
    }
  };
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
        { text: t.assignee_id === me.id ? 'Feita, com foto' : 'Eu fiz, com foto',
          handler: () => { photoFor.current = t.id; fileRef.current?.click(); } },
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
            <IonButton onClick={() => openSheet('tarefa')} aria-label="Nova tarefa"><IonIcon aria-hidden icon={add} style={{ fontSize: 28 }} /></IonButton>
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
          ? <div className="empty"><IonIcon aria-hidden icon={checkmarkCircle} />Nenhuma tarefa pendente na família.</div>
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
                          <h2>{t.title} {t.series_id && <IonIcon aria-hidden icon={repeatIcon} style={{ fontSize: 14, color: 'var(--label2)', verticalAlign: -2 }} />}</h2>
                          <p>{t.kind === 'diaria' ? 'Diária' : 'Semanal'} · pedida por {byId(t.created_by)?.name ?? '—'}</p>
                        </IonLabel>
                        <span slot="end" className={`pill ${left < 3 * 3600_000 ? 'warn' : ''}`}>{dueLabel(t.due_at)}</span>
                      </IonItem>
                      <IonItemOptions side="end">
                        <IonItemOption color="success" expandable onClick={() => { api.completeTask(t.id, me.id); if (!t.series_id) undo('Tarefa concluída', () => api.reopenTask(t.id)); }}>
                          <IonIcon aria-hidden slot="top" icon={checkmarkCircle} />Feita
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
                  <IonItem key={t.id} lines={i === history.length - 1 ? 'none' : 'inset'} button={!!t.photo_path} detail={false}
                    onClick={t.photo_path ? () => setPhoto(t.photo_path!) : undefined}>
                    <span slot="start" style={{ marginRight: 12 }}><Avatar m={doer ?? owner} size={32} /></span>
                    <IonLabel>
                      <h2 className={t.status === 'feita' ? 'done-title' : ''}>{t.title}</h2>
                      <p>{t.status === 'feita'
                        ? helped ? `Feita por ${doer?.name} (era de ${owner?.name})` : `Feita por ${doer?.name}`
                        : `${owner?.name} não fez`} · {timeAgo(t.done_at ?? t.due_at)}
                        {t.photo_path && <> · <IonIcon icon={camera} style={{ verticalAlign: -2 }} aria-hidden /> ver foto</>}</p>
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
                        {m.name}{best && <IonIcon aria-hidden icon={trophy} style={{ color: 'var(--sys-yellow)' }} aria-label="Quem mais fez" />}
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
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden
          onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ''; }} />
        <PhotoModal path={photo} onClose={() => setPhoto(null)} />
      </IonContent>
    </IonPage>
  );
}

function PhotoModal({ path, onClose }: { path: string | null; onClose: () => void }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    setUrl(undefined);
    if (path) api.photoUrl(path).then(setUrl).catch(() => setUrl(null));
  }, [path]);
  return (
    <IonModal isOpen={!!path} onDidDismiss={onClose} className="sheet"
      presentingElement={(document.querySelector('ion-tabs') as HTMLElement) ?? undefined}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Foto da tarefa</IonTitle>
          <IonButtons slot="end"><IonButton strong onClick={onClose}>OK</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {url === undefined && <div className="empty"><IonSpinner /></div>}
        {url === null && <div className="empty">A foto não está mais disponível (fotos ficam 30 dias).</div>}
        {url && <img className="photo-view" src={url} alt="Foto da tarefa feita" />}
      </IonContent>
    </IonModal>
  );
}
