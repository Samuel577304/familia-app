// Instalação do app (tira a barra do navegador e libera notificações no iPhone)
import { isInstalled, isIOS } from './push';

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null;
const subs = new Set<() => void>();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // nós mostramos o botão "Instalar" no Início
  deferred = e as InstallEvent;
  subs.forEach((f) => f());
});
window.addEventListener('appinstalled', () => { deferred = null; subs.forEach((f) => f()); });

export const onInstallChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const canPrompt = () => !!deferred;
export async function promptInstall() {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null; subs.forEach((f) => f());
  return outcome === 'accepted';
}

const KEY = 'familia.install.snooze';
export function shouldShowInstall() {
  if (isInstalled()) return false;
  try { const until = Number(localStorage.getItem(KEY) ?? 0); if (Date.now() < until) return false; } catch { /* sem storage */ }
  return true;
}
export function snoozeInstall() {
  try { localStorage.setItem(KEY, String(Date.now() + 7 * 86400_000)); } catch { /* sem storage */ }
}
export { isIOS };
