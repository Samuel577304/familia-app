import { IonButton, IonContent, IonInput, IonItem, IonList, IonPage, IonSpinner } from '@ionic/react';
import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { api } from '../lib/api';
import type { Member } from '../lib/types';

/** Código da família (1ª vez no aparelho) */
export function JoinPage({ onJoined }: { onJoined: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (value = code) => {
    setBusy(true); setErr('');
    try {
      if (await api.joinFamily(value)) onJoined();
      else setErr('Código incorreto.');
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <IonPage>
      <IonContent>
        <div className="entry-page">
          <div className="entry-top">
            <img className="entry-logo" src={import.meta.env.BASE_URL + 'logo-384.webp'} alt="" />
            <h1 className="hero-title">Família</h1>
            <p className="hero-sub">Digite o código da família para conectar este aparelho. Só precisa fazer isso uma vez.</p>
          </div>
          <div className="entry-bottom">
          <IonList inset className="list-inset" style={{ margin: '0 16px' }}>
            <IonItem lines="none">
              <IonInput aria-label="Código da família" placeholder="Código da família" value={code}
                autocapitalize="off" autocorrect="off" onIonInput={(e) => setCode(e.detail.value ?? '')}
                onKeyDown={(e) => e.key === 'Enter' && go((e.target as HTMLInputElement).value)} />
            </IonItem>
          </IonList>
          {err && <p className="footnote" style={{ color: 'var(--sys-red)' }}>{err}</p>}
          {api.mode === 'teste' && <p className="footnote">Modo teste: o código é “teste”.</p>}
          <div style={{ padding: '16px 16px 0' }}>
            <IonButton expand="block" shape="round" disabled={!code.trim() || busy} onClick={() => go()}
              style={{ height: 50, fontWeight: 600 }}>
              {busy ? <IonSpinner name="crescent" /> : 'Continuar'}
            </IonButton>
          </div>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
}

/** Quem é você? */
export function PickPage({ members, onPick }: { members: Member[]; onPick: (m: Member) => void }) {
  return (
    <IonPage>
      <IonContent>
        <div className="entry-page">
          <div className="entry-top">
            <img className="entry-logo small" src={import.meta.env.BASE_URL + 'logo-384.webp'} alt="" />
            <h1 className="hero-title">Quem está usando?</h1>
          </div>
          <div className="entry-bottom people ui">
            {members.map((m) => (
              <button key={m.id} onClick={() => onPick(m)}>
                <Avatar m={m} size={88} />{m.name}
              </button>
            ))}
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
}

/** PIN de 4 números (cria na primeira vez) */
export function PinPage({ member, onOk, onBack }: { member: Member; onOk: () => void; onBack: () => void }) {
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [pin, setPin] = useState('');
  const [first, setFirst] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => { api.hasPin(member.id).then(setHasPin); }, [member.id]);

  const fail = (t: string) => { setShake(true); setMsg(t); setTimeout(() => { setShake(false); setPin(''); }, 400); };

  const press = async (d: string) => {
    if (pin.length >= 4) return;
    const p = pin + d;
    setPin(p);
    if (p.length < 4) return;
    if (hasPin) {
      try {
        if (await api.verifyPin(member.id, p)) onOk(); else fail('PIN incorreto');
      } catch (e) { fail((e as Error).message); } // ex.: muitas tentativas, espere 15 min
    } else if (first === null) {
      setTimeout(() => { setFirst(p); setPin(''); setMsg(''); }, 150);
    } else if (first === p) {
      await api.setPin(member.id, null, p); onOk();
    } else { setFirst(null); fail('Os PINs não batem. Tente de novo.'); }
  };

  const title = hasPin ? `Olá, ${member.name}` : first === null ? 'Crie seu PIN' : 'Confirme o PIN';
  const keys: [string, string][] = [['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
    ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ']];

  return (
    <IonPage>
      <IonContent>
        <div className="entry-page ui">
          <div className="entry-top">
          <div style={{ display: 'grid', placeItems: 'center' }}><Avatar m={member} size={72} /></div>
          <h1 className="hero-title" style={{ fontSize: '1.375rem', marginTop: 12 }}>{hasPin === null ? '' : title}</h1>
          <p className="hero-sub" style={{ minHeight: 20 }}>{msg || (hasPin ? 'Digite seu PIN' : '4 números que só você sabe')}</p>
          <div className={`pin-dots ${shake ? 'shake' : ''}`} aria-label={`${pin.length} de 4 dígitos`}>
            {[0, 1, 2, 3].map((i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}
          </div>
          </div>
          <div className="entry-bottom pinpad">
            {keys.map(([k, s]) => <button key={k} onClick={() => press(k)}>{k}<small>{s}</small></button>)}
            <button className="plain" onClick={onBack}>Voltar</button>
            <button onClick={() => press('0')}>0</button>
            <button className="plain" onClick={() => setPin(pin.slice(0, -1))} aria-label="Apagar">Apagar</button>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
}

export function Loading() {
  // mesma logo da tela de abertura, para a passagem não piscar
  return <IonPage><IonContent><div className="center-page" style={{ alignItems: 'center' }}>
    <img className="splash-logo" src={import.meta.env.BASE_URL + 'logo-384.webp'} alt="Carregando" />
  </div></IonContent></IonPage>;
}
