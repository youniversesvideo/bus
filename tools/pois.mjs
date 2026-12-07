// Descarga de OpenStreetMap los sitios de interés del área de Sevilla (iglesias, mercados, colegios, centros de salud…)
// y los guarda compactos en data/pois.json para el buscador. Si falla, se conserva el fichero anterior.
import { writeFileSync } from 'node:fs';

const BBOX = '37.05,-6.55,37.65,-5.55'; // sur, oeste, norte, este
// [clave OSM, valor, etiqueta en español]
const CATS = [
  ['amenity', 'place_of_worship', 'Iglesia'], ['amenity', 'marketplace', 'Mercado'], ['amenity', 'hospital', 'Hospital'],
  ['amenity', 'clinic', 'Centro de salud'], ['amenity', 'doctors', 'Centro de salud'], ['amenity', 'pharmacy', 'Farmacia'],
  ['amenity', 'townhall', 'Ayuntamiento'], ['amenity', 'school', 'Colegio'], ['amenity', 'university', 'Universidad'],
  ['amenity', 'college', 'Instituto'], ['amenity', 'library', 'Biblioteca'], ['amenity', 'police', 'Policía'],
  ['amenity', 'post_office', 'Correos'], ['amenity', 'theatre', 'Teatro'], ['amenity', 'cinema', 'Cine'],
  ['amenity', 'courthouse', 'Juzgado'], ['amenity', 'community_centre', 'Centro cívico'], ['amenity', 'bus_station', 'Estación de autobuses'],
  ['leisure', 'sports_centre', 'Polideportivo'], ['leisure', 'stadium', 'Estadio'], ['leisure', 'park', 'Parque'],
  ['shop', 'supermarket', 'Supermercado'], ['shop', 'mall', 'Centro comercial'], ['tourism', 'museum', 'Museo'],
  ['tourism', 'attraction', 'Monumento'], ['tourism', 'hotel', 'Hotel'], ['landuse', 'cemetery', 'Cementerio'], ['railway', 'station', 'Estación'],
  ['building', 'university', 'Universidad'], ['building', 'school', 'Colegio'], ['building', 'college', 'Instituto'], ['amenity', 'kindergarten', 'Guardería'], ['amenity', 'language_school', 'Academia'], ['amenity', 'music_school', 'Conservatorio'],
  ['healthcare', 'centre', 'Centro de salud'], ['healthcare', 'hospital', 'Hospital'], ['amenity', 'fire_station', 'Bomberos'], ['amenity', 'social_facility', 'Servicios sociales'],
  ['office', 'government', 'Oficina pública'], ['office', 'employment_agency', 'Oficina de empleo'], ['amenity', 'bank', 'Banco'], ['amenity', 'fuel', 'Gasolinera'], ['amenity', 'dentist', 'Dentista'],
  ['tourism', 'viewpoint', 'Mirador'], ['tourism', 'picnic_site', 'Merendero'], ['leisure', 'nature_reserve', 'Espacio natural'], ['boundary', 'protected_area', 'Espacio natural'],
  ['leisure', 'garden', 'Jardín'], ['historic', 'castle', 'Castillo'], ['historic', 'monument', 'Monumento'], ['historic', 'archaeological_site', 'Yacimiento'], ['historic', 'ruins', 'Yacimiento'],
  ['tourism', 'zoo', 'Zoo'], ['tourism', 'theme_park', 'Parque temático'], ['tourism', 'camp_site', 'Camping'], ['leisure', 'playground', 'Parque infantil'], ['tourism', 'information', 'Información turística'],
  ['leisure', 'dog_park', 'Parque canino'], ['leisure', 'fitness_centre', 'Gimnasio'], ['leisure', 'sports_hall', 'Pabellón'], ['leisure', 'swimming_pool', 'Piscina'],
  ['leisure', 'golf_course', 'Golf'], ['leisure', 'horse_riding', 'Centro hípico'], ['leisure', 'track', 'Pista de atletismo'], ['leisure', 'pitch', 'Pista deportiva'], ['leisure', 'fitness_station', 'Gimnasio al aire libre'],
  ['building', 'church', 'Iglesia'], ['building', 'chapel', 'Iglesia'], ['building', 'cathedral', 'Iglesia'], ['historic', 'church', 'Iglesia']
];
const NEED_NAME = new Set(['park', 'attraction', 'hotel', 'station', 'stadium', 'sports_centre', 'university', 'school', 'college', 'language_school', 'government', 'employment_agency', 'bank', 'fuel', 'dentist', 'social_facility', 'garden', 'nature_reserve', 'protected_area', 'castle', 'monument', 'archaeological_site', 'ruins', 'playground', 'information', 'camp_site', 'swimming_pool', 'track', 'sports_hall', 'fitness_centre']);
const byKey = new Map(CATS.map(([k, v], i) => [k + '=' + v, i]));
const group = {};
for (const [k, v] of CATS) (group[k] ||= []).push(v);
const q = `[out:json][timeout:180];(${Object.entries(group).map(([k, vs]) => `nwr["${k}"~"^(${vs.join('|')})$"](${BBOX});`).join('')});out center tags;`;

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
async function fetchOsm(q) {
  for (let round = 0; round < 4; round++) for (const u of ENDPOINTS) {
    try {
      const r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'RutaVerde/1.0 (github.com/youniversesvideo/bus)' }, signal: AbortSignal.timeout(240000) });
      const t = await r.text(); if (!r.ok || t[0] !== '{') throw new Error('HTTP ' + r.status + ' ' + t.slice(0, 80));
      const j = JSON.parse(t); if (!j.elements?.length) throw new Error('sin resultados');
      console.log(`OSM: ${j.elements.length} elementos desde ${u}`); return j.elements;
    } catch (e) { console.log(`Overpass ${u}: ${e.message}`); await new Promise(r => setTimeout(r, 20000 * (round + 1))); }
  }
  return null;
}

