import {
  IonBackButton, IonButton, IonButtons, IonContent, IonDatetime, IonDatetimeButton, IonHeader, IonIcon, IonInput, IonItem,
  IonItemOption, IonItemOptions, IonItemSliding, IonLabel, IonList, IonListHeader, IonModal, IonPage, IonSegment,
  IonSegmentButton, IonTitle, IonToggle, IonToolbar, useIonToast,
} from '@ionic/react';
import { add, calendar, checkmarkCircle, flash, gift } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { SheetShell } from '../components/Sheets';
import { age, parseEvent, timeLabel, upcoming, whenLabel } from '../lib/agenda';
import { api } from '../lib/api';
import { isoDate } from '../lib/format';
import { useFamily, useLive } from '../lib/store';
import type { EventKind, FamilyEvent } from '../lib/types';

/** linha de um evento (usada aqui e no Início) */
export function EventRow({ e, d, last, onClick }: { e: FamilyEvent; d: Date; last: boolean; onClick?: () => void }) {
  const { byId } = useFamily();
  const who = byId(e.member_id);
  const bday = e.kind === 'aniversario';
  const years = age(e, d);
  const bits = bday
    ? [d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }), years ? `faz ${years} anos` : '']
    : [e.at_time ? timeLabel(e.at_time) : 'dia todo', who ? who.name : 'família'];
  return (
    <IonItem button={!!onClick} detail={false} onClick={onClick} lines={last ? 'none' : 'inset'}>
      <span slot="start" className="sq" style={{ background: bday ? 'var(--sys-pink)' : 'var(--sys-indigo)' }}>
        <IonIcon aria-hidden icon={bday ? gift : calendar} />
      </span>
      <IonLabel>
        <h2>{bday ? `Aniversário de ${e.title}` : e.title}</h2>
        <p>{bits.filter(Boolean).join(' · ')}</p>
      </IonLabel>
      <span slot="end" className={`pill ${whenLabel(d) === 'Hoje' ? 'warn' : ''}`}>{whenLabel(d)}</span>
    </IonItem>
  );
}

export default function Agenda() {
  const [events] = useLive(['events'], api.events);
  const [sheet, setSheet] = useState<FamilyEvent | 'novo' | null>(null);
  const list = upcoming(events ?? []);
  const comp = list.filter((x) => x.e.kind === 'compromisso');
  const bdays = list.filter((x) => x.e.kind === 'aniversario');

  const section = (title: string, rows: typeof list, empty: string) => <>
    <IonListHeader><IonLabel>{title}</IonLabel></IonListHeader>
    <IonList inset className="list-inset">
      {rows.map(({ e, d }, i) => (
        <IonItemSliding key={e.id}>
          <EventRow e={e} d={d} last={i === rows.length - 1} onClick={() => setSheet(e)} />
          <IonItemOptions side="end">
            <IonItemOption color="danger" expandable onClick={() => api.deleteEvent(e.id)}>Apagar</IonItemOption>
          </IonItemOptions>
        </IonItemSliding>
      ))}
      {events && rows.length === 0 && <IonItem lines="none"><IonLabel color="medium">{empty}</IonLabel></IonItem>}
    </IonList>
  </>;

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/inicio" text="Início" /></IonButtons>
          <IonTitle>Agenda</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={() => setSheet('novo')} aria-label="Novo na agenda"><IonIcon aria-hidden icon={add} style={{ fontSize: 28 }} /></IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonHeader collapse="condense"><IonToolbar><IonTitle size="large" role="heading" aria-level={1}>Agenda</IonTitle></IonToolbar></IonHeader>
        {section('Compromissos', comp, 'Nada marcado.')}
        {section('Aniversários', bdays, 'Nenhum aniversário ainda.')}
        <p className="footnote">Todo mundo recebe um aviso no dia, às 8h. Compromisso com hora avisa também 1 hora antes. Arraste para a esquerda para apagar.</p>
        <div className="pad-bottom" />
        <EventSheet open={!!sheet} event={sheet === 'novo' ? null : sheet} onClose={() => setSheet(null)} />
      </IonContent>
    </IonPage>
  );
}

