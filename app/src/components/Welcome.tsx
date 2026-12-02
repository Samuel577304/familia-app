import { IonButton, IonContent, IonIcon, IonModal } from '@ionic/react';
import { cart, checkmarkDone, notifications, wallet } from 'ionicons/icons';
import { isIOS } from '../lib/push';
import type { Member } from '../lib/types';

const KEY = (id: string) => `familia.welcome.${id}`;
export const welcomeSeen = (id: string) => { try { return !!localStorage.getItem(KEY(id)); } catch { return true; } };
const markSeen = (id: string) => { try { localStorage.setItem(KEY(id), '1'); } catch { /* sem storage */ } };

const ROWS = [
  { icon: checkmarkDone, color: 'var(--sys-blue)', title: 'Tarefas',
    text: 'Mande para alguém: a diária vence em 24 h e a semanal em 7 dias. Qualquer um pode concluir, e o placar da semana mostra quem fez.' },
  { icon: wallet, color: 'var(--sys-green)', title: 'Gastos',
    text: 'Lance rápido, como “padaria 12,50”. Todos veem os gastos da família.' },
  { icon: cart, color: 'var(--sys-orange)', title: 'Compras e mural',
    text: 'Uma lista de compras compartilhada e recados para todo mundo.' },
  { icon: notifications, color: 'var(--sys-red)', title: 'Notificações',
    text: isIOS() ? 'Ative em Ajustes. No iPhone, só funcionam com o app na Tela de Início.' : 'Ative em Ajustes, para saber na hora quando alguém mandar algo.' },
];

/** tela "Boas-vindas" no estilo da Apple: 1ª vez de cada pessoa em cada aparelho, e em Ajustes > Como funciona */
export function Welcome({ me, open, onClose }: { me: Member; open: boolean; onClose: () => void }) {
  const close = () => { markSeen(me.id); onClose(); };
  return (
    <IonModal isOpen={open} onDidDismiss={close} className="sheet welcome" canDismiss>
      <IonContent>
        <div className="welcome-body">
          <h1 className="welcome-title">{me.welcome ?? 'Bem-vindo'},<br />{me.name}</h1>
          <div className="welcome-rows">
            {ROWS.map((r) => (
              <div key={r.title} className="welcome-row">
                <span className="sq welcome-sq" style={{ background: r.color }}><IonIcon aria-hidden icon={r.icon} /></span>
                <div><h3>{r.title}</h3><p>{r.text}</p></div>
              </div>
            ))}
          </div>
          <IonButton expand="block" shape="round" className="welcome-go" onClick={close}>Continuar</IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}
