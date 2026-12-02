import { IonButton, IonIcon, IonItem, IonLabel, IonList } from '@ionic/react';
import { downloadOutline, shareOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { canPrompt, isIOS, onInstallChange, promptInstall, shouldShowInstall, snoozeInstall } from '../lib/install';

/** cartão discreto no Início quando o app está aberto pelo navegador */
export function InstallCard() {
  const [show, setShow] = useState(shouldShowInstall);
  const [, tick] = useState(0);
  useEffect(() => onInstallChange(() => { tick((n) => n + 1); setShow(shouldShowInstall()); }), []);
  if (!show) return null;
  const ios = isIOS();
  const prompt = canPrompt();
  return (
    <IonList inset className="list-inset install-card" style={{ marginTop: 16 }}>
      <IonItem lines="none">
        <span slot="start" className="sq" style={{ background: 'var(--sys-blue)' }}>
          <IonIcon aria-hidden icon={ios ? shareOutline : downloadOutline} />
        </span>
        <IonLabel className="ion-text-wrap">
          <h3 style={{ fontWeight: 600 }}>Instale o app</h3>
          <p>Para tirar a barra do navegador e receber notificações.</p>
          {ios && <p>No Safari, toque em <b>Compartilhar</b> e depois em <b>“Adicionar à Tela de Início”</b>.</p>}
          {!ios && !prompt && <p>No Chrome, toque em <b>⋮</b> e depois em <b>“Adicionar à tela inicial”</b>.</p>}
        </IonLabel>
      </IonItem>
      <IonItem lines="none">
        <div style={{ display: 'flex', gap: 8, marginLeft: 'auto', padding: '0 0 8px' }}>
          <IonButton fill="clear" size="small" onClick={() => { snoozeInstall(); setShow(false); }}>Agora não</IonButton>
          {!ios && prompt && (
            <IonButton shape="round" size="small" onClick={async () => { if (await promptInstall()) setShow(false); }}>Instalar</IonButton>
          )}
        </div>
      </IonItem>
    </IonList>
  );
}
