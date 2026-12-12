'use strict';
/* Ruta Verde · Configuración, utilidades, modos de transporte, API del Consorcio y red de datos (los ficheros de js/ se cargan en orden y comparten variables globales) */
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
  camera: svgI('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  mountain: svgI('<path d="M2 20l7-12 4 6 2-3 7 9z"/><circle cx="17" cy="6" r="2"/>'),
  kids: svgI('<circle cx="12" cy="5" r="2.2"/><path d="M12 8v6"/><path d="M8 10l4 2 4-2"/><path d="M9.5 21l2.5-7 2.5 7"/>'),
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
