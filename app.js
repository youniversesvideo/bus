'use strict';
/* Ruta Verde (app no oficial) — rutas combinadas, líneas, paradas, mapas y PDF.
 * Datos: API abierta del Consorcio (api.ctan.es) en directo + data/ (GTFS de Consorcio, TUSSAM, Metro y Renfe
 * procesados a diario por .github/workflows/datos.yml).
 */

/* ================== Configuración ================== */
const CONSORCIO = 1;
const API = `https://api.ctan.es/v1/Consorcios/${CONSORCIO}/`;
const OFICIAL = 'https://siu.ctas.ctan.es/';
const DATA = 'data/';
const H = 3600e3, DAY = 24 * H;
const CDN = {
  leafletCss: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  leafletJs: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  autotable: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'
};
const SEVILLA = [37.3891, -5.9845];
const CENTROS = { '3225': [37.3886, -5.9953] }; // Sevilla: Plaza Nueva

/* ================== Utilidades ================== */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
function nice(s) {
  s = String(s ?? '').trim().replace(/\s+/g, ' ');
  if (!s) return s;
  if (s !== s.toUpperCase()) return s.replace(/(^|[\s(\-\/,])(\p{Lu})(\p{Lu}[\p{Lu}.]*)(?=$|[\s)\-\/,])/gu, (m, p, a, b) => p + a + b.toLowerCase()).replace(/(\s)(De|Del|La|Las|Los|El|Y|En|A)(?=\s)/g, (m, s2, w) => s2 + w.toLowerCase());
  return s.toLowerCase().replace(/(^|[\s(\-\/.,])(\p{L})/gu, (m, p, c) => p + c.toUpperCase()).replace(/(\s)(De|Del|La|Las|Los|El|Y|En|A)(?=\s)/g, (m, s2, w) => s2 + w.toLowerCase());
}
const store = {
  get(k, def = null) { try { const v = localStorage.getItem('ctas.' + k); return v == null ? def : JSON.parse(v); } catch { return def; } },
  set(k, v) { try { localStorage.setItem('ctas.' + k, JSON.stringify(v)); } catch { } }
};
const mem = new Map();
async function api(path, { ttl = 0 } = {}) {
  if (ttl) { const c = store.get('api:' + path); if (c && Date.now() - c.t < ttl) return c.d; }
  if (mem.has(path)) return mem.get(path);
  const p = fetch(API + path).then(async r => { const t = await r.text(); if (!r.ok) { if (r.status === 404) return {}; throw new Error('Error ' + r.status + ' del servidor'); } return t.trim() ? JSON.parse(t) : {}; });
  mem.set(path, p); p.catch(() => mem.delete(path));
  const d = await p; if (ttl) store.set('api:' + path, { t: Date.now(), d }); return d;
}
const loaded = {};
function loadScript(src) { return loaded[src] ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('No se pudo cargar una librería (¿sin conexión?)')); }; document.head.appendChild(s); }); }
function loadCss(href) { return loaded[href] ||= new Promise(res => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = res; l.onerror = res; document.head.appendChild(l); }); }
async function getLeaflet() { await Promise.all([loadCss(CDN.leafletCss), loadScript(CDN.leafletJs)]); return window.L; }
async function jsPDF() { await loadScript(CDN.jspdf); await loadScript(CDN.autotable); return window.jspdf.jsPDF; }
const toMin = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const fmt = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(((m % 60) + 60) % 60).padStart(2, '0');
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const isoDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isoToday = () => isoDate(new Date());
const parseIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const validT = t => t && /\d:\d\d/.test(t);
function dist(a, b, c, d) { const R = 6371e3, r = Math.PI / 180; const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
const fmtDist = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
const fmtDur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`;
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
const spinner = (txt = 'Cargando…') => `<div class="loading"><div class="spinner"></div>${esc(txt)}</div>`;
const gdir = (lat, lon) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=walking`;
const WEEK = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
function dateLabel(iso) {
  const t = isoToday(); if (iso === t) return 'Hoy';
  const d = parseIso(iso), tm = new Date(); tm.setDate(tm.getDate() + 1); if (iso === isoDate(tm)) return 'Mañana';
  return `${WEEK[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}
const isDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
function tiles(L, map) {
  const dark = isDark();
  const esri = n => `https://server.arcgisonline.com/ArcGIS/rest/services/${n}/MapServer/tile/{z}/{y}/{x}`;
  const attribution = 'Mapa © Esri · datos © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  const base = L.tileLayer(esri(dark ? 'Canvas/World_Dark_Gray_Base' : 'World_Street_Map'), { maxZoom: 19, maxNativeZoom: dark ? 16 : 19, keepBuffer: 4, attribution }).addTo(map);
  const labels = dark ? L.tileLayer(esri('Canvas/World_Dark_Gray_Reference'), { maxZoom: 19, maxNativeZoom: 16, keepBuffer: 4 }).addTo(map) : null;
  let errs = 0;
  base.on('tileerror', () => { if (++errs === 6) { map.removeLayer(base); if (labels) map.removeLayer(labels); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map); } });
  // Si el mapa cambia de tamaño (al desplegar, girar el móvil…), recolocar las teselas
  try { new ResizeObserver(() => map.invalidateSize()).observe(map.getContainer()); } catch { }
  setTimeout(() => map.invalidateSize(), 250);
}

/* ================== Modos de transporte ================== */
const ICON = {
  bus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21v-4M16 21v-4"/></svg>',
  tram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9 2h6M12 2v4M6 12h12M8 22l2-4M16 22l-2-4"/></svg>',
  metro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19V6l7 8 7-8v13"/></svg>',
  rail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 10h12M9 21l-2 0M15 21h2M8 17l-2 4M16 17l2 4"/></svg>',
  walk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4" r="2"/><path d="M10 22l2-7 3 3v6M8 12l2-4 4 1 2 4M10 8l-2 6"/></svg>'
};
ICON.urb = ICON.bus; ICON.coach = ICON.bus; ICON.train = ICON.rail;
const svgI = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
Object.assign(ICON, {
  pin: svgI('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  home: svgI('<path d="M3 11l9-7 9 7"/><path d="M5.5 9.5V20h4.5v-5.5h4V20h4.5V9.5"/>'),
  link: svgI('<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>'),
  nav: svgI('<path d="M12 3l7 18-7-4-7 4z"/>'),
  taxi: svgI('<path d="M5 17h14v-5l-2-5H7l-2 5z"/><path d="M5 12h14"/><path d="M10 4h4v3h-4z"/><circle cx="8" cy="17.5" r="1.6"/><circle cx="16" cy="17.5" r="1.6"/>'),
  map: svgI('<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14"/><path d="M15 6v14"/>'),
  moon: svgI('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  hike: svgI('<path d="M3 20l6-10 4 6 3-4 5 8z"/><path d="M9 10l1.5-2.5"/>'),
  warn: svgI('<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4"/><path d="M12 17h.01"/>'),
  clock: svgI('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  city: svgI('<path d="M3 21V10h6v11"/><path d="M9 21V4h8v17"/><path d="M17 21v-8h4v8"/><path d="M2 21h20"/><path d="M12 8h2M12 12h2M12 16h2"/>'),
  expand: svgI('<path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/>'),
  landmark: svgI('<path d="M12 3l9 5H3z"/><path d="M4 10h16"/><path d="M6 10v8M10 10v8M14 10v8M18 10v8"/><path d="M3 21h18"/>'),
  phone: svgI('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'),
  town: svgI('<path d="M3 20v-7l5-4 5 4v7z"/><path d="M13 20V9.5l4-3 4 3V20"/><path d="M7 20v-3h2v3"/>'),
  cone: svgI('<path d="M10 3h4l5 17H5z"/><path d="M7.6 12h8.8"/><path d="M3 21h18"/>'),
  flag: svgI('<path d="M5 21V4"/><path d="M5 4h12l-2.5 4 2.5 4H5"/>'),
  search: svgI('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>'),
  health: svgI('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>'),
  school: svgI('<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.2 9 2.2 12 0v-5"/><path d="M22 9v5"/>'),
  sport: svgI('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l3.8 2.8-1.5 4.4H9.7l-1.5-4.4z"/><path d="M12 3.5v4M20.2 9.6l-4.4.7M16.9 19l-2.6-4.3M7.1 19l2.6-4.3M3.8 9.6l4.4.7"/>'),
  tree: svgI('<path d="M12 21v-5"/><path d="M12 3a5 5 0 0 0-5 5 4 4 0 0 0 .6 7.9h8.8A4 4 0 0 0 17 8a5 5 0 0 0-5-5z"/>'),
  castle: svgI('<path d="M4 21V8h3v3h3V8h4v3h3V8h3v13z"/><path d="M10 21v-4a2 2 0 0 1 4 0v4"/>'),
  cart: svgI('<path d="M3 4h2.2l2.4 11h10.2L20 7H6.3"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>'),
  leaf: svgI('<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19l7-7"/>')
});
// icono propio de la web, en línea con el texto
const ic = n => `<span class="ic" aria-hidden="true">${ICON[n] || ''}</span>`;

ICON.bike = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><path d="M15 6h2l1.5 11M5.5 17l4-8h6.5M9.5 9 8 6H6"/></svg>';
const MODE = {
  bus: { label: 'Bus Consorcio', short: 'Consorcio', color: '#0b7a55', op: 'ctas' },
  urb: { label: 'Bus urbano TUSSAM', short: 'TUSSAM', color: '#c8102e', op: 'tussam' },
  tram: { label: 'Tranvía Metrocentro', short: 'Tranvía', color: '#7a1fa2', op: 'tussam' },
  metro: { label: 'Metro de Sevilla', short: 'Metro', color: '#00843d', op: 'metro' },
  rail: { label: 'Cercanías Renfe', short: 'Cercanías', color: '#d9001b', op: 'renfe' },
  train: { label: 'Tren Renfe (AVE, Larga y Media Distancia)', short: 'Tren', color: '#7a2a8a', op: 'renfeld' },
  coach: { label: 'Autobús interurbano ALSA', short: 'Interurbano', color: '#e05a00', op: 'alsa' }
};
const BIT = { bus: 1, urb: 2, tram: 4, metro: 8, rail: 16, train: 32, coach: 64 };
const NOUN = { bus: 'autobús', urb: 'autobús', tram: 'tranvía', metro: 'metro', rail: 'tren', train: 'tren', coach: 'autobús' };
const TAXIS = [['Radio Taxi Aljarafe', '954171111', '954 171 111', 'Gelves, Mairena, Tomares, Bormujos, San Juan, Camas y el resto del Aljarafe'], ['Radio Taxi Sevilla', '954580000', '954 580 000'], ['Tele Taxi Sevilla', '954622222', '954 622 222'], ['Radio Taxi Giralda', '954675555', '954 675 555'], ['Taxi adaptado (movilidad reducida)', '954476060', '954 476 060']];
// En el Aljarafe (al oeste del río) sale primero su radio taxi
const isAljarafe = (la, lo) => la != null && la > 37.25 && la < 37.55 && lo < -6.01 && lo > -6.45;
const taxiCard = (title = 'Pide un taxi', la, lo, sub = '') => { const list = isAljarafe(la, lo) ? TAXIS : [...TAXIS.slice(1, 4), TAXIS[0], ...TAXIS.slice(4)];
  return `<div class="card taxic"><h2>${ic('taxi')} ${title}</h2>${sub ? `<div class="small muted" style="margin:-4px 0 6px">${sub}</div>` : ''}<div class="list">${list.map(([n, t, f, z]) => `<a class="li" href="tel:+34${t}"><span class="ac-ico">${ic('phone')}</span><span class="grow"><span class="title">${n}</span><span class="sub">${f}${z ? ' · ' + z : ''}</span></span><span class="chev">›</span></a>`).join('')}</div><div class="tiny muted" style="margin-top:6px">En los pueblos suele haber también parada de taxi junto al ayuntamiento.</div></div>`; };
const modesOf = mask => Object.keys(BIT).filter(m => mask & BIT[m]);
const lum = h => { const v = parseInt(h, 16), c = [v >> 16, (v >> 8) & 255, v & 255].map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
// colores casi blancos (algunos trenes de Renfe) no se distinguen: se usa el color del modo
const okColor = r => r && r.c && /^[0-9a-f]{6}$/i.test(r.c) && lum(r.c) < .8;
const routeColor = r => okColor(r) ? '#' + r.c : MODE[r?.m]?.color || 'var(--pri)';
const routeTc = r => { if (!okColor(r)) return '#fff'; if (lum(r.c) > .45) return '#14201b'; return r.tc && /^[0-9a-f]{6}$/i.test(r.tc) && lum(r.tc) > .45 ? '#' + r.tc : '#fff'; };
const rBadge = (r, big) => `<span class="badge" style="--c:${routeColor(r)};--tc:${routeTc(r)}">${ICON[r.m] || ''}${esc(r.n || '?')}</span>`;
const modeChip = m => `<span class="mode" style="background:${MODE[m].color}" title="${esc(MODE[m].label)}">${ICON[m]}</span>`;

/* ================== Días / frecuencias (API Consorcio) ================== */
const FREQ = { LV: 'LMXJV', SA: 'S', S: 'S', DF: 'DF', SADF: 'SDF', SDF: 'SDF', V: 'V', LVSDF: 'LMXJVSDF', LD: 'LMXJVSD', LVSA: 'LMXJVS', LS: 'LMXJVS', L: 'L', LJ: 'LMXJ', MV: 'MXJV', MJ: 'MXJ', D: 'D', F: 'F' };
const WD = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const DAY_NAMES = { L: 'lunes', M: 'martes', X: 'miércoles', J: 'jueves', V: 'viernes', S: 'sábado', D: 'domingo', F: 'festivo' };
const DAY_OPTS = [['hoy', 'Hoy'], ['manana', 'Mañana'], ['L', 'Lunes'], ['M', 'Martes'], ['X', 'Miércoles'], ['J', 'Jueves'], ['V', 'Viernes'], ['S', 'Sábado'], ['D', 'Domingo'], ['F', 'Festivo'], ['*', 'Todos los días']];
function dayLetter(v) { if (v === 'hoy' || !v) return WD[new Date().getDay()]; if (v === 'manana') return WD[(new Date().getDay() + 1) % 7]; return v; }
const isToday = v => !v || v === 'hoy';
function runs(code, day) { if (day === '*') return true; const set = FREQ[String(code || '').toUpperCase().replace(/[^A-Z]/g, '')]; return set ? set.includes(day) : true; }
const freqName = code => S.freqs.get(String(code || '').toUpperCase())?.nombre || code;
const dayOptions = sel => DAY_OPTS.map(([v, l]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${l}${v === 'hoy' ? ' (' + DAY_NAMES[dayLetter('hoy')] + ')' : ''}</option>`).join('');

/* ================== Datos del Consorcio (API) ================== */
const S = { lineas: [], linea: new Map(), nucleos: [], nucleo: new Map(), paradas: [], parada: new Map(), freqs: new Map() };
function lineLabel(l) { const m = /^\s*([A-Z]{1,3}-?\d{1,4}[A-Z]?)\b/.exec(l?.nombre || ''); return m ? m[1] : (l?.codigo || '?'); }
function lineTitle(l) { const t = (l?.nombre || '').replace(/^\s*[A-Z]{1,3}-?\d{1,4}[A-Z]?\s*/, ''); return t || l?.nombre || ''; }
const badge = (l, color) => `<span class="badge"${color ? ` style="--c:#${esc(color)}"` : ''}>${ICON.bus}${esc(lineLabel(l))}</span>`;
async function loadBase() {
  const [l, n, p, a] = await Promise.all([api('lineas', { ttl: DAY }), api('nucleos', { ttl: DAY }), api('paradas/', { ttl: DAY }), api('abreviaturas?lang=ES', { ttl: 7 * DAY })]);
  S.lineas = (l.lineas || []).sort((x, y) => lineLabel(x).localeCompare(lineLabel(y), 'es', { numeric: true }));
  S.lineas.forEach(x => { x._s = norm(lineLabel(x) + ' ' + x.codigo + ' ' + x.nombre + ' ' + x.operadores + ' consorcio'); S.linea.set(String(x.idLinea), x); });
  S.nucleos = n.nucleos || []; S.nucleos.forEach(x => { x.nombre = x.nombre.trim(); S.nucleo.set(String(x.idNucleo), x); });
  S.paradas = p.paradas || []; S.paradas.forEach(x => S.parada.set(String(x.idParada), x));
  (a.abreviaturas || []).forEach(x => S.freqs.set(String(x.acronimo).toUpperCase(), x));
}
const nucName = id => nice(S.nucleo.get(String(id))?.nombre || NET?.nucleos?.[id]?.[0] || '');

/* ================== Red multimodal (data/) ================== */
let META = null, NET = null, netP = null; const DAYS = new Map();
async function loadNet() {
  return netP ||= (async () => {
    META = await (await fetch(DATA + 'meta.json', { cache: 'no-cache' })).json();
    const v = encodeURIComponent(META.generated || ''); setTimeout(staleNotice, 0);
    const raw = await (await fetch(DATA + 'network.json?v=' + v)).json();
    NET = Router.prepareNetwork(raw);
    NET.routeByKey = new Map(NET.routes.map((r, i) => [r.k, i]));
    NET.ctasRoute = new Map(NET.routes.map((r, i) => [r, i]).filter(([r]) => r.f === 'ctas').map(([r, i]) => [r.id, i]));
    NET.sNorm = NET.stops.map(s => norm(s[1]));
    // Agrupar paradas con el mismo nombre y modo a < 250 m (las dos aceras, andenes…)
    const grp = new Int32Array(NET.n).fill(-1), byName = new Map();
    NET.stops.forEach((s, i) => { const k = NET.sNorm[i] + '|' + s[5]; (byName.get(k) || byName.set(k, []).get(k)).push(i); });
    for (const ids of byName.values()) for (const i of ids) { if (grp[i] >= 0) continue; grp[i] = i; for (const j of ids) if (grp[j] < 0 && dist(NET.lat[i], NET.lon[i], NET.lat[j], NET.lon[j]) < 250) grp[j] = i; }
    NET.grp = grp;
    return NET;
  })().catch(e => { netP = null; throw e; });
}
function dateFile(iso) {
  if (META.days[iso]) return { file: META.days[iso], iso, est: META.estimated?.[iso] || [] };
  // Fuera del rango generado: mismo día de la semana más cercano
  const wd = parseIso(iso).getDay(); const cands = Object.keys(META.days).filter(d => parseIso(d).getDay() === wd).sort();
  const pick = cands.reverse().find(d => d <= iso) || cands[cands.length - 1];
  return pick ? { file: META.days[pick], iso: pick, est: ['todo'], fallback: true } : null;
}
async function loadDay(iso) {
  await loadNet();
  const df = dateFile(iso); if (!df) throw new Error('No hay horarios para esa fecha');
  if (!DAYS.has(df.file)) DAYS.set(df.file, fetch(DATA + df.file + '.json').then(r => { if (!r.ok) throw new Error('No se pudieron cargar los horarios'); return r.json(); }).then(tt => Router.prepareDay(tt, NET)).catch(e => { DAYS.delete(df.file); throw e; }));
  const D = await DAYS.get(df.file); return { D, ...df };
}
const stopName = i => NET.stops[i][1];
const stopModes = i => modesOf(NET.stops[i][5]);
const stopKeyToIdx = k => { if (/^\d+$/.test(k)) k = 'c' + k; return NET.byKey.get(k); };

/* ================== Búsqueda de lugares ================== */
function score(text, q) {
  if (text === q) return 0; if (text.startsWith(q)) return 1; if ((' ' + text).includes(' ' + q)) return 2; if (text.includes(q)) return 3;
  const ws = q.split(' '); if (ws.length > 1 && ws.every(w => text.includes(w))) return 4; return -1;
}
function searchLocal(q) {
  q = norm(q); if (q.length < 2) return [];
  const nucs = Object.entries(NET.nucleos).map(([id, [n, z]]) => [score(norm(n), q), id, n, z]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0] || a[2].length - b[2].length).slice(0, 4)
    .map(([, id, n, z]) => ({ type: 'n', code: 'n:' + id, label: n, sub: 'Localidad · zona ' + z, ico: '' + ic('town') + '' }));
  const seen = new Set(), st = [];
  const cand = [];
  for (let i = 0; i < NET.n; i++) { const s = score(NET.sNorm[i], q); if (s >= 0) cand.push([s, i]); }
  cand.sort((a, b) => a[0] - b[0] || NET.sNorm[a[1]].length - NET.sNorm[b[1]].length);
  for (const [, i] of cand) { const g = NET.grp[i]; if (seen.has(g)) continue; seen.add(g); st.push(i); if (st.length >= 7) break; }
  const stops = st.map(i => ({ type: 's', code: 's:' + NET.stops[i][0], label: stopName(i), sub: stopModes(i).map(m => MODE[m].short).join(' · ') + (NET.stops[i][4] ? ' · ' + nucName(NET.stops[i][4]) : ''), modes: stopModes(i) }));
  return nucs.concat(stops);
}
let geoCtl = null;
// Tipos de sitio que se entienden aunque no se escriba el nombre exacto (p. ej. «iglesia gelves»)
const PLACE_TAGS = [
  [/^(iglesia|parroquia|capilla|ermita|templo)s?$/, 'amenity:place_of_worship'], [/^(mercado|mercados|abastos)$/, 'amenity:marketplace'],
  [/^(hospital|hospitales)$/, 'amenity:hospital'], [/^(ambulatorio|centro de salud|consultorio)$/, 'amenity:clinic'], [/^farmacias?$/, 'amenity:pharmacy'],
  [/^(ayuntamiento|ayto)$/, 'amenity:townhall'], [/^(colegio|cole|escuela)s?$/, 'amenity:school'], [/^(instituto|ies)$/, 'amenity:school'],
  [/^(universidad|facultad)$/, 'amenity:university'], [/^(biblioteca)s?$/, 'amenity:library'], [/^(polideportivo|piscina)$/, 'leisure:sports_centre'],
  [/^(parque)s?$/, 'leisure:park'], [/^(supermercado|super)$/, 'shop:supermarket'], [/^(policia|guardia civil)$/, 'amenity:police'],
  [/^(correos)$/, 'amenity:post_office'], [/^(cementerio)$/, 'landuse:cemetery'], [/^(estadio|campo de futbol)$/, 'leisure:stadium']];
// Pueblo nombrado en la búsqueda → su centro (media de sus paradas)
let NUCN = null;
function townIn(q) {
  if (!NET) return null;
  if (!NUCN) { NUCN = []; const acc = new Map();
    NET.stops.forEach((st, i) => { const c = String(st[4]); if (!acc.has(c)) acc.set(c, [0, 0, 0]); const a = acc.get(c); a[0] += NET.lat[i]; a[1] += NET.lon[i]; a[2]++; });
    for (const [c, v] of Object.entries(NET.nucleos || {})) { const a = acc.get(c); if (!a) continue; const nm = norm(String(v[0]).replace(/\s*\(.*\)\s*$/, '')); if (nm.length < 4) continue;
      NUCN.push({ c, nm, n: a[2], short: nm.split(' ')[0], la: CENTROS[c]?.[0] ?? a[0] / a[2], lo: CENTROS[c]?.[1] ?? a[1] / a[2] }); }
    NUCN.sort((a, b) => b.nm.length - a.nm.length); }
  const nq = ' ' + norm(q) + ' ';
  for (const t of NUCN) if (nq.includes(' ' + t.nm + ' ')) return { ...t, rest: nq.replace(' ' + t.nm + ' ', ' ').replace(/\s+(de|del|en|la|el)\s*$/, ' ').trim() };
  // nombre corto («mairena», «castilleja»…): el pueblo con más paradas que empiece así
  const GEN = new Set(['san', 'santa', 'santo', 'la', 'el', 'los', 'las', 'urb', 'urb.', 'barriada', 'bda', 'villa', 'puebla', 'nueva', 'cerro', 'torre', 'centro', 'parque', 'mercado', 'hospital', 'estacion', 'colegio']);
  let best = null;
  for (const t of NUCN) if (t.short.length >= 5 && !GEN.has(t.short) && nq.includes(' ' + t.short + ' ') && (!best || t.n > best.n)) best = t;
  if (best) return { ...best, rest: nq.replace(' ' + best.short + ' ', ' ').replace(/\s+(de|del|en|la|el)\s*$/, ' ').trim() };
  return null;
}
// Sitios de interés (OpenStreetMap, se actualizan cada noche)
const CAT_WORDS = { 'Iglesia': ['iglesia', 'parroquia', 'capilla', 'ermita', 'templo', 'basilica', 'catedral', 'convento'], 'Mercado': ['mercado', 'mercado de abastos', 'abastos'],
  'Hospital': ['hospital'], 'Centro de salud': ['centro de salud', 'ambulatorio', 'consultorio', 'medico', 'clinica'], 'Farmacia': ['farmacia'], 'Ayuntamiento': ['ayuntamiento', 'ayto'],
  'Colegio': ['colegio', 'cole', 'escuela', 'ceip', 'primaria', 'concertado'], 'Universidad': ['universidad', 'facultad', 'escuela tecnica', 'etsi', 'campus', 'uni', 'universitario'], 'Instituto': ['instituto', 'ies', 'i e s', 'secundaria', 'bachillerato', 'formacion profesional', 'fp'], 'Bomberos': ['bomberos', 'parque de bomberos'], 'Servicios sociales': ['servicios sociales', 'residencia', 'residencia de mayores', 'centro de dia', 'albergue'],
  'Oficina pública': ['oficina publica', 'organismo publico', 'administracion', 'oficina'], 'Oficina de empleo': ['oficina de empleo', 'empleo'], 'Banco': ['banco', 'cajero'], 'Gasolinera': ['gasolinera'], 'Dentista': ['dentista', 'clinica dental'],
  'Mirador': ['mirador', 'vistas', 'vista panoramica'], 'Merendero': ['merendero', 'zona de picnic', 'picnic', 'area recreativa'], 'Espacio natural': ['espacio natural', 'reserva natural', 'paraje', 'naturaleza', 'dehesa', 'pinar', 'parque natural'],
  'Jardín': ['jardin', 'jardines'], 'Castillo': ['castillo', 'fortaleza'], 'Yacimiento': ['yacimiento', 'ruinas', 'restos romanos'], 'Zoo': ['zoo', 'zoologico'], 'Parque temático': ['parque tematico', 'parque de atracciones'],
  'Camping': ['camping'], 'Parque infantil': ['parque infantil', 'columpios'], 'Información turística': ['informacion turistica', 'oficina de turismo', 'turismo'],
  'Ruta en bici': ['ruta en bici', 'ruta bici', 'rutas en bici', 'carril bici', 'via verde', 'ruta verde', 'cicloturismo', 'bici', 'ciclista'], 'Sendero': ['sendero', 'senderismo', 'ruta a pie', 'ruta de senderismo', 'caminar', 'ruta para caminar', 'camino natural'],
  'Guardería': ['guarderia', 'escuela infantil', 'infantil'], 'Academia': ['academia', 'escuela de idiomas', 'idiomas'], 'Conservatorio': ['conservatorio', 'escuela de musica'], 'Biblioteca': ['biblioteca'],
  'Policía': ['policia', 'guardia civil', 'comisaria'], 'Correos': ['correos', 'oficina de correos'], 'Teatro': ['teatro'], 'Cine': ['cine'], 'Juzgado': ['juzgado'],
  'Centro cívico': ['centro civico'], 'Estación de autobuses': ['estacion de autobuses'], 'Polideportivo': ['polideportivo', 'centro deportivo', 'centro de deporte', 'complejo deportivo', 'instalacion deportiva', 'deporte', 'deportivo'], 'Estadio': ['estadio'],
  'Parque canino': ['parque canino', 'parque de perro', 'parque para perro', 'pipican', 'pipi can', 'zona canina', 'perro'], 'Gimnasio': ['gimnasio', 'gym', 'fitness'], 'Pabellón': ['pabellon', 'pabellon deportivo'],
  'Piscina': ['piscina', 'piscina municipal'], 'Golf': ['golf', 'campo de golf'], 'Centro hípico': ['centro hipico', 'hipica', 'caballo', 'equitacion'], 'Pista de atletismo': ['pista de atletismo', 'atletismo'],
  'Campo de fútbol': ['campo de futbol', 'futbol', 'campo de futbito', 'futbito'], 'Pista de pádel': ['padel', 'pista de padel'], 'Pista de tenis': ['tenis', 'pista de tenis'],
  'Pista de baloncesto': ['baloncesto', 'canasta', 'pista de baloncesto'], 'Skatepark': ['skatepark', 'skate', 'patinaje'], 'Gimnasio al aire libre': ['calistenia', 'gimnasio al aire libre', 'aparatos de ejercicio'],
  'Parque': ['parque'], 'Supermercado': ['supermercado', 'super'], 'Centro comercial': ['centro comercial', 'comercial'], 'Museo': ['museo'], 'Monumento': ['monumento'], 'Hotel': ['hotel'],
  'Cementerio': ['cementerio'], 'Estación': ['estacion'] };
// plural → singular («centros comerciales» → «centro comercial»)
const sing = w => /[lnrdzj]es$/.test(w) && w.length > 4 ? w.slice(0, -2) : /s$/.test(w) && w.length > 3 ? w.slice(0, -1) : w;
// nombres populares → cómo suelen llamarse en el mapa
const ALIAS = [['hacienda', ['agencia tributaria', 'hacienda', 'aeat']], ['seguridad social', ['seguridad social', 'inss', 'tesoreria']], ['dgt', ['trafico', 'dgt']], ['trafico', ['trafico', 'dgt']],
  ['sepe', ['empleo', 'sepe']], ['paro', ['empleo', 'sepe']], ['inem', ['empleo', 'sepe']], ['sae', ['empleo']], ['urgencia', ['hospital', 'urgencia']], ['ambulatorio', ['centro de salud']]];
const STOPW = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'en', 'y', 'un', 'una', 'a', 'al']);
let POIS = null, lastPos = null;
function loadPois() { return POIS ||= fetch(DATA + 'pois.json').then(r => r.ok ? r.json() : null).then(d => { if (!d) return null;
  const cats = d.cats.slice(), ix = n => { let i = cats.indexOf(n); if (i < 0) { cats.push(n); i = cats.length - 1; } return i; };
  const iC = ix('Colegio'), iI = ix('Instituto'), iU = ix('Universidad');
  // En OpenStreetMap los institutos y algunas facultades están como «colegio»: se reclasifican por el nombre
  return { cats, p: d.p.map(([n, c, la, lo, ri, km]) => { if (c === iC || c === iI) { if (/\b(I\.?\s?E\.?\s?S\.?|Instituto|Educaci[oó]n Secundaria|Bachillerato|Formaci[oó]n Profesional|C\.?I\.?F\.?P)\b/i.test(n)) c = iI; else if (/\b(Facultad|Universidad|Escuela T[eé]cnica|E\.?T\.?S\.?I|Campus)\b/i.test(n)) c = iU; }
    return { n, c, la: la / 1e5, lo: lo / 1e5, s: norm(n), ri, km }; }) }; }).catch(() => (POIS = null)); }
// posición reciente sin esperar (solo si ya hay permiso)
async function quickPos() {
  if (lastPos && Date.now() - lastPos.t < 600000) return lastPos;
  if (!(await geoGranted().catch(() => false))) return null;
  return new Promise(res => navigator.geolocation.getCurrentPosition(p => res(lastPos = { la: p.coords.latitude, lo: p.coords.longitude, t: Date.now() }), () => res(null), { maximumAge: 600000, timeout: 1500 }));
}
async function searchPois(q, { limit = 8 } = {}) {
  const P = await loadPois(); if (!P) return [];
  const town = townIn(q);
  let text = ' ' + (town ? town.rest : norm(q)).split(' ').map(sing).join(' ') + ' ';
  // tipos de sitio por frase completa, de la más larga a la más corta
  const phrases = []; P.cats.forEach((c, i) => (CAT_WORDS[c] || [norm(c)]).forEach(ph => phrases.push([ph, c])));
  phrases.sort((a, b) => b[0].length - a[0].length);
  const alias = [];
  for (const [w, alts] of ALIAS) if (text.includes(' ' + w + ' ')) { alias.push(alts); text = text.replace(' ' + w + ' ', ' '); }
  const catNames = new Set(), matched = [];
  for (const [ph, c] of phrases) { if (text.includes(' ' + ph + ' ')) { catNames.add(c); matched.push(ph); text = text.replace(' ' + ph + ' ', ' '); } }
  const catHit = new Set(P.cats.map((c, i) => catNames.has(c) ? i : -1).filter(i => i >= 0));
  const nameWords = text.split(' ').filter(w => w && !STOPW.has(w));
  if (!catHit.size && !nameWords.length && !alias.length) return [];
  const pos = town ? null : await quickPos();
  const ref = town || pos || { la: SEVILLA[0], lo: SEVILLA[1] }, maxD = town ? 3500 : 45000;
  const out = [];
  for (const p of P.p) {
    // vías verdes y corredores verdes valen para ir a pie y en bici
    if (catHit.size && !catHit.has(p.c) && !(p.ri != null && /v[ií]a verde|corredor verde/i.test(p.n) && P.cats.some((c, i) => catHit.has(i) && (c === 'Ruta en bici' || c === 'Sendero')))) continue;
    if (!nameWords.every(w => p.s.includes(w) || p.s.includes(w + 's'))) continue;
    if (!alias.every(alts => alts.some(x => p.s.includes(x)))) continue;
    if (!p.n && !catHit.size) continue;
    const d = dist(ref.la, ref.lo, p.la, p.lo); if (d > maxD) continue;
    // el nombre contiene el tipo buscado («Centro de Salud…») → antes que clínicas privadas u otros
    out.push({ p, d, score: (nameWords.length && p.s.startsWith(nameWords[0]) ? 0 : 1) + (matched.length && !matched.some(m => p.s.includes(m)) ? 2 : 0) });
  }
  // por tipo: primero los que llevan el tipo en el nombre, y dentro, por cercanía
  out.sort((a, b) => (catHit.size ? (a.score >= 2) - (b.score >= 2) : a.score - b.score) || a.d - b.d);
  const where = town ? `del centro de ${NET.nucleos[town.c]?.[0] || ''}` : pos ? 'de ti' : 'del centro de Sevilla';
  const res = out.slice(0, limit).map(({ p, d }) => { const isR = p.ri != null, cat = isR && /v[ií]a verde|corredor verde/i.test(p.n) ? 'Vía verde (a pie y en bici)' : P.cats[p.c];
    return { type: 'p', code: `p:${p.la.toFixed(5)},${p.lo.toFixed(5)}`, label: p.n || cat, sub: [p.n ? cat : '', isR && p.km ? `${String(p.km).replace('.', ',')} km` : '', `${isR ? 'empieza a ' : ''}${fmtDist(d)} ${where}`].filter(Boolean).join(' · '), ico: isR ? (cat === 'Sendero' ? '' + ic('hike') + '' : '' + ic('bike') + '') : '' + ic('pin') + '', la: p.la, lo: p.lo, ri: p.ri, km: p.km, cat }; });
  res.cat = catNames.size ? [...catNames].join(', ') : ''; res.total = out.length;
  return res;
}
async function photon(q, { la = SEVILLA[0], lo = SEVILLA[1], bbox = '-7.6,35.9,-1.6,38.8', tag = '', limit = 6 } = {}, signal) {
  const u = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${limit}&lat=${la}&lon=${lo}&bbox=${bbox}${tag ? '&osm_tag=' + encodeURIComponent(tag) : ''}`;
  const r = await fetch(u, { signal }); const j = await r.json();
  return (j.features || []).map(f => { const p = f.properties, [lon, lat] = f.geometry.coordinates;
    const label = [p.name || [p.street, p.housenumber].filter(Boolean).join(' ')].filter(Boolean)[0] || p.city;
    const sub = [p.name && p.street ? p.street + (p.housenumber ? ' ' + p.housenumber : '') : '', p.city || p.county].filter(Boolean).join(', ');
    return { type: 'p', code: `p:${lat.toFixed(5)},${lon.toFixed(5)}`, label, sub: sub || 'Dirección', ico: '' + ic('pin') + '', la: lat, lo: lon, k: p.osm_key + ':' + p.osm_value }; }).filter(x => x.label);
}
async function nominatim(q, signal) {
  const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=es&viewbox=-6.6,37.0,-5.5,37.7&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, { signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(5000)]) : signal }); const j = await r.json();
  return j.map(x => { const a = x.address || {}, la = +x.lat, lo = +x.lon; const name = x.name || x.display_name.split(',')[0];
    return { type: 'p', code: `p:${la.toFixed(5)},${lo.toFixed(5)}`, label: name, sub: x.display_name.split(',').slice(1, 3).join(',').trim(), ico: ic('pin'), la, lo }; });
}
async function searchAddress(q) {
  if (norm(q).length < 4) return [];
  geoCtl?.abort(); geoCtl = new AbortController(); const sig = geoCtl.signal;
  try {
    const town = townIn(q), words = town ? town.rest : norm(q);
    const tag = PLACE_TAGS.find(([re]) => re.test(words))?.[1] || '';
    const near = town ? { la: town.la, lo: town.lo, bbox: [town.lo - .04, town.la - .03, town.lo + .04, town.la + .03].map(x => x.toFixed(4)).join(',') } : {};
    const mineP = searchPois(q).catch(() => []), mine0 = await mineP;
    // con suficientes sitios propios no se espera al buscador externo (a veces va lento)
    const jobs = [mineP, mine0.length >= 5 ? Promise.resolve([]) : photon(q, {}, AbortSignal.any ? AbortSignal.any([sig, AbortSignal.timeout(3500)]) : sig).catch(() => [])];

    const [mine, ph] = await Promise.all(jobs);
    let ph2 = ph;
    if (!ph2.length && !mine.length && /\d|calle|c\/|avda|avenida|plaza|urb/i.test(q)) ph2 = await nominatim(q, sig).catch(() => []);
    const res = mine.concat(ph2.filter(x => !mine.some(m => dist(m.la, m.lo, x.la, x.lo) < 60)));
    // quitar aparcamientos si no se buscan, repetidos y, si hay pueblo, ordenar por cercanía a él
    const wantPark = /parking|aparcamiento/.test(norm(q)), seen = new Set();
    let out = res.filter(x => (wantPark || !/parking|aparcamiento/i.test(x.label) && x.k !== 'amenity:parking') && !seen.has(x.label + '|' + x.code.slice(0, 9)) && seen.add(x.label + '|' + x.code.slice(0, 9)));
    if (town) out = out.filter(x => dist(x.la, x.lo, town.la, town.lo) < 6000);
    out = out.slice(0, 6); out.cat = mine.cat; return out;
    return out.slice(0, 6);
  } catch { return []; }
}
function autocomplete(input, onPick, { withAddress = true, mapAll = false, pickMap = false } = {}) {
  const box = document.createElement('div'); box.className = 'ac-list'; box.hidden = true; input.parentElement.appendChild(box);
  let items = [], addr = [], idx = -1, timer = null;
  const all = () => items.concat(addr);
  const row = (it, i) => `<button type="button" class="ac-item ${i === idx ? 'on' : ''}" data-i="${i}"><span class="ac-ico">${it.modes ? it.modes.map(m => `<span style="color:${MODE[m].color};display:inline-flex;width:16px">${ICON[m]}</span>`).slice(0, 2).join('') : it.ico}</span><span><b>${esc(it.label)}</b><small>${esc(it.sub)}</small></span></button>`;
  const render = () => {
    const L = all(); let h = '', i = 0;
    const sec = (t, arr) => { if (arr.length) { h += `<div class="ac-sec">${t}</div>`; arr.forEach(it => h += row(it, i++)); } };
    sec('Localidades', items.filter(x => x.type === 'n')); sec('Paradas y estaciones', items.filter(x => x.type === 's')); sec('Direcciones y lugares', addr);
    if (mapAll && addr.cat) h += `<a class="ac-item ac-map" href="#/mapa?${qs({ s: input.value })}">${ic('map')} <b>Ver todos en el mapa</b> <span class="muted small">(${esc(addr.cat.toLowerCase())})</span></a>`;
    if (pickMap) h += `<button type="button" class="ac-item ac-pick">${ic('map')} <b>Marcar en el mapa</b> <span class="muted small">(cualquier dirección o punto)</span></button>`;
    box.innerHTML = h; box.hidden = !L.length && !(pickMap && document.activeElement === input);
  };
  if (pickMap) input.addEventListener('focus', () => render());
  const pick = it => { input.value = it.label; items = []; addr = []; box.hidden = true; onPick(it); };
  input.addEventListener('input', () => {
    items = NET ? searchLocal(input.value) : []; addr = []; idx = -1; render(); onPick(null);
    clearTimeout(timer); if (withAddress) timer = setTimeout(async () => { const q = input.value; const a = await searchAddress(q); if (input.value === q) { addr = a; render(); } }, 450);
  });
  input.addEventListener('keydown', e => {
    if (box.hidden) return; const L = all();
    if (e.key === 'ArrowDown') { idx = Math.min(L.length - 1, idx + 1); render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { idx = Math.max(0, idx - 1); render(); e.preventDefault(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (L.length) pick(L[Math.max(0, idx)]); }
    else if (e.key === 'Escape') box.hidden = true;
  });
  box.addEventListener('mousedown', async e => { e.preventDefault();
    if (e.target.closest('.ac-pick')) { box.hidden = true; input.blur(); const p = await pickOnMap({ title: 'Mueve el mapa hasta el sitio' }); if (!p) return; const name = await placeName(p.la, p.lo); pick({ type: 'p', code: `p:${p.la.toFixed(5)},${p.lo.toFixed(5)}`, label: name === 'Mi casa' ? 'Punto del mapa' : name }); return; }
    const m = e.target.closest('.ac-map'); if (m) { location.hash = m.getAttribute('href'); return; } const b = e.target.closest('.ac-item'); if (b) pick(all()[+b.dataset.i]); });
  input.addEventListener('blur', () => setTimeout(() => box.hidden = true, 200));
}
/* ---------- Guardar la casa: ubicación actual o punto elegido en el mapa ---------- */
async function placeName(la, lo) {
  try { const r = await fetch(`https://photon.komoot.io/reverse?lat=${la}&lon=${lo}&lang=default`, { signal: AbortSignal.timeout(5000) }); const p = (await r.json()).features?.[0]?.properties;
    if (p) { const st = [p.street || p.name, p.housenumber].filter(Boolean).join(' '); const town = p.city || p.town || p.village || p.county; if (st) return town ? `${st}, ${town}` : st; } } catch { }
  return 'Mi casa';
}
async function saveHomeAt(la, lo, label) { const name = label || await placeName(la, lo); store.set('home', { code: `p:${la.toFixed(5)},${lo.toFixed(5)}`, label: name }); toast('Casa guardada: ' + name); return name; }
async function homeFromLocation(after) {
  try { toast('Buscando tu ubicación…'); const c = await locate(); await saveHomeAt(c.latitude, c.longitude); after?.(); } catch (e) { toast(e.message || 'No se pudo obtener tu ubicación'); }
}
// Elegir un punto en el mapa (casa, origen, destino…). Devuelve {la, lo} o null si se cancela.
async function pickOnMap({ title = 'Mueve el mapa hasta el sitio', sub = 'El punto queda en el centro de la pantalla. Acércate todo lo que puedas.', ok = 'Elegir aquí', icon = 'pin', start = null } = {}) {
  const L = await getLeaflet();
  return new Promise(resolve => {
    const wrap = document.createElement('div'); wrap.className = 'homepick';
    wrap.innerHTML = `<div class="map mapfs hpmap"></div><div class="hpcross" aria-hidden="true">${ICON[icon]}</div><div class="followpanel"><div class="ftitle">${esc(title)}</div><div class="small muted" style="margin-top:2px">${esc(sub)}</div><div class="row" style="gap:6px;margin-top:10px"><button type="button" class="btn sm" data-a="x">Cancelar</button><button type="button" class="btn sm" data-a="loc">${ic('pin')} Ir a mi ubicación</button><button type="button" class="btn sm pri grow" data-a="ok">${esc(ok)}</button></div></div>`;
    document.body.appendChild(wrap); document.body.classList.add('noscroll');
    const map = L.map($('.hpmap', wrap), { zoomControl: false }).setView(start || SEVILLA, start ? 17 : 13); tiles(L, map); L.control.zoom({ position: 'topright' }).addTo(map);
    if (!start) geoGranted().then(g => g && locate().then(c => map.setView([c.latitude, c.longitude], 16)).catch(() => { }));
    const close = v => { wrap.remove(); document.body.classList.remove('noscroll'); window.removeEventListener('hashchange', onHash); resolve(v); };
    const onHash = () => close(null); window.addEventListener('hashchange', onHash);
    wrap.addEventListener('click', async e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'x') close(null);
      else if (a === 'loc') { try { const c = await locate(); map.setView([c.latitude, c.longitude], 18); } catch (er) { toast(er.message || 'No se pudo obtener tu ubicación'); } }
      else if (a === 'ok') { if (map.getZoom() < 15) { toast('Acércate más para marcar el sitio con precisión'); map.setZoom(16); return; } const c = map.getCenter(); close({ la: c.lat, lo: c.lng }); } });
  });
}
async function pickHomeOnMap(after) {
  const h = store.get('home', null), start = h?.code?.startsWith('p:') ? h.code.slice(2).split(',').map(Number) : null;
  const p = await pickOnMap({ title: 'Mueve el mapa hasta tu casa', sub: 'La casa queda en el centro de la pantalla. Acércate todo lo que puedas.', ok: 'Guardar aquí', icon: 'home', start });
  if (p) { await saveHomeAt(p.la, p.lo); after?.(); }
}
function locate() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('Tu navegador no permite la ubicación'));
    navigator.geolocation.getCurrentPosition(p => res(p.coords), e => rej(new Error(e.code === 1 ? 'Permiso de ubicación denegado' : 'No se pudo obtener tu ubicación')), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  });
}
/* ---------- Precio aproximado (tarifas oficiales del Consorcio por saltos de zona) ---------- */
let TARIFAS = null, ZONE = null;
async function loadFares() {
  if (TARIFAS) return TARIFAS;
  let inter = [], sal = new Map();
  try { const [t, z] = await Promise.all([api('tarifas_interurbanas', { ttl: 7 * DAY }), api('saltos', { ttl: 30 * DAY })]);
    inter = (t.tarifasInterurbanas || []).map(x => ({ bs: +x.bs, t: +x.tarjeta })).filter(x => x.bs > 0);
    (z.saltos || []).forEach(x => { if (+x.saltos >= 0) sal.set(x.origen + '|' + x.destino, +x.saltos); }); } catch { }
  if (!inter.length) inter = [[1.55, .61], [1.70, .64], [1.80, .73], [2.35, 1.01], [3.00, 1.38], [3.80, 1.88]].map(([bs, t]) => ({ bs, t }));
  return TARIFAS = { inter, sal };
}
function zoneOf(i) {
  ZONE ||= new Array(NET.n);
  if (ZONE[i] !== undefined) return ZONE[i];
  const k = NET.stops[i][0], zc = j => { const kk = NET.stops[j][0]; const z = kk[0] === 'c' ? S.parada.get(kk.slice(1))?.idZona : null; return z && z !== 'X' ? z : null; };
  let z = zc(i);
  if (!z) for (const [j, d] of nearestStops(NET.lat[i], NET.lon[i], 6, j => NET.stops[j][0][0] === 'c')) { if (d > 3000) break; z = zc(j); if (z) break; }
  return ZONE[i] = z;
}
function saltosEntre(a, b) { const za = zoneOf(a), zb = zoneOf(b); if (!za || !zb) return null; const v = TARIFAS?.sal.get(za + '|' + zb); return v != null ? v : Math.abs(za.charCodeAt(0) - zb.charCodeAt(0)); }
function legFare(l) {
  const r = NET.routes[l.r], s = saltosEntre(l.stops[0], l.stops[l.stops.length - 1]), I = TARIFAS.inter, c = (a, n) => a[Math.min(n, a.length - 1)];
  if (r.f === 'tussam') return { bs: 1.40, t: .76 };
  if (r.f === 'metro') { const n = Math.min(s ?? 0, 2); return { bs: [1.35, 1.60, 1.80][n], t: [.82, 1.17, 1.37][n] }; }
  if (s == null) return null;
  if (r.f === 'ctas') return c(I, s);
  if (r.f === 'renfe') return { bs: c([1.80, 2.00, 2.70, 3.55, 4.15, 5.30], s), t: c(I, s).t };
  return { other: true };
}
const eur = v => v.toFixed(2).replace('.', ',') + ' €';
function fareText(j) {
  if (!TARIFAS || !NET) return '';
  const legs = (j.parts ? j.parts.flatMap(p => p.j.legs) : j.legs).filter(l => l.type === 'ride');
  let bs = 0, t = 0, other = false, unknown = false;
  for (const l of legs) { const f = legFare(l); if (!f) unknown = true; else if (f.other) other = true; else { bs += f.bs; t += f.t; } }
  if (unknown || (!bs && !other)) return '';
  if (!bs) return '<span class="farelbl">Precio</span> según Renfe/ALSA';
  return `<span class="farelbl">Precio</span> ~${eur(t)} con tarjeta · ${eur(bs)} en billete${other ? ' + Renfe/ALSA' : ''}`;
}

