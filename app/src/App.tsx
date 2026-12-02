import { IonApp, IonIcon, IonLabel, IonPage, IonRouterOutlet, IonSegment, IonSegmentButton, IonTabBar, IonTabButton, IonTabs, setupIonicReact, useIonToast } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { cart, cartOutline, cloudOfflineOutline, home, homeOutline, listCircle, listCircleOutline, settings, settingsOutline, wallet, walletOutline } from 'ionicons/icons';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Redirect, Route, useHistory, useLocation } from 'react-router-dom';
import { GlobalSheets } from './components/Sheets';
import { Wallpaper } from './components/Wallpaper';
import { Welcome, welcomeSeen } from './components/Welcome';
import { api } from './lib/api';
import { applyTheme } from './lib/colors';
import { dropFailed, isNetError, retryFailed, useNetStatus } from './lib/offline';
import { FamilyProvider, useFamily, useLive, type SheetKind } from './lib/store';
import type { Member } from './lib/types';
import { JoinPage, Loading, PickPage, PinPage } from './pages/Gate';
import Home from './pages/Home';

// Suspense dentro de cada rota (o IonRouterOutlet precisa das rotas como filhas diretas)
function page(load: () => Promise<{ default: React.ComponentType }>) {
  const C = lazy(load);
  return function LazyPage() { return <Suspense fallback={<IonPage />}><C /></Suspense>; };
}
// cada aba só baixa quando é aberta (o Início vem junto porque é a 1ª tela)
const Agenda = page(() => import('./pages/Agenda'));
const Ajustes = page(() => import('./pages/Ajustes'));
const Compras = page(() => import('./pages/Compras'));
const Gastos = page(() => import('./pages/Gastos'));
const Tarefas = page(() => import('./pages/Tarefas'));

setupIonicReact({ mode: 'ios', rippleEffect: false, swipeBackEnabled: true });

const ME_KEY = 'familia.me';
// endereço com que o app abriu (a notificação "Gastou algo hoje?" abre com ?abrir=gasto)
const START = new URL(location.href);
const BASE = import.meta.env.BASE_URL;

/** número no ícone do app com as tarefas pendentes de quem está usando (onde o aparelho deixa) */
function Badge() {
  const { me } = useFamily();
  const [tasks] = useLive(['tasks'], api.tasks);
  const n = tasks ? tasks.filter((t) => t.status === 'pendente' && t.assignee_id === me.id).length : null;
  useEffect(() => {
    if (n === null) return;
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    (n > 0 ? nav.setAppBadge?.(n) : nav.clearAppBadge?.())?.catch(() => {});
  }, [n]);
  return null;
}

/** aviso discreto quando não há internet */
function NetPill() {
  const { online, pending, failed } = useNetStatus();
  if (online && !pending && failed) return (
    <div className="net-pill glass fail" role="alert">
      <IonIcon icon={cloudOfflineOutline} aria-hidden />
      {failed === 1 ? '1 item não foi enviado' : `${failed} itens não foram enviados`}
      <button type="button" onClick={retryFailed}>Tentar de novo</button>
      <button type="button" onClick={dropFailed}>Descartar</button>
    </div>
  );
  if (online && !pending) return null;
  return (
    <div className="net-pill glass" role="status">
      <IonIcon icon={cloudOfflineOutline} aria-hidden />
      {!online ? (pending ? 'Sem internet, vamos enviar depois' : 'Sem internet') : 'Enviando…'}
    </div>
  );
}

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
  const { openSheet } = useFamily();
  // abrir pela notificação: ?abrir=gasto abre o Novo gasto; outro endereço do app troca de tela
  useEffect(() => {
    const go = (u: URL) => {
      const ab = u.searchParams.get('abrir');
      if (ab === 'gasto' || ab === 'compra' || ab === 'tarefa') { openSheet(ab); return; }
      const p = u.pathname.startsWith(BASE) ? `/${u.pathname.slice(BASE.length)}` : u.pathname;
      if (p.length > 1) history.push(p + u.search);
    };
    if (START.searchParams.get('abrir')) {
      go(START); START.searchParams.delete('abrir');
      window.history.replaceState(null, '', START.pathname);
    }
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'abrir' && e.data.url) go(new URL(e.data.url)); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
  }, [history, openSheet]);
  return (
    <>
      <IonTabs>
        <IonRouterOutlet>
          <Route exact path="/inicio" component={Home} />
          <Route exact path="/inicio/agenda" component={Agenda} />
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
  const [toast] = useIonToast();
  useEffect(() => {
    const h = (e: PromiseRejectionEvent) => {
      if ((e.reason as Error)?.name !== 'NeedsInternet') return;
      e.preventDefault();
      toast({ message: (e.reason as Error).message, duration: 2600, position: 'top' });
    };
    addEventListener('unhandledrejection', h);
    return () => removeEventListener('unhandledrejection', h);
  }, [toast]);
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

  useEffect(() => { applyTheme('system', 'blue'); api.start().then(setJoined).catch((e) => {
    console.error(e);
    setError(isNetError(e) ? 'Sem internet. Conecte-se para entrar a primeira vez neste aparelho.' : 'Não consegui conectar. Tente de novo em instantes.');
  }); }, []);
  useEffect(() => {
    if (!joined) return;
    const load = () => api.members().then(setMembers);
    load();
    return api.subscribe('members', load);
  }, [joined]);

  const switchPerson = () => { localStorage.removeItem(ME_KEY); setMeId(null); applyTheme('system', 'blue'); };

  let body;
  if (error) body = <div style={{ padding: 32 }} role="alert">{error}</div>;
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
      <Badge />
      <GlobalSheets sheet={sheet} close={closeSheet} />
      <Welcome me={members.find((m) => m.id === meId)!} open={welcome} onClose={() => setWelcome(false)} />
    </FamilyProvider>
  );

  return <IonApp><Wallpaper />{body}<NetPill /></IonApp>;
}
