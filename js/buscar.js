'use strict';
/* Ruta Verde · Búsqueda de lugares, ideas para salir, casa, precios, Sevici y aviso de datos (los ficheros de js/ se cargan en orden y comparten variables globales) */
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
    return { n, c, la: la / 1e5, lo: lo / 1e5, s: norm(n), ri, km }; }).concat((typeof EXTRA_POIS !== 'undefined' ? EXTRA_POIS : []).map(x => ({ n: x.n, c: ix(x.c), la: x.la, lo: x.lo, s: norm(x.n) }))), iMine: ix('Tus sitios') }; }).catch(() => (POIS = null)); }
// Sitios que guarda la persona (lo que falta en el mapa: «iglesia de mi pueblo», «casa de mi madre»…)
const mySites = () => store.get('sitios', []);
function saveSite(n, la, lo) { const L = mySites().filter(x => norm(x.n) !== norm(n)); L.unshift({ n, la: +la.toFixed(5), lo: +lo.toFixed(5) }); store.set('sitios', L.slice(0, 50)); }
function delSite(n) { store.set('sitios', mySites().filter(x => x.n !== n)); }
const isSite = n => mySites().some(x => norm(x.n) === norm(n));
const saveBtn = (n, la, lo, cls = '') => `<a href="#" class="${cls}" data-save="${esc(n)}" data-la="${(+la).toFixed(5)}" data-lo="${(+lo).toFixed(5)}">${isSite(n) ? '★ Guardado' : '☆ Guardar'}</a>`;
// ☆ Guardar en cualquier sitio (fichas de ideas, mapa…): alterna entre guardar y quitar de «Tus sitios»
document.addEventListener('click', e => { const a = e.target.closest('[data-save]'); if (!a) return; e.preventDefault();
  const n = a.dataset.save; if (isSite(n)) { delSite(n); a.textContent = '☆ Guardar'; toast('Quitado de tus sitios'); } else { saveSite(n, +a.dataset.la, +a.dataset.lo); a.textContent = '★ Guardado'; toast('Guardado en tus sitios (pestaña Más)'); } });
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
  const mine = mySites().map(x => ({ n: x.n, c: P.iMine, la: x.la, lo: x.lo, s: norm(x.n), mine: 1 }));
  const qW = norm(q).split(' ').filter(w => w && !STOPW.has(w));
  for (const p of mine) if (qW.length && qW.every(w => p.s.includes(w))) out.push({ p, d: dist(ref.la, ref.lo, p.la, p.lo), score: -1 });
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
  out.sort((a, b) => (b.p.mine || 0) - (a.p.mine || 0) || (catHit.size ? (a.score >= 2) - (b.score >= 2) : a.score - b.score) || a.d - b.d);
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
    if (e.target.closest('.ac-pick')) { box.hidden = true; input.blur(); const typed = input.value.trim(); const p = await pickOnMap({ title: 'Mueve el mapa hasta el sitio', askName: true, name: typed.length > 2 ? typed : '' }); if (!p) return;
      if (p.name) { saveSite(p.name, p.la, p.lo); toast('Guardado en tus sitios: ' + p.name); pick({ type: 'p', code: `p:${p.la.toFixed(5)},${p.lo.toFixed(5)}`, label: p.name }); return; }
      const name = await placeName(p.la, p.lo); pick({ type: 'p', code: `p:${p.la.toFixed(5)},${p.lo.toFixed(5)}`, label: name === 'Mi casa' ? 'Punto del mapa' : name }); return; }
    const m = e.target.closest('.ac-map'); if (m) { location.hash = m.getAttribute('href'); return; } const b = e.target.closest('.ac-item'); if (b) pick(all()[+b.dataset.i]); });
  input.addEventListener('blur', () => setTimeout(() => box.hidden = true, 200));
}
/* ---------- Ideas para salir (lugares recomendados) ---------- */
async function openLugares(tema) {
  const T = LUGARES_TEMAS.find(x => x[0] === tema) || LUGARES_TEMAS[0];
  const pos = await quickPos(), ref = pos || { la: SEVILLA[0], lo: SEVILLA[1] };
  const draw = k => {
    const list = LUGARES.filter(l => l.k.includes(k)).map(l => ({ ...l, dd: dist(ref.la, ref.lo, l.la, l.lo) })).sort((a, b) => a.dd - b.dd);
    const code = l => `p:${l.la.toFixed(5)},${l.lo.toFixed(5)}`;
    return `<div class="chips ideachips" style="margin-bottom:8px">${LUGARES_TEMAS.map(([kk, t, icn]) => `<button type="button" class="chipbtn${kk === k ? ' on' : ''}" data-t="${kk}">${ic(icn)} ${esc(t)}</button>`).join('')}</div>
      <div class="list">${list.map(l => `<div class="li lugar"><span class="grow"><span class="title">${esc(l.n)}</span><span class="sub">${esc(l.t)} · ${fmtDist(Math.round(l.dd))} ${pos ? 'de ti' : 'del centro de Sevilla'}</span><span class="small" style="display:block;margin-top:3px">${esc(l.d)}</span>
        <span class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><a class="btn sm pri" href="#/ruta?${qs({ d: code(l), dl: l.n })}">Cómo llegar ›</a><a class="btn sm" href="#/mapa?${qs({ c: code(l), cl: l.n })}">${ic('map')} Mapa</a>${l.u ? `<a class="btn sm" href="${esc(l.u)}" target="_blank" rel="noopener">${ic('link')} Fuente oficial</a>` : ''}${saveBtn(l.n, l.la, l.lo, 'btn sm')}</span></span></div>`).join('')}</div>
      <div class="tiny muted" style="margin-top:8px">Selección de Ruta Verde. Antes de ir, consulta horarios y si alguno es de pago en su web oficial.</div>`;
  };
  const bg = openSheet('Ideas para salir', draw(T[0]));
  bg.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) $('.sheetbd', bg).innerHTML = draw(b.dataset.t); });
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
async function pickOnMap({ title = 'Mueve el mapa hasta el sitio', sub = 'El punto queda en el centro de la pantalla. Acércate todo lo que puedas.', ok = 'Elegir aquí', icon = 'pin', start = null, askName = false, name = '' } = {}) {
  const L = await getLeaflet();
  return new Promise(resolve => {
    const wrap = document.createElement('div'); wrap.className = 'homepick';
    wrap.innerHTML = `<div class="map mapfs hpmap"></div><div class="hpcross" aria-hidden="true">${ICON[icon]}</div><div class="followpanel"><div class="ftitle">${esc(title)}</div><div class="small muted" style="margin-top:2px">${esc(sub)}</div>${askName ? `<input class="hpname" type="text" maxlength="60" placeholder="Ponle nombre para guardarlo (opcional)" value="${esc(name)}" style="width:100%;margin-top:8px">` : ''}<div class="row" style="gap:6px;margin-top:10px"><button type="button" class="btn sm" data-a="x">Cancelar</button><button type="button" class="btn sm" data-a="loc">${ic('pin')} Ir a mi ubicación</button><button type="button" class="btn sm pri grow" data-a="ok">${esc(ok)}</button></div></div>`;
    document.body.appendChild(wrap); document.body.classList.add('noscroll');
    const map = L.map($('.hpmap', wrap), { zoomControl: false }).setView(start || SEVILLA, start ? 17 : 13); tiles(L, map); L.control.zoom({ position: 'topright' }).addTo(map);
    if (!start) geoGranted().then(g => g && locate().then(c => map.setView([c.latitude, c.longitude], 16)).catch(() => { }));
    const close = v => { wrap.remove(); document.body.classList.remove('noscroll'); window.removeEventListener('hashchange', onHash); resolve(v); };
    const onHash = () => close(null); window.addEventListener('hashchange', onHash);
    wrap.addEventListener('click', async e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'x') close(null);
      else if (a === 'loc') { try { const c = await locate(); map.setView([c.latitude, c.longitude], 18); } catch (er) { toast(er.message || 'No se pudo obtener tu ubicación'); } }
      else if (a === 'ok') { if (map.getZoom() < 15) { toast('Acércate más para marcar el sitio con precisión'); map.setZoom(16); return; } const c = map.getCenter(); close({ la: c.lat, lo: c.lng, name: ($('.hpname', wrap)?.value || '').trim() }); } });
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