/* ---------- Sevici (bicis públicas de Sevilla, datos de CityBikes) ---------- */
let SEVI = null, seviT = 0;
async function loadSevici() {
  if (SEVI && Date.now() - seviT < 60000) return SEVI;
  const r = await fetch('https://api.citybik.es/v2/networks/sevici?fields=stations'); if (!r.ok) throw new Error('Sevici no responde');
  const d = await r.json(); seviT = Date.now();
  return SEVI = (d.network?.stations || []).map(x => ({ n: nice(String(x.name || '').replace(/^[_\d\s-]+/, '')), la: x.latitude, lo: x.longitude, b: x.free_bikes ?? 0, e: x.empty_slots ?? 0, ok: x.extra?.renting !== false && x.extra?.status !== 'CLOSED' }));
}
function nearestSevi(la, lo, need) {
  let best = null, bd = 600;
  for (const x of SEVI || []) { if (!x.ok || (need === 'b' ? x.b < 1 : x.e < 1)) continue; const d = dist(la, lo, x.la, x.lo); if (d < bd) { bd = d; best = { ...x, d }; } }
  return best;
}
async function fillSevici(root) {
  const els = $$('.sevici', root); if (!els.length) return;
  try { await loadSevici(); } catch { els.forEach(e => e.remove()); return; }
  els.forEach(e => { const [a1, o1, a2, o2] = e.dataset.p.split(',').map(Number); const p = nearestSevi(a1, o1, 'b'), q = nearestSevi(a2, o2, 'e');
    e.innerHTML = p && q ? `${ic('bike')} <b>Sevici:</b> coge una en ${esc(p.n)} (${p.b} bicis, a ${fmtDist(p.d)}) y déjala en ${esc(q.n)} (${q.e} huecos, a ${fmtDist(q.d)} de la parada).` : ''; });
}

/* ---------- Aviso si los horarios no se han actualizado ---------- */
function staleNotice() {
  if (!META?.generated || $('#stale')) return;
  const days = Math.floor((Date.now() - new Date(META.generated).getTime()) / 864e5);
  if (days < 2) return;
  const b = document.createElement('div'); b.id = 'stale'; b.className = 'stale'; b.setAttribute('role', 'status');
  b.innerHTML = `${ic('warn')} Los horarios llevan ${days} días sin actualizarse: puede haber cambios. Confírmalos en las webs oficiales.`;
  $('header.top').after(b);
}

function nearestStops(lat, lon, n = 25, filter) {
  const out = [];
  for (let i = 0; i < NET.n; i++) { if (filter && !filter(i)) continue; out.push([i, dist(lat, lon, NET.lat[i], NET.lon[i])]); }
  return out.sort((a, b) => a[1] - b[1]).slice(0, n);
}

/* Origen/destino → conjunto de paradas con minutos andando */
const ACC = { walk: { mpm: 75, det: 1.3 }, bike: { mpm: 230, det: 1.25 } };
const ACC_DEF = { m: 'walk', r: 15 };
const accRadius = acc => acc.r * ACC[acc.m].mpm / ACC[acc.m].det;
function endpoint(code, label, acc = ACC_DEF) {
  const [t, v] = [code.slice(0, 1), code.slice(2)];
  const A = ACC[acc.m] || ACC.walk, R = accRadius(acc);
  const near = (la, lo, minR = 0) => Router.accessFromPoint(NET, la, lo, Math.max(R, minR), A.mpm, A.det);
  const merge = (m, extra) => { for (const [k, x] of extra) { const c = m.get(k); if (!c || x.w < c.w) m.set(k, x); } return m; };
  const base = { accMode: acc.m };
  if (t === 'n') {
    const m = new Map(); let la = 0, lo = 0, k = 0;
    NET.stops.forEach((s, i) => { if (String(s[4]) === v) { m.set(i, { w: 0, m: 0 }); la += NET.lat[i]; lo += NET.lon[i]; k++; } });
    if (k > 60) {
      // Ciudad grande: usar el centro (si no, "Sevilla" sería cualquier parada de la ciudad, incluso en las afueras)
      const c = CENTROS[v] || [la / k, lo / k];
      return { ...base, access: near(c[0], c[1], 1100), label: (label || nucName(v)) + ' (centro)', kind: 'c', lat: c[0], lon: c[1], big: true };
    }
    if (k) merge(m, near(la / k, lo / k));
    return { ...base, access: m, label: label || nucName(v), kind: 'n', lat: k ? la / k : null, lon: k ? lo / k : null };
  }
  if (t === 's') {
    const i = stopKeyToIdx(v); if (i == null) return null;
    const g = NET.grp[i]; const m = near(NET.lat[i], NET.lon[i], 700);
    for (let j = 0; j < NET.n; j++) if (NET.grp[j] === g) m.set(j, { w: 0, m: 0 });
    return { ...base, access: m, label: label || stopName(i), kind: 's', lat: NET.lat[i], lon: NET.lon[i], stop: i };
  }
  if (t === 'p') {
    const [la, lo] = v.split(',').map(Number);
    if (!inSevillaArea(la, lo)) {
      // Otra provincia: aún sin su transporte urbano → traslado urbano estimado (bus urbano, taxi o a pie) hasta 6 km, ~12 km/h
      let m = Router.accessFromPoint(NET, la, lo, 6000, 200, 1.3);
      if (!m.size) m = Router.accessFromPoint(NET, la, lo, 25000, 400, 1.3);
      return { ...base, access: m, label: label || 'Punto del mapa', kind: 'p', lat: la, lon: lo, urban: true };
    }
    let m = near(la, lo);
    if (m.size < 3 && acc.m === 'walk' && acc.r <= 15) m = near(la, lo, 2000);
    if (m.size < 1) m = near(la, lo, 4500);
    return { ...base, access: m, label: label || 'Punto del mapa', kind: 'p', lat: la, lon: lo };
  }
  return null;
}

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

