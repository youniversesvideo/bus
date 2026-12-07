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
  ['building', 'church', 'Iglesia'], ['building', 'chapel', 'Iglesia'], ['building', 'cathedral', 'Iglesia'], ['historic', 'church', 'Iglesia']
];
const NEED_NAME = new Set(['park', 'attraction', 'hotel', 'station', 'stadium', 'sports_centre', 'university', 'school', 'college', 'language_school', 'government', 'employment_agency', 'bank', 'fuel', 'dentist', 'social_facility']);
const byKey = new Map(CATS.map(([k, v], i) => [k + '=' + v, i]));
const group = {};
for (const [k, v] of CATS) (group[k] ||= []).push(v);
const q = `[out:json][timeout:180];(${Object.entries(group).map(([k, vs]) => `nwr["${k}"~"^(${vs.join('|')})$"](${BBOX});`).join('')});out center tags;`;

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
async function fetchOsm() {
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

const els = await fetchOsm();
if (!els) { console.log('No se pudieron descargar los sitios; se mantiene el fichero anterior.'); process.exit(0); }
const out = [], seen = new Set();
for (const e of els) {
  const t = e.tags || {}; const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon; if (la == null) continue;
  let ci = -1, val = '';
  for (const [k, v] of CATS) if (t[k] === v) { ci = byKey.get(k + '=' + v); val = v; break; }
  if (ci < 0) continue;
  const name = (t.name || '').trim();
  const key = CATS[ci][0];
  if (!name && (NEED_NAME.has(val) && (key !== 'amenity' || ['bank', 'fuel', 'dentist', 'social_facility'].includes(val)) || key === 'building' || key === 'office')) continue;
  const k = ci + '|' + name + '|' + la.toFixed(3) + ',' + lo.toFixed(3); if (seen.has(k)) continue; seen.add(k);
  if (name && out.some(o => o[0] === name && Math.abs(o[2] - la * 1e5) < 150 && Math.abs(o[3] - lo * 1e5) < 180)) continue;
  out.push([name, ci, Math.round(la * 1e5), Math.round(lo * 1e5)]);
}
writeFileSync('data/pois.json', JSON.stringify({ cats: CATS.map(c => c[2]), p: out, generated: new Date().toISOString(), source: '© colaboradores de OpenStreetMap (ODbL)' }));
console.log(`OK: ${out.length} sitios guardados en data/pois.json`);
