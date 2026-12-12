'use strict';
/* Ruta Verde · Zonas de Andalucía, favoritos y navegación entre vistas (los ficheros de js/ se cargan en orden y comparten variables globales) */
/* ================== Zonas de Andalucía (en preparación) ================== */
const inSevillaArea = (la, lo) => la > 37.12 && la < 37.68 && lo > -6.5 && lo < -5.5;
const AREAS = [
  { n: 'Bahía de Cádiz', c: [36.55, -6.2], web: 'http://www.cmtbc.es', tel: '856 100 495' },
  { n: 'Campo de Gibraltar', c: [36.13, -5.45], web: 'http://siu.ctmcg.es/es/index.php', tel: '856 583 746' },
  { n: 'Costa de Huelva', c: [37.26, -6.95], web: 'http://siu.cthu.es/es/index.php', tel: '959 524 744' },
  { n: 'Área de Córdoba', c: [37.88, -4.78], web: 'http://www.ctco.es', tel: '957 354 134' },
  { n: 'Área de Málaga', c: [36.72, -4.42], web: 'http://siu.ctmam.ctan.es', tel: '902 450 550', extra: [['EMT Málaga (bus urbano)', 'https://www.emtmalaga.es'], ['Metro de Málaga', 'https://metromalaga.es']] },
  { n: 'Área de Granada', c: [37.18, -3.6], web: 'http://siu.ctagr.es/es/index.php', tel: '958 575 001' },
  { n: 'Área de Jaén', c: [37.78, -3.79], web: 'https://siu.ctja.es/es/index.php', tel: '953 313 980' },
  { n: 'Área de Almería', c: [36.84, -2.46], web: 'http://www.ctal.es', tel: '950 186 570' }
];
function areaOf(la, lo) {
  if (la == null || inSevillaArea(la, lo)) return null;
  let best = null; for (const a of AREAS) { const d = dist(la, lo, a.c[0], a.c[1]); if (!best || d < best[0]) best = [d, a]; }
  return best && best[0] < 120000 ? best[1] : { n: 'fuera del área de Sevilla', web: null };
}
const areaCard = (a, where) => `<div class="card areac"><h2>${ic('cone')} ${esc(where)}: ${esc(a.n)}</h2><div class="small">Ruta Verde todavía está preparando el transporte urbano y metropolitano de esta zona. De momento te llevo en tren o autobús interurbano hasta la estación o parada más cercana; para moverte por allí consulta:</div><div class="list" style="margin-top:6px">${a.web ? `<a class="li" href="${a.web}" target="_blank" rel="noopener"><span class="ac-ico">${ic('link')}</span><span class="grow"><span class="title">Consorcio de Transportes · ${esc(a.n)}</span><span class="sub">Teléfono: ${esc(a.tel)}</span></span><span class="chev">↗</span></a>` : ''}${(a.extra || []).map(([t, u]) => `<a class="li" href="${u}" target="_blank" rel="noopener"><span class="ac-ico">${ic('link')}</span><span class="grow title">${esc(t)}</span><span class="chev">↗</span></a>`).join('')}<a class="li" href="https://www.renfe.com" target="_blank" rel="noopener"><span class="ac-ico">${ic('rail')}</span><span class="grow title">Renfe</span><span class="chev">↗</span></a><a class="li" href="https://www.alsa.es" target="_blank" rel="noopener"><span class="ac-ico">${ic('bus')}</span><span class="grow title">ALSA</span><span class="chev">↗</span></a></div></div>`;

/* ================== Favoritos ================== */
function favs() {
  const f = store.get('favs', { trips: [], lineas: [], paradas: [] });
  f.rutas ||= []; f.lineas ||= []; f.paradas = (f.paradas || []).map(x => /^\d+$/.test(x) ? 'c' + x : x); f.trips ||= [];
  return f;
}
function isFav(kind, key) { return favs()[kind].some(x => (x.key || x) === key); }
function toggleFav(kind, item) { const f = favs(); const key = item.key || item; const i = f[kind].findIndex(x => (x.key || x) === key); if (i >= 0) f[kind].splice(i, 1); else f[kind].unshift(item); store.set('favs', f); return i < 0; }
function starBtn(kind, item) {
  const key = item.key || item;
  const b = document.createElement('button'); b.className = 'star' + (isFav(kind, key) ? ' on' : ''); b.textContent = isFav(kind, key) ? '★' : '☆'; b.title = 'Favorito'; b.setAttribute('aria-label', 'Guardar en favoritos');
  b.onclick = e => { e.preventDefault(); e.stopPropagation(); const on = toggleFav(kind, item); b.classList.toggle('on', on); b.textContent = on ? '★' : '☆'; toast(on ? 'Guardado en favoritos' : 'Quitado de favoritos'); };
  return b;
}
async function share(title) {
  const url = location.href;
  try { if (navigator.share) { await navigator.share({ title, url }); return; } } catch { return; }
  try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); } catch { prompt('Copia el enlace:', url); }
}

/* ================== Router de vistas ================== */
const main = $('#main');
function parseHash() { const h = location.hash.replace(/^#\/?/, ''); const [path, qs] = h.split('?'); return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), q: Object.fromEntries(new URLSearchParams(qs || '')) }; }
const qs = q => new URLSearchParams(Object.entries(q).filter(([, v]) => v != null && v !== '')).toString();
const go = (path, q) => { const s = q ? qs(q) : ''; location.hash = '#/' + path + (s ? '?' + s : ''); };
function setHeader(title, back) { $('#title').textContent = title; document.title = title === 'Ruta Verde' ? 'Ruta Verde · transporte público en Sevilla' : title + ' · Ruta Verde'; $('#back').hidden = !back; $('#hlogo').hidden = !!back; }
$('#back').onclick = () => history.length > 1 ? history.back() : go('ruta');
let renderId = 0;
async function route() {
  const id = ++renderId; const { parts, q } = parseHash();
  const tab = { linea: 'lineas', l: 'lineas', parada: 'paradas', viaje: 'ruta', directos: 'ruta', favoritos: 'mas' }[parts[0]] || parts[0] || 'ruta';
  main.classList.remove('full');
  $$('#tabs a').forEach(a => { const on = a.dataset.tab === tab; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  window.scrollTo(0, 0);
  try {
    if (parts[0] === 'linea' && parts[1]) await viewLineaCtas(parts[1], q, id);
    else if (parts[0] === 'l' && parts[1]) await viewLineaGtfs(parts[1], q, id);
    else if (parts[0] === 'parada' && parts[1]) await viewParada(parts[1], q, id);
    else if (parts[0] === 'lineas') await viewLineas(q, id);
    else if (parts[0] === 'paradas') await viewParadas(q, id);
    else if (parts[0] === 'favoritos' || parts[0] === 'mas') viewMas();
    else if (parts[0] === 'mapa') await viewMapa(q, id);
    else if (parts[0] === 'directos' || (parts[0] === 'viaje' && q.o && q.d)) await viewDirectos(q, id);
    else await viewRuta(q, id);
  } catch (e) {
    console.error(e);
    if (id === renderId) main.innerHTML = `<div class="card"><div class="note">No se pudo cargar: ${esc(e.message)}</div><button class="btn" onclick="route()">Reintentar</button></div>`;
  }
}
window.addEventListener('hashchange', () => { closeSheet(); route(); });
