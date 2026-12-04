// Service worker do app "Lugares para Visitar": guarda o app no aparelho para abrir sem internet.
const VERSAO = "lugares-v14";
const APP = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(APP)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith("lugares-") && k !== VERSAO).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const mesmoSite = url.origin === location.origin;
  const fonte = /(fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com|tile\.openstreetmap\.org|tile-[abc]\.openstreetmap\.fr|server\.arcgisonline\.com)$/.test(url.hostname);
  if (!mesmoSite && !fonte) return;

  // Rede primeiro (pega atualizações), cópia salva quando estiver offline.
  // Páginas e arquivos do app: sempre confere se há versão nova (sem usar a cópia guardada pelo navegador).
  const doApp = mesmoSite && (req.mode === "navigate" || /\.(html|js|webmanifest)$|\/$/.test(url.pathname));
  e.respondWith(
    fetch(doApp ? new Request(req, { cache: "no-cache" }) : req)
      .then(res => {
        if (res.ok || res.type === "opaque") {
          const copia = res.clone();
          caches.open(VERSAO).then(c => c.put(req, copia));
        }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || (req.mode === "navigate" ? caches.match("index.html") : Response.error())))
  );
});
