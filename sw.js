// Service worker: la app funciona sin conexión con lo último consultado.
const VERSION = 'v27';
const SHELL = ['./', './index.html', './i18n.js?v=27', './app.js?v=27', './router.js?v=27', './manifest.webmanifest', './icon.svg', './icon-192.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open('shell-' + VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !k.endsWith(VERSION)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const put = (cache, req, res) => { if (res.ok) { const cp = res.clone(); caches.open(cache + '-' + VERSION).then(c => c.put(req, cp)); } return res; };
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Horarios diarios (nombre con hash): primero caché, no cambian nunca
  if (url.origin === location.origin && /\/data\/tt-[^/]+\.json$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(m => m || fetch(req).then(r => put('data', req, r))));
    return;
  }
  // App, datos y API del Consorcio: primero red, si falla, caché
  if (url.origin === location.origin || url.hostname === 'api.ctan.es') {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => put(url.origin === location.origin && !url.pathname.includes('/data/') ? 'shell' : 'data', req, r))
      .catch(() => caches.match(req, { ignoreSearch: url.origin === location.origin })));
    return;
  }
  // Librerías: primero caché (las teselas de OpenStreetMap no se guardan, por su política de uso)
  if (url.hostname === 'cdnjs.cloudflare.com') {
    e.respondWith(caches.match(req).then(m => m || fetch(req).then(r => put('lib', req, r))));
  }
});