export function EventSheet({ open, event, onClose }: { open: boolean; event: FamilyEvent | null; onClose: () => void }) {
  const { me, members } = useFamily();
  const [kind, setKind] = useState<EventKind>('compromisso');
  const [quick, setQuick] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(isoDate(new Date()));
  const [hasTime, setHasTime] = useState(true);
  const [time, setTime] = useState('09:00');
  const [who, setWho] = useState<string | null>(null);
  const [toast] = useIonToast();

  useEffect(() => {
    if (!open) return;
    setQuick('');
    setKind(event?.kind ?? 'compromisso');
    setTitle(event?.title ?? '');
    setDate(event?.on_date ?? isoDate(new Date()));
    setHasTime(event ? !!event.at_time : true);
    setTime(event?.at_time ?? '09:00');
    setWho(event ? event.member_id : null);
  }, [open, event]);

  const onQuick = (v: string) => {
    setQuick(v);
    const p = parseEvent(v);
    setTitle(p.title);
    if (p.date) setDate(p.date);
    if (p.time) { setTime(p.time); setHasTime(true); }
  };

  const bday = kind === 'aniversario';
  const ok = !!title.trim() && !!date;
  const save = async () => {
    const row = { title: title.trim(), kind, on_date: date, at_time: !bday && hasTime ? time : null, member_id: who, created_by: me.id };
    if (event) await api.updateEvent(event.id, row); else await api.addEvent(row);
    toast({ message: 'Salvo na agenda', duration: 1600, position: 'top', icon: checkmarkCircle });
    onClose();
  };

  return (
    <SheetShell title={event ? 'Editar' : 'Novo na agenda'} open={open} onClose={onClose} canSave={ok} onSave={save}>
      <div style={{ padding: '16px 16px 0' }}>
        <IonSegment value={kind} onIonChange={(e) => setKind(e.detail.value as EventKind)}>
          <IonSegmentButton value="compromisso"><IonLabel>Compromisso</IonLabel></IonSegmentButton>
          <IonSegmentButton value="aniversario"><IonLabel>Aniversário</IonLabel></IonSegmentButton>
        </IonSegment>
      </div>
      {!bday && !event && <>
        <IonListHeader>Jeito rápido</IonListHeader>
        <IonList inset className="list-inset">
          <IonItem lines="none">
            <IonIcon aria-hidden icon={flash} slot="start" style={{ color: 'var(--sys-orange)', marginRight: 12 }} />
            <IonInput aria-label="Digite o compromisso" placeholder='Ex.: "dentista quinta 15h"' value={quick}
              onIonInput={(e) => onQuick(e.detail.value ?? '')} />
          </IonItem>
        </IonList>
      </>}
      <IonListHeader>Detalhes</IonListHeader>
      <IonList inset className="list-inset">
        <IonItem>
          <IonInput aria-label={bday ? 'Nome' : 'O que é'} placeholder={bday ? 'Nome de quem faz aniversário' : 'O que é'}
            value={title} maxlength={120} onIonInput={(e) => setTitle(e.detail.value ?? '')} />
        </IonItem>
        <IonItem lines={bday ? 'none' : 'inset'}>
          <IonLabel>{bday ? 'Nascimento' : 'Dia'}</IonLabel>
          <IonDatetimeButton datetime="event-date" slot="end" />
        </IonItem>
        {!bday && <>
          <IonItem lines={hasTime ? 'inset' : 'none'}>
            <IonToggle checked={hasTime} onIonChange={(e) => setHasTime(e.detail.checked)}>Com hora</IonToggle>
          </IonItem>
          {hasTime && <IonItem lines="none">
            <IonLabel>Hora</IonLabel>
            <IonDatetimeButton datetime="event-time" slot="end" />
          </IonItem>}
        </>}
      </IonList>
      <IonModal keepContentsMounted>
        <IonDatetime id="event-date" presentation="date" locale="pt-BR" value={date}
          onIonChange={(e) => setDate(String(e.detail.value).slice(0, 10))} />
      </IonModal>
      <IonModal keepContentsMounted>
        <IonDatetime id="event-time" presentation="time" locale="pt-BR" hourCycle="h23" minuteValues="0,5,10,15,20,25,30,35,40,45,50,55"
          value={`${date}T${time}`} onIonChange={(e) => setTime(String(e.detail.value).slice(11, 16))} />
      </IonModal>
      <IonListHeader>{bday ? 'É alguém da família?' : 'Com quem'}</IonListHeader>
      <div className="chips ui">
        <button type="button" className={`chip ${who === null ? 'on' : ''}`} onClick={() => setWho(null)}>
          {bday ? 'Não' : 'Família toda'}
        </button>
        {members.map((m) => (
          <button key={m.id} type="button" className={`chip ${who === m.id ? 'on' : ''}`}
            onClick={() => { setWho(m.id); if (bday && !title.trim()) setTitle(m.name); }}>
            <span>{m.emoji}</span>{m.name}
          </button>
        ))}
      </div>
      <p className="footnote">
        {bday ? 'Repete todo ano. Se puser o ano certo do nascimento, o app mostra a idade.'
          : who ? 'Avisa a pessoa (e quem marcou) no dia, às 8h, e 1 hora antes.' : 'Avisa a família no dia, às 8h, e 1 hora antes.'}
      </p>
    </SheetShell>
  );
}