const els = await fetchOsm(q);
const qr = `[out:json][timeout:180];(rel["route"~"^(bicycle|mtb|hiking|foot|walking)$"](${BBOX});way["highway"~"^(cycleway|path|track|footway|bridleway)$"]["name"~"V[ií]a Verde|Corredor Verde|Sendero|Camino Natural|Ruta ",i](${BBOX}););out tags geom(${BBOX});`;
const rels = await fetchOsm(qr);
if (!els) { console.log('No se pudieron descargar los sitios; se mantiene el fichero anterior.'); process.exit(0); }
const out = [], seen = new Set();
for (const e of els) {
  const t = e.tags || {}; const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon; if (la == null) continue;
  let ci = -1, val = '';
  for (const [k, v] of CATS) if (t[k] === v) { ci = byKey.get(k + '=' + v); val = v; break; }
  if (ci < 0) continue;
  let name = (t.name || '').trim();
  if (val === 'pitch') {
    if (t.access === 'private' || t.access === 'customers') continue;
    const sp = String(t.sport || '');
    const lab = /soccer|football/.test(sp) ? 'Campo de fútbol' : /padel/.test(sp) ? 'Pista de pádel' : /tennis/.test(sp) ? 'Pista de tenis' : /basketball/.test(sp) ? 'Pista de baloncesto' : /skateboard/.test(sp) ? 'Skatepark' : null;
    if (!lab || (!name && !/soccer|padel|tennis|skateboard/.test(sp))) continue;
    ci = CATS.findIndex(c => c[2] === lab); if (ci < 0) { CATS.push(['leisure', 'pitch:' + lab, lab]); ci = CATS.length - 1; }
  }
  if (val === 'swimming_pool' && t.access === 'private') continue;
  const key = CATS[ci][0];
  if (!name && (NEED_NAME.has(val) && (key !== 'amenity' || ['bank', 'fuel', 'dentist', 'social_facility'].includes(val)) || key === 'building' || key === 'office')) continue;
  const k = ci + '|' + name + '|' + la.toFixed(3) + ',' + lo.toFixed(3); if (seen.has(k)) continue; seen.add(k);
  if (name && out.some(o => o[0] === name && Math.abs(o[2] - la * 1e5) < 150 && Math.abs(o[3] - lo * 1e5) < 180)) continue;
  out.push([name, ci, Math.round(la * 1e5), Math.round(lo * 1e5)]);
}
// ----- rutas verdes: trazado simplificado para el mapa y un punto de inicio para el buscador
const R = 6371000, toXY = ([la, lo]) => [lo * Math.cos(37.4 * Math.PI / 180) * Math.PI / 180 * R, la * Math.PI / 180 * R];
function simplify(pts, tol = 25) { // Douglas-Peucker en metros
  if (pts.length < 3) return pts; const xy = pts.map(toXY), keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; const [x1, y1] = xy[a], [x2, y2] = xy[b], dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1;
    for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, ((xy[i][0] - x1) * dx + (xy[i][1] - y1) * dy) / L2)); const d = Math.hypot(xy[i][0] - x1 - t * dx, xy[i][1] - y1 - t * dy); if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return pts.filter((_, i) => keep[i]);
}
const rutas = [];
if (rels) {
  const byName = new Map();
  for (const e of rels) {
    const t = e.tags || {}; const name = (t.name || t.ref || '').trim(); if (!name) continue;
    const kind = e.type === 'relation' ? (/bicycle|mtb/.test(t.route) ? 'bici' : 'pie') : (/cycleway/.test(t.highway) || /bici|ciclo/i.test(name) ? 'bici' : 'pie');
    const lines = e.type === 'relation' ? (e.members || []).filter(m => m.type === 'way' && m.geometry).map(m => m.geometry) : (e.geometry ? [e.geometry] : []);
    if (!lines.length) continue;
    const k = kind + '|' + name; if (!byName.has(k)) byName.set(k, { n: name, k: kind, lines: [] });
    byName.get(k).lines.push(...lines.map(g => g.filter(Boolean).map(p => [p.lat, p.lon])));
  }
  for (const r of byName.values()) {
    const segs = r.lines.map(l => simplify(l)).filter(l => l.length > 1);
    let len = 0; for (const l of r.lines) for (let i = 1; i < l.length; i++) { const [a, b] = [toXY(l[i - 1]), toXY(l[i])]; len += Math.hypot(a[0] - b[0], a[1] - b[1]); }
    if (len < 800) continue; // tramos muy cortos no son una ruta
    rutas.push({ n: r.n, k: r.k, km: Math.round(len / 100) / 10, s: segs.map(l => l.map(([la, lo]) => [Math.round(la * 1e5), Math.round(lo * 1e5)])) });
  }
  rutas.sort((a, b) => b.km - a.km);
  writeFileSync('data/rutas.json', JSON.stringify({ r: rutas, generated: new Date().toISOString(), source: '© colaboradores de OpenStreetMap (ODbL)' }));
  console.log(`OK: ${rutas.length} rutas verdes en data/rutas.json`);
} else console.log('No se pudieron descargar las rutas; se mantiene el fichero anterior.');
const cats = CATS.map(c => c[2]); const iBici = cats.push('Ruta en bici') - 1, iPie = cats.push('Sendero') - 1;
rutas.forEach((r, i) => { const p0 = r.s[0][0]; out.push([r.n, r.k === 'bici' ? iBici : iPie, p0[0], p0[1], i, r.km]); });

writeFileSync('data/pois.json', JSON.stringify({ cats, p: out, generated: new Date().toISOString(), source: '© colaboradores de OpenStreetMap (ODbL)' }));
console.log(`OK: ${out.length} sitios guardados en data/pois.json`);
