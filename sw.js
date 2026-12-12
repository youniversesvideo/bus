// Service worker: la app funciona sin conexión con lo último consultado.
const VERSION = 'v66';
const SHELL = ['./', './index.html', './i18n.js?v=66', './js/base.js?v=66', './js/buscar.js?v=66', './js/navegacion.js?v=66', './js/ruta.js?v=66', './js/lineas.js?v=66', './js/mapa.js?v=66', './js/vistas.js?v=66', './js/arranque.js?v=66', './lugares.js?v=66', './router.js?v=66', './manifest.webmanifest', './icon.svg', './icon-192.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open('shell-' + VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== KEEP && !k.endsWith(VERSION)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const KEEP = 'datos-fijos';
// Se quedan como mucho 30 ficheros de horarios y 2 versiones de la red
async function prune(c) { const ks = await c.keys(); const tt = ks.filter(k => /tt-/.test(k.url)), nw = ks.filter(k => /network\.json/.test(k.url));
  for (const k of tt.slice(0, Math.max(0, tt.length - 30))) await c.delete(k); for (const k of nw.slice(0, Math.max(0, nw.length - 2))) await c.delete(k); }
const put = (cache, req, res) => { if (res.ok) { const cp = res.clone(); caches.open(cache + '-' + VERSION).then(c => c.put(req, cp)); } return res; };
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Horarios diarios (nombre con hash) y red versionada (?v=fecha): primero caché, no cambian nunca.
  // Se guardan en una caché que sobrevive a las actualizaciones de la app, así no se vuelven a descargar.
  if (url.origin === location.origin && (/\/data\/tt-[^/]+\.json$/.test(url.pathname) || (/\/data\/network\.json$/.test(url.pathname) && url.searchParams.get('v')))) {
    e.respondWith(caches.open(KEEP).then(c => c.match(req).then(m => m || fetch(req).then(r => { if (r.ok) { c.put(req, r.clone()); prune(c); } return r; }))));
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
