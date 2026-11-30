import { api } from './api';

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches
  || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** o que mostrar em Ajustes */
export type PushState = 'ios-instalar' | 'sem-suporte' | 'bloqueado' | 'ligado' | 'desligado';
export async function pushState(): Promise<PushState> {
  if (isIOS() && !isInstalled()) return 'ios-instalar';
  if (!pushSupported() || api.mode !== 'live') return 'sem-suporte';
  if (Notification.permission === 'denied') return 'bloqueado';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return Notification.permission === 'granted' && sub ? 'ligado' : 'desligado';
}

function keyBytes(b64: string) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
function toSub(s: PushSubscription) {
  const j = s.toJSON();
  return { endpoint: s.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth };
}

export async function enablePush(memberId: string) {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Permissão negada.');
  const key = await api.vapidPublic();
  if (!key) throw new Error('As notificações ainda não estão configuradas.');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  await api.savePush(toSub(sub), memberId);
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await api.deletePush(sub.endpoint);
  await sub.unsubscribe();
}

/** ao trocar de pessoa, as notificações deste aparelho passam a ser de quem está usando */
export async function syncPush(memberId: string) {
  if (!pushSupported() || api.mode !== 'live' || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await api.savePush(toSub(sub), memberId);
}
