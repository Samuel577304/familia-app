// Notificações (carregado pelo service worker gerado pelo vite-plugin-pwa)
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || 'Família', {
    body: d.body || '',
    tag: d.tag,
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    // url relativa ao app: 'inicio/agenda', '?abrir=gasto'…
    data: { url: safeUrl(d.url) },
  }));
});

// só abre endereços do próprio app; qualquer outro vira a tela inicial
function safeUrl(u) {
  try {
    const url = new URL(u || '', self.registration.scope);
    if (url.origin === self.location.origin && url.href.startsWith(self.registration.scope)) return url.href;
  } catch { /* endereço inválido */ }
  return self.registration.scope;
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = all.find((c) => c.url.startsWith(self.registration.scope));
    // app já aberto: pede para ele mesmo trocar de tela (sem recarregar)
    if (open) { open.postMessage({ type: 'abrir', url }); return open.focus(); }
    return self.clients.openWindow(url);
  })());
});
