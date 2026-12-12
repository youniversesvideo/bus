'use strict';
/* Ruta Verde · Planificador de rutas y seguimiento con GPS (los ficheros de js/ se cargan en orden y comparten variables globales) */
/* ================== Vista: Ruta (planificador multimodal) ================== */
async function viewRuta(q, rid) {
  setHeader('Ruta Verde', false);
  main.innerHTML = `<div class="hero"><h2 class="hero-t">¿A dónde quieres ir?</h2><p>Tu ruta en transporte público por Sevilla y su área</p></div><div class="card">${spinner('Cargando la red de transporte…')}</div>`;
  await loadNet(); if (rid !== renderId) return;
  let O = q.o ? { code: q.o, label: q.ol || '' } : null, D = q.d ? { code: q.d, label: q.dl || '' } : null, V = q.v ? { code: q.v, label: q.vl || '' } : null;
  const mode = q.m === 'llegar' ? 'llegar' : q.m === 'sin' ? 'sin' : 'salir', stay = Math.max(0, +(q.vs || 0));
  const accSaved = store.get('acc', ACC_DEF);
  const acc = { m: q.ac === 'bike' || q.ac === 'walk' ? q.ac : accSaved.m, r: [10, 15, 20, 30, 45, 60, 90].includes(+q.ar) ? +q.ar : accSaved.r };
  const labelOf = x => { if (!x) return ''; if (x.label) return x.label; const e = endpoint(x.code); return e?.label || ''; };
  const dates = Object.keys(META.days).filter(d => d >= isoToday());
  const fecha = q.f && (META.days[q.f] || q.f >= isoToday()) ? q.f : isoToday();
  const ahora = !q.h;
  const hora = q.h || fmt(q.m === 'llegar' ? Math.min(1439, nowMin() + 60) : nowMin());
  const recent = store.get('recentRoutes', []);
  if (!O) O = { code: 'loc', label: 'Mi ubicación' };
  main.innerHTML = `
  <div class="hero"><h2 class="hero-t">¿A dónde quieres ir?</h2><p>Tu ruta en transporte público por Sevilla y su área</p></div>
  <form class="card" id="f" autocomplete="off">
    <div class="field"><input type="text" id="d" class="bigin" placeholder="Un sitio, calle, parada o pueblo" value="${esc(labelOf(D))}" aria-label="Destino"></div>
    <div class="fromrow"><span class="lbl" style="margin:0">Desde</span><div class="field" style="flex:1"><input type="text" id="o" placeholder="Pueblo, parada o dirección" value="${esc(labelOf(O))}" aria-label="Origen"><button type="button" class="btn icon" id="lo" title="Mi ubicación" aria-label="Usar mi ubicación como origen">${ic('pin')}</button></div><button type="button" class="swap2" id="sw" title="Intercambiar" aria-label="Intercambiar origen y destino">⇅</button></div>
    <div class="acclbl">Cómo llegas a la parada y desde la última (tiempo máximo)</div><div class="fromrow accsel"><input type="hidden" id="acm" value="${acc.m}"><div class="seg accmode" role="radiogroup" aria-label="Cómo llegas a la parada">${[['walk', 'Andando'], ['bike', 'En bici']].map(([v, t]) => `<button type="button" role="radio" data-am="${v}" aria-checked="${acc.m === v}" class="${acc.m === v ? 'on' : ''}">${ic(v)} ${t}</button>`).join('')}</div><select id="acr" aria-label="Distancia máxima hasta la parada">${[10, 15, 20, 30, 45, 60, 90].map(r => `<option value="${r}" ${r === acc.r ? 'selected' : ''}>${r} min</option>`).join('')}</select></div>
    <div id="viarow" ${V ? '' : 'hidden'}>
      <div class="fromrow"><span class="lbl" style="margin:0">Parada</span><div class="field" style="flex:1"><input type="text" id="v" placeholder="Sitio intermedio (opcional)" value="${esc(labelOf(V))}" aria-label="Parada intermedia"></div><button type="button" class="swap2" id="vx" title="Quitar parada" aria-label="Quitar parada intermedia">✕</button></div>
      <div class="fromrow"><span class="lbl" style="margin:0">Me quedo</span><select id="vs" aria-label="Tiempo en la parada intermedia">${[0, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240].map(m => `<option value="${m}" ${m === stay ? 'selected' : ''}>${m ? fmtDur(m) : 'Sin parar (solo paso)'}</option>`).join('')}</select></div>
    </div>
    <button type="button" class="linkbtn" id="vadd" ${V ? 'hidden' : ''}>＋ Añadir una parada intermedia</button>
    <div class="seg" style="margin:10px 0 0" role="radiogroup"><button type="button" data-mo="salir" class="${mode === 'salir' ? 'on' : ''}">Salir a las</button><button type="button" data-mo="llegar" class="${mode === 'llegar' ? 'on' : ''}">Llegar antes de</button><button type="button" data-mo="sin" class="${mode === 'sin' ? 'on' : ''}">Sin hora</button></div>
    <div class="whenbar">
      <select id="fe" aria-label="Día">${(dates.includes(fecha) ? dates : [fecha, ...dates]).map(d => `<option value="${d}" ${d === fecha ? 'selected' : ''}>${dateLabel(d)}</option>`).join('')}</select>
      <input type="time" id="h" value="${esc(hora)}" aria-label="Hora de salida">
    </div>
    <div id="locmsg" class="small muted" style="margin-top:6px"></div>
    <button class="btn pri block" style="margin-top:10px">Cómo llegar</button>
  </form>
  <div id="res"></div>`;
  autocomplete($('#o'), it => O = it, { pickMap: true }); $$('.accmode [data-am]').forEach(b => b.onclick = () => { $('#acm').value = b.dataset.am; $$('.accmode [data-am]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); });
  autocomplete($('#d'), it => D = it, { mapAll: true, pickMap: true }); autocomplete($('#v'), it => V = it, { pickMap: true });
  let curMode = mode;
  const syncMode = () => { $('#h').hidden = curMode === 'sin'; $('#fe').style.flex = curMode === 'sin' ? '1' : ''; };
  $$('[data-mo]').forEach(b => b.onclick = () => { curMode = b.dataset.mo; $$('[data-mo]').forEach(x => x.classList.toggle('on', x === b)); syncMode(); });
  syncMode();
  $('#vadd').onclick = () => { $('#viarow').hidden = false; $('#vadd').hidden = true; $('#v').focus(); };
  $('#vx').onclick = () => { V = null; $('#v').value = ''; $('#viarow').hidden = true; $('#vadd').hidden = false; };
  $('#o').addEventListener('focus', e => { if (O && O.code === 'loc') e.target.select(); });
  $('#sw').onclick = () => { [O, D] = [D, O]; $('#o').value = labelOf(O); $('#d').value = labelOf(D); };
  const msg = $('#locmsg');
  const useLoc = async () => {
    msg.textContent = 'Buscando tu ubicación…';
    const c = await locate(); const it = { code: `p:${c.latitude.toFixed(5)},${c.longitude.toFixed(5)}`, label: 'Mi ubicación' };
    const [n] = nearestStops(c.latitude, c.longitude, 1); msg.textContent = n ? `Parada más cercana: ${stopName(n[0])}, a ${fmtDist(n[1])}.` : '';
    return it;
  };
  $('#lo').onclick = async () => { try { O = await useLoc(); $('#o').value = O.label; } catch (e) { msg.textContent = e.message; } };
  $('#f').onsubmit = async e => {
    e.preventDefault();
    if (!D) { toast($('#d').value ? 'Elige el destino de la lista' : 'Escribe a dónde quieres ir'); $('#d').focus(); return; }
    if (!O || (O.code !== 'loc' && !$('#o').value)) { toast('Elige desde dónde sales'); $('#o').focus(); return; }
    if (O.code === 'loc') { try { O = await useLoc(); } catch (er) { msg.textContent = er.message + '. Escribe desde dónde sales.'; $('#o').value = ''; O = null; $('#o').focus(); return; } }
    const hv = $('#h').value, fv = $('#fe').value;
    const nacc = { m: $('#acm').value, r: +$('#acr').value }; store.set('acc', nacc);
    if ($('#v').value && !V) { toast('Elige la parada intermedia de la lista'); $('#v').focus(); return; }
    if (!$('#v').value) V = null;
    const nq = { o: O.code, ol: O.code.startsWith('p:') ? O.label : '', d: D.code, dl: D.code.startsWith('p:') ? D.label : '', v: V?.code || '', vl: V && V.code.startsWith('p:') ? V.label : '', vs: V ? $('#vs').value : '', m: curMode === 'salir' ? '' : curMode, ac: nacc.m === ACC_DEF.m ? '' : nacc.m, ar: nacc.r === ACC_DEF.r ? '' : nacc.r, f: fv === isoToday() ? '' : fv, h: curMode === 'sin' || (curMode === 'salir' && fv === isoToday() && hv === fmt(nowMin())) ? '' : hv };
    const label = `${O.label} → ${V ? V.label + ' → ' : ''}${D.label}`;
    if (O.label !== 'Mi ubicación') { const rec = store.get('recentRoutes', []).filter(r => r.label !== label); rec.unshift({ label, q: { o: nq.o, ol: nq.ol, d: nq.d, dl: nq.dl, v: nq.v, vl: nq.vl, vs: nq.vs } }); store.set('recentRoutes', rec.slice(0, 8)); }
    else { const rec = store.get('recentDest', []).filter(r => r.code !== D.code); rec.unshift({ code: D.code, label: D.label }); store.set('recentDest', rec.slice(0, 6)); }
    go('ruta', nq);
  };
  const res = $('#res');
  if (O && D && O.code !== 'loc') { await runPlan(O, D, V, stay, fecha, toMin(hora), mode, ahora, res, rid, acc); return; }
  const rdest = store.get('recentDest', []), home = store.get('home', null);
  res.innerHTML = `<div class="card"><div class="hdr"><div class="grow"><h2>${ic('home')} ${home ? 'Volver a casa' : 'Tu casa'}</h2><div class="small muted">${home ? esc(home.label) : 'Guárdala y, con un toque, tendrás la vuelta desde donde estés.'}</div></div>${home ? '<button class="btn" id="gohome" type="button">A casa ›</button>' : ''}</div>${home ? '' : `<div class="row" style="gap:6px;margin-top:10px;flex-wrap:wrap"><button type="button" class="btn sm" id="hloc">${ic('pin')} Estoy en casa: usar mi ubicación</button><button type="button" class="btn sm" id="hmap">${ic('map')} Elegir en el mapa</button></div><div class="tiny muted" style="margin-top:6px">También puedes buscar tu calle como destino y tocar ${ic('home')} en el resultado.</div>`}</div><div id="lastc"></div>${typeof LUGARES !== 'undefined' ? `<div class="card ideas"><h2>${ic('tree')} Ideas para salir</h2><div class="small muted">Parques, paseos, miradores y sitios para fotos, con cómo llegar en transporte público.</div><div class="chips ideachips">${LUGARES_TEMAS.map(([k, t, icn]) => `<button type="button" class="chipbtn" data-tema="${k}">${ic(icn)} ${esc(t)}</button>`).join('')}</div></div>` : ''}` + (rdest.length ? `<div class="card"><h2>Destinos recientes</h2><div class="chips">${rdest.map(r => `<button class="chipbtn" data-code="${esc(r.code)}" data-label="${esc(r.label)}">${esc(r.label)}</button>`).join('')}</div></div>` : '') + (recent.length ? `<div class="card"><h2>Recientes</h2><div class="list">${recent.map(r => `<a class="li" href="#/ruta?${esc(qs(r.q))}"><span class="ac-ico">${ic('clock')}</span><span class="grow title">${esc(r.label)}</span><span class="chev">›</span></a>`).join('')}</div></div>` : '')
    + `<div class="card"><h2>¿Cómo funciona?</h2><div class="small muted">Escribe el sitio al que vas: un hospital, una universidad, una calle, una parada o un pueblo. Por defecto sales desde tu ubicación, pero puedes cambiarlo. Te propongo rutas combinando buses del Consorcio, TUSSAM, Metro y Cercanías, con transbordos, tramos a pie y mapa.</div>
      <div class="chips" style="margin-top:10px">${[['Gelves → Alcalá de Guadaíra', 'GELVES', 'ALCALÁ DE GUADAÍRA'], ['Dos Hermanas → Sevilla', 'DOS HERMANAS', 'SEVILLA']].map(([t, a, b]) => { const ia = Object.entries(NET.nucleos).find(([, v]) => norm(v[0]) === norm(a))?.[0], ib = Object.entries(NET.nucleos).find(([, v]) => norm(v[0]) === norm(b))?.[0]; return ia && ib ? `<a class="chipbtn" href="#/ruta?o=n:${ia}&d=n:${ib}">${t}</a>` : ''; }).join('')}</div></div>`
    + dataFooter();
  $$('[data-code]', res).forEach(b => b.onclick = () => { D = { code: b.dataset.code, label: b.dataset.label }; $('#d').value = D.label; $('#f').requestSubmit(); });
  $$('[data-tema]', res).forEach(b => b.onclick = () => openLugares(b.dataset.tema));
  const redo = () => route();
  if (!home) { $('#hloc', res).onclick = () => homeFromLocation(redo); $('#hmap', res).onclick = () => pickHomeOnMap(redo); }
  if (home) $('#gohome', res).onclick = () => { D = { ...home }; $('#d').value = home.label; O = { code: 'loc', label: 'Mi ubicación' }; $('#o').value = 'Mi ubicación'; $('#f').requestSubmit(); };
  lastCard($('#lastc', res), rid, home).catch(e => console.warn('últimos', e));
}

/* Últimos de hoy: para tu casa (desde donde estás) y tus rutas favoritas */
async function lastCard(el, rid, home) {
  const items = [];
  if (home && await geoGranted()) { try { const c = await locate(); items.push({ label: 'A casa', o: `p:${c.latitude.toFixed(5)},${c.longitude.toFixed(5)}`, ol: 'Mi ubicación', d: home.code, dl: home.code.startsWith('p:') ? home.label : '' }); } catch { } }
  favs().rutas.filter(t => t.q && t.q.o && t.q.d && !t.q.v && t.q.o !== 'loc').slice(0, 3).forEach(t => items.push({ label: t.label, ...t.q }));
  if (!items.length || rid !== renderId) return;
  el.innerHTML = `<div class="card"><h2>${ic('clock')} Últimos de hoy</h2><div class="list" id="lastl"><div class="small muted" style="padding:6px 0">Calculando…</div></div><div class="small muted" style="margin-top:6px">Horario programado: deja margen.</div></div>`;
  const day = await loadDay(isoToday()), now = nowMin(), acc = store.get('acc', ACC_DEF), rows = [];
  for (const it of items) {
    try {
      const [A, B] = await Promise.all([resolveEndpoint(it.o, it.ol, acc), resolveEndpoint(it.d, it.dl, endAcc(acc))]);
      if (rid !== renderId) return; if (!A || !B || !A.access.size || !B.access.size) continue;
      splitAccess(A, B);
      const last = lastTrip(day.D, A, B, Math.max(0, now - 30));
      const href = '#/ruta?' + qs({ o: it.o, ol: it.ol, d: it.d, dl: it.dl, m: 'sin' });
      const left = last ? last.dep - now : null;
      const sub = !last || left < 0 ? 'Hoy ya no queda ninguno · mira los primeros de mañana' : `Último: sale a las ${fmt(last.dep)} (${left <= 0 ? 'ahora' : 'en ' + fmtDur(left)}) · ${esc([...new Set((last.parts || [{ j: last }]).flatMap(p => p.j.legs).filter(l => l.type === 'ride').map(l => NET.routes[l.r].n))].join(' + '))}`;
      rows.push(`<a class="li" href="${href}"><span class="ac-ico">${!last || left < 0 ? '' + ic('moon') + '' : left <= 60 ? '' + ic('warn') + '' : '' + ic('clock') + ''}</span><span class="grow"><span class="title">${esc(it.label)}</span><span class="sub${last && left >= 0 && left <= 60 ? ' warnt' : ''}">${sub}</span></span><span class="chev">›</span></a>`);
    } catch { }
  }
  const l = $('#lastl', el); if (l) { if (rows.length) l.innerHTML = rows.join(''); else el.innerHTML = ''; }
}
function dataFooter(iso) {
  if (!META) return '';
  const g = META.generated ? new Date(META.generated) : null;
  const est = iso ? dateFile(iso)?.est || [] : [];
  const lbl = { ctas: 'Consorcio', tussam: 'TUSSAM', metro: 'Metro', renfe: 'Cercanías', renfeld: 'trenes de Renfe', alsa: 'ALSA', todo: 'todos' };
  return `<footer class="foot">${est.length ? `<div class="note" style="text-align:left">Horario estimado para ${est.map(e => lbl[e] || e).join(', ')}: los datos oficiales aún no cubren esta fecha y se usa el último ${est.includes('todo') ? 'disponible del mismo día de la semana' : 'mismo día de la semana publicado'}.</div>` : ''}
    Horarios actualizados ${g ? 'el ' + g.toLocaleDateString('es-ES') + ' a las ' + g.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : ''} con datos abiertos del Consorcio de Transportes, TUSSAM, Metro de Sevilla, Renfe y ALSA. Horarios programados, no en tiempo real.<br>Ruta Verde es una app no oficial, creada por un amante de la naturaleza y del transporte público · <a href="#/mas">enlaces oficiales y taxi</a></footer>`;
}

/* Localidad sin paradas propias (p. ej. Utrera, fuera de la zona del Consorcio): buscarla en el mapa */
async function geocodeTown(name) {
  for (const extra of ['&osm_tag=place', '']) {
    try {
      const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(name)}&limit=1${extra}&bbox=-7.6,35.9,-1.6,38.8`);
      const f = (await r.json()).features?.[0]; if (f) { const [lo, la] = f.geometry.coordinates; return [la, lo]; }
    } catch { }
  }
  return null;
}
async function resolveEndpoint(code, label, acc) {
  let e = endpoint(code, label, acc);
  if (e && e.kind === 'n' && e.access.size < 1) {
    const g = await geocodeTown(e.label);
    if (g) { const p = endpoint(`p:${g[0].toFixed(5)},${g[1].toFixed(5)}`, e.label, acc); if (p) { p.kind = 'p'; p.town = true; e = p; } }
  }
  return e;
}
/* Ruta con parada intermedia: tramo 1 hasta V, estancia, tramo 2 hasta B */
function planVia(D, A, V, B, stay, from, n) {
  const l1 = Router.plan(NET, D, A.access, V.access, from, { options: n });
  const seen = new Map();
  for (const j1 of l1) {
    const j2 = Router.plan(NET, D, V.access, B.access, j1.arr + stay, { options: 1 })[0];
    if (!j2) continue;
    const c = { parts: [{ j: j1, A, B: V }, { j: j2, A: V, B }], legs: [...j1.legs, { type: 'via', label: V.label, stay, at: j1.arr, leave: j2.dep }, ...j2.legs], dep: j1.dep, arr: j2.arr, rides: j1.rides + j2.rides, walk: j1.walk + j2.walk, sig: j1.sig + '#' + j2.sig };
    const k = j2.sig; if (!seen.has(k) || seen.get(k).dep < c.dep) seen.set(k, c);
  }
  return [...seen.values()].sort((a, b) => a.dep - b.dep);
}
// Sentido común: fuera las combinaciones enrevesadas si hay otra más sencilla que llega casi igual
// (p. ej. TUSSAM + metro + bus + 26 min andando, cuando bus + metro llega antes con un transbordo menos)
function sensible(list) {
  const legs = j => j.parts ? j.parts.flatMap(p => p.j.legs) : j.legs;
  const rides = j => legs(j).filter(l => l.type === 'ride').length, endWalk = j => { const l = legs(j).at(-1); return l?.type === 'walk' ? l.w || 0 : 0; };
  const out = list.filter(j => !list.some(k => k !== j && rides(k) < rides(j) && k.arr <= j.arr + 6 * (rides(j) - rides(k)) && k.dep >= j.dep - 20)
    && !(rides(j) >= 3 && endWalk(j) >= 20 && list.some(k => k !== j && rides(k) < 3)));
  return out.length ? out : list;
}
function searchTrips(D, A, B, V, stay, t, mode, n = 5) {
  const run = (from, k, horizon) => sensible(V ? planVia(D, A, V, B, stay, from, k) : Router.plan(NET, D, A.access, B.access, from, { options: k, horizon }));
  if (mode !== 'llegar') return run(t, n, 300);
  // «Llegar antes de»: buscar hacia atrás y quedarse con las que llegan a tiempo, las que salen más tarde
  let ok = [];
  for (const back of [150, 300, 600, 1000]) {
    const start = Math.max(0, t - back);
    ok = run(start, 14, back + 30).filter(j => j.arr <= t);
    if (ok.length >= 3 || start === 0) break;
  }
  return ok.slice(-n);
}

// Última salida del día: avanzar como «Más tarde» hasta que no haya más
function lastTrip(D, A, B, from) {
  let t = from, last = null;
  for (let k = 0; k < 14; k++) { const o = searchTrips(D, A, B, null, 0, t, 'salir', 5).filter(j => j.dep >= t); if (!o.length) break; last = o.reduce((a, b) => b.dep > a.dep ? b : a); t = last.dep + 1; }
  return last;
}
async function runPlan(O, D, V, stay, fecha, from, mode, ahora, out, rid, acc = ACC_DEF) {
  out.innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  const [A, B, Vv] = await Promise.all([resolveEndpoint(O.code, O.label, acc), resolveEndpoint(D.code, D.label, endAcc(acc)), V ? resolveEndpoint(V.code, V.label) : null]);
  if (rid !== renderId) return;
  if (!A || !B || (V && !Vv)) { out.innerHTML = '<div class="card note">No reconozco el origen, el destino o la parada intermedia. Vuelve a elegirlos de la lista.</div>'; return; }
  const empty = [A, B, Vv].filter(Boolean).find(x => !x.access.size);
  if (empty) { out.innerHTML = `<div class="card note">No hay paradas de transporte público cerca de ${esc(empty.label)}. Prueba con una calle o una parada concreta.</div>`; return; }
  const overlap = Vv ? 0 : splitAccess(A, B);
  const [day] = await Promise.all([loadDay(fecha), loadFares().catch(() => null)]); if (rid !== renderId) return;
  const isTodayF = fecha === isoToday();
  // Si es «salir ahora», incluir también las salidas de los últimos 25 min: el bus puede ir con retraso
  const back = mode === 'salir' && ahora && isTodayF ? 20 : 0;
  const nextIso = (() => { const nd = parseIso(fecha); nd.setDate(nd.getDate() + 1); return isoDate(nd); })();
  let opts;
  if (mode === 'sin') {
    // Sin hora: los últimos que han salido, los que quedan y, si quedan pocos, los primeros del día siguiente
    const ref = isTodayF ? nowMin() : 4 * 60;
    const past = isTodayF ? searchTrips(day.D, A, B, Vv, stay, Math.max(0, ref - 300), 'salir', 14).filter(j => j.dep < ref).slice(-2).map(j => ({ ...j, grp: 'past' })) : [];
    const fut = searchTrips(day.D, A, B, Vv, stay, ref, 'salir', 5).filter(j => j.dep >= ref).map(j => ({ ...j, grp: 'fut' }));
    let tom = [];
    if (fut.length < 3) { try { const d2 = await loadDay(nextIso); tom = searchTrips(d2.D, A, B, Vv, stay, 4 * 60, 'salir', 3).map(j => ({ ...j, grp: 'tom' })); } catch { } }
    if (rid !== renderId) return;
    opts = past.concat(fut, tom);
  } else opts = searchTrips(day.D, A, B, Vv, stay, Math.max(0, from - back), mode, back ? 6 : 5);
  if (back) { const past = opts.filter(j => j.dep < from), fut = opts.filter(j => j.dep >= from); opts = past.slice(-2).concat(fut.slice(0, 5)); }
  if (mode === 'llegar' && isTodayF) opts = opts.filter(j => j.dep >= nowMin() - 20);
  opts.forEach(j => { const ps = j.parts || [{ j, A, B }]; const f = ps[0].j.legs[0], l = ps[ps.length - 1].j.legs.at(-1);
    if (A.urban && f && f.type === 'walk' && f.first && f.w > 0) f.urban = true; if (B.urban && l && l.type === 'walk' && l.final && l.w > 0) l.urban = true; });
  markBike(opts, A, B);
  const title = `${A.label} → ${Vv ? Vv.label + ' → ' : ''}${B.label}`;
  const nq = { o: O.code, ol: O.code.startsWith('p:') ? A.label : '', d: D.code, dl: D.code.startsWith('p:') ? B.label : '', v: V ? V.code : '', vl: V && V.code.startsWith('p:') ? Vv.label : '', vs: V ? stay : '' };
  const favKey = O.code + '>' + (V ? V.code + '>' : '') + D.code;
  const direct = !Vv && A.lat != null && B.lat != null && A.kind !== 'n' && B.kind !== 'n' && !A.big && !B.big ? dist(A.lat, A.lon, B.lat, B.lon) : null;
  const sub = mode === 'llegar' ? `llegada antes de las ${fmt(from)}` : mode === 'sin' ? (isTodayF ? 'sin hora: últimos, próximos y primeros de mañana' : 'sin hora: primeros del día') : `salida desde las ${fmt(from)}`;
  out.innerHTML = `<div class="card"><div class="hdr"><div class="grow"><h2>${esc(title)}</h2><div class="small muted">${dateLabel(fecha)} · ${sub}${Vv ? ` · ${stay ? fmtDur(stay) + ' en ' + esc(Vv.label) : 'parada en ' + esc(Vv.label)}` : ''}</div>${[A, B, Vv].some(x => x && x.big) ? `<div class="info small">Para ${esc([A, B, Vv].filter(x => x && x.big).map(x => x.label.replace(' (centro)', '')).join(' y '))} calculo hasta el centro. Escribe una calle, barrio, parada o sitio para afinar.</div>` : ''}</div><span id="star"></span></div><div class="actions" id="acts0" style="margin:0 0 8px"></div><div id="opts"></div><div class="actions" id="acts"></div></div><details class="card alts" id="altsbox" hidden><summary><span class="grow"><b>Más alternativas</b><span class="small muted" id="altscnt"></span></span><span class="secarrow" aria-hidden="true">▾</span></summary><div id="extra"></div></details>${dataFooter(fecha)}`;
  $('#star', out).appendChild(starBtn('rutas', { key: favKey, label: title, q: nq }));
  // Las tarjetas extra (caminar, noche, taxi, otras provincias…) van juntas y plegadas; abiertas si no hay rutas
  { const box = $('#altsbox', out), ex = $('#extra', out); box.open = !opts.length;
    const upd = () => { const cs = [...ex.children].filter(c => c.offsetParent !== null || c.childElementCount); box.hidden = !ex.children.length;
      const names = [...ex.children].map(c => (c.querySelector('h2')?.textContent || '').replace(/[¿?]/g, '').trim()).filter(Boolean).map(t => t.length > 28 ? t.slice(0, 26) + '…' : t);
      $('#altscnt', out).textContent = names.length ? ' · ' + names.slice(0, 3).join(' · ') + (names.length > 3 ? '…' : '') : ''; };
    new MutationObserver(upd).observe(ex, { childList: true }); upd(); }
  if (!Vv) { const hb = document.createElement('button'); hb.className = 'star homebtn'; hb.type = 'button'; const isHome = () => store.get('home', null)?.code === D.code;
    const upd = () => { hb.innerHTML = ICON.home; hb.classList.toggle('on', isHome()); hb.title = isHome() ? 'Es tu casa (toca para quitarla)' : 'Guardar el destino como mi casa'; hb.setAttribute('aria-label', hb.title); };
    hb.onclick = e => { e.preventDefault(); if (isHome()) { store.set('home', null); toast('Casa quitada'); } else { store.set('home', { code: D.code, label: B.label.replace(' (centro)', '') }); toast('Guardado como tu casa'); } upd(); }; upd(); $('#star', out).prepend(hb); }
  const list = $('#opts', out);
  // Ir directamente andando o en bici si está a tiro
  const dd = !Vv && A.lat != null && B.lat != null && !A.urban && !B.urban ? dist(A.lat, A.lon, B.lat, B.lon) : null;
  const gm = x => x.kind === 'n' || x.big ? encodeURIComponent(x.label.replace(' (centro)', '') + ', Sevilla') : `${x.lat},${x.lon}`;
  let dirOpt = null;
  if (dd != null) {
    const am = acc.m === 'bike' ? 'bike' : 'walk', mins = Math.round(dd * ACC[am].det / ACC[am].mpm);
    if (mins <= acc.r || overlap || (am === 'bike' && mins <= 60) || (am === 'walk' && direct != null && direct < 2200)) dirOpt = { am, mins: am === 'walk' && direct != null ? Router.walkMin(direct) : mins, m: Math.round(dd * ACC[am].det) };
  }
  if (dirOpt && mode !== 'sin') { const lim = dirOpt.mins; const keep = opts.filter(j => j.arr - j.dep < lim); if (keep.length || dirOpt.am === 'bike') opts = keep; }
  let REC = -1;
  const renderAll = () => {
    REC = mode === 'sin' ? -1 : recIndex(opts, isTodayF);
    list.innerHTML = (dirOpt ? `<div class="opt"><div class="sum" style="padding:12px 14px"><div class="times"><span class="walkchip${dirOpt.am === 'bike' ? ' bike' : ''}" style="font-size:15px">${dirOpt.am === 'bike' ? ICON.bike + ' Directo en bici' : ICON.walk + ' Directo andando'}</span><span class="dur">${fmtDur(dirOpt.mins)}</span></div><div class="small muted">~${fmtDist(dirOpt.m)} · sin esperas ni transbordos · <a href="https://www.google.com/maps/dir/?api=1&origin=${gm(A)}&destination=${gm(B)}&travelmode=${dirOpt.am === 'bike' ? 'bicycling' : 'walking'}" target="_blank" rel="noopener">abrir en Google Maps ↗</a></div></div></div>` : '')
      + (opts.length || dirOpt ? opts.map((j, i) => (mode === 'sin' && (i === 0 || opts[i - 1].grp !== j.grp) ? `<h3 class="grp">${j.grp === 'past' ? 'Últimos que han salido hoy' : j.grp === 'tom' ? (opts.some(o => o.grp === 'fut') ? 'Y los primeros de ' : 'Hoy ya no hay más. Primeros de ') + esc(dateLabel(nextIso).toLowerCase()) : isTodayF ? 'Próximos hoy' : 'Primeros de ' + esc(dateLabel(fecha).toLowerCase())}</h3>` : '') + optCard(j, i, isTodayF && j.grp !== 'tom', i === REC)).join('') : `<div class="note"><b>Fuera de horario.</b> No encuentro ninguna combinación ${mode === 'llegar' ? 'que llegue antes de las ' + fmt(from) : 'desde las ' + fmt(from)} ${dateLabel(fecha).toLowerCase()}.<div id="tmw" style="margin-top:6px"></div></div>`);
    $$('.opt[data-i]', list).forEach(el => { $('.sum', el).onclick = () => toggleOpt(el, opts[+el.dataset.i], A, B, rid); });
  };
  renderAll();
  if (opts.length) { const firstFut = opts.findIndex(j => j.grp === 'tom' || !(isTodayF && j.dep < nowMin())); const k = REC >= 0 ? REC : firstFut < 0 ? 0 : firstFut; toggleOpt($$('.opt[data-i]', list)[k], opts[k], A, B, rid); }
  let walkCard = false;
  const late = mode === 'salir' && (!opts.length || opts.filter(j => j.dep >= from)[0]?.dep - from >= 60);
  if (late || !opts.length) {
    if (!areaOf(A.lat, A.lon)) $('#extra', out).insertAdjacentHTML('beforeend', taxiCard('¿No hay autobuses o tienes que esperar demasiado?', A.lat, A.lon, opts.length ? 'El próximo sale dentro de 1 hora o más. ¿Quieres pedir un taxi?' : 'No encuentro transporte público para este viaje. ¿Quieres pedir un taxi?'));
    if (!opts.length && dd != null && !A.urban && !B.urban) { walkCard = true; const wm = Math.round(dd * ACC.walk.det / ACC.walk.mpm), bm = Math.round(dd * ACC.bike.det / ACC.bike.mpm), u = m => `https://www.google.com/maps/dir/?api=1&origin=${gm(A)}&destination=${gm(B)}&travelmode=${m}`;
      $('#extra', out).insertAdjacentHTML('beforeend', `<div class="card"><h2>¿Quieres ver cómo llegar andando o en bici?</h2><div class="list">${wm <= 240 ? `<a class="li" href="${u('walking')}" target="_blank" rel="noopener"><span class="ac-ico">${ic('walk')}</span><span class="grow"><span class="title">Andando: ${fmtDur(wm)}</span><span class="sub">~${fmtDist(Math.round(dd * ACC.walk.det))} · ruta en Google Maps</span></span><span class="chev">↗</span></a>` : ''}<a class="li" href="${u('bicycling')}" target="_blank" rel="noopener"><span class="ac-ico">${ic('bike')}</span><span class="grow"><span class="title">En bici: ${fmtDur(bm)}</span><span class="sub">~${fmtDist(Math.round(dd * ACC.bike.det))} · ruta en Google Maps</span></span><span class="chev">↗</span></a></div><div class="tiny muted" style="margin-top:6px">Tiempos aproximados; Google Maps te da el camino exacto.</div></div>`); }
    if (!opts.length && mode !== 'llegar') {
      const nd = parseIso(fecha); nd.setDate(nd.getDate() + 1); const next = isoDate(nd);
      loadDay(next).then(d2 => { const o2 = searchTrips(d2.D, A, B, Vv, stay, 4 * 60, 'salir', 1); const t = $('#tmw', out); if (!t) return;
        t.innerHTML = o2.length ? `La primera opción ${dateLabel(next).toLowerCase()} sale a las <b>${fmt(o2[0].dep)}</b> y llega a las ${fmt(o2[0].arr)}. <a href="#/ruta?${qs({ ...nq, f: next, h: '04:00' })}">Ver rutas de ${esc(dateLabel(next).toLowerCase())} ›</a>` : ''; }).catch(() => { });
    }
  }
  const btn = (txt, fn) => { const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = txt; b.onclick = fn; return b; };
  const merge = extra => { const sigs = new Set(opts.map(o => o.sig)); const add = extra.filter(e => !sigs.has(e.sig)); opts = opts.concat(add).sort((a, b) => a.dep - b.dep); renderAll(); return add.length; };
  const earlier = btn('‹ Antes', () => { const f = opts[0]; if (!f) return; const ex = searchTrips(day.D, A, B, Vv, stay, Math.max(0, f.dep - 90), 'salir', 6).filter(j => j.dep < f.dep); if (!merge(ex)) toast('No hay salidas anteriores'); });
  const later = btn('Más tarde ›', () => { const l = opts[opts.length - 1]; if (!l) return; if (!merge(searchTrips(day.D, A, B, Vv, stay, l.dep + 1, 'salir', 4))) toast('No hay más salidas ese día'); });
  const pdf = btn('⬇︎ PDF', () => pdfRuta(title, dateLabel(fecha), opts).catch(e => toast(e.message)));
  const sh = btn('Compartir', () => share(title));
  if (opts.length) { if (mode !== 'sin') { $('#acts0', out).append(earlier); $('#acts', out).append(later); } $('#acts', out).append(pdf, sh); }
  if (opts.length && $('.fare', out)) $('#acts', out).insertAdjacentHTML('afterend', '<div class="tiny muted" style="margin-top:6px">Precio aproximado: suma de cada tramo con las tarifas oficiales del Consorcio por saltos de zona. Con la tarjeta, los transbordos pueden salir más baratos.</div>');
  if (mode === 'sin' && !opts.some(j => j.grp === 'fut') && isTodayF) $('#extra', out).insertAdjacentHTML('beforeend', taxiCard('¿No hay autobuses o tienes que esperar demasiado?', A.lat, A.lon, 'Hoy ya no queda transporte público para este viaje. ¿Quieres pedir un taxi?'));
  // Otras provincias: aviso de que la zona está en preparación, con enlaces oficiales
  const aA = areaOf(A.lat, A.lon), aB = areaOf(B.lat, B.lon);
  if (aB) $('#extra', out).insertAdjacentHTML('afterbegin', areaCard(aB, 'Destino'));
  if (aA && aA !== aB) $('#extra', out).insertAdjacentHTML('afterbegin', areaCard(aA, 'Origen'));
  // ¿Sin opciones buenas? Proponer paradas más lejanas o la bici
  const firstF = opts.find(j => !(isTodayF && j.dep < nowMin()));
  const lateHour = (isTodayF ? Math.max(from, nowMin()) : from) >= 21 * 60;
  if (mode !== 'llegar' && !A.urban && !B.urban && !Vv && (!firstF || firstF.dep - from > 40 || lateHour) && !(acc.m === 'walk' && acc.r >= 90)) {
    const cur = parseHash().q; const link = o => '#/ruta?' + qs({ ...cur, ...o });
    const cands = [45, 60, 90].filter(r => acc.m !== 'walk' || r > acc.r).slice(acc.m === 'walk' && acc.r >= 45 ? 0 : 1);
    const ref = Math.max(from, isTodayF ? nowMin() : 0), bestArr = firstF ? firstF.arr : Infinity;
    const box = document.createElement('div'); box.className = 'card';
    box.innerHTML = `<h2>${lateHour ? '' + ic('moon') + ' Si se te pasa el último' : '¿Muy tarde o sin opciones?'}</h2><div class="small muted">Metro, tren o bus hasta lo más cerca posible y el resto andando (p. ej. del metro de Cavaleri o San Juan Bajo a Gelves, o desde Triana por el Puente de Hierro).</div><div class="list" id="altacts"><div class="small muted" style="padding:8px 0">Buscando…</div></div>`;
    $('#extra', out).prepend(box);
    setTimeout(async () => {
      const rows = [], seen = new Set(); let hasLast = false;
      const wD = dd != null ? Math.round(dd * ACC.walk.det / ACC.walk.mpm) : Infinity;
      const row = (x, tag, r) => { const ps = x.parts || [{ j: x }], ls = ps.flatMap(p => p.j.legs), rides = ls.filter(l => l.type === 'ride').map(l => NET.routes[l.r].n), w = ls.at(-1)?.type === 'walk' ? ls.at(-1).w : 0;
        const k = x.dep + '|' + x.arr; if (seen.has(k)) return; seen.add(k);
        rows.push(`<a class="li" href="${link({ ac: 'walk', ar: r, m: tag === 'last' ? 'sin' : '' })}"><span class="ac-ico">${tag === 'last' ? '' + ic('moon') + '' : '' + ic('walk') + ''}</span><span class="grow"><span class="title">${tag === 'last' ? 'Última posible' : 'Próxima'}: ${fmt(x.dep)} → ${fmt(x.arr)}</span><span class="sub">${esc(rides.join(' + '))}${w ? ` y ${fmtDur(w)} andando` : ''}</span></span><span class="chev">›</span></a>`); };
      for (const r of cands) {
        try {
          const B2 = await resolveEndpoint(D.code, D.label, { m: 'walk', r }), A2 = await resolveEndpoint(O.code, O.label, acc.m === 'bike' ? acc : { m: 'walk', r: Math.max(acc.r, 15) });
          if (rid !== renderId) return;
          splitAccess(A2, B2); markBike([], A2, B2);
          const nx = searchTrips(day.D, A2, B2, null, 0, ref, 'salir', 2).filter(x => x.dep >= ref && x.arr < bestArr - 5)[0];
          const last = lateHour || !firstF ? lastTrip(day.D, A2, B2, ref) : null;
          const okN = nx && nx.arr - ref < wD, okL = last && !hasLast && last.arr - last.dep < wD && (!okN || last.dep > nx.dep);
          if (okN) row(nx, 'next', r); if (okL) { row(last, 'last', r); hasLast = true; }
          if (rows.length >= 3) break;
        } catch { }
      }
      if (wD <= 150 && !walkCard) rows.push(`<a class="li" href="https://www.google.com/maps/dir/?api=1&origin=${gm(A)}&destination=${gm(B)}&travelmode=walking" target="_blank" rel="noopener"><span class="ac-ico">${ic('walk')}</span><span class="grow"><span class="title">Directo andando: ${fmtDur(wD)}</span><span class="sub">~${fmtDist(Math.round(dd * ACC.walk.det))} · ruta en Google Maps</span></span><span class="chev">↗</span></a>`);
      if (acc.m !== 'bike' && dd != null && !walkCard) { const bm = Math.round(dd * ACC.bike.det / ACC.bike.mpm); if (bm <= 60) rows.push(`<a class="li" href="https://www.google.com/maps/dir/?api=1&origin=${gm(A)}&destination=${gm(B)}&travelmode=bicycling" target="_blank" rel="noopener"><span class="ac-ico">${ic('bike')}</span><span class="grow"><span class="title">Directo en bici: ${fmtDur(bm)}</span><span class="sub">~${fmtDist(Math.round(dd * ACC.bike.det))} · ruta en Google Maps</span></span><span class="chev">↗</span></a>`); }
      const el = $('#altacts', box); if (el) el.innerHTML = rows.join('') || '<div class="small muted" style="padding:8px 0">Tampoco hay nada mejor caminando más.</div>';
    }, 30);
  }
  const lateShown = mode !== 'llegar' && !A.urban && !B.urban && !Vv && (!firstF || firstF.dep - from > 40 || lateHour) && !(acc.m === 'walk' && acc.r >= 90);
  if (!lateShown && mode === 'salir' && opts.length && !A.urban && !B.urban && !Vv && acc.m === 'walk' && acc.r < 45 && store.get('walkTips', true)) {
    const cur = parseHash().q, ref = Math.max(from, isTodayF ? nowMin() : 0), bestArr = Math.min(...opts.map(j => j.arr));
    const box = document.createElement('div'); box.className = 'card walktips';
    box.innerHTML = `<div class="hdr"><h2 class="grow">${ic('walk')} Si te apetece caminar</h2><button type="button" class="btn sm" id="wtoff" title="No volver a mostrar">Ocultar</button></div><div class="small muted">Transporte hasta lo más cerca posible y el resto andando, aunque tardes un poco más. Útil si el bus que te deja en la puerta tarda o no pasa.</div><div class="list" id="wtl"><div class="small muted" style="padding:6px 0">Buscando…</div></div>`;
    $('#extra', out).append(box);
    $('#wtoff', box).onclick = () => { store.set('walkTips', false); box.remove(); toast('Puedes volver a activarlo en Más'); };
    setTimeout(async () => {
      try {
        const A2 = await resolveEndpoint(O.code, O.label, { m: 'walk', r: Math.max(acc.r, 20) }), B2 = await resolveEndpoint(D.code, D.label, { m: 'walk', r: 45 });
        if (rid !== renderId) return; splitAccess(A2, B2);
        // solo paradas a un paseo (12–45 min) del destino: así salen las opciones de «bajarse antes y caminar»
        B2.access = new Map([...B2.access].filter(([, a]) => a.w >= 12));
        const seen = new Set(opts.map(j => j.legs.filter(l => l.type === 'ride').map(l => NET.routes[l.r].n).join('+')));
        const rows = searchTrips(day.D, A2, B2, null, 0, ref, 'salir', 8).filter(x => { const lw = x.legs.at(-1); const k = x.legs.filter(l => l.type === 'ride').map(l => NET.routes[l.r].n).join('+');
          if (seen.has(k) || !(lw?.type === 'walk' && lw.w >= 12) || x.arr > bestArr + 55 || x.dep < ref || x.dep > ref + 40) return false; seen.add(k); return true; }).slice(0, 3)
          .map(x => { const ls = x.legs, rides = ls.filter(l => l.type === 'ride'), lw = ls.at(-1), last = rides.at(-1);
            return `<a class="li" href="#/ruta?${qs({ ...cur, ar: 45 })}"><span class="ac-ico">${ic('walk')}</span><span class="grow"><span class="title">${fmt(x.dep)} → ${fmt(x.arr)} · ${esc(rides.map(l => NET.routes[l.r].n).join(' + '))}</span><span class="sub">bájate en ${esc(stopName(last.stops.at(-1)))} y ${fmtDur(lw.w)} andando (${fmtDist(lw.m)})</span></span><span class="chev">›</span></a>`; });
        const el = $('#wtl', box); if (!el) return; if (rows.length) el.innerHTML = rows.join(''); else box.remove();
      } catch { box.remove(); }
    }, 60);
  }
  if (!V && O.code.startsWith('n:') && D.code.startsWith('n:') && !A.town && !B.town) $('#extra', out).insertAdjacentHTML('afterbegin', `<div class="card small"><a href="#/directos?${qs({ o: O.code.slice(2), d: D.code.slice(2) })}">Ver todos los buses directos del Consorcio entre ${esc(A.label)} y ${esc(B.label)} (horario oficial) ›</a></div>`);
}
// Si las paradas alcanzables desde el origen y hasta el destino se solapan (radios grandes), cada parada va al lado más cercano
function splitAccess(A, B) {
  let c = 0; if (!A || !B) return 0;
  A.access = new Map(A.access); B.access = new Map(B.access);
  for (const [k, a] of [...A.access]) { const b = B.access.get(k); if (!b) continue; c++; if (a.w <= b.w) B.access.delete(k); else A.access.delete(k); }
  return c;
}
// La bici se usa para llegar a la primera parada (y dejarla allí); desde la última parada se va andando
const endAcc = acc => acc.m === 'bike' ? { m: 'walk', r: 15 } : acc;
function markBike(opts, A, B) {
  if (A.accMode !== 'bike') return;
  opts.forEach(j => { const ps = j.parts || [{ j }]; const f = ps[0].j.legs[0], l = ps[ps.length - 1].j.legs.at(-1);
    if (!A.urban && f && f.type === 'walk' && f.first && f.m > 400) f.bike = true;
    if (!B.urban && B.accMode === 'bike' && l && l.type === 'walk' && l.final && l.m > 400) l.bike = true; });
}
function legLabel(l) { const r = NET.routes[l.r]; return rBadge(r); }
// Cuál conviene más: llegar pronto, pero cada transbordo «cuesta» 5 min y cada minuto andando medio minuto
function recIndex(opts, isTodayF) {
  const now = isTodayF ? nowMin() : -1, fut = opts.map((j, i) => [j, i]).filter(([j]) => j.grp !== 'past' && j.dep >= now);
  if (fut.length < 2) return -1;
  const first = fut[0][0].dep, cand = fut.filter(([j]) => j.dep <= first + 45);
  const sc = j => j.arr + 5 * (j.rides - 1) + 0.5 * j.walk;
  const best = cand.reduce((a, b) => sc(b[0]) < sc(a[0]) ? b : a);
  return best[1];
}
function optCard(j, i, isTodayF, rec) {
  const now = nowMin(), wait = isTodayF ? j.dep - now : null;
  const maybe = wait != null && wait < 0;
  const w = maybe ? (-wait <= 20 ? `salió hace ${-wait} min (puede que aún no haya pasado)` : `salió hace ${fmtDur(-wait)}`) : wait != null && wait < 90 ? (wait === 0 ? 'sal ahora' : `sal en ${wait} min`) : '';
  const chips = []; j.legs.forEach(l => {
    if (l.type === 'ride') chips.push(legLabel(l));
    else if (l.type === 'via') chips.push(`<span class="viachip">${ic('pin')} ${esc(l.label)}${l.stay ? ' · ' + fmtDur(l.stay) : ''}</span>`);
    else if (l.urban) chips.push(`<span class="walkchip urban">${ic('city')} ${l.w}′</span>`);
    else if (l.bike) chips.push(`<span class="walkchip bike">${ICON.bike}${l.w}′</span>`);
    else if (l.w >= 3 && (l.first || l.final)) chips.push(`<span class="walkchip">${ICON.walk}${l.w}′</span>`);
  });
  const firstRide = j.legs.find(l => l.type === 'ride'), fare = fareText(j);
  // hora punta en días laborables: los autobuses suelen ir con retraso (no hay datos en tiempo real)
  const wd = (() => { const f = parseHash().q.f; const d = f ? new Date(f + 'T12:00') : new Date(); return d.getDay(); })();
  const rush = wd >= 1 && wd <= 5 && (j.parts ? j.parts.flatMap(p => p.j.legs) : j.legs).some(l => l.type === 'ride' && ['bus', 'urb'].includes(NET.routes[l.r].m) && [[450, 570], [810, 930], [1080, 1230]].some(([a, b]) => l.dep >= a && l.dep <= b));
  return `<div class="opt${maybe ? ' maybe' : ''}" data-i="${i}"><button type="button" class="sum"><div class="times"><b>${fmt(j.dep)}</b><span class="muted">→</span><b>${fmt(j.arr)}</b>${j.arr >= 1440 ? '<span class="tag warn">+1 día</span>' : ''}<span class="dur">${fmtDur(j.arr - j.dep)}</span>${rec ? '<span class="tag rec">Recomendada</span>' : ''}</div>
    <div class="legs">${chips.join('<span class="sep">›</span>')}</div>${fare ? `<div class="fare small">${fare}</div>` : ''}${rush ? `<div class="rush small">${ic('clock')} Hora punta: el autobús puede ir con retraso</div>` : ''}
    <div class="small muted">${w ? `<span class="when${maybe ? ' late' : ''}">${w}</span> · ` : ''}${j.rides === 1 ? 'Directo' : `${j.rides - 1} transbordo${j.rides > 2 ? 's' : ''}`} · ${(() => { const b = j.legs.filter(l => l.bike).reduce((a, l) => a + l.w, 0), u = j.legs.filter(l => l.urban).reduce((a, l) => a + l.w, 0), w = j.walk - b - u; return [b ? b + ' min en bici' : '', w > 0 || !b ? w + ' min a pie' : ''].filter(Boolean).join(' · '); })()} · sube en ${esc(stopName(firstRide.stops[0]))} a las ${fmt(firstRide.dep)}</div></button><div class="detail" hidden></div></div>`;
}
function toggleOpt(el, j, A, B, rid) {
  const d = $('.detail', el); const open = d.hidden;
  $$('.opt.open').forEach(o => { if (o !== el) { o.classList.remove('open'); $('.detail', o).hidden = true; } });
  el.classList.toggle('open', open); d.hidden = !open;
  if (open && !d.dataset.done) {
    d.dataset.done = 1;
    const parts = j.parts || [{ j, A, B }];
    d.innerHTML = parts.map((p, k) => (k ? `<div class="viabox">${ic('pin')} <b>Parada en ${esc(p.A.label)}</b><br><span class="small">Llegas a las ${fmt(parts[k - 1].j.arr)} · ${j.legs.find(l => l.type === 'via').stay ? 'te quedas ' + fmtDur(j.legs.find(l => l.type === 'via').stay) + ' · ' : ''}sigues a las ${fmt(p.j.dep)}</span></div>` : '') + timeline(p.j, p.A, p.B)).join('')
      + `<div class="map small"></div>`
      + `<div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button type="button" class="btn sm pri followbtn">${ic('nav')} Seguir la ruta</button><a class="btn sm" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=${gmLoc(parts[0].A)}&destination=${gmLoc(parts[parts.length - 1].B)}&travelmode=transit">${ic('map')} Ruta completa en Google Maps ↗</a></div><div class="tiny muted" style="margin-top:4px">Google Maps calcula su propia combinación en transporte público; puede no ser exactamente esta${parts.length > 1 ? ' y no incluye la parada intermedia' : ''}.</div>`;
    drawJourney($('.map', d), parts, rid);
    fillSevici(d);
    $('.followbtn', d).onclick = () => startFollow($('.map', d), parts);
  }
}
function timeline(j, A, B) {
  let h = '<div class="tl">'; let t = j.dep;
  const walkRow = (txt, l, link, kind) => `<div class="st"><span class="t"></span><span class="g walk${kind === 'bike' ? ' bike' : ''}"></span><span class="b"><span class="meta">${kind === 'urban' ? '' + ic('city') + '' : (kind === 'bike' ? ICON.bike : ICON.walk).replace('<svg', '<svg style="width:15px;height:15px;vertical-align:-3px"')} ${txt}${link ? ` · <a href="${link}" target="_blank" rel="noopener">${kind === 'bike' ? 'ruta en bici (Google Maps)' : kind === 'urban' ? 'ver en Google Maps' : 'ruta a pie'} ↗</a>` : ''}</span></span></div>`;
  j.legs.forEach((l, k) => {
    if (l.type === 'walk') {
      if (l.first) { if (l.w > 0 || A.kind !== 's') h += `<div class="st"><span class="t">${fmt(j.dep)}</span><span class="g walk start"><span class="pt" style="--lc:var(--ink)"></span></span><span class="b"><span class="nm">${esc(A.label)}</span></span></div>`; if (l.w > 0) { const o = A.lat != null && A.kind !== 'n' ? `&origin=${A.lat},${A.lon}` : ''; h += l.urban ? walkRow(`Traslado urbano ~${l.w} min (${fmtDist(l.m)}) hasta ${esc(stopName(l.to))}: en bus urbano, taxi o a pie (tiempo estimado, este transporte aún no está en Ruta Verde)`, l, `https://www.google.com/maps/dir/?api=1${o}&destination=${NET.lat[l.to]},${NET.lon[l.to]}&travelmode=transit`, 'urban') : l.bike ? walkRow(`En bici ${l.w} min${l.m ? ' (' + fmtDist(l.m) + ')' : ''} hasta ${esc(stopName(l.to))}${A.lat != null && inSevillaArea(A.lat, A.lon) ? `<span class="sevici" data-p="${A.lat},${A.lon},${NET.lat[l.to]},${NET.lon[l.to]}"></span>` : ''}`, l, `https://www.google.com/maps/dir/?api=1${o}&destination=${NET.lat[l.to]},${NET.lon[l.to]}&travelmode=bicycling`, 'bike') : walkRow(`Camina ${l.w} min${l.m ? ' (' + fmtDist(l.m) + ')' : ''} hasta ${esc(stopName(l.to))}`, l, `https://www.google.com/maps/dir/?api=1${o}&destination=${NET.lat[l.to]},${NET.lon[l.to]}&travelmode=walking`); } }
      else if (l.final) { if (l.w > 0 && l.urban) h += walkRow(`Traslado urbano ~${l.w} min (${fmtDist(l.m)}) hasta el destino: en bus urbano, taxi o a pie (tiempo estimado)`, l, `https://www.google.com/maps/dir/?api=1&origin=${NET.lat[l.from]},${NET.lon[l.from]}&destination=${B.lat},${B.lon}&travelmode=transit`, 'urban'); else if (l.w > 0) { const dst = B.kind === 'n' ? encodeURIComponent(B.label + ', Sevilla') : B.lat != null ? `${B.lat},${B.lon}` : ''; const u = dst ? `https://www.google.com/maps/dir/?api=1&origin=${NET.lat[l.from]},${NET.lon[l.from]}&destination=${dst}&travelmode=${l.bike ? 'bicycling' : 'walking'}` : ''; h += l.bike ? walkRow(`En bici ${l.w} min${l.m ? ' (' + fmtDist(l.m) + ')' : ''} hasta el destino`, l, u, 'bike') : walkRow(`Camina ${l.w} min${l.m ? ' (' + fmtDist(l.m) + ')' : ''} hasta el destino`, l, u); } if (l.w > 0 || B.kind !== 's') h += `<div class="st"><span class="t">${fmt(j.arr)}</span><span class="g end walk"><span class="pt" style="--lc:var(--ink)"></span></span><span class="b"><span class="nm">${esc(B.label)}</span><span class="meta">Llegada</span></span></div>`; }
      else h += walkRow(`Transbordo: camina ${l.w} min${l.m ? ' (' + fmtDist(l.m) + ')' : ''} hasta ${esc(stopName(l.to))}`);
      return;
    }
    const r = NET.routes[l.r], c = routeColor(r);
    const link = r.f === 'ctas' ? `#/linea/${esc(r.id)}` : `#/l/${encodeURIComponent(r.k)}`;
    const mid = l.stops.slice(1, -1);
    h += `<div class="st" style="--lc:${c}"><span class="t">${fmt(l.dep)}</span><span class="g start"><span class="pt"></span></span><span class="b"><span class="nm"><a href="#/parada/${esc(NET.stops[l.stops[0]][0])}" style="color:inherit">${esc(stopName(l.stops[0]))}</a></span>
      <div style="margin:4px 0"><a href="${link}" style="text-decoration:none">${rBadge(r)}</a> <span class="small">dirección <b>${esc(l.h)}</b></span></div>
      ${mid.length ? `<details><summary>${mid.length} parada${mid.length > 1 ? 's' : ''} · ${l.arr - l.dep} min ▾</summary><ol>${mid.map((s, x) => `<li>${fmt(l.times[x + 1])} ${esc(stopName(s))}</li>`).join('')}</ol></details>` : `<span class="meta">${l.arr - l.dep} min</span>`}</span></div>
      <div class="st" style="--lc:${c}"><span class="t">${fmt(l.arr)}</span><span class="g end"><span class="pt"></span></span><span class="b"><span class="nm"><a href="#/parada/${esc(NET.stops[l.stops.at(-1)][0])}" style="color:inherit">${esc(stopName(l.stops.at(-1)))}</a></span><span class="meta">Bájate aquí</span></span></div>`;
  });
  return h + '</div>';
}
/* Trazado por calles y caminos (OSRM de OpenStreetMap, FOSSGIS). Si falla, se queda la línea recta. */
const ROUTED = new Map();
async function routed(profile, pts) {
  if (pts.length < 2) return null;
  // como mucho 80 puntos de paso
  let p = pts; if (p.length > 80) { const st = (p.length - 1) / 79; p = Array.from({ length: 80 }, (_, i) => pts[Math.round(i * st)]); }
  const key = profile + '|' + p.map(([a, b]) => a.toFixed(5) + ',' + b.toFixed(5)).join(';');
  if (ROUTED.has(key)) return ROUTED.get(key);
  const pr = (async () => {
    const u = `https://routing.openstreetmap.de/routed-${profile}/route/v1/driving/${p.map(([a, b]) => b.toFixed(6) + ',' + a.toFixed(6)).join(';')}?overview=full&geometries=geojson&continue_straight=false`;
    const r = await fetch(u, { signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined }); const j = await r.json();
    if (j.code !== 'Ok' || !j.routes?.[0]) return null;
    return { line: j.routes[0].geometry.coordinates.map(([lo, la]) => [la, lo]), m: j.routes[0].distance };
  })().catch(() => null);
  ROUTED.set(key, pr); return pr;
}
/* ---------- Seguimiento de la ruta con el GPS (mientras la página está abierta) ---------- */
let FOLLOW = null;
function beep() { try { const ac = FOLLOW?.ac; if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(.25, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + .5); o.start(); o.stop(ac.currentTime + .5); } catch { } }
function followSteps(parts) {
  const st = [], ll = i => [NET.lat[i], NET.lon[i]];
  parts.forEach(({ j, A, B }, k) => {
    j.legs.forEach((l, x) => {
      const next = j.legs.slice(x + 1).find(y => y.type === 'ride');
      if (l.type === 'walk') {
        if (l.first && !(l.w > 0)) return;
        const to = l.final ? (B.lat != null ? [B.lat, B.lon] : null) : ll(l.to), name = l.final ? (k === parts.length - 1 ? B.label : 'la parada intermedia') : stopName(l.to);
        if (!to) return;
        st.push({ kind: 'walk', bike: !!l.bike, to, name, dep: next?.dep, line: next ? NET.routes[next.r].n : '' });
      } else if (l.type === 'ride') {
        st.push({ kind: 'ride', l, r: NET.routes[l.r], pts: l.stops.map(ll) });
      }
    });
  });
  st.push({ kind: 'end', name: parts[parts.length - 1].B.label });
  return st;
}
async function startFollow(el, parts) {
  if (!navigator.geolocation) { toast('Este navegador no permite usar la ubicación'); return; }
  if (!el._lmap) { toast('Espera a que cargue el mapa'); return; }
  stopFollow();
  const L = el._L, map = el._lmap, steps = followSteps(parts);
  if (!el.classList.contains('mapfs')) el.querySelector('.fsbtn')?.click();
  const fq = parseHash().q.f, today = !fq || fq === isoToday();
  const F = FOLLOW = { el, map, steps, cur: 0, today, follow: true, warned: new Set(), ac: null, wake: null, watch: null, me: null, acc: null, last: null };
  try { F.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { }
  const keepAwake = async () => { try { if ('wakeLock' in navigator && document.visibilityState === 'visible') F.wake = await navigator.wakeLock.request('screen'); } catch { } };
  keepAwake(); F.onVis = () => { if (document.visibilityState === 'visible' && FOLLOW === F) keepAwake(); }; document.addEventListener('visibilitychange', F.onVis);
  const panel = document.createElement('div'); panel.className = 'followpanel'; panel.setAttribute('role', 'status'); panel.setAttribute('aria-live', 'polite');
  panel.innerHTML = `<div class="fstep"><div class="fico">${ICON.nav}</div><div class="grow"><div class="ftitle">Buscando tu ubicación…</div><div class="fsub small"></div></div></div><div class="row" style="gap:6px;margin-top:8px"><button type="button" class="btn sm" data-a="prev" aria-label="Paso anterior">‹</button><button type="button" class="btn sm grow" data-a="center">◎ Centrar</button><button type="button" class="btn sm" data-a="next" aria-label="Paso siguiente">›</button><button type="button" class="btn sm" data-a="stop">Terminar</button></div><div class="tiny muted" style="margin-top:6px">Mantén esta pantalla abierta: con el móvil bloqueado el navegador no da la ubicación. Horarios programados, no en tiempo real.</div>`;
  el.appendChild(panel); L.DomEvent.disableClickPropagation(panel); L.DomEvent.disableScrollPropagation(panel); F.panel = panel;
  panel.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'stop') return stopFollow(); if (a === 'center') { F.follow = true; if (F.last) map.setView(F.last, Math.max(map.getZoom(), 16)); return; }
    F.cur = Math.max(0, Math.min(steps.length - 1, F.cur + (a === 'next' ? 1 : -1))); render(); };
  map.on('dragstart', F.onDrag = () => { F.follow = false; });
  const render = () => {
    const s = steps[F.cur], p = F.last, now = nowMin(); let ico = 'nav', t = '', sub = '';
    const dTo = q => p ? dist(p[0], p[1], q[0], q[1]) : null;
    if (s.kind === 'walk') {
      const d = dTo(s.to), mins = d != null ? Math.max(1, Math.round(d * 1.3 / (s.bike ? 230 : 75))) : null;
      ico = s.bike ? 'bike' : 'walk'; t = `${s.bike ? 'Ve en bici' : 'Camina'} hasta ${esc(s.name)}`;
      sub = d != null ? `${fmtDist(Math.round(d))} · ~${mins} min` : '';
      if (s.dep != null) { const margin = s.dep - now - (mins || 0); sub += ` · el ${esc(s.line)} sale a las ${fmt(s.dep)}` + (mins != null && F.today ? (margin < 0 ? ` · <b class="warnt">¡date prisa!</b>` : margin <= 3 ? ` · <b class="warnt">vas justo (${margin} min de margen)</b>` : ` · ${margin} min de margen`) : ''); }
    } else if (s.kind === 'ride') {
      const l = s.l, last = l.stops.length - 1; let k = 0, best = Infinity;
      if (p) s.pts.forEach((q, i) => { const d = dTo(q); if (d < best) { best = d; k = i; } });
      const aboard = p && (k > 0 || best > 120 && F.speed > 3);
      const left = last - k, dA = dTo(s.pts[last]);
      ico = s.r.m === 'metro' ? 'metro' : s.r.m === 'tram' ? 'tram' : ['rail', 'train'].includes(s.r.m) ? 'rail' : 'bus';
      if (!aboard) { t = `Sube al ${esc(s.r.n)} en ${esc(stopName(l.stops[0]))}`; sub = `sale a las ${fmt(l.dep)}${F.today && l.dep - now >= 0 ? ` (en ${fmtDur(l.dep - now)})` : ''} · dirección ${esc(l.h || stopName(l.stops[last]))} · bájate en ${esc(stopName(l.stops[last]))}`; }
      else if (left <= 0 || dA < 120) { t = `<b>¡Bájate aquí!</b> ${esc(stopName(l.stops[last]))}`; sub = `llegada prevista ${fmt(l.arr)}`; if (!F.warned.has(F.cur + 'b')) { F.warned.add(F.cur + 'b'); navigator.vibrate?.([300, 150, 300, 150, 300]); beep(); } }
      else { t = left === 1 ? `Bájate en la <b>próxima</b>: ${esc(stopName(l.stops[last]))}` : `Bájate en <b>${left} paradas</b>: ${esc(stopName(l.stops[last]))}`; sub = `${esc(s.r.n)} · llegada prevista ${fmt(l.arr)}${dA != null ? ' · a ' + fmtDist(Math.round(dA)) : ''}`;
        if (left === 1 && !F.warned.has(F.cur + 'a')) { F.warned.add(F.cur + 'a'); navigator.vibrate?.([200, 100, 200]); beep(); } }
    } else { ico = 'flag'; t = `Has llegado a ${esc(s.name)}`; sub = 'Toca «Terminar» para cerrar el seguimiento.'; }
    panel.querySelector('.fico').innerHTML = ICON[ico] || ''; panel.querySelector('.ftitle').innerHTML = t; panel.querySelector('.fsub').innerHTML = sub + ` <span class="muted">· paso ${F.cur + 1} de ${steps.length}</span>`;
  };
  // avanzar solo cuando se llega al objetivo de cada paso
  const advance = () => {
    const s = steps[F.cur], p = F.last; if (!p) return;
    if (s.kind === 'walk' && dist(p[0], p[1], s.to[0], s.to[1]) < 35) { F.cur++; navigator.vibrate?.(150); }
    else if (s.kind === 'ride') { const q = s.pts[s.pts.length - 1]; const d = dist(p[0], p[1], q[0], q[1]); if (d < 60) F.atStop = true; else if (F.atStop && d > 90) { F.atStop = false; F.cur++; } }
  };
  F.watch = navigator.geolocation.watchPosition(pos => {
    if (FOLLOW !== F) return;
    const p = [pos.coords.latitude, pos.coords.longitude], a = pos.coords.accuracy || 30; F.speed = pos.coords.speed || 0;
    F.last = p;
    if (!F.me) { F.acc = L.circle(p, { radius: a, color: '#1a73e8', weight: 1, fillOpacity: .12 }).addTo(map); F.me = L.marker(p, { icon: L.divIcon({ className: '', html: '<div class="medot"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }), zIndexOffset: 1000 }).addTo(map); map.setView(p, 16); }
    else { F.me.setLatLng(p); F.acc.setLatLng(p).setRadius(a); if (F.follow) map.panTo(p, { animate: true }); }
    advance(); render();
  }, err => { panel.querySelector('.ftitle').textContent = err.code === 1 ? 'Sin permiso de ubicación' : 'No consigo tu ubicación'; panel.querySelector('.fsub').textContent = err.code === 1 ? 'Activa la ubicación para esta web en los ajustes del navegador.' : 'Prueba al aire libre o espera unos segundos.'; },
  { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
  F.render = render; render();
}
function stopFollow() {
  const F = FOLLOW; if (!F) return; FOLLOW = null;
  try { navigator.geolocation.clearWatch(F.watch); } catch { }
  try { F.wake?.release(); } catch { } document.removeEventListener('visibilitychange', F.onVis);
  try { F.ac?.close(); } catch { }
  F.panel?.remove(); F.me?.remove(); F.acc?.remove(); F.map.off('dragstart', F.onDrag);
  if (F.el.classList.contains('mapfs')) F.el.querySelector('.fsbtn')?.click();
}
window.addEventListener('hashchange', stopFollow);
// Texto de origen/destino para Google Maps (coordenadas, o el nombre del pueblo)
const gmLoc = x => x.kind === 'n' || x.big || x.lat == null ? encodeURIComponent(String(x.label || '').replace(' (centro)', '') + ', Sevilla') : `${x.lat},${x.lon}`;
// Botón de pantalla completa para cualquier mapa
function addFullscreen(L, map, el) {
  const c = L.control({ position: 'topright' });
  c.onAdd = () => { const b = L.DomUtil.create('button', 'maploc fsbtn'); b.type = 'button'; b.innerHTML = ICON.expand; b.title = 'Pantalla completa'; b.setAttribute('aria-label', b.title);
    // un contenedor atenuado (opacidad) haría el mapa transparente y lo dejaría bajo la cabecera
    const fixAnc = on => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { if (on) { if (getComputedStyle(p).opacity !== '1') { p.dataset.fsop = p.style.opacity; p.style.opacity = '1'; } } else if (p.dataset.fsop !== undefined) { p.style.opacity = p.dataset.fsop; delete p.dataset.fsop; } } };
    const set = on => { fixAnc(on); el.classList.toggle('mapfs', on); document.body.classList.toggle('noscroll', on); b.innerHTML = on ? '✕' : ICON.expand; b.title = on ? 'Salir de pantalla completa' : 'Pantalla completa'; b.setAttribute('aria-label', b.title); setTimeout(() => map.invalidateSize(), 60); setTimeout(() => map.invalidateSize(), 350); };
    b.onclick = e => { e.stopPropagation(); const on = !el.classList.contains('mapfs'); set(on); if (!on && FOLLOW?.el === el) stopFollow(); };
    const esc2 = e => { if (e.key === 'Escape' && el.classList.contains('mapfs')) set(false); }; document.addEventListener('keydown', esc2);
    window.addEventListener('hashchange', () => { if (el.classList.contains('mapfs')) set(false); });
    L.DomEvent.disableClickPropagation(b); return b; };
  c.addTo(map);
}
async function drawJourney(el, parts, rid) {
  try {
    const L = await getLeaflet(); if (rid !== renderId || !el.isConnected) return;
    const map = L.map(el, { zoomControl: false, attributionControl: true }); tiles(L, map); L.control.zoom({ position: 'topright' }).addTo(map); addFullscreen(L, map, el);
    el._lmap = map; el._L = L;
    const pts = [], later = []; const ll = i => [NET.lat[i], NET.lon[i]];
    const pathLen = a => a.reduce((s2, p, i) => i ? s2 + dist(a[i - 1][0], a[i - 1][1], p[0], p[1]) : 0, 0);
    map.attributionControl.addAttribution('Rutas: <a href="https://routing.openstreetmap.de" target="_blank" rel="noopener">OSRM / FOSSGIS</a>');
    const pin = (p, bg, txt) => { const m = L.marker(p, { icon: L.divIcon({ className: '', html: `<div class="pin big" style="background:${bg}"></div>`, iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(map); if (txt) m.bindTooltip(txt); };
    parts.forEach(({ j, A, B }, k) => {
      j.legs.forEach(l => {
        if (l.type === 'ride') {
          const rr = NET.routes[l.r], c = routeColor(rr); const line = l.stops.map(ll); pts.push(...line);
          const pl = L.polyline(line, { color: c, weight: 6, opacity: .9 }).addTo(map);
          // autobuses por la carretera, pasando por sus paradas; metro, tren y tranvía entre estaciones
          if (['bus', 'urb', 'coach'].includes(rr.m)) later.push(async () => { const g = await routed('car', line); if (g && g.m < 2.5 * pathLen(line) + 1500) pl.setLatLngs(g.line); });
          l.stops.forEach((s2, x) => { if (x === 0 || x === l.stops.length - 1) L.circleMarker(ll(s2), { radius: 7, color: '#fff', weight: 3, fillColor: c, fillOpacity: 1 }).addTo(map).bindTooltip(stopName(s2)); else L.circleMarker(ll(s2), { radius: 3, color: c, weight: 1, fillColor: '#fff', fillOpacity: 1 }).addTo(map); });
        } else if (l.type === 'walk') {
          const a = l.first ? (A.kind !== 'n' ? [A.lat, A.lon] : null) : ll(l.from), b = l.final ? (B.kind !== 'n' ? [B.lat, B.lon] : null) : ll(l.to);
          if (a && b) { const wl = L.polyline([a, b], l.bike ? { color: '#1a73e8', weight: 5, dashArray: '8 8', lineCap: 'round' } : { color: '#6b7a73', weight: 4, dashArray: '2 8', lineCap: 'round' }).addTo(map); pts.push(a, b);
            if (dist(a[0], a[1], b[0], b[1]) > 60) later.push(async () => { const g = await routed(l.bike ? 'bike' : 'foot', [a, b]); if (g) wl.setLatLngs(g.line); }); }
        }
      });
      if (k === 0 && A.kind !== 'n' && A.lat != null) pin([A.lat, A.lon], '#14201b', A.label);
      if (B.kind !== 'n' && B.lat != null) pin([B.lat, B.lon], k === parts.length - 1 ? '#0b7a55' : '#f5a300', B.label);
    });
    if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24] });
    // primero se ve el mapa con líneas rectas; luego se cambian por el camino real, de uno en uno
    for (const f of later) { if (!el.isConnected) break; await f(); }
  } catch (e) { el.innerHTML = `<div class="note">No se pudo cargar el mapa (${esc(e.message)}).</div>`; }
}
