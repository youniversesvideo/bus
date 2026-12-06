// Guarda en data/pdf/ el PDF OFICIAL de cada línea del Consorcio, tal cual lo genera su web
// (siu.ctas.ctan.es → «Descargar PDF»). Sólo se regenera una línea si su horario ha cambiado
// en la API (p. ej. al pasar a horario de verano/invierno).
// Uso: node tools/pdf-oficial.mjs   (lo ejecuta .github/workflows/datos.yml; necesita playwright)
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, unlinkSync, readdirSync } from 'node:fs';

const API = 'https://api.ctan.es/v1/Consorcios/1/';
const WEB = 'https://siu.ctas.ctan.es/horarios_lineas_tabla.php?linea=';
const OUT = new URL('../data/pdf/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const idxFile = OUT + 'index.json';
const index = existsSync(idxFile) ? JSON.parse(readFileSync(idxFile, 'utf8')) : {};

const lineas = (await (await fetch(API + 'lineas')).json()).lineas || [];
if (!lineas.length) { console.error('La API no devolvió líneas'); process.exit(0); }
const todo = [];
for (const l of lineas) {
  const id = String(l.idLinea);
  try {
    const t = await (await fetch(`${API}horarios_lineas?linea=${id}&lang=ES`)).text();
    const h = createHash('sha1').update(t).digest('hex').slice(0, 16);
    if (!t.trim() || t.trim() === '{}') continue;
    if (index[id]?.h === h && existsSync(OUT + id + '.pdf')) continue;
    todo.push({ id, h, nombre: l.nombre });
  } catch (e) { console.warn('API', id, e.message); }
}
console.log(`${lineas.length} líneas, ${todo.length} PDF por (re)generar`);

if (todo.length) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, locale: 'es-ES' });
  const page = await ctx.newPage();
  await page.goto(WEB + todo[0].id, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => typeof window.crear_PDFCompleto === 'function' && window.pdfMake, null, { timeout: 90000 });
  let ok = 0;
  for (const t of todo) {
    try {
      const dl = page.waitForEvent('download', { timeout: 60000 });
      await page.evaluate(id => window.crear_PDFCompleto(1, +id), t.id);
      const d = await dl;
      await d.saveAs(OUT + t.id + '.pdf');
      index[t.id] = { h: t.h, n: t.nombre.trim(), f: new Date().toISOString().slice(0, 10) };
      ok++; console.log('  ✓', t.id, t.nombre.trim());
    } catch (e) {
      console.warn('  ✗', t.id, t.nombre.trim(), '—', e.message.split('\n')[0]);
      // la web oficial falla con algunas líneas: si teníamos uno anterior, se conserva
    }
  }
  await browser.close();
  console.log(`${ok}/${todo.length} PDF oficiales generados`);
}
// Quitar PDF de líneas que ya no existen
const activos = new Set(lineas.map(l => String(l.idLinea)));
for (const f of readdirSync(OUT)) { const id = f.replace('.pdf', ''); if (f.endsWith('.pdf') && !activos.has(id)) { unlinkSync(OUT + f); delete index[id]; } }
for (const id of Object.keys(index)) if (!activos.has(id)) delete index[id];
writeFileSync(idxFile, JSON.stringify(index));
