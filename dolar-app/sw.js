// Service worker do Dólar Hoje.
// Guarda a "casca" do app para ele abrir rápido e funcionar como app instalado.
// A cotação vem da internet; o app guarda a última para mostrar quando estiver sem sinal.
const CACHE = 'dolar-hoje-v8';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET') return;

  // Fontes: guardadas no aparelho para o visual ficar igual sem internet.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return; // cotação: sempre da internet (a última fica guardada pelo app)

  // Arquivos do app: tenta a rede primeiro (pega atualizações); sem internet ou com sinal
  // muito fraco (mais de 4 s), usa o que está guardado.
  event.respondWith((async () => {
    const cached = await caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
    const net = fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    });
    if (!cached) return net.catch(() => caches.match('./index.html'));
    const timeout = new Promise(resolve => setTimeout(() => resolve(cached), 4000));
    return Promise.race([net.catch(() => cached), timeout]);
  })());
});

// Tocar na notificação abre (ou traz para frente) o app.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./');
    })
  );
});
