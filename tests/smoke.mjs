// Ruta Verde · pruebas automáticas de los recorridos principales.
// Abre la web en un navegador (como un móvil), recorre las pantallas y falla si algo se rompe.
// Uso:  node tests/smoke.mjs            (sirve la carpeta actual en http://127.0.0.1:8099)
//       BASE=https://… node tests/smoke.mjs   (prueba una web ya publicada)
//       SIN_RED=1 node tests/smoke.mjs   (sin internet: no prueba el mapa ni la API)
import { chromium, devices } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const OFFLINE = !!process.env.SIN_RED;
let BASE = process.env.BASE, server = null;
if (!BASE) {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf' };
  server = createServer(async (req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    try { const f = join(process.cwd(), p.endsWith('/') ? p + 'index.html' : p); res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(await readFile(f)); }
    catch { res.writeHead(404); res.end('no'); }
  }).listen(8099); BASE = 'http://127.0.0.1:8099/';
}

// próximo día laborable (los horarios cubren los próximos días)
const d = new Date(); do d.setDate(d.getDate() + 1); while ([0, 6].includes(d.getDay()));
const F = d.toISOString().slice(0, 10);

const fallos = [], ok = [];
const browser = await chromium.launch();
async function pagina({ en = false, favs = null } = {}) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'es-ES', timezoneId: 'Europe/Madrid', serviceWorkers: 'block' });
  await ctx.addInitScript(({ en, favs }) => { try { localStorage.setItem('rv-lang', en ? 'en' : 'es'); if (favs) localStorage.setItem('ctas.favs', JSON.stringify(favs)); } catch { } }, { en, favs });
  if (OFFLINE) await ctx.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const page = await ctx.newPage(); page.errores = [];
  page.on('pageerror', e => page.errores.push(e.message));
  return page;
}
async function prueba(nombre, fn, opts) {
  const page = await pagina(opts);
  try { await fn(page); if (page.errores.length) throw new Error('error de JavaScript: ' + page.errores[0]); ok.push(nombre); console.log('✔', nombre); }
  catch (e) { fallos.push(nombre + ': ' + e.message); console.log('✘', nombre, '—', e.message); await page.screenshot({ path: `tests/fallo-${nombre.replace(/\W+/g, '_')}.png` }).catch(() => { }); }
  finally { await page.context().close(); }
}
const visible = (page, sel, t = 20000) => page.waitForSelector(sel, { state: 'visible', timeout: t });
const nota = async page => (await page.$eval('main', m => m.querySelector('.note')?.innerText || '').catch(() => ''));

await prueba('Portada', async page => {
  await page.goto(BASE + '#/ruta'); await visible(page, '#d');
  if (!(await page.$('.ideas'))) throw new Error('falta «Ideas para salir»');
  await page.click('[data-tema="parque"]'); await visible(page, '.sheet .lugar');
  const n = await page.$$eval('.sheet .lugar', e => e.length); if (n < 5) throw new Error('pocos lugares recomendados: ' + n);
});

await prueba('Ruta Alcalá → Gelves', async page => {
  await page.goto(BASE + `#/ruta?o=n:3132&d=n:3180&f=${F}&h=10:00`);
  await visible(page, '#opts .opt[data-i]', 40000);
  const n = await page.$$eval('#opts .opt[data-i]', e => e.length); if (n < 2) throw new Error('solo ' + n + ' opciones');
  if (!(await page.$('.opt.open'))) await page.click('#opts .opt[data-i] .sum');
  await visible(page, '.opt.open .tl');
  if (!(await page.$('.opt.open .followbtn'))) throw new Error('falta «Seguir la ruta»');
  if ((await page.$$('#opts .tag.rec')).length !== 1) throw new Error('debería haber una opción «Recomendada»');
  if (!(await page.$('.opt.open .tag.rec'))) throw new Error('la recomendada debería abrirse sola');
});

await prueba('Ruta Sevilla → Gelves de noche', async page => {
  await page.goto(BASE + `#/ruta?o=n:3225&d=n:3180&f=${F}&h=23:30`);
  await page.waitForSelector('#opts .opt[data-i], #altsbox:not([hidden])', { timeout: 40000 });
  if (!(await page.$('#altsbox:not([hidden])'))) throw new Error('no aparecen «Más alternativas»');
});

await prueba('Líneas (con favoritas)', async page => {
  await page.goto(BASE + '#/lineas'); await visible(page, 'details.sec', 30000);
  const t = await nota(page); if (/no se pudo|not defined/i.test(t)) throw new Error(t);
  const n = await page.$$eval('details.sec', e => e.length); if (n < 5) throw new Error('solo ' + n + ' secciones');
  if (!(await page.$('text=Tus líneas'))) throw new Error('no salen las líneas favoritas');
  await page.click('details.sec[data-k="bus"] summary'); await visible(page, 'details.sec[data-k="bus"] .ltile');
}, { favs: { rutas: [], lineas: ['273'], paradas: [], trips: [] } });

await prueba('Paradas', async page => {
  await page.goto(BASE + '#/paradas'); await visible(page, '#s');
  await page.fill('#s', 'gelves'); await page.waitForFunction(() => document.querySelectorAll('#body .li').length > 0, null, { timeout: 15000 });
});

await prueba('Más', async page => {
  await page.goto(BASE + '#/mas'); await visible(page, '#pwt');
  if (!(await page.$('#hmap2'))) throw new Error('falta «Elegir en el mapa» para la casa');
  await page.evaluate(() => { localStorage.setItem('ctas.sitios', JSON.stringify([{ n: 'Iglesia de prueba', la: 37.336, lo: -6.026 }])); });
  await page.reload(); await visible(page, '#sitios .li');
  const r = await page.evaluate(async () => (await searchPois('iglesia de prueba'))[0]?.label);
  if (r !== 'Iglesia de prueba') throw new Error('tus sitios no salen en el buscador: ' + r);
});

await prueba('Inglés', async page => {
  await page.goto(BASE + '#/ruta'); await visible(page, '#d');
  await page.waitForFunction(() => /Where do you want to go/.test(document.body.innerText), null, { timeout: 10000 });
}, { en: true });

if (!OFFLINE) {
  await prueba('Mapa', async page => {
    await page.goto(BASE + '#/mapa'); await visible(page, '.leaflet-container', 30000);
    await page.click('#lnbtn'); await visible(page, '.sheet details.sec'); await page.click('.sheetx');
    await page.click('.poibtn'); await visible(page, '#poiok'); await page.click('.sheetx');
    await page.click('#msbtn'); await visible(page, '#msq');
  });
  await prueba('Línea del Consorcio', async page => {
    await page.goto(BASE + '#/linea/273'); await page.waitForSelector('main table, main .note', { timeout: 30000 });
    const err = await page.$$eval('main .note', ns => ns.map(n => n.innerText).find(t => /no se pudo|error|not defined/i.test(t)) || '');
    if (err) throw new Error(err);
    if (!(await page.$('main table'))) throw new Error('no se ve la tabla de horarios');
  });
}

await browser.close(); server?.close();
console.log(`\n${ok.length} pruebas bien, ${fallos.length} con fallos`);
if (fallos.length) { console.log(fallos.map(f => ' - ' + f).join('\n')); process.exit(1); }
