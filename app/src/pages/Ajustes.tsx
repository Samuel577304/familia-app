import {
  IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonPage, IonSegment, IonSegmentButton,
  IonTitle, IonToolbar, useIonAlert, useIonToast,
} from '@ionic/react';
import { keypad, notifications, people } from 'ionicons/icons';
import { Avatar } from '../components/Avatar';
import { api } from '../lib/api';
import { MEMBER_COLORS, SYSTEM_COLORS, sysColor } from '../lib/colors';
import { useFamily } from '../lib/store';
import type { ThemeMode } from '../lib/types';

const EMOJIS = ['😎', '🌸', '🦖', '🦄', '🐱', '🐶', '🦊', '🐼', '🐸', '🦁', '🐙', '🌻', '⚽', '🎮', '🎸', '📚', '🍕', '🚀', '👑', '💜'];

export default function Ajustes() {
  const { me, switchPerson } = useFamily();
  const [alert] = useIonAlert();
  const [toast] = useIonToast();
  const set = (patch: Parameters<typeof api.updateMember>[1]) => api.updateMember(me.id, patch);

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
        <IonHeader collapse="condense"><IonToolbar><IonTitle size="large">Ajustes</IonTitle></IonToolbar></IonHeader>

        <IonList inset className="list-inset">
          <IonItem lines="none">
            <span slot="start" style={{ margin: '10px 14px 10px 0' }}><Avatar m={me} size={60} /></span>
            <IonLabel><h1 style={{ fontSize: 22, fontWeight: 600 }}>{me.name}</h1><p>Este aparelho</p></IonLabel>
          </IonItem>
        </IonList>

        <IonListHeader><IonLabel>Avatar</IonLabel></IonListHeader>
        <div className="chips ui">
          {EMOJIS.map((e) => (
            <button key={e} className={`chip ${me.emoji === e ? 'on' : ''}`} style={{ fontSize: 22, padding: '6px 10px' }}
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

        <IonListHeader><IonLabel>Conta</IonLabel></IonListHeader>
        <IonList inset className="list-inset">
          <IonItem button onClick={changePin}>
            <span slot="start" className="sq" style={{ background: 'var(--sys-gray)' }}><IonIcon icon={keypad} /></span>
            <IonLabel>Trocar PIN</IonLabel>
          </IonItem>
          <IonItem button disabled>
            <span slot="start" className="sq" style={{ background: 'var(--sys-red)' }}><IonIcon icon={notifications} /></span>
            <IonLabel>Notificações</IonLabel>
            <IonLabel slot="end" color="medium">Em breve</IonLabel>
          </IonItem>
          <IonItem button lines="none" onClick={switchPerson}>
            <span slot="start" className="sq" style={{ background: 'var(--sys-blue)' }}><IonIcon icon={people} /></span>
            <IonLabel>Trocar de pessoa</IonLabel>
          </IonItem>
        </IonList>
        {api.mode === 'teste' && <p className="footnote">Modo teste: os dados ficam só na memória e somem ao recarregar.</p>}
        <div className="pad-bottom" />
      </IonContent>
    </IonPage>
  );
}
