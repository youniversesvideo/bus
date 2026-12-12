'use strict';
/* Ruta Verde · Parada, Más/favoritos y PDF (los ficheros de js/ se cargan en orden y comparten variables globales) */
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
  // Tus sitios: lo que falta en el mapa y la persona ha marcado
  const S = mySites();
  main.querySelector('.card').insertAdjacentHTML('afterend', `<div class="card" id="sitios"><h2>${ic('pin')} Tus sitios</h2>${S.length ? `<div class="list">${S.map((x, i) => `<div class="li"><span class="grow"><a href="#/ruta?${qs({ d: `p:${x.la},${x.lo}`, dl: x.n })}"><span class="title">${esc(x.n)}</span></a></span><button type="button" class="btn sm" data-del="${i}">Quitar</button></div>`).join('')}</div>` : '<div class="small muted">¿Falta algún sitio en el buscador? Escribe su nombre, toca «Marcar en el mapa», ponle nombre y quedará guardado aquí y en el buscador.</div>'}<div class="row" style="margin-top:8px"><button type="button" class="btn sm" id="sitadd">${ic('map')} Añadir un sitio</button></div></div>`);
  $$('#sitios [data-del]').forEach(b => b.onclick = () => { delSite(S[+b.dataset.del].n); toast('Sitio quitado'); viewMas(); });
  $('#sitadd').onclick = async () => { const p = await pickOnMap({ title: 'Marca el sitio y ponle nombre', askName: true }); if (!p) return; if (!p.name) { toast('Ponle un nombre para guardarlo'); return; } saveSite(p.name, p.la, p.lo); toast('Guardado: ' + p.name); viewMas(); };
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
