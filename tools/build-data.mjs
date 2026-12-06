// Descarga los GTFS oficiales y genera data/ para la app.
// Uso: node tools/build-data.mjs   (lo ejecuta a diario .github/workflows/datos.yml)
import { inflateRawSync } from 'node:zlib';
import { mkdirSync, writeFileSync, readdirSync, unlinkSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = require('./gtfs-core.js');

const SOURCES = {
  ctas: ['https://api.ctan.es/v1/datos/UNIFICADO/gtfs.zip'],
  tussam: ['https://files.mobilitydatabase.org/mdb-2770/latest.zip'],
  metro: ['https://metro-sevilla.es/google-transit/google_transit.zip', 'https://files.mobilitydatabase.org/mdb-2781/latest.zip'],
  renfe: ['https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip', 'https://files.mobilitydatabase.org/mdb-2653/latest.zip'],
  renfeld: ['https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip', 'https://files.mobilitydatabase.org/mdb-2620/latest.zip'],
  alsa: ['https://files.mobilitydatabase.org/mdb-2825/latest.zip']
};
const OPTIONAL = new Set(['renfeld', 'alsa']); // si fallan, se sigue sin ellas
const API = 'https://api.ctan.es/v1/Consorcios/1/';
const OUT = new URL('../data/', import.meta.url).pathname;
const DAYS = 21;

function unzip(buf) {
  // Lector mínimo de ZIP (directorio central + deflate)
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('ZIP no válido');
  const count = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    const lnlen = buf.readUInt16LE(off + 26), lxlen = buf.readUInt16LE(off + 28);
    const data = buf.subarray(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
    if (!name.endsWith('/')) files[name.split('/').pop()] = (method === 0 ? data : inflateRawSync(data)).toString('utf8');
    p += 46 + nlen + xlen + clen;
  }
  return files;
}
const LOCAL = process.env.LOCAL_DATA_DIR; // pruebas sin red: {feed}.zip, paradas.json, nucleos.json
async function get(url, tries = 3) {
  if (LOCAL) { const name = Object.keys(SOURCES).find(k => SOURCES[k].includes(url)); return { buf: readFileSync(`${LOCAL}/${name}.zip`), lastModified: null }; }
  for (let i = 1; i <= tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'bus-sevilla-gtfs-builder (+github pages)' }, signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return { buf: Buffer.from(await r.arrayBuffer()), lastModified: r.headers.get('last-modified') };
    } catch (e) { console.warn(`  intento ${i} ${url}: ${e.message}`); if (i === tries) throw e; await new Promise(r => setTimeout(r, 4000 * i)); }
  }
}

const feeds = {}, lastMod = {};
for (const [name, urls] of Object.entries(SOURCES)) {
  let ok = false;
  for (const u of urls) {
    try {
      console.log(`Descargando ${name}: ${u}`);
      const { buf, lastModified } = await get(u);
      const files = unzip(buf);
      if (!files['stop_times.txt'] || !files['stops.txt']) throw new Error('faltan ficheros GTFS');
      feeds[name] = files; lastMod[name] = { url: u, lastModified, bytes: buf.length }; ok = true; break;
    } catch (e) { console.warn(`  fallo ${name} en ${u}: ${e.message}`); }
  }
  if (!ok && OPTIONAL.has(name)) { console.warn(`Sin datos de ${name} hoy: se omite.`); continue; }
  if (!ok) { console.error(`No se pudo descargar ${name}. Se conservan los datos anteriores.`); process.exit(1); }
}
const getJson = async p => LOCAL ? JSON.parse(readFileSync(`${LOCAL}/${p.replace(/\W/g, '')}.json`, 'utf8')) : (await fetch(API + p)).json();
const paradas = (await getJson('paradas/')).paradas || [];
const nucleos = (await getJson('nucleos')).nucleos || [];
if (!paradas.length || !nucleos.length) { console.error('La API del Consorcio no respondió bien.'); process.exit(1); }

// Fecha de hoy en Madrid
const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Madrid' }));
const start = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
const res = build({ feeds: Object.keys(feeds), read: (f, n) => feeds[f]?.[n] || '', apiParadas: paradas, apiNucleos: nucleos, start, days: DAYS, log: m => console.log('  ' + m) });

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (f.startsWith('tt-') && !(f.replace('.json', '') in res.tt)) unlinkSync(OUT + f);
for (const [h, body] of Object.entries(res.tt)) writeFileSync(OUT + h + '.json', body);
writeFileSync(OUT + 'network.json', JSON.stringify(res.network));
const meta = { days: res.days, estimated: res.estimated, feeds: Object.fromEntries(Object.entries(res.feeds).map(([k, v]) => [k, { ...v, ...lastMod[k] }])) };
// Sólo cambiamos la fecha de generación si cambian los datos (evita commits vacíos)
const prev = existsSync(OUT + 'meta.json') ? JSON.parse(readFileSync(OUT + 'meta.json', 'utf8')) : null;
const same = prev && JSON.stringify({ ...prev, generated: 0 }) === JSON.stringify({ ...meta, generated: 0 });
meta.generated = same ? prev.generated : new Date().toISOString();
writeFileSync(OUT + 'meta.json', JSON.stringify(meta));
console.log(`OK: ${res.network.stops.length} paradas, ${res.network.routes.length} líneas, ${Object.keys(res.tt).length} ficheros de horarios`);