/* ================== Vista: Ruta (planificador multimodal) ================== */
async function viewRuta(q, rid) {
  setHeader('Ruta Verde', false);
  main.innerHTML = `<div class="hero"><h2 class="hero-t">¿A dónde quieres ir?</h2><p>Tu ruta en transporte público por Sevilla y su área</p></div><div class="card">${spinner('Cargando la red de transporte…')}</div>`;
  await loadNet(); if (rid !== renderId) return;
  let O = q.o ? { code: q.o, label: q.ol || '' } : null, D = q.d ? { code: q.d, label: q.dl || '' } : null, V = q.v ? { code: q.v, label: q.vl || '' } : null;
  const mode = q.m === 'llegar' ? 'llegar' : q.m === 'sin' ? 'sin' : 'salir', stay = Math.max(0, +(q.vs || 0));
  const accSaved = store.get('acc', ACC_DEF);
  const acc = { m: q.ac === 'bike' || q.ac === 'walk' ? q.ac : accSaved.m, r: [10, 15, 20, 30, 45, 60, 90].includes(+q.ar) ? +q.ar : accSaved.r };
  const labelOf = x => { if (!x) return ''; if (x.label) return x.label; const e = endpoint(x.code); return e?.label || ''; };
  const dates = Object.keys(META.days).filter(d => d >= isoToday());
  const fecha = q.f && (META.days[q.f] || q.f >= isoToday()) ? q.f : isoToday();
  const ahora = !q.h;
  const hora = q.h || fmt(q.m === 'llegar' ? Math.min(1439, nowMin() + 60) : nowMin());
  const recent = store.get('recentRoutes', []);
  if (!O) O = { code: 'loc', label: 'Mi ubicación' };
  main.innerHTML = `
  <div class="hero"><h2 class="hero-t">¿A dónde quieres ir?</h2><p>Tu ruta en transporte público por Sevilla y su área</p></div>
  <form class="card" id="f" autocomplete="off">
    <div class="field"><input type="text" id="d" class="bigin" placeholder="Un sitio, calle, parada o pueblo" value="${esc(labelOf(D))}" aria-label="Destino"></div>
    <div class="fromrow"><span class="lbl" style="margin:0">Desde</span><div class="field" style="flex:1"><input type="text" id="o" placeholder="Pueblo, parada o dirección" value="${esc(labelOf(O))}" aria-label="Origen"><button type="button" class="btn icon" id="lo" title="Mi ubicación" aria-label="Usar mi ubicación como origen">${ic('pin')}</button></div><button type="button" class="swap2" id="sw" title="Intercambiar" aria-label="Intercambiar origen y destino">⇅</button></div>
    <div class="acclbl">Cómo llegas a la parada y desde la última (tiempo máximo)</div><div class="fromrow accsel"><input type="hidden" id="acm" value="${acc.m}"><div class="seg accmode" role="radiogroup" aria-label="Cómo llegas a la parada">${[['walk', 'Andando'], ['bike', 'En bici']].map(([v, t]) => `<button type="button" role="radio" data-am="${v}" aria-checked="${acc.m === v}" class="${acc.m === v ? 'on' : ''}">${ic(v)} ${t}</button>`).join('')}</div><select id="acr" aria-label="Distancia máxima hasta la parada">${[10, 15, 20, 30, 45, 60, 90].map(r => `<option value="${r}" ${r === acc.r ? 'selected' : ''}>${r} min</option>`).join('')}</select></div>
    <div id="viarow" ${V ? '' : 'hidden'}>
      <div class="fromrow"><span class="lbl" style="margin:0">Parada</span><div class="field" style="flex:1"><input type="text" id="v" placeholder="Sitio intermedio (opcional)" value="${esc(labelOf(V))}" aria-label="Parada intermedia"></div><button type="button" class="swap2" id="vx" title="Quitar parada" aria-label="Quitar parada intermedia">✕</button></div>
      <div class="fromrow"><span class="lbl" style="margin:0">Me quedo</span><select id="vs" aria-label="Tiempo en la parada intermedia">${[0, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240].map(m => `<option value="${m}" ${m === stay ? 'selected' : ''}>${m ? fmtDur(m) : 'Sin parar (solo paso)'}</option>`).join('')}</select></div>
    </div>
    <button type="button" class="linkbtn" id="vadd" ${V ? 'hidden' : ''}>＋ Añadir una parada intermedia</button>
    <div class="seg" style="margin:10px 0 0" role="radiogroup"><button type="button" data-mo="salir" class="${mode === 'salir' ? 'on' : ''}">Salir a las</button><button type="button" data-mo="llegar" class="${mode === 'llegar' ? 'on' : ''}">Llegar antes de</button><button type="button" data-mo="sin" class="${mode === 'sin' ? 'on' : ''}">Sin hora</button></div>
    <div class="whenbar">
      <select id="fe" aria-label="Día">${(dates.includes(fecha) ? dates : [fecha, ...dates]).map(d => `<option value="${d}" ${d === fecha ? 'selected' : ''}>${dateLabel(d)}</option>`).join('')}</select>
      <input type="time" id="h" value="${esc(hora)}" aria-label="Hora de salida">
    </div>
    <div id="locmsg" class="small muted" style="margin-top:6px"></div>
    <button class="btn pri block" style="margin-top:10px">Cómo llegar</button>
  </form>
  <div id="res"></div>`;
  autocomplete($('#o'), it => O = it, { pickMap: true }); $$('.accmode [data-am]').forEach(b => b.onclick = () => { $('#acm').value = b.dataset.am; $$('.accmode [data-am]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); });
  autocomplete($('#d'), it => D = it, { mapAll: true, pickMap: true }); autocomplete($('#v'), it => V = it, { pickMap: true });
  let curMode = mode;
  const syncMode = () => { $('#h').hidden = curMode === 'sin'; $('#fe').style.flex = curMode === 'sin' ? '1' : ''; };
  $$('[data-mo]').forEach(b => b.onclick = () => { curMode = b.dataset.mo; $$('[data-mo]').forEach(x => x.classList.toggle('on', x === b)); syncMode(); });
  syncMode();
  $('#vadd').onclick = () => { $('#viarow').hidden = false; $('#vadd').hidden = true; $('#v').focus(); };
  $('#vx').onclick = () => { V = null; $('#v').value = ''; $('#viarow').hidden = true; $('#vadd').hidden = false; };
  $('#o').addEventListener('focus', e => { if (O && O.code === 'loc') e.target.select(); });
  $('#sw').onclick = () => { [O, D] = [D, O]; $('#o').value = labelOf(O); $('#d').value = labelOf(D); };
  const msg = $('#locmsg');
  const useLoc = async () => {
    msg.textContent = 'Buscando tu ubicación…';
    const c = await locate(); const it = { code: `p:${c.latitude.toFixed(5)},${c.longitude.toFixed(5)}`, label: 'Mi ubicación' };
    const [n] = nearestStops(c.latitude, c.longitude, 1); msg.textContent = n ? `Parada más cercana: ${stopName(n[0])}, a ${fmtDist(n[1])}.` : '';
    return it;
  };
  $('#lo').onclick = async () => { try { O = await useLoc(); $('#o').value = O.label; } catch (e) { msg.textContent = e.message; } };
  $('#f').onsubmit = async e => {
    e.preventDefault();
    if (!D) { toast($('#d').value ? 'Elige el destino de la lista' : 'Escribe a dónde quieres ir'); $('#d').focus(); return; }
    if (!O || (O.code !== 'loc' && !$('#o').value)) { toast('Elige desde dónde sales'); $('#o').focus(); return; }
    if (O.code === 'loc') { try { O = await useLoc(); } catch (er) { msg.textContent = er.message + '. Escribe desde dónde sales.'; $('#o').value = ''; O = null; $('#o').focus(); return; } }
    const hv = $('#h').value, fv = $('#fe').value;
    const nacc = { m: $('#acm').value, r: +$('#acr').value }; store.set('acc', nacc);
    if ($('#v').value && !V) { toast('Elige la parada intermedia de la lista'); $('#v').focus(); return; }
    if (!$('#v').value) V = null;
    const nq = { o: O.code, ol: O.code.startsWith('p:') ? O.label : '', d: D.code, dl: D.code.startsWith('p:') ? D.label : '', v: V?.code || '', vl: V && V.code.startsWith('p:') ? V.label : '', vs: V ? $('#vs').value : '', m: curMode === 'salir' ? '' : curMode, ac: nacc.m === ACC_DEF.m ? '' : nacc.m, ar: nacc.r === ACC_DEF.r ? '' : nacc.r, f: fv === isoToday() ? '' : fv, h: curMode === 'sin' || (curMode === 'salir' && fv === isoToday() && hv === fmt(nowMin())) ? '' : hv };
    const label = `${O.label} → ${V ? V.label + ' → ' : ''}${D.label}`;
    if (O.label !== 'Mi ubicación') { const rec = store.get('recentRoutes', []).filter(r => r.label !== label); rec.unshift({ label, q: { o: nq.o, ol: nq.ol, d: nq.d, dl: nq.dl, v: nq.v, vl: nq.vl, vs: nq.vs } }); store.set('recentRoutes', rec.slice(0, 8)); }
    else { const rec = store.get('recentDest', []).filter(r => r.code !== D.code); rec.unshift({ code: D.code, label: D.label }); store.set('recentDest', rec.slice(0, 6)); }
    go('ruta', nq);
  };
  const res = $('#res');
  if (O && D && O.code !== 'loc') { await runPlan(O, D, V, stay, fecha, toMin(hora), mode, ahora, res, rid, acc); return; }
  const rdest = store.get('recentDest', []), home = store.get('home', null);
  res.innerHTML = `<div class="card"><div class="hdr"><div class="grow"><h2>${ic('home')} ${home ? 'Volver a casa' : 'Tu casa'}</h2><div class="small muted">${home ? esc(home.label) : 'Guárdala y, con un toque, tendrás la vuelta desde donde estés.'}</div></div>${home ? '<button class="btn" id="gohome" type="button">A casa ›</button>' : ''}</div>${home ? '' : `<div class="row" style="gap:6px;margin-top:10px;flex-wrap:wrap"><button type="button" class="btn sm" id="hloc">${ic('pin')} Estoy en casa: usar mi ubicación</button><button type="button" class="btn sm" id="hmap">${ic('map')} Elegir en el mapa</button></div><div class="tiny muted" style="margin-top:6px">También puedes buscar tu calle como destino y tocar ${ic('home')} en el resultado.</div>`}</div><div id="lastc"></div>` + (rdest.length ? `<div class="card"><h2>Destinos recientes</h2><div class="chips">${rdest.map(r => `<button class="chipbtn" data-code="${esc(r.code)}" data-label="${esc(r.label)}">${esc(r.label)}</button>`).join('')}</div></div>` : '') + (recent.length ? `<div class="card"><h2>Recientes</h2><div class="list">${recent.map(r => `<a class="li" href="#/ruta?${esc(qs(r.q))}"><span class="ac-ico">${ic('clock')}</span><span class="grow title">${esc(r.label)}</span><span class="chev">›</span></a>`).join('')}</div></div>` : '')
    + `<div class="card"><h2>¿Cómo funciona?</h2><div class="small muted">Escribe el sitio al que vas: un hospital, una universidad, una calle, una parada o un pueblo. Por defecto sales desde tu ubicación, pero puedes cambiarlo. Te propongo rutas combinando buses del Consorcio, TUSSAM, Metro y Cercanías, con transbordos, tramos a pie y mapa.</div>
      <div class="chips" style="margin-top:10px">${[['Gelves → Alcalá de Guadaíra', 'GELVES', 'ALCALÁ DE GUADAÍRA'], ['Dos Hermanas → Sevilla', 'DOS HERMANAS', 'SEVILLA']].map(([t, a, b]) => { const ia = Object.entries(NET.nucleos).find(([, v]) => norm(v[0]) === norm(a))?.[0], ib = Object.entries(NET.nucleos).find(([, v]) => norm(v[0]) === norm(b))?.[0]; return ia && ib ? `<a class="chipbtn" href="#/ruta?o=n:${ia}&d=n:${ib}">${t}</a>` : ''; }).join('')}</div></div>`
    + dataFooter();
  $$('[data-code]', res).forEach(b => b.onclick = () => { D = { code: b.dataset.code, label: b.dataset.label }; $('#d').value = D.label; $('#f').requestSubmit(); });
  const redo = () => route();
  if (!home) { $('#hloc', res).onclick = () => homeFromLocation(redo); $('#hmap', res).onclick = () => pickHomeOnMap(redo); }
  if (home) $('#gohome', res).onclick = () => { D = { ...home }; $('#d').value = home.label; O = { code: 'loc', label: 'Mi ubicación' }; $('#o').value = 'Mi ubicación'; $('#f').requestSubmit(); };
  lastCard($('#lastc', res), rid, home).catch(e => console.warn('últimos', e));
}

/* Últimos de hoy: para tu casa (desde donde estás) y tus rutas favoritas */
async function lastCard(el, rid, home) {
  const items = [];
  if (home && await geoGranted()) { try { const c = await locate(); items.push({ label: 'A casa', o: `p:${c.latitude.toFixed(5)},${c.longitude.toFixed(5)}`, ol: 'Mi ubicación', d: home.code, dl: home.code.startsWith('p:') ? home.label : '' }); } catch { } }
  favs().rutas.filter(t => t.q && t.q.o && t.q.d && !t.q.v && t.q.o !== 'loc').slice(0, 3).forEach(t => items.push({ label: t.label, ...t.q }));
  if (!items.length || rid !== renderId) return;
  el.innerHTML = `<div class="card"><h2>${ic('clock')} Últimos de hoy</h2><div class="list" id="lastl"><div class="small muted" style="padding:6px 0">Calculando…</div></div><div class="small muted" style="margin-top:6px">Horario programado: deja margen.</div></div>`;
  const day = await loadDay(isoToday()), now = nowMin(), acc = store.get('acc', ACC_DEF), rows = [];
  for (const it of items) {
    try {
      const [A, B] = await Promise.all([resolveEndpoint(it.o, it.ol, acc), resolveEndpoint(it.d, it.dl, endAcc(acc))]);
      if (rid !== renderId) return; if (!A || !B || !A.access.size || !B.access.size) continue;
      splitAccess(A, B);
      const last = lastTrip(day.D, A, B, Math.max(0, now - 30));
      const href = '#/ruta?' + qs({ o: it.o, ol: it.ol, d: it.d, dl: it.dl, m: 'sin' });
      const left = last ? last.dep - now : null;
      const sub = !last || left < 0 ? 'Hoy ya no queda ninguno · mira los primeros de mañana' : `Último: sale a las ${fmt(last.dep)} (${left <= 0 ? 'ahora' : 'en ' + fmtDur(left)}) · ${esc([...new Set((last.parts || [{ j: last }]).flatMap(p => p.j.legs).filter(l => l.type === 'ride').map(l => NET.routes[l.r].n))].join(' + '))}`;
      rows.push(`<a class="li" href="${href}"><span class="ac-ico">${!last || left < 0 ? '' + ic('moon') + '' : left <= 60 ? '' + ic('warn') + '' : '' + ic('clock') + ''}</span><span class="grow"><span class="title">${esc(it.label)}</span><span class="sub${last && left >= 0 && left <= 60 ? ' warnt' : ''}">${sub}</span></span><span class="chev">›</span></a>`);
    } catch { }
  }
  const l = $('#lastl', el); if (l) { if (rows.length) l.innerHTML = rows.join(''); else el.innerHTML = ''; }
}
function dataFooter(iso) {
  if (!META) return '';
  const g = META.generated ? new Date(META.generated) : null;
  const est = iso ? dateFile(iso)?.est || [] : [];
  const lbl = { ctas: 'Consorcio', tussam: 'TUSSAM', metro: 'Metro', renfe: 'Cercanías', renfeld: 'trenes de Renfe', alsa: 'ALSA', todo: 'todos' };
  return `<footer class="foot">${est.length ? `<div class="note" style="text-align:left">Horario estimado para ${est.map(e => lbl[e] || e).join(', ')}: los datos oficiales aún no cubren esta fecha y se usa el último ${est.includes('todo') ? 'disponible del mismo día de la semana' : 'mismo día de la semana publicado'}.</div>` : ''}
    Horarios actualizados ${g ? 'el ' + g.toLocaleDateString('es-ES') + ' a las ' + g.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : ''} con datos abiertos del Consorcio de Transportes, TUSSAM, Metro de Sevilla, Renfe y ALSA. Horarios programados, no en tiempo real.<br>Ruta Verde es una app no oficial, creada por un amante de la naturaleza y del transporte público · <a href="#/mas">enlaces oficiales y taxi</a></footer>`;
}

/* Localidad sin paradas propias (p. ej. Utrera, fuera de la zona del Consorcio): buscarla en el mapa */
async function geocodeTown(name) {
  for (const extra of ['&osm_tag=place', '']) {
    try {
      const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(name)}&limit=1${extra}&bbox=-7.6,35.9,-1.6,38.8`);
      const f = (await r.json()).features?.[0]; if (f) { const [lo, la] = f.geometry.coordinates; return [la, lo]; }
    } catch { }
  }
  return null;
}
async function resolveEndpoint(code, label, acc) {
  let e = endpoint(code, label, acc);
  if (e && e.kind === 'n' && e.access.size < 1) {
    const g = await geocodeTown(e.label);
    if (g) { const p = endpoint(`p:${g[0].toFixed(5)},${g[1].toFixed(5)}`, e.label, acc); if (p) { p.kind = 'p'; p.town = true; e = p; } }
  }
  return e;
}
/* Ruta con parada intermedia: tramo 1 hasta V, estancia, tramo 2 hasta B */
function planVia(D, A, V, B, stay, from, n) {
  const l1 = Router.plan(NET, D, A.access, V.access, from, { options: n });
  const seen = new Map();
  for (const j1 of l1) {
    const j2 = Router.plan(NET, D, V.access, B.access, j1.arr + stay, { options: 1 })[0];
    if (!j2) continue;
    const c = { parts: [{ j: j1, A, B: V }, { j: j2, A: V, B }], legs: [...j1.legs, { type: 'via', label: V.label, stay, at: j1.arr, leave: j2.dep }, ...j2.legs], dep: j1.dep, arr: j2.arr, rides: j1.rides + j2.rides, walk: j1.walk + j2.walk, sig: j1.sig + '#' + j2.sig };
    const k = j2.sig; if (!seen.has(k) || seen.get(k).dep < c.dep) seen.set(k, c);
  }
  return [...seen.values()].sort((a, b) => a.dep - b.dep);
}
function searchTrips(D, A, B, V, stay, t, mode, n = 5) {
  const run = (from, k, horizon) => V ? planVia(D, A, V, B, stay, from, k) : Router.plan(NET, D, A.access, B.access, from, { options: k, horizon });
  if (mode !== 'llegar') return run(t, n, 300);
  // «Llegar antes de»: buscar hacia atrás y quedarse con las que llegan a tiempo, las que salen más tarde
  let ok = [];
  for (const back of [150, 300, 600, 1000]) {
    const start = Math.max(0, t - back);
    ok = run(start, 14, back + 30).filter(j => j.arr <= t);
    if (ok.length >= 3 || start === 0) break;
  }
  return ok.slice(-n);
}

// Última salida del día: avanzar como «Más tarde» hasta que no haya más
function lastTrip(D, A, B, from) {
  let t = from, last = null;
  for (let k = 0; k < 14; k++) { const o = searchTrips(D, A, B, null, 0, t, 'salir', 5).filter(j => j.dep >= t); if (!o.length) break; last = o.reduce((a, b) => b.dep > a.dep ? b : a); t = last.dep + 1; }
  return last;
}
async function runPlan(O, D, V, stay, fecha, from, mode, ahora, out, rid, acc = ACC_DEF) {
  out.innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  const [A, B, Vv] = await Promise.all([resolveEndpoint(O.code, O.label, acc), resolveEndpoint(D.code, D.label, endAcc(acc)), V ? resolveEndpoint(V.code, V.label) : null]);
  if (rid !== renderId) return;
  if (!A || !B || (V && !Vv)) { out.innerHTML = '<div class="card note">No reconozco el origen, el destino o la parada intermedia. Vuelve a elegirlos de la lista.</div>'; return; }
  const empty = [A, B, Vv].filter(Boolean).find(x => !x.access.size);
  if (empty) { out.innerHTML = `<div class="card note">No hay paradas de transporte público cerca de ${esc(empty.label)}. Prueba con una calle o una parada concreta.</div>`; return; }
  const overlap = Vv ? 0 : splitAccess(A, B);
  const [day] = await Promise.all([loadDay(fecha), loadFares().catch(() => null)]); if (rid !== renderId) return;
  const isTodayF = fecha === isoToday();
  // Si es «salir ahora», incluir también las salidas de los últimos 25 min: el bus puede ir con retraso
  const back = mode === 'salir' && ahora && isTodayF ? 20 : 0;
  const nextIso = (() => { const nd = parseIso(fecha); nd.setDate(nd.getDate() + 1); return isoDate(nd); })();
  let opts;
  if (mode === 'sin') {
    // Sin hora: los últimos que han salido, los que quedan y, si quedan pocos, los primeros del día siguiente
    const ref = isTodayF ? nowMin() : 4 * 60;
    const past = isTodayF ? searchTrips(day.D, A, B, Vv, stay, Math.max(0, ref - 300), 'salir', 14).filter(j => j.dep < ref).slice(-2).map(j => ({ ...j, grp: 'past' })) : [];
    const fut = searchTrips(day.D, A, B, Vv, stay, ref, 'salir', 5).filter(j => j.dep >= ref).map(j => ({ ...j, grp: 'fut' }));
    let tom = [];
    if (fut.length < 3) { try { const d2 = await loadDay(nextIso); tom = searchTrips(d2.D, A, B, Vv, stay, 4 * 60, 'salir', 3).map(j => ({ ...j, grp: 'tom' })); } catch { } }
    if (rid !== renderId) return;
    opts = past.concat(fut, tom);
  } else opts = searchTrips(day.D, A, B, Vv, stay, Math.max(0, from - back), mode, back ? 6 : 5);
  if (back) { const past = opts.filter(j => j.dep < from), fut = opts.filter(j => j.dep >= from); opts = past.slice(-2).concat(fut.slice(0, 5)); }
  if (mode === 'llegar' && isTodayF) opts = opts.filter(j => j.dep >= nowMin() - 20);
  opts.forEach(j => { const ps = j.parts || [{ j, A, B }]; const f = ps[0].j.legs[0], l = ps[ps.length - 1].j.legs.at(-1);
    if (A.urban && f && f.type === 'walk' && f.first && f.w > 0) f.urban = true; if (B.urban && l && l.type === 'walk' && l.final && l.w > 0) l.urban = true; });
  markBike(opts, A, B);
  const title = `${A.label} → ${Vv ? Vv.label + ' → ' : ''}${B.label}`;
  const nq = { o: O.code, ol: O.code.startsWith('p:') ? A.label : '', d: D.code, dl: D.code.startsWith('p:') ? B.label : '', v: V ? V.code : '', vl: V && V.code.startsWith('p:') ? Vv.label : '', vs: V ? stay : '' };
  const favKey = O.code + '>' + (V ? V.code + '>' : '') + D.code;
  const direct = !Vv && A.lat != null && B.lat != null && A.kind !== 'n' && B.kind !== 'n' && !A.big && !B.big ? dist(A.lat, A.lon, B.lat, B.lon) : null;
  const sub = mode === 'llegar' ? `llegada antes de las ${fmt(from)}` : mode === 'sin' ? (isTodayF ? 'sin hora: últimos, próximos y primeros de mañana' : 'sin hora: primeros del día') : `salida desde las ${fmt(from)}`;
  out.innerHTML = `<div class="card"><div class="hdr"><div class="grow"><h2>${esc(title)}</h2><div class="small muted">${dateLabel(fecha)} · ${sub}${Vv ? ` · ${stay ? fmtDur(stay) + ' en ' + esc(Vv.label) : 'parada en ' + esc(Vv.label)}` : ''}</div>${[A, B, Vv].some(x => x && x.big) ? `<div class="info small">Para ${esc([A, B, Vv].filter(x => x && x.big).map(x => x.label.replace(' (centro)', '')).join(' y '))} calculo hasta el centro. Escribe una calle, barrio, parada o sitio para afinar.</div>` : ''}</div><span id="star"></span></div><div class="actions" id="acts0" style="margin:0 0 8px"></div><div id="opts"></div><div class="actions" id="acts"></div></div><div id="extra"></div>${dataFooter(fecha)}`;
  $('#star', out).appendChild(starBtn('rutas', { key: favKey, label: title, q: nq }));
  if (!Vv) { const hb = document.createElement('button'); hb.className = 'star homebtn'; hb.type = 'button'; const isHome = () => store.get('home', null)?.code === D.code;
    const upd = () => { hb.innerHTML = ICON.home; hb.classList.toggle('on', isHome()); hb.title = isHome() ? 'Es tu casa (toca para quitarla)' : 'Guardar el destino como mi casa'; hb.setAttribute('aria-label', hb.title); };
    hb.onclick = e => { e.preventDefault(); if (isHome()) { store.set('home', null); toast('Casa quitada'); } else { store.set('home', { code: D.code, label: B.label.replace(' (centro)', '') }); toast('Guardado como tu casa'); } upd(); }; upd(); $('#star', out).prepend(hb); }
  const list = $('#opts', out);
  // Ir directamente andando o en bici si está a tiro
  const dd = !Vv && A.lat != null && B.lat != null && !A.urban && !B.urban ? dist(A.lat, A.lon, B.lat, B.lon) : null;
  const gm = x => x.kind === 'n' || x.big ? encodeURIComponent(x.label.replace(' (centro)', '') + ', Sevilla') : `${x.lat},${x.lon}`;
  let dirOpt = null;
  if (dd != null) {
    const am = acc.m === 'bike' ? 'bike' : 'walk', mins = Math.round(dd * ACC[am].det / ACC[am].mpm);
    if (mins <= acc.r || overlap || (am === 'bike' && mins <= 60) || (am === 'walk' && direct != null && direct < 2200)) dirOpt = { am, mins: am === 'walk' && direct != null ? Router.walkMin(direct) : mins, m: Math.round(dd * ACC[am].det) };
  }
  if (dirOpt && mode !== 'sin') { const lim = dirOpt.mins; const keep = opts.filter(j => j.arr - j.dep < lim); if (keep.length || dirOpt.am === 'bike') opts = keep; }
  const renderAll = () => {
    list.innerHTML = (dirOpt ? `<div class="opt"><div class="sum" style="padding:12px 14px"><div class="times"><span class="walkchip${dirOpt.am === 'bike' ? ' bike' : ''}" style="font-size:15px">${dirOpt.am === 'bike' ? ICON.bike + ' Directo en bici' : ICON.walk + ' Directo andando'}</span><span class="dur">${fmtDur(dirOpt.mins)}</span></div><div class="small muted">~${fmtDist(dirOpt.m)} · sin esperas ni transbordos · <a href="https://www.google.com/maps/dir/?api=1&origin=${gm(A)}&destination=${gm(B)}&travelmode=${dirOpt.am === 'bike' ? 'bicycling' : 'walking'}" target="_blank" rel="noopener">abrir en Google Maps ↗</a></div></div></div>` : '')
      + (opts.length || dirOpt ? opts.map((j, i) => (mode === 'sin' && (i === 0 || opts[i - 1].grp !== j.grp) ? `<h3 class="grp">${j.grp === 'past' ? 'Últimos que han salido hoy' : j.grp === 'tom' ? (opts.some(o => o.grp === 'fut') ? 'Y los primeros de ' : 'Hoy ya no hay más. Primeros de ') + esc(dateLabel(nextIso).toLowerCase()) : isTodayF ? 'Próximos hoy' : 'Primeros de ' + esc(dateLabel(fecha).toLowerCase())}</h3>` : '') + optCard(j, i, isTodayF && j.grp !== 'tom')).join('') : `<div class="note"><b>Fuera de horario.</b> No encuentro ninguna combinación ${mode === 'llegar' ? 'que llegue antes de las ' + fmt(from) : 'desde las ' + fmt(from)} ${dateLabel(fecha).toLowerCase()}.<div id="tmw" style="margin-top:6px"></div></div>`);
    $$('.opt[data-i]', list).forEach(el => { $('.sum', el).onclick = () => toggleOpt(el, opts[+el.dataset.i], A, B, rid); });
  };
  renderAll();
  if (opts.length) { const firstFut = opts.findIndex(j => j.grp === 'tom' || !(isTodayF && j.dep < nowMin())); const k = firstFut < 0 ? 0 : firstFut; toggleOpt($$('.opt[data-i]', list)[k], opts[k], A, B, rid); }
  let walkCard = false;
  const late = mode === 'salir' && (!opts.length || opts.filter(j => j.dep >= from)[0]?.dep - from >= 60);
  if (late || !opts.length) {
    if (!areaOf(A.lat, A.lon)) $('#extra', out).insertAdjacentHTML('beforeend', taxiCard('¿No hay autobuses o tienes que esperar demasiado?', A.lat, A.lon, opts.length ? 'El próximo sale dentro de 1 hora o más. ¿Quieres pedir un taxi?' : 'No encuentro transporte público para este viaje. ¿Quieres pedir un taxi?'));
    if (!opts.length && dd != null && !A.urban && !B.urban) { walkCard = true; const wm = Math.round(dd * ACC.walk.det / ACC.walk.mpm), bm = Math.round(dd * ACC.bike.det / ACC.bike.mpm), u = m => `https://www.google.com/maps/dir/?api=1&origin=${gm(A)}&destination=${gm(B)}&travelmode=${m}`;
      $('#extra', out).insertAdjacentHTML('beforeend', `<div class="card"><h2>¿Quieres ver cómo llegar andando o en bici?</h2><div class="list">${wm <= 240 ? `<a class="li" href="${u('walking')}" target="_blank" rel="noopener"><span class="ac-ico">${ic('walk')}</span><span class="grow"><span class="title">Andando: ${fmtDur(wm)}</span><span class="sub">~${fmtDist(Math.round(dd * ACC.walk.det))} · ruta en Google Maps</span></span><span class="chev">↗</span></a>` : ''}<a class="li" href="${u('bicycling')}" target="_blank" rel="noopener"><span class="ac-ico">${ic('bike')}</span><span class="grow"><span class="title">En bici: ${fmtDur(bm)}</span><span class="sub">~${fmtDist(Math.round(dd * ACC.bike.det))} · ruta en Google Maps</span></span><span class="chev">↗</span></a></div><div class="tiny muted" style="margin-top:6px">Tiempos aproximados; Google Maps te da el camino exacto.</div></div>`); }
    if (!opts.length && mode !== 'llegar') {
      const nd = parseIso(fecha); nd.setDate(nd.getDate() + 1); const next = isoDate(nd);
      loadDay(next).then(d2 => { const o2 = searchTrips(d2.D, A, B, Vv, stay, 4 * 60, 'salir', 1); const t = $('#tmw', out); if (!t) return;
        t.innerHTML = o2.length ? `La primera opción ${dateLabel(next).toLowerCase()} sale a las <b>${fmt(o2[0].dep)}</b> y llega a las ${fmt(o2[0].arr)}. <a href="#/ruta?${qs({ ...nq, f: next, h: '04:00' })}">Ver rutas de ${esc(dateLabel(next).toLowerCase())} ›</a>` : ''; }).catch(() => { });
    }
  }
  const btn = (txt, fn) => { const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = txt; b.onclick = fn; return b; };
  const merge = extra => { const sigs = new Set(opts.map(o => o.sig)); const add = extra.filter(e => !sigs.has(e.sig)); opts = opts.concat(add).sort((a, b) => a.dep - b.dep); renderAll(); return add.length; };
  const earlier = btn('‹ Antes', () => { const f = opts[0]; if (!f) return; const ex = searchTrips(day.D, A, B, Vv, stay, Math.max(0, f.dep - 90), 'salir', 6).filter(j => j.dep < f.dep); if (!merge(ex)) toast('No hay salidas anteriores'); });
  const later = btn('Más tarde ›', () => { const l = opts[opts.length - 1]; if (!l) return; if (!merge(searchTrips(day.D, A, B, Vv, stay, l.dep + 1, 'salir', 4))) toast('No hay más salidas ese día'); });
  const pdf = btn('⬇︎ PDF', () => pdfRuta(title, dateLabel(fecha), opts).catch(e => toast(e.message)));
  const sh = btn('Compartir', () => share(title));
  if (opts.length) { if (mode !== 'sin') { $('#acts0', out).append(earlier); $('#acts', out).append(later); } $('#acts', out).append(pdf, sh); }
  if (opts.length && $('.fare', out)) $('#acts', out).insertAdjacentHTML('afterend', '<div class="tiny muted" style="margin-top:6px">Precio aproximado: suma de cada tramo con las tarifas oficiales del Consorcio por saltos de zona. Con la tarjeta, los transbordos pueden salir más baratos.</div>');
  if (mode === 'sin' && !opts.some(j => j.grp === 'fut') && isTodayF) $('#extra', out).insertAdjacentHTML('beforeend', taxiCard('¿No hay autobuses o tienes que esperar demasiado?', A.lat, A.lon, 'Hoy ya no queda transporte público para este viaje. ¿Quieres pedir un taxi?'));
  // Otras provincias: aviso de que la zona está en preparación, con enlaces oficiales
  const aA = areaOf(A.lat, A.lon), aB = areaOf(B.lat, B.lon);
  if (aB) $('#extra', out).insertAdjacentHTML('afterbegin', areaCard(aB, 'Destino'));
  if (aA && aA !== aB) $('#extra', out).insertAdjacentHTML('afterbegin', areaCard(aA, 'Origen'));
  // ¿Sin opciones buenas? Proponer paradas más lejanas o la bici
  const firstF = opts.find(j => !(isTodayF && j.dep < nowMin()));
  const lateHour = (isTodayF ? Math.max(from, nowMin()) : from) >= 21 * 60;
  if (mode !== 'llegar' && !A.urban && !B.urban && !Vv && (!firstF || firstF.dep - from > 40 || lateHour) && !(acc.m === 'walk' && acc.r >= 90)) {
    const cur = parseHash().q; const link = o => '#/ruta?' + qs({ ...cur, ...o });
    const cands = [45, 60, 90].filter(r => acc.m !== 'walk' || r > acc.r).slice(acc.m === 'walk' && acc.r >= 45 ? 0 : 1);
    const ref = Math.max(from, isTodayF ? nowMin() : 0), bestArr = firstF ? firstF.arr : Infinity;
    const box = document.createElement('div'); box.className = 'card';
    box.innerHTML = `<h2>${lateHour ? '' + ic('moon') + ' Si se te pasa el último' : '¿Muy tarde o sin opciones?'}</h2><div class="small muted">Metro, tren o bus hasta lo más cerca posible y el resto andando (p. ej. del metro de Cavaleri o San Juan Bajo a Gelves, o desde Triana por el Puente de Hierro).</div><div class="list" id="altacts"><div class="small muted" style="padding:8px 0">Buscando…</div></div>`;
    $('#extra', out).prepend(box);
    setTimeout(async () => {
      const rows = [], seen = new Set(); let hasLast = false;
      const wD = dd != null ? Math.round(dd * ACC.walk.det / ACC.walk.mpm) : Infinity;
      const row = (x, tag, r) => { const ps = x.parts || [{ j: x }], ls = ps.flatMap(p => p.j.legs), rides = ls.filter(l => l.type === 'ride').map(l => NET.routes[l.r].n), w = ls.at(-1)?.type === 'walk' ? ls.at(-1).w : 0;
        const k = x.dep + '|' + x.arr; if (seen.has(k)) return; seen.add(k);
        rows.push(`<a class="li" href="${link({ ac: 'walk', ar: r, m: tag === 'last' ? 'sin' : '' })}"><span class="ac-ico">${tag === 'last' ? '' + ic('moon') + '' : '' + ic('walk') + ''}</span><span class="grow"><span class="title">${tag === 'last' ? 'Última posible' : 'Próxima'}: ${fmt(x.dep)} → ${fmt(x.arr)}</span><span class="sub">${esc(rides.join(' + '))}${w ? ` y ${fmtDur(w)} andando` : ''}</span></span><span class="chev">›</span></a>`); };
      for (const r of cands) {
        try {
          const B2 = await resolveEndpoint(D.code, D.label, { m: 'walk', r }), A2 = await resolveEndpoint(O.code, O.label, acc.m === 'bike' ? acc : { m: 'walk', r: Math.max(acc.r, 15) });
          if (rid !== renderId) return;
          splitAccess(A2, B2); markBike([], A2, B2);
          const nx = searchTrips(day.D, A2, B2, null, 0, ref, 'salir', 2).filter(x => x.dep >= ref && x.arr < bestArr - 5)[0];
          const last = lateHour || !firstF ? lastTrip(day.D, A2, B2, ref) : null;
          const okN = nx && nx.arr - ref < wD, okL = last && !hasLast && last.arr - last.dep < wD && (!okN || last.dep > nx.dep);
          if (okN) row(nx, 'next', r); if (okL) { row(last, 'last', r); hasLast = true; }
          if (rows.length >= 3) break;
        } catch { }
      }
      if (wD <= 150 && !walkCard) rows.push(`<a class="li" href="https://www.google.com/maps/dir/?api=1&origin=${gm(A)}&destination=${gm(B)}&travelmode=walking" target="_blank" rel="noopener"><span class="ac-ico">${ic('walk')}</span><span class="grow"><span class="title">Directo andando: ${fmtDur(wD)}</span><span class="sub">~${fmtDist(Math.round(dd * ACC.walk.det))} · ruta en Google Maps</span></span><span class="chev">↗</span></a>`);
      if (acc.m !== 'bike' && dd != null && !walkCard) { const bm = Math.round(dd * ACC.bike.det / ACC.bike.mpm); if (bm <= 60) rows.push(`<a class="li" href="https://www.google.com/maps/dir/?api=1&origin=${gm(A)}&destination=${gm(B)}&travelmode=bicycling" target="_blank" rel="noopener"><span class="ac-ico">${ic('bike')}</span><span class="grow"><span class="title">Directo en bici: ${fmtDur(bm)}</span><span class="sub">~${fmtDist(Math.round(dd * ACC.bike.det))} · ruta en Google Maps</span></span><span class="chev">↗</span></a>`); }
      const el = $('#altacts', box); if (el) el.innerHTML = rows.join('') || '<div class="small muted" style="padding:8px 0">Tampoco hay nada mejor caminando más.</div>';
    }, 30);
  }
  const lateShown = mode !== 'llegar' && !A.urban && !B.urban && !Vv && (!firstF || firstF.dep - from > 40 || lateHour) && !(acc.m === 'walk' && acc.r >= 90);
  if (!lateShown && mode === 'salir' && opts.length && !A.urban && !B.urban && !Vv && acc.m === 'walk' && acc.r < 45 && store.get('walkTips', true)) {
    const cur = parseHash().q, ref = Math.max(from, isTodayF ? nowMin() : 0), bestArr = Math.min(...opts.map(j => j.arr));
    const box = document.createElement('div'); box.className = 'card walktips';
    box.innerHTML = `<div class="hdr"><h2 class="grow">${ic('walk')} Si te apetece caminar</h2><button type="button" class="btn sm" id="wtoff" title="No volver a mostrar">Ocultar</button></div><div class="small muted">Transporte hasta lo más cerca posible y el resto andando, aunque tardes un poco más. Útil si el bus que te deja en la puerta tarda o no pasa.</div><div class="list" id="wtl"><div class="small muted" style="padding:6px 0">Buscando…</div></div>`;
    $('#extra', out).append(box);
    $('#wtoff', box).onclick = () => { store.set('walkTips', false); box.remove(); toast('Puedes volver a activarlo en Más'); };
    setTimeout(async () => {
      try {
        const A2 = await resolveEndpoint(O.code, O.label, { m: 'walk', r: Math.max(acc.r, 20) }), B2 = await resolveEndpoint(D.code, D.label, { m: 'walk', r: 45 });
        if (rid !== renderId) return; splitAccess(A2, B2);
        // solo paradas a un paseo (12–45 min) del destino: así salen las opciones de «bajarse antes y caminar»
        B2.access = new Map([...B2.access].filter(([, a]) => a.w >= 12));
        const seen = new Set(opts.map(j => j.legs.filter(l => l.type === 'ride').map(l => NET.routes[l.r].n).join('+')));
        const rows = searchTrips(day.D, A2, B2, null, 0, ref, 'salir', 8).filter(x => { const lw = x.legs.at(-1); const k = x.legs.filter(l => l.type === 'ride').map(l => NET.routes[l.r].n).join('+');
          if (seen.has(k) || !(lw?.type === 'walk' && lw.w >= 12) || x.arr > bestArr + 55 || x.dep < ref || x.dep > ref + 40) return false; seen.add(k); return true; }).slice(0, 3)
          .map(x => { const ls = x.legs, rides = ls.filter(l => l.type === 'ride'), lw = ls.at(-1), last = rides.at(-1);
            return `<a class="li" href="#/ruta?${qs({ ...cur, ar: 45 })}"><span class="ac-ico">${ic('walk')}</span><span class="grow"><span class="title">${fmt(x.dep)} → ${fmt(x.arr)} · ${esc(rides.map(l => NET.routes[l.r].n).join(' + '))}</span><span class="sub">bájate en ${esc(stopName(last.stops.at(-1)))} y ${fmtDur(lw.w)} andando (${fmtDist(lw.m)})</span></span><span class="chev">›</span></a>`; });
        const el = $('#wtl', box); if (!el) return; if (rows.length) el.innerHTML = rows.join(''); else box.remove();
      } catch { box.remove(); }
    }, 60);
  }
  if (!V && O.code.startsWith('n:') && D.code.startsWith('n:') && !A.town && !B.town) $('#extra', out).insertAdjacentHTML('afterbegin', `<div class="card small"><a href="#/directos?${qs({ o: O.code.slice(2), d: D.code.slice(2) })}">Ver todos los buses directos del Consorcio entre ${esc(A.label)} y ${esc(B.label)} (horario oficial) ›</a></div>`);
}
// Si las paradas alcanzables desde el origen y hasta el destino se solapan (radios grandes), cada parada va al lado más cercano
function splitAccess(A, B) {
  let c = 0; if (!A || !B) return 0;
  A.access = new Map(A.access); B.access = new Map(B.access);
  for (const [k, a] of [...A.access]) { const b = B.access.get(k); if (!b) continue; c++; if (a.w <= b.w) B.access.delete(k); else A.access.delete(k); }
  return c;
}
// La bici se usa para llegar a la primera parada (y dejarla allí); desde la última parada se va andando
const endAcc = acc => acc.m === 'bike' ? { m: 'walk', r: 15 } : acc;
function markBike(opts, A, B) {
  if (A.accMode !== 'bike') return;
  opts.forEach(j => { const ps = j.parts || [{ j }]; const f = ps[0].j.legs[0], l = ps[ps.length - 1].j.legs.at(-1);
    if (!A.urban && f && f.type === 'walk' && f.first && f.m > 400) f.bike = true;
    if (!B.urban && B.accMode === 'bike' && l && l.type === 'walk' && l.final && l.m > 400) l.bike = true; });
}
function legLabel(l) { const r = NET.routes[l.r]; return rBadge(r); }
function optCard(j, i, isTodayF) {
  const now = nowMin(), wait = isTodayF ? j.dep - now : null;
  const maybe = wait != null && wait < 0;
  const w = maybe ? (-wait <= 20 ? `salió hace ${-wait} min (puede que aún no haya pasado)` : `salió hace ${fmtDur(-wait)}`) : wait != null && wait < 90 ? (wait === 0 ? 'sal ahora' : `sal en ${wait} min`) : '';
  const chips = []; j.legs.forEach(l => {
    if (l.type === 'ride') chips.push(legLabel(l));
    else if (l.type === 'via') chips.push(`<span class="viachip">${ic('pin')} ${esc(l.label)}${l.stay ? ' · ' + fmtDur(l.stay) : ''}</span>`);
    else if (l.urban) chips.push(`<span class="walkchip urban">${ic('city')} ${l.w}′</span>`);
    else if (l.bike) chips.push(`<span class="walkchip bike">${ICON.bike}${l.w}′</span>`);
    else if (l.w >= 3 && (l.first || l.final)) chips.push(`<span class="walkchip">${ICON.walk}${l.w}′</span>`);
  });
  const firstRide = j.legs.find(l => l.type === 'ride'), fare = fareText(j);
  // hora punta en días laborables: los autobuses suelen ir con retraso (no hay datos en tiempo real)
  const wd = (() => { const f = parseHash().q.f; const d = f ? new Date(f + 'T12:00') : new Date(); return d.getDay(); })();
  const rush = wd >= 1 && wd <= 5 && (j.parts ? j.parts.flatMap(p => p.j.legs) : j.legs).some(l => l.type === 'ride' && ['bus', 'urb'].includes(NET.routes[l.r].m) && [[450, 570], [810, 930], [1080, 1230]].some(([a, b]) => l.dep >= a && l.dep <= b));
  return `<div class="opt${maybe ? ' maybe' : ''}" data-i="${i}"><button type="button" class="sum"><div class="times"><b>${fmt(j.dep)}</b><span class="muted">→</span><b>${fmt(j.arr)}</b>${j.arr >= 1440 ? '<span class="tag warn">+1 día</span>' : ''}<span class="dur">${fmtDur(j.arr - j.dep)}</span></div>
    <div class="legs">${chips.join('<span class="sep">›</span>')}</div>${fare ? `<div class="fare small">${fare}</div>` : ''}${rush ? `<div class="rush small">${ic('clock')} Hora punta: el autobús puede ir con retraso</div>` : ''}
    <div class="small muted">${w ? `<span class="when${maybe ? ' late' : ''}">${w}</span> · ` : ''}${j.rides === 1 ? 'Directo' : `${j.rides - 1} transbordo${j.rides > 2 ? 's' : ''}`} · ${(() => { const b = j.legs.filter(l => l.bike).reduce((a, l) => a + l.w, 0), u = j.legs.filter(l => l.urban).reduce((a, l) => a + l.w, 0), w = j.walk - b - u; return [b ? b + ' min en bici' : '', w > 0 || !b ? w + ' min a pie' : ''].filter(Boolean).join(' · '); })()} · sube en ${esc(stopName(firstRide.stops[0]))} a las ${fmt(firstRide.dep)}</div></button><div class="detail" hidden></div></div>`;
}
function toggleOpt(el, j, A, B, rid) {
  const d = $('.detail', el); const open = d.hidden;
  $$('.opt.open').forEach(o => { if (o !== el) { o.classList.remove('open'); $('.detail', o).hidden = true; } });
  el.classList.toggle('open', open); d.hidden = !open;
  if (open && !d.dataset.done) {
    d.dataset.done = 1;
    const parts = j.parts || [{ j, A, B }];
    d.innerHTML = parts.map((p, k) => (k ? `<div class="viabox">${ic('pin')} <b>Parada en ${esc(p.A.label)}</b><br><span class="small">Llegas a las ${fmt(parts[k - 1].j.arr)} · ${j.legs.find(l => l.type === 'via').stay ? 'te quedas ' + fmtDur(j.legs.find(l => l.type === 'via').stay) + ' · ' : ''}sigues a las ${fmt(p.j.dep)}</span></div>` : '') + timeline(p.j, p.A, p.B)).join('')
      + `<div class="map small"></div>`
      + `<div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button type="button" class="btn sm pri followbtn">${ic('nav')} Seguir la ruta</button><a class="btn sm" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=${gmLoc(parts[0].A)}&destination=${gmLoc(parts[parts.length - 1].B)}&travelmode=transit">${ic('map')} Ruta completa en Google Maps ↗</a></div><div class="tiny muted" style="margin-top:4px">Google Maps calcula su propia combinación en transporte público; puede no ser exactamente esta${parts.length > 1 ? ' y no incluye la parada intermedia' : ''}.</div>`;
    drawJourney($('.map', d), parts, rid);
    fillSevici(d);
    $('.followbtn', d).onclick = () => startFollow($('.map', d), parts);
  }
}
function timeline(j, A, B) {
  let h = '<div class="tl">'; let t = j.dep;
  const walkRow = (txt, l, link, kind) => `<div class="st"><span class="t"></span><span class="g walk${kind === 'bike' ? ' bike' : ''}"></span><span class="b"><span class="meta">${kind === 'urban' ? '' + ic('city') + '' : (kind === 'bike' ? ICON.bike : ICON.walk).replace('<svg', '<svg style="width:15px;height:15px;vertical-align:-3px"')} ${txt}${link ? ` · <a href="${link}" target="_blank" rel="noopener">${kind === 'bike' ? 'ruta en bici (Google Maps)' : kind === 'urban' ? 'ver en Google Maps' : 'ruta a pie'} ↗</a>` : ''}</span></span></div>`;
  j.legs.forEach((l, k) => {
    if (l.type === 'walk') {
      if (l.first) { if (l.w > 0 || A.kind !== 's') h += `<div class="st"><span class="t">${fmt(j.dep)}</span><span class="g walk start"><span class="pt" style="--lc:var(--ink)"></span></span><span class="b"><span class="nm">${esc(A.label)}</span></span></div>`; if (l.w > 0) { const o = A.lat != null && A.kind !== 'n' ? `&origin=${A.lat},${A.lon}` : ''; h += l.urban ? walkRow(`Traslado urbano ~${l.w} min (${fmtDist(l.m)}) hasta ${esc(stopName(l.to))}: en bus urbano, taxi o a pie (tiempo estimado, este transporte aún no está en Ruta Verde)`, l, `https://www.google.com/maps/dir/?api=1${o}&destination=${NET.lat[l.to]},${NET.lon[l.to]}&travelmode=transit`, 'urban') : l.bike ? walkRow(`En bici ${l.w} min${l.m ? ' (' + fmtDist(l.m) + ')' : ''} hasta ${esc(stopName(l.to))}${A.lat != null && inSevillaArea(A.lat, A.lon) ? `<span class="sevici" data-p="${A.lat},${A.lon},${NET.lat[l.to]},${NET.lon[l.to]}"></span>` : ''}`, l, `https://www.google.com/maps/dir/?api=1${o}&destination=${NET.lat[l.to]},${NET.lon[l.to]}&travelmode=bicycling`, 'bike') : walkRow(`Camina ${l.w} min${l.m ? ' (' + fmtDist(l.m) + ')' : ''} hasta ${esc(stopName(l.to))}`, l, `https://www.google.com/maps/dir/?api=1${o}&destination=${NET.lat[l.to]},${NET.lon[l.to]}&travelmode=walking`); } }
      else if (l.final) { if (l.w > 0 && l.urban) h += walkRow(`Traslado urbano ~${l.w} min (${fmtDist(l.m)}) hasta el destino: en bus urbano, taxi o a pie (tiempo estimado)`, l, `https://www.google.com/maps/dir/?api=1&origin=${NET.lat[l.from]},${NET.lon[l.from]}&destination=${B.lat},${B.lon}&travelmode=transit`, 'urban'); else if (l.w > 0) { const dst = B.kind === 'n' ? encodeURIComponent(B.label + ', Sevilla') : B.lat != null ? `${B.lat},${B.lon}` : ''; const u = dst ? `https://www.google.com/maps/dir/?api=1&origin=${NET.lat[l.from]},${NET.lon[l.from]}&destination=${dst}&travelmode=${l.bike ? 'bicycling' : 'walking'}` : ''; h += l.bike ? walkRow(`En bici ${l.w} min${l.m ? ' (' + fmtDist(l.m) + ')' : ''} hasta el destino`, l, u, 'bike') : walkRow(`Camina ${l.w} min${l.m ? ' (' + fmtDist(l.m) + ')' : ''} hasta el destino`, l, u); } if (l.w > 0 || B.kind !== 's') h += `<div class="st"><span class="t">${fmt(j.arr)}</span><span class="g end walk"><span class="pt" style="--lc:var(--ink)"></span></span><span class="b"><span class="nm">${esc(B.label)}</span><span class="meta">Llegada</span></span></div>`; }
      else h += walkRow(`Transbordo: camina ${l.w} min${l.m ? ' (' + fmtDist(l.m) + ')' : ''} hasta ${esc(stopName(l.to))}`);
      return;
    }
    const r = NET.routes[l.r], c = routeColor(r);
    const link = r.f === 'ctas' ? `#/linea/${esc(r.id)}` : `#/l/${encodeURIComponent(r.k)}`;
    const mid = l.stops.slice(1, -1);
    h += `<div class="st" style="--lc:${c}"><span class="t">${fmt(l.dep)}</span><span class="g start"><span class="pt"></span></span><span class="b"><span class="nm"><a href="#/parada/${esc(NET.stops[l.stops[0]][0])}" style="color:inherit">${esc(stopName(l.stops[0]))}</a></span>
      <div style="margin:4px 0"><a href="${link}" style="text-decoration:none">${rBadge(r)}</a> <span class="small">dirección <b>${esc(l.h)}</b></span></div>
      ${mid.length ? `<details><summary>${mid.length} parada${mid.length > 1 ? 's' : ''} · ${l.arr - l.dep} min ▾</summary><ol>${mid.map((s, x) => `<li>${fmt(l.times[x + 1])} ${esc(stopName(s))}</li>`).join('')}</ol></details>` : `<span class="meta">${l.arr - l.dep} min</span>`}</span></div>
      <div class="st" style="--lc:${c}"><span class="t">${fmt(l.arr)}</span><span class="g end"><span class="pt"></span></span><span class="b"><span class="nm"><a href="#/parada/${esc(NET.stops[l.stops.at(-1)][0])}" style="color:inherit">${esc(stopName(l.stops.at(-1)))}</a></span><span class="meta">Bájate aquí</span></span></div>`;
  });
  return h + '</div>';
}
/* Trazado por calles y caminos (OSRM de OpenStreetMap, FOSSGIS). Si falla, se queda la línea recta. */
const ROUTED = new Map();
async function routed(profile, pts) {
  if (pts.length < 2) return null;
  // como mucho 80 puntos de paso
  let p = pts; if (p.length > 80) { const st = (p.length - 1) / 79; p = Array.from({ length: 80 }, (_, i) => pts[Math.round(i * st)]); }
  const key = profile + '|' + p.map(([a, b]) => a.toFixed(5) + ',' + b.toFixed(5)).join(';');
  if (ROUTED.has(key)) return ROUTED.get(key);
  const pr = (async () => {
    const u = `https://routing.openstreetmap.de/routed-${profile}/route/v1/driving/${p.map(([a, b]) => b.toFixed(6) + ',' + a.toFixed(6)).join(';')}?overview=full&geometries=geojson&continue_straight=false`;
    const r = await fetch(u, { signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined }); const j = await r.json();
    if (j.code !== 'Ok' || !j.routes?.[0]) return null;
    return { line: j.routes[0].geometry.coordinates.map(([lo, la]) => [la, lo]), m: j.routes[0].distance };
  })().catch(() => null);
  ROUTED.set(key, pr); return pr;
}
/* ---------- Seguimiento de la ruta con el GPS (mientras la página está abierta) ---------- */
let FOLLOW = null;
function beep() { try { const ac = FOLLOW?.ac; if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(.25, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + .5); o.start(); o.stop(ac.currentTime + .5); } catch { } }
function followSteps(parts) {
  const st = [], ll = i => [NET.lat[i], NET.lon[i]];
  parts.forEach(({ j, A, B }, k) => {
    j.legs.forEach((l, x) => {
      const next = j.legs.slice(x + 1).find(y => y.type === 'ride');
      if (l.type === 'walk') {
        if (l.first && !(l.w > 0)) return;
        const to = l.final ? (B.lat != null ? [B.lat, B.lon] : null) : ll(l.to), name = l.final ? (k === parts.length - 1 ? B.label : 'la parada intermedia') : stopName(l.to);
        if (!to) return;
        st.push({ kind: 'walk', bike: !!l.bike, to, name, dep: next?.dep, line: next ? NET.routes[next.r].n : '' });
      } else if (l.type === 'ride') {
        st.push({ kind: 'ride', l, r: NET.routes[l.r], pts: l.stops.map(ll) });
      }
    });
  });
  st.push({ kind: 'end', name: parts[parts.length - 1].B.label });
  return st;
}
async function startFollow(el, parts) {
  if (!navigator.geolocation) { toast('Este navegador no permite usar la ubicación'); return; }
  if (!el._lmap) { toast('Espera a que cargue el mapa'); return; }
  stopFollow();
  const L = el._L, map = el._lmap, steps = followSteps(parts);
  if (!el.classList.contains('mapfs')) el.querySelector('.fsbtn')?.click();
  const fq = parseHash().q.f, today = !fq || fq === isoToday();
  const F = FOLLOW = { el, map, steps, cur: 0, today, follow: true, warned: new Set(), ac: null, wake: null, watch: null, me: null, acc: null, last: null };
  try { F.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { }
  const keepAwake = async () => { try { if ('wakeLock' in navigator && document.visibilityState === 'visible') F.wake = await navigator.wakeLock.request('screen'); } catch { } };
  keepAwake(); F.onVis = () => { if (document.visibilityState === 'visible' && FOLLOW === F) keepAwake(); }; document.addEventListener('visibilitychange', F.onVis);
  const panel = document.createElement('div'); panel.className = 'followpanel'; panel.setAttribute('role', 'status'); panel.setAttribute('aria-live', 'polite');
  panel.innerHTML = `<div class="fstep"><div class="fico">${ICON.nav}</div><div class="grow"><div class="ftitle">Buscando tu ubicación…</div><div class="fsub small"></div></div></div><div class="row" style="gap:6px;margin-top:8px"><button type="button" class="btn sm" data-a="prev" aria-label="Paso anterior">‹</button><button type="button" class="btn sm grow" data-a="center">◎ Centrar</button><button type="button" class="btn sm" data-a="next" aria-label="Paso siguiente">›</button><button type="button" class="btn sm" data-a="stop">Terminar</button></div><div class="tiny muted" style="margin-top:6px">Mantén esta pantalla abierta: con el móvil bloqueado el navegador no da la ubicación. Horarios programados, no en tiempo real.</div>`;
  el.appendChild(panel); L.DomEvent.disableClickPropagation(panel); L.DomEvent.disableScrollPropagation(panel); F.panel = panel;
  panel.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'stop') return stopFollow(); if (a === 'center') { F.follow = true; if (F.last) map.setView(F.last, Math.max(map.getZoom(), 16)); return; }
    F.cur = Math.max(0, Math.min(steps.length - 1, F.cur + (a === 'next' ? 1 : -1))); render(); };
  map.on('dragstart', F.onDrag = () => { F.follow = false; });
  const render = () => {
    const s = steps[F.cur], p = F.last, now = nowMin(); let ico = 'nav', t = '', sub = '';
    const dTo = q => p ? dist(p[0], p[1], q[0], q[1]) : null;
    if (s.kind === 'walk') {
      const d = dTo(s.to), mins = d != null ? Math.max(1, Math.round(d * 1.3 / (s.bike ? 230 : 75))) : null;
      ico = s.bike ? 'bike' : 'walk'; t = `${s.bike ? 'Ve en bici' : 'Camina'} hasta ${esc(s.name)}`;
      sub = d != null ? `${fmtDist(Math.round(d))} · ~${mins} min` : '';
      if (s.dep != null) { const margin = s.dep - now - (mins || 0); sub += ` · el ${esc(s.line)} sale a las ${fmt(s.dep)}` + (mins != null && F.today ? (margin < 0 ? ` · <b class="warnt">¡date prisa!</b>` : margin <= 3 ? ` · <b class="warnt">vas justo (${margin} min de margen)</b>` : ` · ${margin} min de margen`) : ''); }
    } else if (s.kind === 'ride') {
      const l = s.l, last = l.stops.length - 1; let k = 0, best = Infinity;
      if (p) s.pts.forEach((q, i) => { const d = dTo(q); if (d < best) { best = d; k = i; } });
      const aboard = p && (k > 0 || best > 120 && F.speed > 3);
      const left = last - k, dA = dTo(s.pts[last]);
      ico = s.r.m === 'metro' ? 'metro' : s.r.m === 'tram' ? 'tram' : ['rail', 'train'].includes(s.r.m) ? 'rail' : 'bus';
      if (!aboard) { t = `Sube al ${esc(s.r.n)} en ${esc(stopName(l.stops[0]))}`; sub = `sale a las ${fmt(l.dep)}${F.today && l.dep - now >= 0 ? ` (en ${fmtDur(l.dep - now)})` : ''} · dirección ${esc(l.h || stopName(l.stops[last]))} · bájate en ${esc(stopName(l.stops[last]))}`; }
      else if (left <= 0 || dA < 120) { t = `<b>¡Bájate aquí!</b> ${esc(stopName(l.stops[last]))}`; sub = `llegada prevista ${fmt(l.arr)}`; if (!F.warned.has(F.cur + 'b')) { F.warned.add(F.cur + 'b'); navigator.vibrate?.([300, 150, 300, 150, 300]); beep(); } }
      else { t = left === 1 ? `Bájate en la <b>próxima</b>: ${esc(stopName(l.stops[last]))}` : `Bájate en <b>${left} paradas</b>: ${esc(stopName(l.stops[last]))}`; sub = `${esc(s.r.n)} · llegada prevista ${fmt(l.arr)}${dA != null ? ' · a ' + fmtDist(Math.round(dA)) : ''}`;
        if (left === 1 && !F.warned.has(F.cur + 'a')) { F.warned.add(F.cur + 'a'); navigator.vibrate?.([200, 100, 200]); beep(); } }
    } else { ico = 'flag'; t = `Has llegado a ${esc(s.name)}`; sub = 'Toca «Terminar» para cerrar el seguimiento.'; }
    panel.querySelector('.fico').innerHTML = ICON[ico] || ''; panel.querySelector('.ftitle').innerHTML = t; panel.querySelector('.fsub').innerHTML = sub + ` <span class="muted">· paso ${F.cur + 1} de ${steps.length}</span>`;
  };
  // avanzar solo cuando se llega al objetivo de cada paso
  const advance = () => {
    const s = steps[F.cur], p = F.last; if (!p) return;
    if (s.kind === 'walk' && dist(p[0], p[1], s.to[0], s.to[1]) < 35) { F.cur++; navigator.vibrate?.(150); }
    else if (s.kind === 'ride') { const q = s.pts[s.pts.length - 1]; const d = dist(p[0], p[1], q[0], q[1]); if (d < 60) F.atStop = true; else if (F.atStop && d > 90) { F.atStop = false; F.cur++; } }
  };
  F.watch = navigator.geolocation.watchPosition(pos => {
    if (FOLLOW !== F) return;
    const p = [pos.coords.latitude, pos.coords.longitude], a = pos.coords.accuracy || 30; F.speed = pos.coords.speed || 0;
    F.last = p;
    if (!F.me) { F.acc = L.circle(p, { radius: a, color: '#1a73e8', weight: 1, fillOpacity: .12 }).addTo(map); F.me = L.marker(p, { icon: L.divIcon({ className: '', html: '<div class="medot"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }), zIndexOffset: 1000 }).addTo(map); map.setView(p, 16); }
    else { F.me.setLatLng(p); F.acc.setLatLng(p).setRadius(a); if (F.follow) map.panTo(p, { animate: true }); }
    advance(); render();
  }, err => { panel.querySelector('.ftitle').textContent = err.code === 1 ? 'Sin permiso de ubicación' : 'No consigo tu ubicación'; panel.querySelector('.fsub').textContent = err.code === 1 ? 'Activa la ubicación para esta web en los ajustes del navegador.' : 'Prueba al aire libre o espera unos segundos.'; },
  { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
  F.render = render; render();
}
function stopFollow() {
  const F = FOLLOW; if (!F) return; FOLLOW = null;
  try { navigator.geolocation.clearWatch(F.watch); } catch { }
  try { F.wake?.release(); } catch { } document.removeEventListener('visibilitychange', F.onVis);
  try { F.ac?.close(); } catch { }
  F.panel?.remove(); F.me?.remove(); F.acc?.remove(); F.map.off('dragstart', F.onDrag);
  if (F.el.classList.contains('mapfs')) F.el.querySelector('.fsbtn')?.click();
}
window.addEventListener('hashchange', stopFollow);
// Texto de origen/destino para Google Maps (coordenadas, o el nombre del pueblo)
const gmLoc = x => x.kind === 'n' || x.big || x.lat == null ? encodeURIComponent(String(x.label || '').replace(' (centro)', '') + ', Sevilla') : `${x.lat},${x.lon}`;
// Botón de pantalla completa para cualquier mapa
function addFullscreen(L, map, el) {
  const c = L.control({ position: 'topright' });
  c.onAdd = () => { const b = L.DomUtil.create('button', 'maploc fsbtn'); b.type = 'button'; b.innerHTML = ICON.expand; b.title = 'Pantalla completa'; b.setAttribute('aria-label', b.title);
    // un contenedor atenuado (opacidad) haría el mapa transparente y lo dejaría bajo la cabecera
    const fixAnc = on => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { if (on) { if (getComputedStyle(p).opacity !== '1') { p.dataset.fsop = p.style.opacity; p.style.opacity = '1'; } } else if (p.dataset.fsop !== undefined) { p.style.opacity = p.dataset.fsop; delete p.dataset.fsop; } } };
    const set = on => { fixAnc(on); el.classList.toggle('mapfs', on); document.body.classList.toggle('noscroll', on); b.innerHTML = on ? '✕' : ICON.expand; b.title = on ? 'Salir de pantalla completa' : 'Pantalla completa'; b.setAttribute('aria-label', b.title); setTimeout(() => map.invalidateSize(), 60); setTimeout(() => map.invalidateSize(), 350); };
    b.onclick = e => { e.stopPropagation(); const on = !el.classList.contains('mapfs'); set(on); if (!on && FOLLOW?.el === el) stopFollow(); };
    const esc2 = e => { if (e.key === 'Escape' && el.classList.contains('mapfs')) set(false); }; document.addEventListener('keydown', esc2);
    window.addEventListener('hashchange', () => { if (el.classList.contains('mapfs')) set(false); });
    L.DomEvent.disableClickPropagation(b); return b; };
  c.addTo(map);
}
async function drawJourney(el, parts, rid) {
  try {
    const L = await getLeaflet(); if (rid !== renderId || !el.isConnected) return;
    const map = L.map(el, { zoomControl: false, attributionControl: true }); tiles(L, map); L.control.zoom({ position: 'topright' }).addTo(map); addFullscreen(L, map, el);
    el._lmap = map; el._L = L;
    const pts = [], later = []; const ll = i => [NET.lat[i], NET.lon[i]];
    const pathLen = a => a.reduce((s2, p, i) => i ? s2 + dist(a[i - 1][0], a[i - 1][1], p[0], p[1]) : 0, 0);
    map.attributionControl.addAttribution('Rutas: <a href="https://routing.openstreetmap.de" target="_blank" rel="noopener">OSRM / FOSSGIS</a>');
    const pin = (p, bg, txt) => { const m = L.marker(p, { icon: L.divIcon({ className: '', html: `<div class="pin big" style="background:${bg}"></div>`, iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(map); if (txt) m.bindTooltip(txt); };
    parts.forEach(({ j, A, B }, k) => {
      j.legs.forEach(l => {
        if (l.type === 'ride') {
          const rr = NET.routes[l.r], c = routeColor(rr); const line = l.stops.map(ll); pts.push(...line);
          const pl = L.polyline(line, { color: c, weight: 6, opacity: .9 }).addTo(map);
          // autobuses por la carretera, pasando por sus paradas; metro, tren y tranvía entre estaciones
          if (['bus', 'urb', 'coach'].includes(rr.m)) later.push(async () => { const g = await routed('car', line); if (g && g.m < 2.5 * pathLen(line) + 1500) pl.setLatLngs(g.line); });
          l.stops.forEach((s2, x) => { if (x === 0 || x === l.stops.length - 1) L.circleMarker(ll(s2), { radius: 7, color: '#fff', weight: 3, fillColor: c, fillOpacity: 1 }).addTo(map).bindTooltip(stopName(s2)); else L.circleMarker(ll(s2), { radius: 3, color: c, weight: 1, fillColor: '#fff', fillOpacity: 1 }).addTo(map); });
        } else if (l.type === 'walk') {
          const a = l.first ? (A.kind !== 'n' ? [A.lat, A.lon] : null) : ll(l.from), b = l.final ? (B.kind !== 'n' ? [B.lat, B.lon] : null) : ll(l.to);
          if (a && b) { const wl = L.polyline([a, b], l.bike ? { color: '#1a73e8', weight: 5, dashArray: '8 8', lineCap: 'round' } : { color: '#6b7a73', weight: 4, dashArray: '2 8', lineCap: 'round' }).addTo(map); pts.push(a, b);
            if (dist(a[0], a[1], b[0], b[1]) > 60) later.push(async () => { const g = await routed(l.bike ? 'bike' : 'foot', [a, b]); if (g) wl.setLatLngs(g.line); }); }
        }
      });
      if (k === 0 && A.kind !== 'n' && A.lat != null) pin([A.lat, A.lon], '#14201b', A.label);
      if (B.kind !== 'n' && B.lat != null) pin([B.lat, B.lon], k === parts.length - 1 ? '#0b7a55' : '#f5a300', B.label);
    });
    if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24] });
    // primero se ve el mapa con líneas rectas; luego se cambian por el camino real, de uno en uno
    for (const f of later) { if (!el.isConnected) break; await f(); }
  } catch (e) { el.innerHTML = `<div class="note">No se pudo cargar el mapa (${esc(e.message)}).</div>`; }
}

/* ================== Vista: directos del Consorcio (API oficial por localidades) ================== */
function parseOD(data) {
  const bloques = (data.bloques || []).slice(1).map(b => nice(b.nombre));
  const nucs = (data.nucleos || []).filter(n => n.nombre); const out = [];
  for (const r of data.horario || []) {
    const horas = r.horas || []; const n = horas.length;
    const nO = nucs.length >= 2 ? Math.min(+nucs[0].colspan || 1, n - 1) : null;
    const cell = i => ({ name: bloques[i] || '', time: horas[i], min: toMin(horas[i]) });
    const idx = horas.map((t, i) => validT(t) ? i : -1).filter(i => i >= 0); if (idx.length < 2) continue;
    const oIdx = nO == null ? [idx[0]] : idx.filter(i => i < nO), dIdx = nO == null ? [idx[idx.length - 1]] : idx.filter(i => i >= nO);
    if (!oIdx.length || !dIdx.length) continue;
    const dep = cell(oIdx[0]), arr = cell(dIdx[0]); let dur = arr.min - dep.min; if (dur < 0) dur += 1440;
    out.push({ idlinea: String(r.idlinea), codigo: r.codigo, dias: r.dias, obs: r.observaciones || '', dep, arr, origins: oIdx.map(cell), dests: dIdx.map(cell), dur });
  }
  return out.sort((a, b) => a.dep.min - b.dep.min);
}
async function viewDirectos(q, rid) {
  setHeader('Buses directos', true);
  const o = q.o, d = q.d, dia = q.dia || 'hoy', day = dayLetter(dia), from = toMin(q.h) ?? (isToday(dia) ? nowMin() : 0);
  main.innerHTML = spinner('Consultando al Consorcio…');
  const data = await api(`horarios_origen_destino?origen=${o}&destino=${d}&lang=ES`, { ttl: 6 * H }); if (rid !== renderId) return;
  const all = parseOD(data), trips = all.filter(t => runs(t.dias, day));
  const title = `${nucName(o)} → ${nucName(d)}`;
  main.innerHTML = `<div class="card"><div class="hdr"><div class="grow"><h2>${esc(title)}</h2><div class="small muted">Horario oficial de buses directos del Consorcio</div></div></div>
    <div class="row" style="margin-top:10px"><select id="dia">${dayOptions(dia)}</select><a class="btn" href="#/ruta?o=n:${esc(o)}&d=n:${esc(d)}">Ruta combinada</a></div><div id="list" style="margin-top:8px"></div><div class="actions" id="acts"></div></div>`;
  $('#dia').onchange = e => go('directos', { o, d, dia: e.target.value });
  if (!all.length) { $('#list').innerHTML = `<div class="empty">No hay líneas directas del Consorcio entre estas localidades. Prueba la <a href="#/ruta?o=n:${esc(o)}&d=n:${esc(d)}">ruta combinada</a>.</div>`; return; }
  const card = t => { const l = S.linea.get(t.idlinea) || { codigo: t.codigo, nombre: t.codigo }; const wait = isToday(dia) && t.dep.min >= from ? t.dep.min - nowMin() : null;
    return `<a class="trip ${t.dep.min < from ? 'past' : ''}" href="#/linea/${esc(t.idlinea)}?dia=${esc(dia)}"><div class="tt"><b>${esc(t.dep.time)}</b><small>${wait != null && wait < 120 ? (wait ? 'en ' + wait + ' min' : 'ahora') : ''}</small></div><div class="tb"><div>${badge(l)} <span class="small">${esc(lineTitle(l))}</span></div><div class="rt">Sale de <b>${esc(t.dep.name)}</b> → <b>${esc(t.arr.name)}</b> ${esc(t.arr.time)} <span class="muted">(${t.dur} min)</span></div><div class="meta"><span class="tag" title="${esc(freqName(t.dias))}">${esc(t.dias)}</span>${t.obs ? '<span class="tag warn">' + esc(t.obs) + '</span>' : ''}</div></div></a>`; };
  const up = trips.filter(t => t.dep.min >= from), past = trips.filter(t => t.dep.min < from);
  $('#list').innerHTML = (up.length ? up.map(card).join('') : '<div class="empty">No quedan más buses ese día.</div>') + (past.length ? `<details class="more"><summary>Ver ${past.length} salidas anteriores</summary>${past.map(card).join('')}</details>` : '');
  const pdf = document.createElement('button'); pdf.className = 'btn sm'; pdf.textContent = '⬇︎ PDF'; pdf.onclick = () => pdfTabla(title, 'Buses directos del Consorcio · ' + (day === '*' ? 'todos los días' : DAY_NAMES[day]), [{ head: ['Salida', 'Línea', 'Sale de', 'Llega', 'A', 'Min', 'Días', 'Obs.'], body: trips.map(t => [t.dep.time, lineLabel(S.linea.get(t.idlinea) || { codigo: t.codigo }), t.dep.name, t.arr.time, t.arr.name, t.dur, t.dias, t.obs]) }], 'p').catch(e => toast(e.message));
  $('#acts').append(pdf);
}

/* ================== Vista: Líneas (todas) ================== */
/* ---------- Líneas agrupadas por número (variantes juntas) y panel inferior ---------- */
const SECTIONS = [['metro', 'Metro'], ['rail', 'Cercanías'], ['tram', 'Tranvía'], ['urb', 'TUSSAM (bus urbano)'], ['bus', 'Consorcio (metropolitano)'], ['train', 'Tren a otras provincias'], ['coach', 'Autobús a otras provincias']];
function varNote(t) {
  const m = /\(([^)]+)\)\s*$/.exec(t || ''); if (!m) return '';
  return m[1].replace(/\bSab\b\.?/gi, 'sábados').replace(/\bDom\b\.?/gi, 'domingos').replace(/\bFest\b\.?/gi, 'festivos').replace(/\bLab\b\.?/gi, 'laborables').replace(/sábados domingos/i, 'sábados, domingos').replace(/\bSent\b\.?/gi, 'Sentido').replace(/^./, c => c.toUpperCase());
}
const routeHref = r => r.f === 'ctas' ? '#/linea/' + encodeURIComponent(r.id) : '#/l/' + encodeURIComponent(r.k);
const routeVal = r => r.f === 'ctas' ? 'c:' + r.id : 'g:' + r.k;
const secIcon = k => ICON[k] || (k === 'train' ? ICON.rail : ICON.bus);
const isLong = r => r.m === 'train' || r.m === 'coach';
// Agrupa rutas por sección y número de línea
function groupRoutes(rs) {
  const by = new Map();
  for (const r of rs) { const k = r.m === 'coach' ? 'coach|' + (r.k || r.id) : r.m + '|' + r.n; if (!by.has(k)) by.set(k, { m: r.m, n: r.n, rs: [] }); by.get(k).rs.push(r); }
  for (const g of by.values()) {
    const seen = new Set(); g.rs = g.rs.filter(r => { const k = (r.t || '') + '|' + r.f; if (seen.has(k)) return false; seen.add(k); return true; });
    g.rs.sort((a, b) => (varNote(a.t) ? 1 : 0) - (varNote(b.t) ? 1 : 0) || (a.t || '').localeCompare(b.t || '', 'es'));
    const base = g.rs[0];
    g.title = isLong(base) ? (g.rs.length > 1 ? `${g.rs.length} recorridos` : base.t) : (base.t || '').replace(/\s*\([^)]*\)\s*$/, '');
    g.note = g.rs.length > 1 ? (isLong(base) ? '' : `${g.rs.length} variantes`) : isLong(base) ? '' : varNote(base.t);
    g.s = norm(g.n + ' ' + g.rs.map(r => r.t).join(' ') + ' ' + MODE[g.m].label + ' ' + base.f);
  }
  return [...by.values()].sort((a, b) => a.n.localeCompare(b.n, 'es', { numeric: true }));
}
let LGROUPS = null;
function allLineGroups() {
  if (LGROUPS) return LGROUPS;
  const rs = (NET?.routes || []).slice(), have = new Set(rs.filter(r => r.f === 'ctas').map(r => String(r.id)));
  // líneas del Consorcio que la API conoce pero no traen horario en el GTFS
  (S.lineas || []).forEach(l => { if (!have.has(String(l.idLinea))) rs.push({ f: 'ctas', id: l.idLinea, m: 'bus', n: lineLabel(l), t: lineTitle(l), c: l.color }); });
  const by = new Map(SECTIONS.map(([k]) => [k, []]));
  for (const g of groupRoutes(rs)) (by.get(g.m) || by.get('bus')).push(g);
  return LGROUPS = by;
}
function variantsHtml(g) {
  return `<div class="list">${g.rs.map(r => `<a class="li" href="${routeHref(r)}">${rBadge(r)}<span class="grow"><span class="title">${esc(isLong(r) ? r.t || r.n : (r.t || r.n).replace(/\s*\([^)]*\)\s*$/, ''))}</span>${!isLong(r) && varNote(r.t) ? `<span class="sub">${esc(varNote(r.t))}</span>` : ''}</span><span class="chev">›</span></a>`).join('')}</div>`;
}
function openSheet(title, html) {
  closeSheet();
  const bg = document.createElement('div'); bg.className = 'sheetbg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheethd"><b class="grow">${esc(title)}</b><button class="btn sm sheetx" type="button" aria-label="Cerrar">✕</button></div><div class="sheetbd">${html}</div></div>`;
  bg.onclick = e => { if (e.target === bg) closeSheet(); };
  bg.querySelector('.sheetx').onclick = closeSheet;
  document.body.appendChild(bg); document.body.classList.add('noscroll');
  return bg;
}
function closeSheet() { document.querySelector('.sheetbg')?.remove(); document.body.classList.remove('noscroll'); }
function openVariants(g) { openSheet(`Línea ${g.n}`, `<div class="small muted" style="margin-bottom:6px">${isLong(g.rs[0]) ? 'Elige el recorrido:' : 'Esta línea tiene varios recorridos u horarios. Elige uno:'}</div>` + variantsHtml(g)); }
const tile = (g, i) => { const r = g.rs[0], one = g.rs.length === 1;
  return `<${one ? `a href="${routeHref(r)}"` : `button type="button" data-g="${i}"`} class="ltile">${rBadge(r)}<span class="lt">${esc(g.title)}</span>${g.note ? `<span class="ls">${esc(g.note)}${one ? '' : ' ›'}</span>` : ''}</${one ? 'a' : 'button'}>`; };

// Fila de una línea favorita (Líneas y Más)
function lineItem(id) {
  if (String(id).startsWith('g:')) { const k = id.slice(2), ri = NET?.routeByKey.get(k); if (ri == null) return ''; const r = NET.routes[ri]; return `<a class="li" href="#/l/${encodeURIComponent(k)}">${rBadge(r)}<span class="grow">${esc(r.t)}</span><span class="chev">›</span></a>`; }
  const l = S.linea.get(String(id)); return l ? `<a class="li" href="#/linea/${esc(l.idLinea)}">${badge(l)}<span class="grow">${esc(lineTitle(l))}</span><span class="chev">›</span></a>` : '';
}

async function viewLineas(q, rid) {
  setHeader('Líneas', false);
  main.innerHTML = spinner();
  await loadNet().catch(() => null); if (rid !== renderId) return;
  LGROUPS = null; const G = allLineGroups(), flat = [];
  const openSet = new Set(store.get('lnOpen', []));
  const opSec = { metro: 'metro', renfe: 'rail', renfeld: 'train', alsa: 'coach', ctas: 'bus', tussam: 'urb' }[q.op]; if (opSec) openSet.add(opSec);
  const f = favs().lineas;
  main.innerHTML = `<div class="card"><input type="search" id="s" placeholder="Número, pueblo, calle u operador" value="${esc(q.q || '')}" aria-label="Buscar línea"><div class="row" style="justify-content:space-between;margin-top:8px"><span class="small muted" id="cnt"></span><button class="btn sm" id="tog" type="button"></button></div></div>
    ${f.length ? `<div class="card"><h2>★ Tus líneas</h2><div class="list">${f.map(lineItem).join('')}</div></div>` : ''}
    <div id="l"></div>`;
  const draw = () => {
    const ws = norm($('#s').value).split(' ').filter(Boolean); flat.length = 0;
    const secs = SECTIONS.map(([k, t]) => { const gs = G.get(k).filter(g => ws.every(w => g.s.includes(w))); return { k, t, gs }; }).filter(x => x.gs.length);
    const total = secs.reduce((a, x) => a + x.gs.length, 0);
    $('#cnt').textContent = ws.length ? (total === 1 ? '1 línea encontrada' : `${total} líneas encontradas`) : `${total} líneas en ${secs.length} grupos`;
    $('#tog').hidden = !!ws.length; $('#tog').textContent = openSet.size >= secs.length ? 'Plegar todo' : 'Desplegar todo';
    $('#l').innerHTML = secs.map(x => `<details class="card sec" data-k="${x.k}"${ws.length || openSet.has(x.k) ? ' open' : ''}><summary><span class="secdot" style="background:${MODE[x.k].color}">${secIcon(x.k)}</span><span class="grow"><b>${esc(x.t)}</b><span class="small muted"> · ${(() => { const nr = x.gs.reduce((a, g) => a + g.rs.length, 0); return nr > x.gs.length ? `${x.gs.length} líneas, ${nr} recorridos` : x.gs.length; })()}</span></span><span class="secarrow" aria-hidden="true">▾</span></summary><div class="tiles">${x.gs.map(g => tile(g, flat.push(g) - 1)).join('')}</div></details>`).join('') || '<div class="card empty">Ninguna línea coincide.</div>';
    $$('details.sec', $('#l')).forEach(d => d.ontoggle = () => { if (ws.length) return; d.open ? openSet.add(d.dataset.k) : openSet.delete(d.dataset.k); store.set('lnOpen', [...openSet]); $('#tog').textContent = openSet.size >= secs.length ? 'Plegar todo' : 'Desplegar todo'; });
    $$('[data-g]', $('#l')).forEach(b => b.onclick = () => openVariants(flat[+b.dataset.g]));
    history.replaceState(null, '', '#/lineas' + ($('#s').value ? '?' + qs({ q: $('#s').value }) : ''));
  };
  $('#tog').onclick = () => { const all = SECTIONS.map(([k]) => k); if (openSet.size >= $$('details.sec').length) openSet.clear(); else all.forEach(k => openSet.add(k)); store.set('lnOpen', [...openSet]); draw(); };
  $('#s').oninput = draw;
  draw();
}

/* ================== Vista: línea del Consorcio (API, tabla estilo web oficial) ================== */
let pdfIx = null;
const pdfIndex = () => pdfIx ||= fetch(DATA + 'pdf/index.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
function lineGroups(hor, dir) {
  let plans = hor.planificadores || []; const today = isoToday();
  const act = plans.filter(p => (!p.fechaInicio || p.fechaInicio <= today) && (!p.fechaFin || p.fechaFin >= today)); if (act.length) plans = act;
  const groups = new Map();
  for (const p of plans) {
    const rows = p['horario' + dir] || []; if (!rows.length) continue;
    const bl = (p['bloques' + dir] || []).filter(b => b.tipo == null ? !/^(frecuencia|observaciones)$/i.test(b.nombre) : String(b.tipo) === '0');
    const cols = bl.map(b => ({ n: nice(b.nombre), c: /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : '#eeeeee' }));
    const key = cols.map(c => c.n).join('|');
    if (!groups.has(key)) groups.set(key, { cols, nucs: (p['nucleos' + dir] || []).map(n => ({ n: nice(n.nombre), c: +n.colspan || 1 })), rows: [], seen: new Set(), ini: p.fechaInicio, fin: p.fechaFin });
    const g = groups.get(key);
    for (const r of rows) { const row = { horas: r.horas || [], f: r.frecuencia ?? r.dias ?? '', obs: r.observaciones || '' }; const k = JSON.stringify(row); if (g.seen.has(k)) continue; g.seen.add(k); g.rows.push(row); }
  }
  const first = r => { const t = r.horas.find(validT); return t ? toMin(t) : 9999; };
  return [...groups.values()].map(g => { g.rows.sort((a, b) => first(a) - first(b)); g.first = first; return g; });
}
async function viewLineaCtas(id, q, rid) {
  const base = S.linea.get(String(id));
  setHeader(base ? 'Línea ' + lineLabel(base) : 'Línea', true);
  main.innerHTML = spinner('Cargando línea…');
  const [info, hor, par] = await Promise.all([api(`lineas/${id}?lang=ES`, { ttl: DAY }), api(`horarios_lineas?linea=${id}&lang=ES`, { ttl: 6 * H }), api(`lineas/${id}/paradas`, { ttl: DAY })]);
  if (rid !== renderId) return;
  const l = { ...base, ...info }; const color = /^[0-9a-f]{6}$/i.test(l.color || '') ? l.color : null;
  const tab = q.tab || 'horario', dia = q.dia || 'hoy';
  const dirs = ['Ida', 'Vuelta'].filter(d => lineGroups(hor, d).length);
  const dir = dirs.includes(q.dir) ? q.dir : dirs[0] || 'Ida';
  const link = o => '#/linea/' + id + '?' + qs({ tab, dia, dir, ...o });
  main.innerHTML = `<div class="card"><div class="hdr">${badge(l, color)}<div class="grow"><h2>${esc(lineTitle(l))}</h2><div class="small muted">Consorcio · ${esc(String(l.operadores || '').replace(/,\s*$/, ''))}${l.observaciones ? ' · ' + esc(l.observaciones) : ''}</div></div><span id="star"></span></div>
    <div class="actions"><span id="pdfo"></span><button class="btn sm" id="pdf">⬇︎ PDF resumido</button><button class="btn sm" id="sh">Compartir</button><a class="btn sm" href="${OFICIAL}horarios_lineas_tabla.php?linea=${esc(id)}" target="_blank" rel="noopener">Web oficial ↗</a></div></div>
    <div class="seg"><a href="${link({ tab: 'horario' })}" class="${tab === 'horario' ? 'on' : ''}">Horario</a><a href="${link({ tab: 'paradas' })}" class="${tab === 'paradas' ? 'on' : ''}">Paradas</a><a href="${link({ tab: 'mapa' })}" class="${tab === 'mapa' ? 'on' : ''}">Mapa</a></div><div id="body"></div>`;
  $('#star').appendChild(starBtn('lineas', String(id)));
  $('#sh').onclick = () => share('Línea ' + lineLabel(l));
  $('#pdf').onclick = async () => { const b = $('#pdf'); b.disabled = true; b.textContent = 'Generando…'; try { await pdfLineaCtas(l, hor); } catch (e) { toast(e.message); } b.disabled = false; b.textContent = '⬇︎ PDF resumido'; };
  pdfIndex().then(ix => { const e = ix[String(id)], el = $('#pdfo'); if (!el) return;
    el.outerHTML = e ? `<a class="btn sm pri" href="${DATA}pdf/${esc(id)}.pdf?h=${esc(e.h)}" download="Horario oficial ${esc(lineLabel(l))}.pdf" target="_blank" rel="noopener">⬇︎ PDF oficial</a>` : `<a class="btn sm pri" href="${OFICIAL}horarios_lineas_tabla.php?linea=${esc(id)}" target="_blank" rel="noopener" title="Pulsa «Descargar PDF» en la web oficial">⬇︎ PDF oficial ↗</a>`; });
  const body = $('#body');
  const paradas = (par.paradas || []).slice().sort((a, b) => a.sentido - b.sentido || a.orden - b.orden);
  if (tab === 'paradas') {
    const sent = [...new Set(paradas.map(p => p.sentido))];
    body.innerHTML = sent.map(s => `<div class="card"><h2>${s == 1 ? 'Ida' : 'Vuelta'}</h2><div class="list">${paradas.filter(p => p.sentido === s).map((p, i) => { const sp = S.parada.get(String(p.idParada)); return `<a class="li" href="#/parada/c${esc(p.idParada)}"><span class="muted small" style="width:22px;text-align:right">${i + 1}</span><span class="grow"><span class="title">${esc(nice(p.nombre))}</span><span class="sub">${esc(nice(sp?.nucleo || ''))} · zona ${esc(sp?.idZona || p.idZona)}</span></span><span class="chev">›</span></a>`; }).join('')}</div></div>`).join('') || '<div class="card empty">Sin paradas.</div>';
    if (l.termometroIda) body.insertAdjacentHTML('beforeend', `<div class="card"><h2>Esquema oficial</h2><a href="${esc(l.termometroIda)}" target="_blank" rel="noopener">Ida ↗</a>${l.termometroVuelta && l.tieneVuelta == 1 ? ` · <a href="${esc(l.termometroVuelta)}" target="_blank" rel="noopener">Vuelta ↗</a>` : ''}</div>`);
    return;
  }
  if (tab === 'mapa') {
    body.innerHTML = `<div class="card"><div class="map" id="map"></div><div class="small muted legend" style="margin-top:8px"><span>━ Ida</span><span>┅ Vuelta</span><span>● Parada (tócala)</span></div></div>`;
    try {
      const L = await getLeaflet(); if (rid !== renderId) return;
      const map = L.map('map'); tiles(L, map); addFullscreen(L, map, $('#map'));
      const poly = a => (a || []).map(e => String(Array.isArray(e) ? e[0] : e).split(',').slice(0, 2).map(Number)).filter(p => p.length === 2 && p.every(isFinite) && p[0]);
      const c = '#' + (color || '0b7a55'); const layers = [];
      const pi = poly(l.polilineaIda).length ? poly(l.polilineaIda) : poly(l.polilinea), pv = poly(l.polilineaVuelta);
      if (pi.length) layers.push(L.polyline(pi, { color: c, weight: 5, opacity: .85 }).addTo(map));
      if (pv.length) layers.push(L.polyline(pv, { color: c, weight: 4, opacity: .7, dashArray: '8 8' }).addTo(map));
      paradas.forEach(p => { const la = +p.latitud, lo = +p.longitud; if (!la) return; layers.push(L.circleMarker([la, lo], { radius: 6, color: '#fff', weight: 2, fillColor: c, fillOpacity: 1 }).addTo(map).bindPopup(`<b>${esc(nice(p.nombre))}</b><br>${p.sentido == 1 ? 'Ida' : 'Vuelta'}<br><a href="#/parada/c${esc(p.idParada)}">Próximas salidas</a> · <a href="${gdir(la, lo)}" target="_blank" rel="noopener">Cómo llegar</a>`)); });
      if (layers.length) map.fitBounds(L.featureGroup(layers).getBounds(), { padding: [20, 20] }); else map.setView(SEVILLA, 11);
    } catch (e) { $('#map').innerHTML = `<div class="note">No se pudo cargar el mapa (${esc(e.message)}).</div>`; }
    return;
  }
  const day = dayLetter(dia), groups = lineGroups(hor, dir), now = nowMin(), view = q.v || 'tabla';
  body.innerHTML = `<div class="card" id="nextc"></div><div class="card"><div class="row"><div><label class="lbl">Día</label><select id="dia">${dayOptions(dia)}</select></div>${dirs.length > 1 ? `<div><label class="lbl">Sentido</label><select id="dir">${dirs.map(d => `<option ${d === dir ? 'selected' : ''}>${d}</option>`).join('')}</select></div>` : ''}</div>
    <div class="seg" style="margin:12px 0 0"><a href="${link({ v: 'tabla' })}" class="${view === 'tabla' ? 'on' : ''}">Tabla</a><a href="${link({ v: 'parada' })}" class="${view !== 'tabla' ? 'on' : ''}">Horas en una parada</a></div></div><div id="tbls"></div>`;
  $('#dia').onchange = e => location.hash = link({ dia: e.target.value, v: view });
  if ($('#dir')) $('#dir').onchange = e => location.hash = link({ dir: e.target.value, v: view });
  loadNet().then(() => nextCard($('#nextc'), NET.ctasRoute.get(String(id)), rid)).catch(() => $('#nextc')?.remove());
  const tbls = $('#tbls');
  if (!groups.length) { tbls.innerHTML = '<div class="card empty">No hay horarios publicados para esta línea.</div>'; return; }
  for (const g of groups) {
    const rows = g.rows.filter(r => runs(r.f, day));
    const card = document.createElement('div'); card.className = 'card'; tbls.appendChild(card);
    const validity = `<div class="small muted" style="margin-bottom:8px"><b>${esc(dir)}</b>${g.ini ? ` · desde ${esc(g.ini.split('-').reverse().join('/'))}${g.fin ? ' hasta ' + esc(g.fin.split('-').reverse().join('/')) : ''}` : ''} · ${rows.length} salidas${day === '*' ? '' : ' ' + esc(DAY_NAMES[day])}</div>`;
    if (!rows.length) { card.innerHTML = validity + '<div class="empty">No hay servicios este día.</div>'; continue; }
    const nextIdx = isToday(dia) ? rows.findIndex(r => g.first(r) >= now) : -1;
    if (view === 'tabla') {
      const nucOk = g.nucs.length && g.nucs.reduce((s, n) => s + n.c, 0) === g.cols.length;
      card.innerHTML = validity + `<div class="tblwrap"><table class="hor"><thead>${nucOk ? `<tr class="mun">${g.nucs.map(n => `<th colspan="${n.c}">${esc(n.n)}</th>`).join('')}<th rowspan="2" style="background:#d9dcdb;color:#222;vertical-align:bottom">Frecuencia</th>${g.rows.some(r => r.obs) ? '<th rowspan="2" style="background:#d9dcdb;color:#222;vertical-align:bottom">Obs.</th>' : ''}</tr>` : ''}<tr class="stp">${g.cols.map(c => `<th style="background:${c.c}">${esc(c.n)}</th>`).join('')}${nucOk ? '' : `<th>Frecuencia</th>${g.rows.some(r => r.obs) ? '<th>Obs.</th>' : ''}`}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${i === nextIdx ? 'next' : ''}">${g.cols.map((c, j) => `<td class="${validT(r.horas[j]) ? '' : 'dim'}">${esc(validT(r.horas[j]) ? r.horas[j] : '–')}</td>`).join('')}<td class="f" title="${esc(freqName(r.f))}">${esc(r.f)}</td>${g.rows.some(x => x.obs) ? `<td class="small">${esc(r.obs)}</td>` : ''}</tr>`).join('')}</tbody></table></div>` + (nextIdx >= 0 ? '<div class="tiny muted" style="margin-top:6px">Resaltada: próxima salida.</div>' : '');
      const nx = $('tr.next', card); if (nx) { const w = $('.tblwrap', card); w.scrollTop = nx.offsetTop - 80; }
    } else {
      const col = Math.min(+(q.c ?? 0), g.cols.length - 1);
      card.innerHTML = validity + `<label class="lbl">Parada / punto de paso</label><select class="colsel">${g.cols.map((c, j) => `<option value="${j}" ${j === col ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select><div class="tchips" style="margin-top:10px"></div>`;
      const draw = j => { const ts = rows.map(r => ({ t: r.horas[j], f: r.f, o: r.obs })).filter(x => validT(x.t)).sort((a, b) => toMin(a.t) - toMin(b.t)); const ni = isToday(dia) ? ts.findIndex(x => toMin(x.t) >= now) : -1;
        $('.tchips', card).innerHTML = ts.map((x, i) => `<span class="tchip ${i === ni ? 'next' : ''} ${ni >= 0 && i < ni ? 'past' : ''}" title="${esc(freqName(x.f) + (x.o ? ' · ' + x.o : ''))}">${esc(x.t)}${day === '*' ? ` <small>${esc(x.f)}</small>` : ''}${x.o ? '*' : ''}</span>`).join('') || '<div class="empty">Ningún bus pasa por aquí este día.</div>'; };
      $('.colsel', card).onchange = e => draw(+e.target.value); draw(col);
    }
  }
  const used = [...new Set(groups.flatMap(g => g.rows.map(r => String(r.f).toUpperCase())))].filter(Boolean);
  tbls.insertAdjacentHTML('beforeend', `<div class="card small muted legend">${used.map(u => `<span><span class="tag">${esc(u)}</span>${esc(freqName(u))}</span>`).join(' ')}</div>`);
}

/* ================== Vista: línea TUSSAM / Metro / Cercanías (GTFS) ================== */
function routeDirections(D, ri) {
  const pats = D.pats.map((p, pi) => ({ ...p, pi })).filter(p => p.r === ri);
  const by = new Map(); pats.forEach(p => { (by.get(p.h) || by.set(p.h, []).get(p.h)).push(p); });
  return [...by.entries()].map(([h, ps]) => ({ h, pats: ps, canon: ps.slice().sort((a, b) => b.T - a.T || b.len - a.len)[0], trips: ps.reduce((a, p) => a + p.T, 0) })).sort((a, b) => b.trips - a.trips);
}
async function viewLineaGtfs(key, q, rid) {
  main.innerHTML = spinner('Cargando línea…');
  await loadNet(); const ri = NET.routeByKey.get(key);
  if (ri == null) { main.innerHTML = '<div class="card empty">Línea no encontrada.</div>'; return; }
  const r = NET.routes[ri];
  setHeader((MODE[r.m].short === 'TUSSAM' ? 'Línea ' : MODE[r.m].short + ' ') + r.n, true);
  const fecha = q.f && q.f >= isoToday() ? q.f : isoToday();
  const day = await loadDay(fecha); if (rid !== renderId) return;
  const dirs = routeDirections(day.D, ri);
  const tab = q.tab || 'horario', di = Math.min(+(q.dir || 0), Math.max(0, dirs.length - 1)), dir = dirs[di];
  const link = o => '#/l/' + encodeURIComponent(key) + '?' + qs({ tab, f: fecha === isoToday() ? '' : fecha, dir: di || '', ...o });
  const dates = Object.keys(META.days).filter(d => d >= isoToday());
  main.innerHTML = `<div class="card"><div class="hdr">${rBadge(r)}<div class="grow"><h2>${esc(r.t || r.n)}</h2><div class="small muted">${esc(MODE[r.m].label)}</div></div><span id="star"></span></div>
    <div class="actions"><button class="btn sm" id="pdf">⬇︎ Horario PDF</button><button class="btn sm" id="sh">Compartir</button></div></div>
    <div class="seg"><a href="${link({ tab: 'horario' })}" class="${tab === 'horario' ? 'on' : ''}">Horario</a><a href="${link({ tab: 'paradas' })}" class="${tab === 'paradas' ? 'on' : ''}">Paradas</a><a href="${link({ tab: 'mapa' })}" class="${tab === 'mapa' ? 'on' : ''}">Mapa</a></div>
    <div class="card"><div class="row"><div><label class="lbl">Día</label><select id="fe">${dates.map(d => `<option value="${d}" ${d === fecha ? 'selected' : ''}>${dateLabel(d)}</option>`).join('')}</select></div>${dirs.length > 1 ? `<div><label class="lbl">Dirección</label><select id="dir">${dirs.map((d, i) => `<option value="${i}" ${i === di ? 'selected' : ''}>${esc(d.h)}</option>`).join('')}</select></div>` : ''}</div></div><div id="body"></div>`;
  $('#star').appendChild(starBtn('lineas', 'g:' + key));
  $('#sh').onclick = () => share(r.n + ' ' + r.t);
  $('#fe').onchange = e => location.hash = link({ f: e.target.value === isoToday() ? '' : e.target.value });
  if ($('#dir')) $('#dir').onchange = e => location.hash = link({ dir: e.target.value });
  $('#pdf').onclick = () => pdfTabla(`${MODE[r.m].short} ${r.n} · ${r.t}`, dateLabel(fecha) + ' ' + fecha.split('-').reverse().join('/'), dirs.map(d => ({ title: 'Dirección ' + d.h, head: d.canon.s.map(stopName), body: Array.from({ length: d.canon.T }, (_, k) => Array.from(d.canon.times.subarray(k * d.canon.len, (k + 1) * d.canon.len)).map(fmt)) })), 'l').catch(e => toast(e.message));
  const body = $('#body');
  if (!dir) { body.innerHTML = `<div class="card empty">Esta línea no circula ${esc(dateLabel(fecha).toLowerCase())}.</div>`; return; }
  const C = dir.canon;
  if (tab === 'paradas') {
    body.innerHTML = `<div class="card"><h2>Dirección ${esc(dir.h)}</h2><div class="list">${C.s.map((s, i) => `<a class="li" href="#/parada/${esc(NET.stops[s][0])}"><span class="muted small" style="width:22px;text-align:right">${i + 1}</span><span class="grow"><span class="title">${esc(stopName(s))}</span><span class="sub">${stopModes(s).filter(m => m !== r.m).map(m => MODE[m].short).map(x => 'Conexión ' + x).join(' · ') || '&nbsp;'}</span></span><span class="chev">›</span></a>`).join('')}</div></div>`;
    return;
  }
  if (tab === 'mapa') {
    body.innerHTML = `<div class="card"><div class="map" id="map"></div></div>`;
    try {
      const L = await getLeaflet(); if (rid !== renderId) return;
      const map = L.map('map'); tiles(L, map); addFullscreen(L, map, $('#map')); const c = routeColor(r); const all = [];
      dirs.forEach((d, i) => { const pts = d.canon.s.map(s => [NET.lat[s], NET.lon[s]]); all.push(...pts); L.polyline(pts, { color: c, weight: i === di ? 6 : 3, opacity: i === di ? .9 : .45, dashArray: i === di ? null : '6 8' }).addTo(map); });
      C.s.forEach(s => L.circleMarker([NET.lat[s], NET.lon[s]], { radius: 6, color: '#fff', weight: 2, fillColor: c, fillOpacity: 1 }).addTo(map).bindPopup(`<b>${esc(stopName(s))}</b><br><a href="#/parada/${esc(NET.stops[s][0])}">Próximas salidas</a>`));
      map.fitBounds(L.latLngBounds(all), { padding: [20, 20] });
    } catch (e) { $('#map').innerHTML = `<div class="note">No se pudo cargar el mapa (${esc(e.message)}).</div>`; }
    return;
  }
  const view = q.v || 'parada', now = nowMin(), isT = fecha === isoToday();
  body.innerHTML = `${fecha === isoToday() ? '<div class="card" id="nextc"></div>' : ''}<div class="seg"><a href="${link({ v: 'parada' })}" class="${view === 'parada' ? 'on' : ''}">Horas en una parada</a><a href="${link({ v: 'tabla' })}" class="${view === 'tabla' ? 'on' : ''}">Tabla</a></div><div class="card" id="hc"></div>`;
  const hc = $('#hc');
  if ($('#nextc')) nextCard($('#nextc'), ri, rid);
  if (view === 'tabla') {
    const rows = Array.from({ length: C.T }, (_, k) => C.times.subarray(k * C.len, (k + 1) * C.len));
    const ni = isT ? rows.findIndex(t => t[0] >= now) : -1;
    const other = dir.trips - C.T;
    hc.innerHTML = `<div class="small muted" style="margin-bottom:8px">${C.T} salidas con el recorrido completo${other ? ` (+${other} con recorrido parcial: míralas en «Horas en una parada»)` : ''}.</div><div class="tblwrap"><table class="hor"><thead><tr class="stp">${C.s.map(s => `<th style="background:color-mix(in srgb,${routeColor(r)} 18%,var(--card));color:var(--ink)">${esc(stopName(s))}</th>`).join('')}</tr></thead><tbody>${rows.map((t, i) => `<tr class="${i === ni ? 'next' : ''}">${Array.from(t).map(x => `<td>${fmt(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const nx = $('tr.next', hc); if (nx) $('.tblwrap', hc).scrollTop = nx.offsetTop - 60;
    return;
  }
  const sel = Math.min(+(q.s ?? 0), C.len - 2);
  hc.innerHTML = `<label class="lbl">Parada</label><select id="ps">${C.s.slice(0, -1).map((s, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(stopName(s))}</option>`).join('')}</select><div class="tchips" style="margin-top:10px" id="tc"></div>`;
  const draw = i => {
    const sid = C.s[i]; const ts = [];
    dir.pats.forEach(p => { const pos = p.s.indexOf(sid); if (pos < 0 || pos === p.len - 1) return; for (let k = 0; k < p.T; k++) ts.push(p.times[k * p.len + pos]); });
    ts.sort((a, b) => a - b); const ni = isT ? ts.findIndex(t => t >= now) : -1;
    $('#tc').innerHTML = ts.map((t, k) => `<span class="tchip ${k === ni ? 'next' : ''} ${ni >= 0 && k < ni ? 'past' : ''}">${fmt(t)}</span>`).join('') || '<div class="empty">Sin salidas.</div>';
    const nx = $('.tchip.next'); if (nx) nx.scrollIntoView({ block: 'nearest' });
  };
  $('#ps').onchange = e => draw(+e.target.value); draw(sel);
}

/* ================== Tarjeta: próximo autobús/tren de una línea ================== */
async function geoGranted() { try { return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch { return false; } }
async function nextCard(el, ri, rid) {
  if (ri == null) { el.remove(); return; }
  const r = NET.routes[ri], noun = NOUN[r.m];
  el.innerHTML = `<h2>Próximo ${noun}</h2>${spinner()}`;
  const day = await loadDay(isoToday()); if (rid !== renderId) return;
  const dirs = routeDirections(day.D, ri);
  const nd = new Date(); nd.setDate(nd.getDate() + 1); const tomorrow = isoDate(nd);
  let di = 0, si = 0;
  if (!dirs.length) {
    el.innerHTML = `<h2>Próximo ${noun}</h2><div class="note"><b>Hoy no circula.</b> <span id="nxt"></span></div><a class="btn sm" href="#/mas">${ic('taxi')} Teléfonos de taxi</a>`;
    loadDay(tomorrow).then(d2 => { const ds = routeDirections(d2.D, ri); const f = ds.flatMap(d => d.pats.map(p => p.times[0])).sort((a, b) => a - b)[0]; if (f != null && $('#nxt', el)) $('#nxt', el).textContent = `Mañana sale a las ${fmt(f)}.`; }).catch(() => { });
    return;
  }
  const timesAt = (D, dir, sid, from) => { const ts = []; for (const p of dir.pats) { const pos = p.s.indexOf(sid); if (pos < 0 || pos === p.len - 1) continue; for (let k = 0; k < p.T; k++) { const t = p.times[k * p.len + pos]; if (t >= from) ts.push(t); } } return ts.sort((a, b) => a - b); };
  const draw = async () => {
    const dir = dirs[di], stops = dir.canon.s.slice(0, -1); si = Math.min(si, stops.length - 1);
    const sid = stops[si], now = nowMin(), all = timesAt(day.D, dir, sid, now - 20), past = all.filter(t => t < now).slice(-1), ts = all.filter(t => t >= now).slice(0, past.length ? 3 : 4);
    el.innerHTML = `<h2>Próximo ${noun}</h2>
      ${dirs.length > 1 ? `<select class="nx-dir" aria-label="Dirección" style="margin-bottom:8px">${dirs.map((d, i) => `<option value="${i}" ${i === di ? 'selected' : ''}>Hacia ${esc(d.h)}</option>`).join('')}</select>` : `<div class="small muted" style="margin-bottom:6px">Hacia <b>${esc(dir.h)}</b></div>`}
      <div class="field"><select class="nx-stop" aria-label="Parada">${stops.map((s2, i) => `<option value="${i}" ${i === si ? 'selected' : ''}>${esc(stopName(s2))}</option>`).join('')}</select><button class="btn icon nx-loc" title="Parada más cercana" aria-label="Elegir la parada más cercana">${ic('pin')}</button></div>
      <div class="nx-list">${past.map(t => `<div class="nx past" title="Horario programado: puede que aún no haya pasado"><b>${fmt(t)}</b><span>hace ${now - t} min · ¿aún no pasó?</span></div>`).join('')}${ts.length ? ts.map((t, k) => `<div class="nx ${k === 0 ? 'first' : ''}"><b>${fmt(t)}</b><span>${t - now <= 0 ? 'ahora' : t - now < 60 ? 'en ' + (t - now) + ' min' : 'en ' + fmtDur(t - now)}</span></div>`).join('') : `<div class="note" style="width:100%"><b>Fuera de horario:</b> hoy ya no pasa ningún ${noun} por aquí${(() => { const l = timesAt(day.D, dir, sid, 0).filter(t => t < now).pop(); return l != null ? ` (el último pasó a las ${fmt(l)})` : ''; })()}. <span class="nx-tmw"></span> <a href="#/mas">${ic('taxi')} Taxi</a></div>`}</div>
      <div class="tiny muted" style="margin-top:6px">Horario programado (no en tiempo real).</div>`;
    $('.nx-stop', el).onchange = e => { si = +e.target.value; draw(); };
    if ($('.nx-dir', el)) $('.nx-dir', el).onchange = e => { di = +e.target.value; si = 0; draw(); };
    $('.nx-loc', el).onclick = async () => { try { const c = await locate(); pickNearest(c); draw(); } catch (er) { toast(er.message); } };
    if (!ts.length) loadDay(tomorrow).then(d2 => { const ds = routeDirections(d2.D, ri).find(d => d.h === dir.h) || routeDirections(d2.D, ri)[0]; const f = ds && timesAt(d2.D, ds, sid, 0)[0]; const x = $('.nx-tmw', el); if (x && f != null) x.textContent = `Mañana el primero pasa a las ${fmt(f)}.`; }).catch(() => { });
  };
  const pickNearest = c => { let best = null; dirs.forEach((d, i) => d.canon.s.slice(0, -1).forEach((s2, j) => { const m = dist(c.latitude, c.longitude, NET.lat[s2], NET.lon[s2]); if (!best || m < best[0]) best = [m, i, j]; })); if (best) { di = best[1]; si = best[2]; } };
  await draw();
  if (await geoGranted()) { try { const c = await locate(); if (rid !== renderId) return; pickNearest(c); draw(); } catch { } }
}

/* ================== Vista: Paradas (búsqueda, cerca de mí, mapa) ================== */
async function viewParadas(q, rid) {
  setHeader('Paradas', false);
  main.innerHTML = spinner('Cargando paradas…');
  await loadNet(); if (rid !== renderId) return;
  if (q.v === 'mapa') { go('mapa'); return; }
  const view = 'lista';
  main.innerHTML = `<div class="card"><div class="field"><input type="search" id="s" placeholder="Parada, estación, calle o pueblo" value="${esc(q.q || '')}" aria-label="Buscar parada"><button class="btn icon" id="near" title="Cerca de mí" aria-label="Paradas cerca de mí">${ic('pin')}</button></div>
    <div class="small" style="margin-top:8px"><a href="#/mapa" id="onmap0">Ver todas las paradas en el mapa ›</a></div><a class="btn sm" id="onmap" hidden style="margin-top:8px"></a><div class="small muted" id="msg" style="margin-top:8px"></div></div><div id="body"></div>`;
  const item = (i, d) => `<a class="li" href="#/parada/${esc(NET.stops[i][0])}"><span style="display:flex;gap:3px">${stopModes(i).slice(0, 2).map(modeChip).join('')}</span><span class="grow"><span class="title">${esc(stopName(i))}</span><span class="sub">${esc(stopModes(i).map(m => MODE[m].short).join(' · '))}${NET.stops[i][4] ? ' · ' + esc(nucName(NET.stops[i][4])) : ''}${d != null ? ' · a ' + fmtDist(d) : ''}</span></span><span class="chev">›</span></a>`;
  if (view === 'mapa') {
    $('#s').closest('.field').hidden = true;
    $('#body').innerHTML = `<div class="card" style="padding:8px"><div class="map" id="map" style="height:62vh"></div><div class="small muted legend" style="margin:8px 4px 0">${Object.keys(MODE).map(m => `<span><span class="pin" style="display:inline-block;width:10px;height:10px;border-width:2px;background:${MODE[m].color};vertical-align:-1px"></span> ${MODE[m].short}</span>`).join('')}</div></div>`;
    const L = await getLeaflet(); if (rid !== renderId) return;
    const map = L.map('map').setView(SEVILLA, 15); tiles(L, map); addFullscreen(L, map, $('#map'));
    const layer = L.layerGroup().addTo(map);
    const draw = () => {
      layer.clearLayers(); const b = map.getBounds();
      if (map.getZoom() < 14) { $('#msg').textContent = 'Acércate para ver las paradas.'; return; }
      $('#msg').textContent = 'Toca una parada para ver sus próximas salidas.';
      let k = 0;
      for (let i = 0; i < NET.n && k < 600; i++) { if (!b.contains([NET.lat[i], NET.lon[i]])) continue; k++; const m = stopModes(i)[0] || 'bus';
        L.circleMarker([NET.lat[i], NET.lon[i]], { radius: m === 'metro' || m === 'rail' ? 8 : 6, color: '#fff', weight: 2, fillColor: MODE[m].color, fillOpacity: 1 }).addTo(layer).bindPopup(`<b>${esc(stopName(i))}</b><br>${esc(stopModes(i).map(x => MODE[x].short).join(' · '))}<br><a href="#/parada/${esc(NET.stops[i][0])}">Próximas salidas ›</a>`); }
    };
    map.on('moveend', draw); draw();
    $('#near').closest('.field').hidden = true;
    const btn = L.control({ position: 'topright' }); btn.onAdd = () => { const d = L.DomUtil.create('button', 'btn sm'); d.innerHTML = ic('pin') + ' Mi ubicación'; d.onclick = async e => { e.stopPropagation(); try { const c = await locate(); map.setView([c.latitude, c.longitude], 16); L.circleMarker([c.latitude, c.longitude], { radius: 8, color: '#fff', weight: 3, fillColor: '#1a73e8', fillOpacity: 1 }).addTo(map); } catch (er) { toast(er.message); } }; return d; }; btn.addTo(map);
    return;
  }
  const draw = () => {
    const ws = norm($('#s').value).split(' ').filter(Boolean);
    $('#onmap').hidden = !ws.length; $('#onmap').href = '#/mapa?' + qs({ s: $('#s').value.trim() }); $('#onmap').innerHTML = `${ic('map')} Ver en el mapa las paradas cerca de «${$('#s').value.trim()}» ›`;
    if (!ws.length) { $('#body').innerHTML = `<div class="card empty">Busca entre ${NET.n.toLocaleString('es-ES')} paradas y estaciones o toca ${ic('pin')} para ver las cercanas.</div>`; return; }
    const out = []; const seen = new Set();
    for (let i = 0; i < NET.n && out.length < 80; i++) { const s = NET.sNorm[i] + ' ' + norm(nucName(NET.stops[i][4])); if (ws.every(w => s.includes(w))) out.push(i); }
    $('#body').innerHTML = `<div class="card"><div class="list">${out.map(i => item(i)).join('') || '<div class="empty">Ninguna parada coincide.</div>'}</div></div>`;
  };
  $('#s').oninput = () => { draw(); history.replaceState(null, '', '#/paradas' + ($('#s').value ? '?q=' + encodeURIComponent($('#s').value) : '')); };
  $('#near').onclick = async () => {
    $('#msg').textContent = 'Buscando tu ubicación…';
    try { const c = await locate(); const n = nearestStops(c.latitude, c.longitude, 30); $('#msg').textContent = 'Paradas más cercanas a ti:'; $('#body').innerHTML = `<div class="card"><div class="list">${n.map(([i, d]) => item(i, d)).join('')}</div></div>`; }
    catch (e) { $('#msg').textContent = e.message; }
  };
  draw();
  if (!$('#s').value && await geoGranted() && rid === renderId) $('#near').click();
}

/* ================== Vista: Mapa completo con selector de línea ================== */
async function viewMapa(q, rid) {
  setHeader('Mapa', false);
  main.innerHTML = spinner('Cargando mapa…');
  await loadNet(); if (rid !== renderId) return;
  LGROUPS = null; const G = allLineGroups();
  const optLabel = r => isLong(r) ? (r.t ? `${r.t} (${r.n})` : r.n) : r.t ? `${r.n} · ${r.t}` : r.n;
  const valLabel = v => { const r = NET.routes.find(x => routeVal(x) === v); return r ? optLabel(r) : 'Todas las paradas — elige una línea'; };
  main.classList.add('full');
  main.innerHTML = `<div class="mapbar"><input type="hidden" id="ln" value=""><div class="mbrow"><button type="button" class="lnbtn" id="lnbtn" aria-haspopup="dialog"><span class="grow" id="lnlbl">Todas las paradas — elige una línea</span><span aria-hidden="true">▾</span></button><button type="button" class="msbtn" id="msbtn" aria-label="Buscar un sitio" aria-expanded="false" title="Buscar un sitio">${ic('search')}</button></div></div>
    <div class="map fullmap" id="map"></div><div id="lninfo"></div>`;
  $('.mapbar').insertAdjacentHTML('beforeend', `<form class="field mapsearch" id="msf" autocomplete="off"${q.cl || q.s ? '' : ' hidden'}><input type="search" id="msq" placeholder="Paradas cerca de… (pueblo, calle o sitio)" aria-label="Buscar un sitio para ver sus paradas cercanas" value="${esc(q.cl || q.s || '')}"><button class="btn icon" type="submit" aria-label="Ver paradas cercanas">${ic('pin')}</button></form>`);
  const L = await getLeaflet(); if (rid !== renderId) return;
  const map = L.map('map', { zoomControl: false }).setView(SEVILLA, 13); tiles(L, map); L.control.zoom({ position: 'topright' }).addTo(map);
  const stopsLayer = L.layerGroup().addTo(map), lineLayer = L.layerGroup().addTo(map);
  let current = '';
  let manyOn = false; // resultados de una búsqueda en pantalla
  const drawStops = () => {
    stopsLayer.clearLayers(); if (current) return;
    // con sitios de interés o resultados de búsqueda a la vista, las paradas solo si se piden
    if ((store.get('poiSel', []).length || manyOn) && !store.get('poiStops', false)) { if (!$('.nearlist') && !manyOn) $('#lninfo').innerHTML = ''; return; }
    const keepInfo = $('.nearlist');
    if (map.getZoom() < 15) { if (!keepInfo) $('#lninfo').innerHTML = '<div class="maphint">Acércate para ver las paradas, o elige una línea arriba.</div>'; return; }
    if (!keepInfo) $('#lninfo').innerHTML = '<div class="maphint">Toca una parada para ver sus próximas salidas.</div>';
    const b = map.getBounds(); let k = 0;
    for (let i = 0; i < NET.n && k < 500; i++) { if (!b.contains([NET.lat[i], NET.lon[i]])) continue; k++; const m = stopModes(i)[0] || 'bus';
      L.circleMarker([NET.lat[i], NET.lon[i]], { radius: m === 'metro' || m === 'rail' ? 8 : 6, color: '#fff', weight: 2, fillColor: MODE[m].color, fillOpacity: 1 }).addTo(stopsLayer).bindPopup(`<b>${esc(stopName(i))}</b><br>${esc(stopModes(i).map(x => MODE[x].short).join(' · '))}<br><a href="#/parada/${esc(NET.stops[i][0])}">Próximas salidas ›</a>`); }
  };
  map.on('moveend', drawStops);
  const stopMarker = (la, lo, name, key, c, n) => L.circleMarker([la, lo], { radius: 6, color: '#fff', weight: 2, fillColor: c, fillOpacity: 1 }).bindPopup(`<b>${n ? n + '. ' : ''}${esc(name)}</b>${key ? `<br><a href="#/parada/${esc(key)}">Próximas salidas ›</a>` : ''}`);
  const showLine = async v => {
    current = v; lineLayer.clearLayers(); stopsLayer.clearLayers();
    history.replaceState(null, '', '#/mapa' + (v ? '?l=' + encodeURIComponent(v) : ''));
    if (!v) { $('#lninfo').innerHTML = ''; drawStops(); return; }
    $('#lninfo').innerHTML = `<div class="maphint">${spinner('Dibujando la línea…')}</div>`;
    const pts = []; let r, href, nstops = 0;
    try {
      if (v.startsWith('c:')) {
        const id = v.slice(2); const [info, par] = await Promise.all([api(`lineas/${id}?lang=ES`, { ttl: DAY }), api(`lineas/${id}/paradas`, { ttl: DAY })]);
        r = NET.routes[NET.ctasRoute.get(id)] || { n: lineLabel(info), t: lineTitle(info), m: 'bus', c: info.color };
        const c = routeColor({ ...r, c: info.color || r.c }); href = '#/linea/' + id;
        const poly = a => (a || []).map(e => String(Array.isArray(e) ? e[0] : e).split(',').slice(0, 2).map(Number)).filter(p => p.length === 2 && p.every(isFinite) && p[0]);
        const pi = poly(info.polilineaIda).length ? poly(info.polilineaIda) : poly(info.polilinea), pv = poly(info.polilineaVuelta);
        if (pi.length) { L.polyline(pi, { color: c, weight: 6, opacity: .9 }).addTo(lineLayer); pts.push(...pi); }
        if (pv.length) { L.polyline(pv, { color: c, weight: 4, opacity: .7, dashArray: '8 8' }).addTo(lineLayer); pts.push(...pv); }
        const ps = (par.paradas || []).sort((a, b) => a.sentido - b.sentido || a.orden - b.orden);
        const seen = new Set(); ps.forEach(p => { if (seen.has(p.idParada)) return; seen.add(p.idParada); nstops++; const la = +p.latitud, lo = +p.longitud; if (!la) return; pts.push([la, lo]); stopMarker(la, lo, nice(p.nombre), 'c' + p.idParada, c).addTo(lineLayer); });
      } else {
        const key = v.slice(2), ri = NET.routeByKey.get(key); r = NET.routes[ri]; href = '#/l/' + encodeURIComponent(key);
        const c = routeColor(r); let dirs = [];
        // si hoy no circula (p. ej. trenes que no van todos los días), se mira el recorrido de los próximos días
        for (let k = 0; k < 8 && !dirs.length; k++) { const d0 = new Date(); d0.setDate(d0.getDate() + k); try { dirs = routeDirections((await loadDay(isoDate(d0))).D, ri); } catch { } }
        const seen = new Set();
        dirs.forEach((d, i) => { const line = d.canon.s.map(s2 => [NET.lat[s2], NET.lon[s2]]); pts.push(...line); L.polyline(line, { color: c, weight: i ? 4 : 6, opacity: i ? .7 : .9, dashArray: i ? '8 8' : null }).addTo(lineLayer);
          d.canon.s.forEach((s2, j) => { if (seen.has(s2)) return; seen.add(s2); nstops++; stopMarker(NET.lat[s2], NET.lon[s2], stopName(s2), NET.stops[s2][0], c, i === 0 ? j + 1 : 0).addTo(lineLayer); }); });
      }
      if (current !== v) return;
      if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24] });
      $('#lninfo').innerHTML = `<div class="maphint"><div class="row" style="gap:10px">${rBadge(r)}<span class="grow small" style="flex:3">${esc(r.t || '')}<br><span class="muted">${nstops} paradas · toca una para ver sus horarios</span></span><a class="btn sm" href="${href}" style="flex:none">Horario ›</a></div></div>`;
    } catch (e) { $('#lninfo').innerHTML = `<div class="maphint note">${esc(e.message)}</div>`; }
  };
  const pickLine = v => { $('#ln').value = v; $('#lnlbl').textContent = valLabel(v); closeSheet(); nearLayer.clearLayers(); showLine(v); };
  $('#lnbtn').onclick = () => {
    const openSet = new Set(store.get('mapOpen', []));
    const bg = openSheet('Elegir línea', `<input type="search" id="lns" placeholder="Buscar línea, pueblo o calle" aria-label="Buscar línea"><button type="button" class="li" data-v="" style="width:100%;margin-top:6px"><span class="grow"><span class="title">Todas las paradas</span></span></button><div id="lnsecs"></div>`);
    const draw = () => {
      const ws = norm($('#lns', bg).value).split(' ').filter(Boolean);
      $('#lnsecs', bg).innerHTML = SECTIONS.map(([k, t]) => { const gs = G.get(k).filter(g => ws.every(w => g.s.includes(w)) && g.rs.some(r => r.f !== 'ctas' || NET.routes.includes(r))); if (!gs.length) return '';
        const rows = gs.flatMap(g => g.rs.filter(r => NET.routes.includes(r) && ws.every(w => norm(r.n + ' ' + (r.t || '') + ' ' + MODE[r.m].label + ' ' + r.f).includes(w))).map(r => `<button type="button" class="li" data-v="${esc(routeVal(r))}">${rBadge(r)}<span class="grow"><span class="title">${esc(isLong(r) ? r.t || r.n : (r.t || r.n).replace(/\s*\([^)]*\)\s*$/, ''))}</span>${!isLong(r) && varNote(r.t) ? `<span class="sub">${esc(varNote(r.t))}</span>` : ''}</span></button>`));
        return `<details class="sec" data-k="${k}"${ws.length || openSet.has(k) ? ' open' : ''}><summary><span class="secdot" style="background:${MODE[k].color}">${secIcon(k)}</span><span class="grow"><b>${esc(t)}</b><span class="small muted"> · ${rows.length}</span></span><span class="secarrow" aria-hidden="true">▾</span></summary><div class="list">${rows.join('')}</div></details>`; }).join('') || '<div class="empty">Ninguna línea coincide.</div>';
      $$('details.sec', bg).forEach(d => d.ontoggle = () => { if (ws.length) return; d.open ? openSet.add(d.dataset.k) : openSet.delete(d.dataset.k); store.set('mapOpen', [...openSet]); });
    };
    bg.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) pickLine(b.dataset.v); });
    $('#lns', bg).oninput = draw; draw();
  };
  // Paradas más cercanas a un sitio
  const nearLayer = L.layerGroup().addTo(map);
  let picked = null;
  const showNear = async (code, label) => {
    $('#lninfo').innerHTML = `<div class="maphint">${spinner('Buscando paradas cercanas…')}</div>`;
    let E = null; try { E = await resolveEndpoint(code, label); } catch { }
    if (!E || E.lat == null) { $('#lninfo').innerHTML = '<div class="maphint note">No encuentro ese sitio. Prueba a escribirlo de otra forma o elígelo de la lista.</div>'; return; }
    const la = E.lat, lo = E.lon, name = (label || E.label || '').replace(' (centro)', '');
    current = ''; $('#ln').value = ''; $('#lnlbl').textContent = valLabel(''); lineLayer.clearLayers(); nearLayer.clearLayers();
    history.replaceState(null, '', '#/mapa?' + qs({ c: code, cl: name }));
    const seenG = new Set(), list = [];
    for (const [i, d] of nearestStops(la, lo, 80)) { if (seenG.has(NET.grp[i])) continue; seenG.add(NET.grp[i]); if (list.length >= 10 || (d > 2500 && list.length >= 3)) break; list.push([i, d]); }
    L.marker([la, lo]).addTo(nearLayer).bindPopup(`<b>${esc(name)}</b>`);
    list.forEach(([i, d], n) => { const m = stopModes(i)[0] || 'bus';
      L.marker([NET.lat[i], NET.lon[i]], { icon: L.divIcon({ className: '', html: `<div class="nearpin" style="background:${MODE[m].color}">${n + 1}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(nearLayer)
        .bindPopup(`<b>${n + 1}. ${esc(stopName(i))}</b><br>${esc(stopModes(i).map(x => MODE[x].label).join(' · '))}<br>${fmtDist(d)} · ~${Router.walkMin(d)} min andando<br><a href="#/parada/${esc(NET.stops[i][0])}">Próximas salidas ›</a>`); });
    
    $('#lninfo').innerHTML = `<div class="maphint nearlist"><div class="row" style="gap:8px;align-items:center"><b class="grow">Paradas más cercanas a ${esc(name)}</b><a class="btn sm pri" href="#/ruta?${qs({ d: code, dl: name })}">Cómo llegar ›</a><button class="btn sm nearx" id="nearx" type="button" aria-label="Cerrar">✕</button></div><div class="list">${list.map(([i, d], n) => `<a class="li" href="#/parada/${esc(NET.stops[i][0])}"><span class="nearnum" style="background:${MODE[stopModes(i)[0] || 'bus'].color}">${n + 1}</span><span class="grow"><span class="title">${esc(stopName(i))}</span><span class="sub">${esc(stopModes(i).map(x => MODE[x].short).join(' · '))} · ${fmtDist(d)} · ~${Router.walkMin(d)} min andando</span></span><span class="chev">›</span></a>`).join('')}</div></div>`;
    const ph = ($('.nearlist')?.offsetHeight || 200) + 20;
    map.fitBounds(L.latLngBounds([[la, lo], ...list.slice(0, 6).map(([i]) => [NET.lat[i], NET.lon[i]])]), { paddingTopLeft: [30, 30], paddingBottomRight: [60, ph], maxZoom: 17 });
    $('#nearx').onclick = () => { nearLayer.clearLayers(); $('#msq').value = ''; history.replaceState(null, '', '#/mapa'); drawStops(); };
  };
  // Todos los sitios de un tipo (centros de salud, miradores…) en el mapa
  let RUTAS = null; const loadRutas = () => RUTAS ||= fetch(DATA + 'rutas.json').then(r => r.ok ? r.json() : { r: [] }).catch(() => ({ r: [] }));
  const go = it => '#/ruta?' + qs({ d: it.code, dl: it.label });
  const pin = (n, col) => L.divIcon({ className: '', html: `<div class="nearpin" style="background:${col}">${n}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] });
  const closePanel = () => { manyOn = false; nearLayer.clearLayers(); $('#msq').value = ''; msShow(false); history.replaceState(null, '', '#/mapa'); $('#lninfo').innerHTML = ''; drawStops(); };
  const showMany = (list, title) => {
    manyOn = true; stopsLayer.clearLayers(); current = ''; $('#ln').value = ''; $('#lnlbl').textContent = valLabel(''); lineLayer.clearLayers(); nearLayer.clearLayers();
    history.replaceState(null, '', '#/mapa?' + qs({ s: title }));
    const mk = [];
    list.forEach((it, k) => { const m = L.marker([it.la, it.lo], { icon: pin(k + 1, it.ri != null ? (it.cat !== 'Sendero' ? '#1a73e8' : '#0b7a55') : '#c2185b') }).addTo(nearLayer)
      .bindPopup(`<b>${k + 1}. ${esc(it.label)}</b><br><span class="small">${esc(it.sub)}</span><br><a href="${go(it)}">Cómo llegar ›</a>${it.ri != null ? ` · <a href="#" data-ruta="${k}">Ver ruta</a>` : ''}`); mk.push(m); });
    $('#lninfo').innerHTML = `<div class="maphint nearlist"><div class="row" style="gap:8px;align-items:center"><b class="grow">${list.length} resultados: ${esc(title)}</b><button class="btn sm nearx" id="nearx" type="button" aria-label="Cerrar">✕</button></div><div class="list">${list.map((it, k) => `<div class="li manyrow" data-k="${k}"><span class="nearnum" style="background:${it.ri != null ? (it.cat !== 'Sendero' ? '#1a73e8' : '#0b7a55') : '#c2185b'}">${k + 1}</span><span class="grow"><span class="title">${esc(it.label)}</span><span class="sub">${esc(it.sub)}</span></span><a class="btn sm" href="${go(it)}">Cómo llegar ›</a></div>`).join('')}</div></div>`;
    $('#nearx').onclick = closePanel;
    $$('.manyrow').forEach(r => r.onclick = e => { if (e.target.closest('a')) return; const it = list[+r.dataset.k]; if (it.ri != null) return showRuta(it); map.setView([it.la, it.lo], 16); mk[+r.dataset.k].openPopup(); });
    map.on('popupopen', ev => { const a = ev.popup.getElement()?.querySelector('[data-ruta]'); if (a) a.onclick = e2 => { e2.preventDefault(); showRuta(list[+a.dataset.ruta]); }; });
    const ph = ($('.nearlist')?.offsetHeight || 200) + 20;
    map.fitBounds(L.latLngBounds(list.slice(0, 20).map(it => [it.la, it.lo])), { paddingTopLeft: [30, 30], paddingBottomRight: [60, ph], maxZoom: 16 });
  };
  // Ruta verde (bici o senderismo) dibujada en el mapa
  const showRuta = async it => {
    const R = (await loadRutas()).r?.[it.ri]; if (!R) return showNear(it.code, it.label);
    current = ''; $('#ln').value = ''; $('#lnlbl').textContent = valLabel(''); lineLayer.clearLayers(); nearLayer.clearLayers();
    const col = R.k === 'bici' ? '#1a73e8' : '#0b7a55', pts = [];
    R.s.forEach(seg => { const l = seg.map(([a, b]) => [a / 1e5, b / 1e5]); pts.push(...l); L.polyline(l, { color: col, weight: 5, opacity: .9 }).addTo(nearLayer); });
    const st = R.s[0][0].map(x => x / 1e5);
    L.marker(st, { icon: pin('▶', col) }).addTo(nearLayer).bindPopup(`<b>Inicio</b><br><a href="${go({ code: `p:${st[0].toFixed(5)},${st[1].toFixed(5)}`, label: 'Inicio: ' + R.n })}">Cómo llegar ›</a>`);
    const stops = nearestStops(st[0], st[1], 4).filter(([, d]) => d < 1500);
    const kmTxt = String(R.km).replace('.', ',');
    $('#lninfo').innerHTML = `<div class="maphint nearlist"><div class="row" style="gap:8px;align-items:center"><span class="grow"><b>${R.k === 'bici' ? '' + ic('bike') + '' : '' + ic('hike') + ''} ${esc(R.n)}</b><br><span class="small muted">${/v[ií]a verde|corredor verde/i.test(R.n) ? 'Vía verde (a pie y en bici)' : R.k === 'bici' ? 'Ruta en bici' : 'Sendero'} · ${kmTxt} km en el mapa</span></span><button class="btn sm nearx" id="nearx" type="button" aria-label="Cerrar">✕</button></div>
      <div class="row" style="gap:6px;margin:8px 0;flex-wrap:wrap"><a class="btn sm pri" href="${go({ code: `p:${st[0].toFixed(5)},${st[1].toFixed(5)}`, label: 'Inicio: ' + R.n })}">Cómo llegar al inicio ›</a><a class="btn sm" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${st[0]},${st[1]}&travelmode=${R.k === 'bici' ? 'bicycling' : 'walking'}">Google Maps ↗</a></div>
      ${stops.length ? `<div class="small muted">Paradas cerca del inicio:</div><div class="list">${stops.map(([i, d]) => `<a class="li" href="#/parada/${esc(NET.stops[i][0])}"><span class="grow"><span class="title">${esc(stopName(i))}</span><span class="sub">${esc(stopModes(i).map(x => MODE[x].short).join(' · '))} · ${fmtDist(d)}</span></span><span class="chev">›</span></a>`).join('')}</div>` : ''}</div>`;
    $('#nearx').onclick = closePanel;
    history.replaceState(null, '', '#/mapa?' + qs({ r: it.ri, rl: R.n }));
    const ph = ($('.nearlist')?.offsetHeight || 200) + 20;
    map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [30, 30], paddingBottomRight: [60, ph], maxZoom: 16 });
  };
  const msShow = on => { $('#msf').hidden = !on; $('#msbtn').setAttribute('aria-expanded', String(on)); $('#msbtn').classList.toggle('on', on); if (on) $('#msq').focus(); setTimeout(() => map.invalidateSize(), 50); };
  $('#msbtn').onclick = () => msShow($('#msf').hidden);
  autocomplete($('#msq'), it => { picked = it; if (!it) return; it.ri != null ? showRuta(it) : showNear(it.code, it.label); });
  $('#msf').onsubmit = async e => { e.preventDefault(); $('#msq').blur(); const v = $('#msq').value.trim(); if (!v) return;
    if (picked && picked.label === v) return picked.ri != null ? showRuta(picked) : showNear(picked.code, picked.label);
    const many = await searchPois(v, { limit: 40 }).catch(() => []);
    if (many.cat && many.length > 1) return showMany(many, v);
    const it = searchLocal(v)[0] || (await searchAddress(v))[0]; if (it) { picked = it; showNear(it.code, it.label); } else $('#lninfo').innerHTML = '<div class="maphint note">No encuentro ese sitio. Prueba a escribirlo de otra forma.</div>'; };
  const loc = L.control({ position: 'topright' }); loc.onAdd = () => { const d = L.DomUtil.create('button', 'maploc'); d.innerHTML = ICON.pin; d.title = 'Mi ubicación'; d.onclick = async ev => { ev.stopPropagation(); try { const c = await locate(); map.setView([c.latitude, c.longitude], 16); L.circleMarker([c.latitude, c.longitude], { radius: 8, color: '#fff', weight: 3, fillColor: '#1a73e8', fillOpacity: 1 }).addTo(map); } catch (er) { toast(er.message); } }; return d; }; loc.addTo(map);
  // Capa de Sevici (bicis públicas) con bicis y huecos libres
  const seviLayer = L.layerGroup(); let seviOn = false;
  const sv = L.control({ position: 'topright' }); sv.onAdd = () => { const d = L.DomUtil.create('button', 'maploc sevibtn'); d.type = 'button'; d.innerHTML = ICON.bike; d.title = 'Ver estaciones de Sevici'; d.setAttribute('aria-label', d.title); d.setAttribute('aria-pressed', 'false');
    d.onclick = async ev => { ev.stopPropagation(); seviOn = !seviOn; d.classList.toggle('on', seviOn); d.setAttribute('aria-pressed', String(seviOn));
      if (!seviOn) { seviLayer.remove(); return; }
      try { const st = await loadSevici(); seviLayer.clearLayers();
        st.forEach(x => L.circleMarker([x.la, x.lo], { radius: 6, weight: 2, color: '#fff', fillColor: !x.ok ? '#888' : x.b ? '#e2001a' : '#f0a000', fillOpacity: .95 }).addTo(seviLayer)
          .bindPopup(`<b>Sevici · ${esc(x.n)}</b><br>${x.ok ? `${ic('bike')} ${x.b} bicis · 🅿️ ${x.e} huecos` : 'Fuera de servicio'}<br><span class="small">Datos en tiempo real de CityBikes</span>`));
        seviLayer.addTo(map); toast(`Sevici: ${st.length} estaciones (rojo: con bicis, naranja: sin bicis)`);
      } catch { toast('No se pudieron cargar las estaciones de Sevici'); seviOn = false; d.classList.remove('on'); } };
    L.DomEvent.disableClickPropagation(d); return d; }; sv.addTo(map);
  // Sitios de interés por tipo (como la capa de Sevici)
  const POI_GROUPS = [
    ['Salud', '#d32f2f', ['Hospital', 'Centro de salud', 'Farmacia', 'Dentista'], 'health'],
    ['Educación', '#6a1b9a', ['Colegio', 'Instituto', 'Universidad', 'Guardería', 'Academia', 'Conservatorio', 'Biblioteca'], 'school'],
    ['Servicios públicos', '#455a64', ['Ayuntamiento', 'Oficina pública', 'Oficina de empleo', 'Servicios sociales', 'Policía', 'Bomberos', 'Juzgado', 'Correos', 'Centro cívico'], 'landmark'],
    ['Deporte', '#ef6c00', ['Polideportivo', 'Pabellón', 'Piscina', 'Campo de fútbol', 'Pista de pádel', 'Pista de tenis', 'Pista de baloncesto', 'Gimnasio', 'Gimnasio al aire libre', 'Skatepark', 'Pista de atletismo', 'Estadio', 'Golf', 'Centro hípico'], 'sport'],
    ['Naturaleza y ocio', '#2e7d32', ['Parque', 'Parque canino', 'Parque infantil', 'Jardín', 'Mirador', 'Merendero', 'Espacio natural', 'Camping', 'Zoo', 'Parque temático'], 'tree'],
    ['Cultura y turismo', '#8d6e63', ['Museo', 'Monumento', 'Castillo', 'Yacimiento', 'Teatro', 'Cine', 'Iglesia', 'Información turística', 'Hotel'], 'castle'],
    ['Compras y otros', '#00838f', ['Mercado', 'Supermercado', 'Centro comercial', 'Banco', 'Gasolinera', 'Cementerio', 'Estación', 'Estación de autobuses'], 'cart'],
    ['Rutas verdes', '#1a73e8', ['Ruta en bici', 'Sendero'], 'bike']];
  const poiLayer = L.layerGroup().addTo(map), rutaLayer = L.layerGroup().addTo(map);
  let poiSel = new Set(store.get('poiSel', []));
  const catColor = c => (POI_GROUPS.find(g => g[2].includes(c)) || [, '#555'])[1];
  const catIcon = c => ICON[(POI_GROUPS.find(g => g[2].includes(c)) || [, , , 'pin'])[3]];
  const drawPois = async () => {
    poiLayer.clearLayers(); rutaLayer.clearLayers(); $('.poibtn')?.classList.toggle('on', poiSel.size > 0);
    if (!poiSel.size) return;
    const P = await loadPois(); if (!P) return;
    const b = map.getBounds().pad(.2), z = map.getZoom(); let n = 0;
    const rutasOn = poiSel.has('Ruta en bici') || poiSel.has('Sendero');
    for (const p of P.p) {
      const cat = P.cats[p.c]; if (!poiSel.has(cat) || !b.contains([p.la, p.lo])) continue;
      if (p.ri != null) continue; // las rutas se dibujan como líneas
      if (++n > 600) break;
      (z >= 14 ? L.marker([p.la, p.lo], { icon: L.divIcon({ className: '', html: `<div class="poipin" style="background:${catColor(cat)}">${catIcon(cat)}</div>`, iconSize: [24, 24], iconAnchor: [12, 12] }) })
        : L.circleMarker([p.la, p.lo], { radius: 5, weight: 2, color: '#fff', fillColor: catColor(cat), fillOpacity: .95 })).addTo(poiLayer)
        .bindPopup(`<b>${esc(p.n || cat)}</b><br><span class="small">${esc(cat)}</span><br><a href="#/ruta?${qs({ d: `p:${p.la.toFixed(5)},${p.lo.toFixed(5)}`, dl: p.n || cat })}">Cómo llegar ›</a>`);
    }
    if (rutasOn) { const R = await loadRutas(); (R.r || []).forEach((r, i) => { const multi = /v[ií]a verde|corredor verde/i.test(r.n); if (!(multi || poiSel.has(r.k === 'bici' ? 'Ruta en bici' : 'Sendero'))) return;
      r.s.forEach(seg => L.polyline(seg.map(([a, c]) => [a / 1e5, c / 1e5]), { color: r.k === 'bici' || multi ? '#1a73e8' : '#2e7d32', weight: 4, opacity: .8 }).addTo(rutaLayer)
        .bindPopup(`<b>${esc(r.n)}</b><br><span class="small">${multi ? 'Vía verde (a pie y en bici)' : r.k === 'bici' ? 'Ruta en bici' : 'Sendero'} · ${String(r.km).replace('.', ',')} km</span><br><a href="#/mapa?${qs({ r: i, rl: r.n })}">Ver ruta y cómo llegar ›</a>`)); }); }
    if (n > 600) toast('Hay muchos sitios: acércate para verlos todos');
  };
  map.on('moveend', () => { if (poiSel.size) drawPois(); });
  const pc = L.control({ position: 'topright' }); pc.onAdd = () => { const d = L.DomUtil.create('button', 'maploc poibtn'); d.type = 'button'; d.innerHTML = ICON.landmark; d.title = 'Sitios de interés por tipo'; d.setAttribute('aria-label', d.title);
    d.onclick = ev => { ev.stopPropagation();
      const bg = openSheet('Sitios de interés en el mapa', `<div class="small muted" style="margin-bottom:8px">Elige qué tipos de sitio quieres ver. Toca uno en el mapa para ver cómo llegar.</div>${POI_GROUPS.map(([t, col, cs, gic], gi) => `<details class="sec" ${cs.some(c => poiSel.has(c)) ? 'open' : ''}><summary><span class="secdot" style="background:${col}">${ICON[gic]}</span><span class="grow"><b>${esc(t)}</b></span><button type="button" class="btn sm" data-all="${gi}">Todos</button><span class="secarrow" aria-hidden="true">▾</span></summary><div class="chips poichips">${cs.map(c => `<label class="chipbtn${poiSel.has(c) ? ' on' : ''}"><input type="checkbox" value="${esc(c)}" ${poiSel.has(c) ? 'checked' : ''} hidden>${esc(c)}</label>`).join('')}</div></details>`).join('')}<label class="row small" style="gap:8px;margin-top:10px;align-items:center;cursor:pointer"><input type="checkbox" id="poistops" ${store.get('poiStops', false) ? 'checked' : ''}> Mostrar también las paradas de bus, metro y tren</label><div class="row" style="gap:8px;margin-top:12px"><button type="button" class="btn grow" id="poiclr">Quitar todo</button><button type="button" class="btn pri grow" id="poiok">Ver en el mapa</button></div>`);
      const sync = () => $$('.poichips input[type=checkbox]', bg).forEach(i => i.parentElement.classList.toggle('on', i.checked));
      $$('.poichips input[type=checkbox]', bg).forEach(i => i.onchange = sync);
      $$('[data-all]', bg).forEach(bt => bt.onclick = e => { e.preventDefault(); e.stopPropagation(); const cs = POI_GROUPS[+bt.dataset.all][2], boxes = $$('input', bt.closest('details')); const on = !boxes.every(x => x.checked); boxes.forEach(x => x.checked = on); bt.closest('details').open = true; sync(); });
      $('#poiclr', bg).onclick = () => { $$('.poichips input[type=checkbox]', bg).forEach(i => i.checked = false); sync(); };
      $('#poiok', bg).onclick = () => { poiSel = new Set($$('.poichips input[type=checkbox]', bg).filter(i => i.checked).map(i => i.value)); store.set('poiSel', [...poiSel]); store.set('poiStops', $('#poistops', bg).checked); closeSheet(); if (poiSel.size && map.getZoom() < 13) map.setZoom(14); drawPois(); drawStops(); };
    };
    L.DomEvent.disableClickPropagation(d); return d; }; pc.addTo(map);
  if (poiSel.size) setTimeout(drawPois, 300);
  if (q.l) { $('#ln').value = q.l; $('#lnlbl').textContent = valLabel(q.l); showLine(q.l); } else drawStops();
  if (!q.l && q.c) showNear(q.c, q.cl || '');
  else if (!q.l && q.s) $('#msf').requestSubmit();
  else if (!q.l && q.r != null) showRuta({ ri: +q.r, label: q.rl || '', code: '' });
}

/* ================== Vista: Parada (próximas salidas de todos los operadores) ================== */
async function viewParada(key, q, rid) {
  setHeader('Parada', true);
  main.innerHTML = spinner();
  await loadNet(); if (rid !== renderId) return;
  if (/^\d+$/.test(key)) key = 'c' + key;
  const i = NET.byKey.get(key);
  if (i == null) { main.innerHTML = '<div class="card empty">Parada no encontrada en los horarios actuales.</div>'; return; }
  const la = NET.lat[i], lo = NET.lon[i], ms = stopModes(i);
  setHeader(ms.length === 1 && (ms[0] === 'metro' || ms[0] === 'rail') ? 'Estación' : 'Parada', true);
  const g = NET.grp[i]; const sibs = []; for (let j = 0; j < NET.n; j++) if (NET.grp[j] === g) sibs.push(j);
  const nearby = nearestStops(la, lo, 8, j => NET.grp[j] !== g && NET.stops[j][5] & ~NET.stops[i][5]).filter(x => x[1] < 350);
  main.innerHTML = `<div class="card"><div class="hdr"><span style="display:flex;gap:3px">${ms.map(modeChip).join('')}</span><div class="grow"><h2>${esc(stopName(i))}</h2><div class="small muted">${esc(ms.map(m => MODE[m].label).join(' · '))}${NET.stops[i][4] ? ' · ' + esc(nucName(NET.stops[i][4])) : ''}</div></div><span id="star"></span></div>
    <div class="actions"><a class="btn sm" href="${gdir(la, lo)}" target="_blank" rel="noopener">${ic('walk')} Cómo llegar</a><a class="btn sm" href="#/ruta?o=s:${esc(key)}">Salir desde aquí</a><a class="btn sm" href="#/ruta?d=s:${esc(key)}">Ir hasta aquí</a></div></div>
    <div class="card"><h2>Próximas salidas</h2>${sibs.length > 1 ? '<div class="tiny muted" style="margin:-6px 0 6px">Incluye las paradas con el mismo nombre en ambas aceras/andenes.</div>' : ''}<div id="sv">${spinner()}</div></div>
    ${nearby.length ? `<div class="card"><h2>Conexiones cercanas</h2><div class="list">${nearby.map(([j, d]) => `<a class="li" href="#/parada/${esc(NET.stops[j][0])}"><span style="display:flex;gap:3px">${stopModes(j).slice(0, 2).map(modeChip).join('')}</span><span class="grow"><span class="title">${esc(stopName(j))}</span><span class="sub">a ${fmtDist(d)} andando</span></span><span class="chev">›</span></a>`).join('')}</div></div>` : ''}
    <div class="card" style="padding:8px"><div class="map small" id="map"></div></div>`;
  $('#star').appendChild(starBtn('paradas', key));
  try {
    const day = await loadDay(isoToday()); if (rid !== renderId) return;
    const now = nowMin(), until = now + 180, rows = [], routes = new Set(); let stopGroups = [];
    for (const s of sibs) { const at = day.D.at[s]; for (let k = 0; k < at.length; k += 2) { const P = day.D.pats[at[k]], pos = at[k + 1]; routes.add(P.r); if (pos === P.len - 1) continue; for (let t = 0; t < P.T; t++) { const tm = P.times[t * P.len + pos]; if (tm >= now - 15 && tm <= until) rows.push({ tm, r: P.r, h: P.h, s }); } } }
    rows.sort((a, b) => a.tm - b.tm);
    { const lastPast = new Map(); rows.forEach((x, k) => { if (x.tm < now) lastPast.set(x.r + '|' + x.h, k); }); const keep = new Set(lastPast.values()); for (let k = rows.length - 1; k >= 0; k--) if (rows[k].tm < now && !keep.has(k)) rows.splice(k, 1); }
    const shown = rows.slice(0, 40);
    $('#sv').innerHTML = (shown.length ? `<div class="list">${shown.map(x => { const r = NET.routes[x.r], w = x.tm - now; const href = r.f === 'ctas' ? `#/linea/${esc(r.id)}` : `#/l/${encodeURIComponent(r.k)}`; return `<a class="trip${w < 0 ? ' past' : ''}" href="${href}"><div class="tt"><b>${fmt(x.tm)}</b><small>${w < 0 ? 'hace ' + (-w) + ' min' : w === 0 ? 'ahora' : w < 60 ? 'en ' + w + ' min' : ''}</small></div><div class="tb"><div>${rBadge(r)}</div><div class="rt">hacia <b>${esc(x.h)}</b></div>${sibs.length > 1 ? `<div class="meta">${esc(stopName(x.s))}</div>` : ''}</div></a>`; }).join('')}</div>` : '<div class="empty">No hay salidas programadas en las próximas 3 horas.</div>')
      + `<div class="tiny muted" style="margin-top:6px">Horario programado, no en tiempo real. Las salidas en gris de los últimos 15 min puede que aún no hayan pasado.</div>`
      + ([...routes].some(ri => NET.routes[ri].f === 'tussam') ? `<div class="tiny muted" style="margin-top:4px">${ic('clock')} El tiempo real de TUSSAM (lo que marcan los paneles de las paradas) solo está en su app oficial, AppTUSSAM: no lo publican en abierto. <a href="https://www.tussam.es" target="_blank" rel="noopener">tussam.es ↗</a></div>` : '')
      + (routes.size ? `<h3>Líneas que paran aquí</h3><div class="tiles">${(stopGroups = groupRoutes([...routes].map(ri => NET.routes[ri]))).map(tile).join('')}</div>` : '');
    $$('[data-g]', $('#sv')).forEach(b => b.onclick = () => openVariants(stopGroups[+b.dataset.g]));
  } catch (e) { $('#sv').innerHTML = `<div class="note">${esc(e.message)}</div>`; }
  try {
    const L = await getLeaflet(); if (rid !== renderId) return;
    const map = L.map('map').setView([la, lo], 17); tiles(L, map); addFullscreen(L, map, $('#map'));
    sibs.forEach(j => L.circleMarker([NET.lat[j], NET.lon[j]], { radius: 9, color: '#fff', weight: 3, fillColor: MODE[stopModes(j)[0] || 'bus'].color, fillOpacity: 1 }).addTo(map));
    nearby.forEach(([j]) => L.circleMarker([NET.lat[j], NET.lon[j]], { radius: 6, color: '#fff', weight: 2, fillColor: MODE[stopModes(j)[0] || 'bus'].color, fillOpacity: .8 }).addTo(map).bindPopup(`<a href="#/parada/${esc(NET.stops[j][0])}">${esc(stopName(j))}</a>`));
  } catch { $('#map')?.parentElement.remove(); }
}

/* ================== Vista: Favoritos ================== */
let installEvt = null; window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
function viewMas() {
  setHeader('Más', false);
  const f = favs();
  const sec = (t, html) => `<div class="card"><h2>${t}</h2><div class="list">${html || '<div class="empty small">Aún no tienes ninguno. Toca ☆ para guardar.</div>'}</div></div>`;
  const stopItem = k => { const i = NET?.byKey.get(k); return i == null ? '' : `<a class="li" href="#/parada/${esc(k)}"><span style="display:flex;gap:3px">${stopModes(i).slice(0, 2).map(modeChip).join('')}</span><span class="grow"><span class="title">${esc(stopName(i))}</span><span class="sub">${esc(nucName(NET.stops[i][4]))}</span></span><span class="chev">›</span></a>`; };
  const favRutas = f.rutas.map(t => `<a class="li" href="#/ruta?${esc(qs(t.q))}"><span class="ac-ico">${ic('nav')}</span><span class="grow title">${esc(t.label)}</span><span class="chev">›</span></a>`).join('') + f.trips.map(t => `<a class="li" href="#/directos?${esc(qs({ o: t.q.o, d: t.q.d }))}"><span class="ac-ico">${ic('bus')}</span><span class="grow title">${esc(t.label)}</span><span class="chev">›</span></a>`).join('');
  const favLin = f.lineas.map(lineItem).join(''), favPar = f.paradas.map(stopItem).join(''), home = store.get('home', null);
  main.innerHTML = `<div class="card"><div class="hdr"><div class="grow"><h2>${ic('home')} Mi casa</h2><div class="small muted">${home ? esc(home.label) : 'Aún no la has guardado.'}</div></div>${home ? '<button class="btn sm" id="homex" type="button">Quitar</button>' : ''}</div><div class="row" style="gap:6px;margin-top:10px;flex-wrap:wrap"><button type="button" class="btn sm" id="hloc2">${ic('pin')} ${home ? 'Cambiar a' : 'Usar'} mi ubicación</button><button type="button" class="btn sm" id="hmap2">${ic('map')} ${home ? 'Cambiar en' : 'Elegir en'} el mapa</button></div></div>` + (favRutas || favLin || favPar ? (favRutas ? sec('★ Rutas favoritas', favRutas) : '') + (favLin ? sec('★ Líneas favoritas', favLin) : '') + (favPar ? sec('★ Paradas favoritas', favPar) : '')
    : `<div class="card"><h2>★ Favoritos</h2><div class="empty small">Aún no tienes ninguno. Toca ☆ en una ruta, línea o parada para tenerla aquí a mano.</div></div>`) +
    taxiCard('Taxi') +
    `<div class="card"><h2>Enlaces oficiales</h2><div class="list">
      ${[['Consorcio de Transportes del Área de Sevilla', 'https://www.ctas.es', 'Atención al usuario: 955 038 665'], ['Horarios oficiales del Consorcio', OFICIAL + 'horarios_lineas.php', 'siu.ctas.ctan.es'], ['TUSSAM · autobús urbano y tranvía', 'https://www.tussam.es', 'Teléfono: 955 479 000'], ['Metro de Sevilla', 'https://www.metro-sevilla.es', 'Teléfono: 954 032 100'], ['Renfe Cercanías Sevilla', 'https://www.renfe.com/es/es/cercanias/cercanias-sevilla', 'Información: 912 320 320']].map(([t, u, sub]) => `<a class="li" href="${u}" target="_blank" rel="noopener"><span class="ac-ico">${ic('link')}</span><span class="grow"><span class="title">${t}</span><span class="sub">${sub}</span></span><span class="chev">↗</span></a>`).join('')}
    </div></div>
    <div class="card"><h2>Otras provincias (en preparación)</h2><div class="small muted">Ruta Verde ya calcula cómo llegar a Sevilla desde el resto de Andalucía en tren (Renfe) y autobús (ALSA). El transporte dentro de las otras áreas está en preparación; mientras, consulta sus webs oficiales:</div><div class="list" style="margin-top:6px">${AREAS.map(a => `<a class="li" href="${a.web}" target="_blank" rel="noopener"><span class="ac-ico">${ic('link')}</span><span class="grow"><span class="title">${esc(a.n)}</span><span class="sub">Consorcio de Transportes · ${esc(a.tel)}</span></span><span class="chev">↗</span></a>`).join('')}<a class="li" href="https://www.renfe.com" target="_blank" rel="noopener"><span class="ac-ico">${ic('rail')}</span><span class="grow title">Renfe (AVE, Larga y Media Distancia)</span><span class="chev">↗</span></a><a class="li" href="https://www.alsa.es" target="_blank" rel="noopener"><span class="ac-ico">${ic('bus')}</span><span class="grow title">ALSA</span><span class="chev">↗</span></a></div><div class="tiny muted" style="margin-top:6px">Aún no se incluyen empresas que no publican sus horarios en abierto (por ejemplo, Damas en Huelva).</div></div>
    <div class="card"><h2>Instalar en el móvil</h2><div class="small muted">Se abre como una app y funciona sin conexión con lo último que consultaste.</div><div class="actions">${installEvt ? '<button class="btn pri" id="inst">Instalar app</button>' : '<span class="small">En el navegador: menú ⋮ o Compartir → «Añadir a pantalla de inicio».</span>'}</div></div>
    <div class="card about"><img src="icon.svg" alt="" style="width:64px;height:64px;border-radius:16px"><h2>Ruta Verde</h2><p class="small"><b>App no oficial</b>, creada por un amante de la naturaleza y del transporte público, para que moverse por Sevilla y su área en bus, metro y tren sea más fácil.</p>
    <p class="small muted">Datos abiertos de la Red de Consorcios de Transporte de Andalucía, TUSSAM, Metro de Sevilla y Renfe Cercanías, que se actualizan solos cada día. Horarios programados, no en tiempo real: ante cualquier duda, confirma en las webs oficiales. Los favoritos se guardan solo en este dispositivo.</p></div>`;
  main.querySelector('.card').insertAdjacentHTML('afterend', `<div class="card"><h2>${ic('walk')} Preferencias</h2><label class="row" style="gap:10px;align-items:center;cursor:pointer"><input type="checkbox" id="pwt" ${store.get('walkTips', true) ? 'checked' : ''}> <span>Sugerir rutas caminando más («Si te apetece caminar»)</span></label></div>`);
  $('#pwt').onchange = e => { store.set('walkTips', e.target.checked); toast(e.target.checked ? 'Sugerencias para caminar activadas' : 'Sugerencias para caminar desactivadas'); };
  $('#hloc2').onclick = () => homeFromLocation(() => viewMas()); $('#hmap2').onclick = () => pickHomeOnMap(() => viewMas());
  const hx = $('#homex'); if (hx) hx.onclick = () => { store.set('home', null); toast('Casa quitada'); viewMas(); };
  const ib = $('#inst'); if (ib) ib.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; viewMas(); };
}

/* ================== PDF ================== */
const safeName = s => norm(s).replace(/ /g, '-').slice(0, 60);
function pdfHeader(doc, title, sub) { doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(title, 10, 12); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90); doc.text(sub, 10, 17.5); doc.setTextColor(0); }
function pdfFooter(doc) { const n = doc.getNumberOfPages(), h = doc.internal.pageSize.getHeight(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(7); doc.setTextColor(120); doc.text(`Generado el ${new Date().toLocaleString('es-ES')} · datos abiertos del Consorcio, TUSSAM, Metro y Renfe · Ruta Verde (app no oficial) · Pág. ${i}/${n}`, 10, h - 5); doc.setTextColor(0); } }
async function pdfTabla(title, sub, sections, orient = 'l') {
  const J = await jsPDF(); const doc = new J({ orientation: orient === 'p' ? 'portrait' : 'landscape', unit: 'mm', format: 'a4' });
  pdfHeader(doc, title, sub); let y = 22;
  for (const s of sections) {
    if (s.title) { if (y > 180) { doc.addPage(); y = 14; } doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(s.title, 10, y + 4); y += 6; }
    doc.autoTable({ startY: y, margin: { left: 10, right: 10 }, theme: 'grid', head: [s.head], body: s.body, headStyles: { fillColor: s.headColors ? undefined : [11, 122, 85], fontSize: 6.5, valign: 'bottom', textColor: s.headColors ? 20 : 255 },
      styles: { fontSize: s.head.length > 14 ? 5.8 : 7.5, cellPadding: 1, halign: 'center' }, alternateRowStyles: { fillColor: [244, 248, 246] },
      didParseCell: s.headColors ? (d => { if (d.section === 'head' && s.headColors[d.column.index]) d.cell.styles.fillColor = s.headColors[d.column.index]; }) : undefined });
    y = doc.lastAutoTable.finalY + 6;
  }
  pdfFooter(doc); doc.save(`${safeName(title)}.pdf`);
}
const hexRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
async function pdfLineaCtas(l, hor) {
  const sections = []; const used = new Set();
  for (const dir of ['Ida', 'Vuelta']) for (const g of lineGroups(hor, dir)) {
    g.rows.forEach(r => used.add(String(r.f).toUpperCase()));
    sections.push({ title: `${dir}${g.ini ? `  (desde ${g.ini.split('-').reverse().join('/')}${g.fin ? ' hasta ' + g.fin.split('-').reverse().join('/') : ''})` : ''}`, head: [...g.cols.map(c => c.n), 'Frec.', 'Obs.'], headColors: [...g.cols.map(c => hexRgb(c.c) || [230, 230, 230]), [217, 220, 219], [217, 220, 219]], body: g.rows.map(r => [...g.cols.map((c, j) => validT(r.horas[j]) ? r.horas[j] : '–'), r.f, r.obs]) });
  }
  sections.push({ head: ['Leyenda'], body: [[[...used].filter(Boolean).map(u => `${u} = ${freqName(u)}`).join('    ')]] });
  await pdfTabla(`Línea ${lineLabel(l)} · ${lineTitle(l)}`, String(l.operadores || '').replace(/,\s*$/, ''), sections);
}
async function pdfRuta(title, dayTxt, opts) {
  const J = await jsPDF(); const doc = new J({ unit: 'mm', format: 'a4' });
  pdfHeader(doc, title, dayTxt + ' · rutas propuestas'); let y = 24;
  for (const j of opts) {
    if (y > 250) { doc.addPage(); y = 14; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(`${fmt(j.dep)} → ${fmt(j.arr)}  (${fmtDur(j.arr - j.dep)}, ${j.rides - 1} transbordos)`, 10, y); y += 5;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    for (const l of j.legs) {
      const txt = l.type === 'ride' ? `${fmt(l.dep)}  ${MODE[NET.routes[l.r].m].short} ${NET.routes[l.r].n} (dir. ${l.h}): ${stopName(l.stops[0])} → ${stopName(l.stops.at(-1))} ${fmt(l.arr)}` : l.w ? `      a pie ${l.w} min${l.to != null ? ' hasta ' + stopName(l.to) : ''}` : '';
      if (txt) { doc.text(doc.splitTextToSize(txt, 185), 12, y); y += 4.6; }
    }
    y += 4;
  }
  pdfFooter(doc); doc.save(`${safeName(title)}.pdf`);
}

/* ================== Arranque ================== */
// Logo (y título en la portada): volver al inicio recargando la página, por si hay versión nueva
function goHome() {
  try { navigator.serviceWorker?.getRegistration().then(r => r && r.update()); } catch { }
  if (location.hash && location.hash !== '#' && location.hash !== '#/ruta') location.href = location.pathname + location.search; else location.reload();
}
$('#hlogo').addEventListener('click', goHome); $('#hlogo').setAttribute('role', 'button'); $('#hlogo').tabIndex = 0; $('#hlogo').setAttribute('aria-label', 'Inicio (recargar)'); $('#hlogo').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); } });
$('#title').addEventListener('click', () => { if (!$('#hlogo').hidden) goHome(); });
(async () => {
  try { await loadBase(); }
  catch (e) { console.warn('API Consorcio', e); toast('No se pudo conectar con el Consorcio; algunas funciones no estarán.'); }
  loadNet().catch(e => console.warn('data/', e));
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window.self) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
