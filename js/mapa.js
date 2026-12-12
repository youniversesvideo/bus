'use strict';
/* Ruta Verde · Mapa completo, búsqueda en el mapa y sitios de interés (los ficheros de js/ se cargan en orden y comparten variables globales) */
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
      .bindPopup(`<b>${k + 1}. ${esc(it.label)}</b><br><span class="small">${esc(it.sub)}</span><br><a href="${go(it)}">Cómo llegar ›</a> · ${saveBtn(it.label, it.la, it.lo)}${it.ri != null ? ` · <a href="#" data-ruta="${k}">Ver ruta</a>` : ''}`); mk.push(m); });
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
        .bindPopup(`<b>${esc(p.n || cat)}</b><br><span class="small">${esc(cat)}</span><br><a href="#/ruta?${qs({ d: `p:${p.la.toFixed(5)},${p.lo.toFixed(5)}`, dl: p.n || cat })}">Cómo llegar ›</a>${p.n ? ' · ' + saveBtn(p.n, p.la, p.lo) : ''}`);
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
