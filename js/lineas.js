'use strict';
/* Ruta Verde · Líneas, horarios, próximas salidas y paradas (los ficheros de js/ se cargan en orden y comparten variables globales) */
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
