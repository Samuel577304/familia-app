// "Onde está?": só abre o app do Life360. Não pedimos nem guardamos localização.
export const LIFE360_APP_STORE = 'https://apps.apple.com/app/life360-find-friends-family/id384830320';
export const LIFE360_PLAY_STORE = 'https://play.google.com/store/apps/details?id=com.life360.android.safetymapd';

/** tenta abrir o Life360; chama onMissing se o app não abrir em ~1,5 s */
export function openLife360(onMissing: () => void) {
  let left = false;
  const away = () => { if (document.visibilityState === 'hidden') left = true; };
  const blur = () => { left = true; };
  document.addEventListener('visibilitychange', away);
  window.addEventListener('pagehide', blur);
  window.addEventListener('blur', blur);
  setTimeout(() => {
    document.removeEventListener('visibilitychange', away);
    window.removeEventListener('pagehide', blur);
    window.removeEventListener('blur', blur);
    if (!left) onMissing();
  }, 1500);
  window.location.href = 'life360://';
}
