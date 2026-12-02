import {
  IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonPage, IonSegment, IonSegmentButton,
  IonTitle, IonToolbar, useIonAlert, useIonToast,
} from '@ionic/react';
import {
  calendar, cloudDownload, helpCircle, keypad, location as locationIcon, logoApple, logoGoogle, notifications, people, phonePortrait, refresh,
} from 'ionicons/icons';
import { useCallback, useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { api } from '../lib/api';
import { MEMBER_COLORS, SYSTEM_COLORS, sysColor } from '../lib/colors';
import { lastBackup, exportSpreadsheet } from '../lib/backup';
import { timeAgo } from '../lib/format';
import { LIFE360_APP_STORE, LIFE360_PLAY_STORE, openLife360 } from '../lib/life360';
import { isIOS } from '../lib/push';
import { disablePush, enablePush, pushState, type PushState } from '../lib/push';
import { useFamily } from '../lib/store';
import type { Device, ThemeMode } from '../lib/types';

const EMOJIS = ['😎', '🌸', '🦖', '🦄', '🐱', '🐶', '🦊', '🐼', '🐸', '🦁', '🐙', '🌻', '⚽', '🎮', '🎸', '📚', '🍕', '🚀', '👑', '💜'];

export default function Ajustes() {
  const { me, members, categories, switchPerson, openWelcome } = useFamily();
  const [alert] = useIonAlert();
  const [toast] = useIonToast();
  const set = (patch: Parameters<typeof api.updateMember>[1]) => api.updateMember(me.id, patch);
  const say = (message: string) => toast({ message, duration: 2200, position: 'top' });

  // ---------- notificações ----------
  const [push, setPush] = useState<PushState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const refreshPush = useCallback(() => { pushState().then(setPush).catch(() => setPush('sem-suporte')); }, []);
  useEffect(refreshPush, [refreshPush]);
  const togglePush = async () => {
    setPushBusy(true);
    try {
      if (push === 'ligado') { await disablePush(); say('Notificações desligadas neste aparelho'); }
      else { await enablePush(me.id); say('Notificações ligadas'); }
    } catch (e) { say((e as Error).message); }
    setPushBusy(false); refreshPush();
  };
  const pushText: Record<PushState, string> = {
    'ligado': 'Ligadas', 'desligado': 'Ativar', 'bloqueado': 'Bloqueadas',
    'sem-suporte': 'Indisponível', 'ios-instalar': 'Instale o app',
  };
  const pushHelp: Partial<Record<PushState, string>> = {
    'ios-instalar': 'No iPhone, as notificações só funcionam com o app instalado: no Safari, toque em Compartilhar → '
      + '"Adicionar à Tela de Início" e abra o app pelo ícone. Depois volte aqui e toque em Notificações.',
    'bloqueado': 'As notificações foram bloqueadas para este app. Libere nas configurações do navegador ou do celular.',
    'sem-suporte': 'Este navegador não recebe notificações. No Android use o Chrome; no iPhone, o app instalado pelo Safari.',
    'ligado': 'Você recebe aviso de tarefa nova, tarefa feita por outra pessoa, recados, itens na lista e quando faltam 2 h para uma tarefa vencer.',
  };

  // ---------- cópia de segurança ----------
  const [backupAt, setBackupAt] = useState(lastBackup);
  const [exporting, setExporting] = useState(false);
  const doExport = async () => {
    setExporting(true);
    try { const f = await exportSpreadsheet(members, categories); say(`Planilha pronta: ${f}`); setBackupAt(lastBackup()); }
    catch (e) { if ((e as Error).name !== 'AbortError') say(`Não consegui exportar: ${(e as Error).message}`); }
    setExporting(false);
  };
  const backupOld = !backupAt || Date.now() - new Date(backupAt).getTime() > 30 * 86400_000;

  // ---------- Life360 ----------
  const whereIs = () => openLife360(() => alert({
    header: 'Life360 não abriu',
    message: 'Instale o Life360 para ver onde cada um está. Este app não usa a sua localização.',
    buttons: [
      { text: 'Fechar', role: 'cancel' },
      ...(isIOS() ? [] : [{ text: 'Google Play', handler: () => { window.open(LIFE360_PLAY_STORE, '_blank'); } }]),
      ...(/Android/.test(navigator.userAgent) ? [] : [{ text: 'App Store', handler: () => { window.open(LIFE360_APP_STORE, '_blank'); } }]),
    ],
  }));

  // ---------- agenda no calendário do celular (link secreto por pessoa, guardado só neste aparelho) ----------
  const calKey = `familia.calendario.${me.id}`;
  const readCal = () => { try { return localStorage.getItem(calKey); } catch { return null; } };
  const [calLink, setCalLink] = useState<string | null>(readCal);
  const [calBusy, setCalBusy] = useState(false);
  useEffect(() => { setCalLink(readCal()); }, [calKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const makeCal = async (again: boolean) => {
    setCalBusy(true);
    try {
      const url = await api.newCalendarLink(me.id);
      if (!url) say('No modo teste não há link de calendário');
      else {
        try { localStorage.setItem(calKey, url); } catch { /* sem espaço */ }
        setCalLink(url);
        say(again ? 'Link novo criado. Adicione de novo no celular.' : 'Link criado');
      }
    } catch (e) { say((e as Error).message); }
    setCalBusy(false);
  };
  const renewCal = () => alert({
    header: 'Gerar novo link?',
    message: 'O link antigo para de funcionar: o calendário que usa ele deixa de atualizar. Depois, adicione de novo.',
    buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Gerar', role: 'destructive', handler: () => { makeCal(true); } }],
  });
  const webcal = calLink?.replace(/^https?:\/\//, 'webcal://') ?? '';
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;

  // ---------- aparelhos ----------
  const [devices, setDevices] = useState<Device[]>([]);
  const loadDevices = useCallback(() => { api.devices().then(setDevices).catch(() => {}); }, []);
  useEffect(loadDevices, [loadDevices]);
  const removeDevice = (d: Device) => alert({
    header: d.is_me ? 'Desconectar este aparelho?' : 'Remover aparelho?',
    message: d.is_me ? 'Para usar de novo, será preciso digitar o código da família.'
      : `${d.label ?? 'Aparelho'} vai precisar do código da família para entrar de novo.`,
    inputs: [{ name: 'pin', type: 'password', placeholder: `Seu PIN (${me.name})`, attributes: { inputmode: 'numeric', maxlength: 4 } }],
    buttons: [{ text: 'Cancelar', role: 'cancel' }, {
      text: 'Remover', role: 'destructive',
      handler: async (v: { pin: string }) => {
        try {
          if (!(await api.removeDevice(d.id, me.id, v.pin))) { say('PIN incorreto'); return; }
          if (d.is_me) { location.reload(); return; }
          say('Aparelho removido'); loadDevices();
        } catch (e) { say((e as Error).message); }
      },
    }],
  });

  const changePin = () => alert({
    header: 'Trocar PIN',
    inputs: [
      { name: 'old', type: 'password', placeholder: 'PIN atual', attributes: { inputmode: 'numeric', maxlength: 4 } },
      { name: 'new', type: 'password', placeholder: 'Novo PIN (4 números)', attributes: { inputmode: 'numeric', maxlength: 4 } },
    ],
    buttons: [{ text: 'Cancelar', role: 'cancel' }, {
      text: 'Salvar',
      handler: async (v: { old: string; new: string }) => {
        try {
          const ok = await api.setPin(me.id, v.old, v.new);
          toast({ message: ok ? 'PIN trocado' : 'PIN atual incorreto', duration: 1800, position: 'top' });
        } catch (e) { toast({ message: (e as Error).message, duration: 2200, position: 'top' }); }
      },
    }],
  });

  return (
    <IonPage>
      <IonHeader translucent><IonToolbar><IonTitle>Ajustes</IonTitle></IonToolbar></IonHeader>
      <IonContent fullscreen>
        <IonHeader collapse="condense"><IonToolbar><IonTitle size="large" role="heading" aria-level={1}>Ajustes</IonTitle></IonToolbar></IonHeader>

        <IonList inset className="list-inset">
          <IonItem lines="none">
            <span slot="start" style={{ margin: '10px 14px 10px 0' }}><Avatar m={me} size={60} /></span>
            <IonLabel><h1 style={{ fontSize: '1.375rem', fontWeight: 600 }}>{me.name}</h1><p>Este aparelho</p></IonLabel>
          </IonItem>
        </IonList>

        <IonListHeader><IonLabel>Avatar</IonLabel></IonListHeader>
        <div className="chips ui">
          {EMOJIS.map((e) => (
            <button key={e} className={`chip ${me.emoji === e ? 'on' : ''}`} style={{ fontSize: '1.375rem', padding: '6px 10px' }}
              onClick={() => set({ emoji: e })} aria-label={`Avatar ${e}`}>{e}</button>
          ))}
        </div>

        <IonListHeader><IonLabel>Sua cor</IonLabel></IonListHeader>
        <div className="chips ui" style={{ gap: 12 }}>
          {MEMBER_COLORS.map((c) => (
            <button key={c} onClick={() => set({ color: c })} aria-label={SYSTEM_COLORS[c][2]}
              style={{ width: 36, height: 36, borderRadius: 18, border: 0, background: sysColor(c),
                boxShadow: me.color === c ? `0 0 0 3px var(--bg-grouped), 0 0 0 5px ${sysColor(c)}` : 'none' }} />
          ))}
        </div>
        <p className="footnote">A cor muda os botões e destaques do app neste perfil.</p>

        <IonListHeader><IonLabel>Aparência</IonLabel></IonListHeader>
        <div style={{ padding: '0 16px' }}>
          <IonSegment value={me.theme} onIonChange={(e) => set({ theme: e.detail.value as ThemeMode })}>
            <IonSegmentButton value="light"><IonLabel>Claro</IonLabel></IonSegmentButton>
            <IonSegmentButton value="dark"><IonLabel>Escuro</IonLabel></IonSegmentButton>
            <IonSegmentButton value="system"><IonLabel>Automático</IonLabel></IonSegmentButton>
          </IonSegment>
        </div>

        <IonListHeader><IonLabel>Família</IonLabel></IonListHeader>
        <IonList inset className="list-inset">
          <IonItem button lines="none" onClick={whereIs}>
            <span slot="start" className="sq" style={{ background: 'var(--sys-green)' }}><IonIcon aria-hidden icon={locationIcon} /></span>
            <IonLabel>Onde está?</IonLabel>
            <IonLabel slot="end" color="medium">Life360</IonLabel>
          </IonItem>
        </IonList>
        <p className="footnote">Abre o app do Life360. Este app não pede nem guarda a sua localização.</p>

        <IonListHeader><IonLabel>Agenda no calendário</IonLabel></IonListHeader>
        <IonList inset className="list-inset">
          {calLink ? (<>
            <IonItem button detail={false} href={webcal}>
              <span slot="start" className="sq" style={{ background: 'var(--sys-gray)' }}><IonIcon aria-hidden icon={logoApple} /></span>
              <IonLabel>{isIOS() ? 'Adicionar ao iPhone' : 'Adicionar ao calendário do celular'}</IonLabel>
            </IonItem>
            <IonItem button detail={false} href={google} target="_blank" rel="noopener noreferrer">
              <span slot="start" className="sq" style={{ background: 'var(--sys-blue)' }}><IonIcon aria-hidden icon={logoGoogle} /></span>
              <IonLabel>Adicionar ao Google Agenda</IonLabel>
            </IonItem>
            <IonItem button lines="none" disabled={calBusy} onClick={renewCal}>
              <span slot="start" className="sq" style={{ background: 'var(--sys-orange)' }}><IonIcon aria-hidden icon={refresh} /></span>
              <IonLabel>Gerar novo link</IonLabel>
            </IonItem>
          </>) : (
            <IonItem button lines="none" disabled={calBusy} onClick={() => makeCal(false)}>
              <span slot="start" className="sq" style={{ background: 'var(--sys-red)' }}><IonIcon aria-hidden icon={calendar} /></span>
              <IonLabel>Criar meu link do calendário</IonLabel>
              <IonLabel slot="end" color="medium">{calBusy ? 'Criando…' : ''}</IonLabel>
            </IonItem>
          )}
        </IonList>
        <p className="footnote">
          Aniversários e compromissos da agenda aparecem no calendário do celular e se atualizam sozinhos.
          {' '}O Google pode levar algumas horas para mostrar as mudanças. No iPhone, dá para escolher de quanto em quanto
          tempo atualiza em Ajustes → Calendário → Contas. O link é secreto: não compartilhe.
          {calLink ? '' : ' Já criou o link em outro aparelho? Criar aqui troca o link, e o antigo para de atualizar.'}
        </p>

        <IonListHeader><IonLabel>Cópia de segurança</IonLabel></IonListHeader>
        <IonList inset className="list-inset">
          <IonItem button lines="none" disabled={exporting} onClick={doExport}>
            <span slot="start" className="sq" style={{ background: 'var(--sys-teal)' }}><IonIcon aria-hidden icon={cloudDownload} /></span>
            <IonLabel>Exportar planilha</IonLabel>
            <IonLabel slot="end" color="medium">{exporting ? 'Gerando…' : '.xlsx'}</IonLabel>
          </IonItem>
        </IonList>
        <p className="footnote" style={backupOld ? { color: 'var(--sys-orange)' } : undefined}>
          {backupAt ? `Última cópia neste aparelho: ${new Date(backupAt).toLocaleDateString('pt-BR')}. ` : 'Nenhuma cópia feita neste aparelho. '}
          Gastos, tarefas, compras, recados, contas e metas num arquivo só. Guarde no celular ou na nuvem; todo dia 1º chega um lembrete.
        </p>

        <IonListHeader><IonLabel>Conta</IonLabel></IonListHeader>
        <IonList inset className="list-inset">
          <IonItem button onClick={changePin}>
            <span slot="start" className="sq" style={{ background: 'var(--sys-gray)' }}><IonIcon aria-hidden icon={keypad} /></span>
            <IonLabel>Trocar PIN</IonLabel>
          </IonItem>
          <IonItem button disabled={pushBusy || !push || !['ligado', 'desligado'].includes(push)} onClick={togglePush}>
            <span slot="start" className="sq" style={{ background: 'var(--sys-red)' }}><IonIcon aria-hidden icon={notifications} /></span>
            <IonLabel>Notificações</IonLabel>
            <IonLabel slot="end" color="medium">{push ? (push === 'ligado' ? 'Ligadas · desligar' : pushText[push]) : '…'}</IonLabel>
          </IonItem>
          <IonItem button onClick={openWelcome}>
            <span slot="start" className="sq" style={{ background: 'var(--sys-indigo)' }}><IonIcon aria-hidden icon={helpCircle} /></span>
            <IonLabel>Como funciona</IonLabel>
          </IonItem>
          <IonItem button lines="none" onClick={switchPerson}>
            <span slot="start" className="sq" style={{ background: 'var(--sys-blue)' }}><IonIcon aria-hidden icon={people} /></span>
            <IonLabel>Trocar de pessoa</IonLabel>
          </IonItem>
        </IonList>
        {push && pushHelp[push] && <p className="footnote">{pushHelp[push]}</p>}

        <IonListHeader><IonLabel>Aparelhos conectados · {devices.length} de 4</IonLabel></IonListHeader>
        <IonList inset className="list-inset">
          {devices.map((d, i) => (
            <IonItem key={d.id} lines={i === devices.length - 1 ? 'none' : undefined}>
              <span slot="start" className="sq" style={{ background: 'var(--sys-green)' }}><IonIcon aria-hidden icon={phonePortrait} /></span>
              <IonLabel>
                <h3>{d.label ?? 'Aparelho'}{d.is_me ? ' · este aparelho' : ''}</h3>
                <p>Entrou em {new Date(d.joined_at).toLocaleDateString('pt-BR')} · usado {timeAgo(d.last_seen)}</p>
              </IonLabel>
              <button slot="end" className="plain" style={{ color: 'var(--sys-red)', background: 'none', border: 0, fontSize: '0.9375rem' }}
                onClick={() => removeDevice(d)}>Remover</button>
            </IonItem>
          ))}
        </IonList>
        <p className="footnote">A família pode ter até 4 aparelhos. Trocou de celular ou o app pediu o código de novo? Remova o aparelho antigo aqui.</p>

        {api.mode === 'teste' && <p className="footnote">Modo teste: os dados ficam só na memória e somem ao recarregar.</p>}
        <div className="pad-bottom" />
      </IonContent>
    </IonPage>
  );
}
