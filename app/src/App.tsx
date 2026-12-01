import { IonApp, IonIcon, IonLabel, IonRouterOutlet, IonSegment, IonSegmentButton, IonTabBar, IonTabButton, IonTabs, setupIonicReact } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { cart, cartOutline, home, homeOutline, listCircle, listCircleOutline, settings, settingsOutline, wallet, walletOutline } from 'ionicons/icons';
import { useCallback, useEffect, useState } from 'react';
import { Redirect, Route, useHistory, useLocation } from 'react-router-dom';
import { GlobalSheets } from './components/Sheets';
import { Wallpaper } from './components/Wallpaper';
import { Welcome, welcomeSeen } from './components/Welcome';
import { api } from './lib/api';
import { applyTheme } from './lib/colors';
import { FamilyProvider, type SheetKind } from './lib/store';
import type { Member } from './lib/types';
import Ajustes from './pages/Ajustes';
import Compras from './pages/Compras';
import Gastos from './pages/Gastos';
import { JoinPage, Loading, PickPage, PinPage } from './pages/Gate';
import Home from './pages/Home';
import Tarefas from './pages/Tarefas';

setupIonicReact({ mode: 'ios', rippleEffect: false, swipeBackEnabled: true });

const ME_KEY = 'familia.me';

const TABS = [
  { id: 'inicio', label: 'Início', on: home, off: homeOutline },
  { id: 'tarefas', label: 'Tarefas', on: listCircle, off: listCircleOutline },
  { id: 'gastos', label: 'Gastos', on: wallet, off: walletOutline },
  { id: 'compras', label: 'Compras', on: cart, off: cartOutline },
  { id: 'ajustes', label: 'Ajustes', on: settings, off: settingsOutline },
];

function Tabs() {
  const path = useLocation().pathname;
  const history = useHistory();
  const current = TABS.find((t) => path.startsWith(`/${t.id}`))?.id ?? 'inicio';
  return (
    <>
      <IonTabs>
        <IonRouterOutlet>
          <Route exact path="/inicio" component={Home} />
          <Route exact path="/tarefas" component={Tarefas} />
          <Route exact path="/gastos" component={Gastos} />
          <Route exact path="/compras" component={Compras} />
          <Route exact path="/ajustes" component={Ajustes} />
          <Route exact path="/"><Redirect to="/inicio" /></Route>
        </IonRouterOutlet>
        {/* barra nativa fica escondida (o IonTabs continua cuidando das pilhas); a visível é o dock abaixo */}
        <IonTabBar slot="bottom" className="native-tabbar">
          {TABS.map((t) => <IonTabButton key={t.id} tab={t.id} href={`/${t.id}`}><IonLabel>{t.label}</IonLabel></IonTabButton>)}
        </IonTabBar>
      </IonTabs>
      {/* dock: o mesmo segmentado de "Pendentes / Histórico / Placar", com ícone + rótulo */}
      <nav className="dock" aria-label="Abas">
        <IonSegment value={current} onIonChange={(e) => {
          const v = String(e.detail.value ?? '');
          if (!v || v === current) return;
          // aciona o botão nativo escondido: troca de aba do Ionic (sem deslize de tela, mantém a pilha da aba)
          const native = document.querySelector<HTMLElement>(`ion-tab-bar.native-tabbar ion-tab-button[tab="${v}"]`);
          if (native) native.click(); else history.push(`/${v}`);
        }}>
          {TABS.map((t) => (
            <IonSegmentButton key={t.id} value={t.id} layout="icon-top">
              <IonIcon icon={current === t.id ? t.on : t.off} aria-hidden />
              <IonLabel>{t.label}</IonLabel>
            </IonSegmentButton>
          ))}
        </IonSegment>
      </nav>
    </>
  );
}

export default function App() {
  const [joined, setJoined] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [meId, setMeId] = useState<string | null>(() => localStorage.getItem(ME_KEY));
  const [pinFor, setPinFor] = useState<Member | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const closeSheet = useCallback(() => setSheet(null), []);
  const [welcome, setWelcome] = useState(false);
  // 1ª vez desta pessoa neste aparelho, logo depois do PIN
  useEffect(() => { if (meId && !welcomeSeen(meId)) setWelcome(true); }, [meId]);

  useEffect(() => { applyTheme('system', 'blue'); api.start().then(setJoined).catch((e) => setError(String(e.message ?? e))); }, []);
  useEffect(() => {
    if (!joined) return;
    const load = () => api.members().then(setMembers);
    load();
    return api.subscribe('members', load);
  }, [joined]);

  const switchPerson = () => { localStorage.removeItem(ME_KEY); setMeId(null); applyTheme('system', 'blue'); };

  let body;
  if (error) body = <div style={{ padding: 32 }}>Não consegui conectar: {error}</div>;
  else if (joined === null) body = <Loading />;
  else if (!joined) body = <JoinPage onJoined={() => setJoined(true)} />;
  else if (!members.length) body = <Loading />;
  else if (pinFor) body = (
    <PinPage member={pinFor} onBack={() => setPinFor(null)}
      onOk={() => { localStorage.setItem(ME_KEY, pinFor.id); setMeId(pinFor.id); setPinFor(null); }} />
  );
  else if (!meId || !members.some((m) => m.id === meId)) body = <PickPage members={members} onPick={setPinFor} />;
  else body = (
    <FamilyProvider meId={meId} members={members} onSwitch={switchPerson} openSheet={setSheet} openWelcome={() => setWelcome(true)}>
      <IonReactRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}><Tabs /></IonReactRouter>
      <GlobalSheets sheet={sheet} close={closeSheet} />
      <Welcome me={members.find((m) => m.id === meId)!} open={welcome} onClose={() => setWelcome(false)} />
    </FamilyProvider>
  );

  const wallColor = members.find((m) => m.id === (pinFor?.id ?? meId))?.color ?? 'blue';
  return <IonApp><Wallpaper color={wallColor} />{body}</IonApp>;
}
