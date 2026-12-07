/* Núcleo del procesado de datos GTFS → ficheros compactos para la app.
 * Sin dependencias: se usa desde Node (tools/build-data.mjs) y puede probarse en un navegador.
 * Entrada: read(feed, fichero) → texto del .txt del GTFS (o '' si no existe).
 */
(function (root) {
  'use strict';

  const FEEDS = {
    ctas:   { prefix: 'c', label: 'Consorcio', route: r => r.agency_id === 'CTMAS', mode: () => 'bus' },
    tussam: { prefix: 't', label: 'TUSSAM', route: () => true, mode: r => (r.route_type === '0' ? 'tram' : 'urb') },
    metro:  { prefix: 'm', label: 'Metro', route: () => true, mode: () => 'metro' },
    renfe:  { prefix: 'r', label: 'Cercanías', route: r => /^30T/.test(r.route_id), mode: () => 'rail', groupByShortName: true },
    // Conexiones de Sevilla con el resto de Andalucía (sólo los viajes que pasan por el área de Sevilla)
    renfeld: { prefix: 'l', label: 'Renfe AVE/LD/MD', route: () => true, mode: () => 'train', region: true },
    alsa:   { prefix: 'a', label: 'ALSA', route: () => true, mode: () => 'coach', region: true }
  };
  const MODE_BIT = { bus: 1, urb: 2, tram: 4, metro: 8, rail: 16, train: 32, coach: 64 };
  const inSevilla = (la, lo) => la > 37.12 && la < 37.68 && lo > -6.5 && lo < -5.5;
  const inAndalucia = (la, lo) => la > 35.9 && la < 38.8 && lo > -7.6 && lo < -1.6;

  // ---------- CSV ----------
  function splitLine(line) {
    if (line.indexOf('"') < 0) return line.split(',');
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); return out;
  }
  function csv(text, onRow) {
    if (!text) return [];
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const lines = text.split(/\r?\n/);
    const head = splitLine(lines[0]).map(h => h.trim());
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i]; if (!l || !l.trim()) continue;
      const v = splitLine(l); const o = {};
      for (let j = 0; j < head.length; j++) o[head[j]] = (v[j] || '').trim();
      if (onRow) onRow(o); else rows.push(o);
    }
    return rows;
  }
  const toMin = t => { if (!t) return null; const p = t.split(':'); return +p[0] * 60 + +p[1] + Math.round((+p[2] || 0) / 60); };
  const ymd = d => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  const iso = d => d.toISOString().slice(0, 10);
  const WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function dist(a, b, c, d) { const R = 6371e3, r = Math.PI / 180; const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
  function niceName(s) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    if (s && s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s(\-\/.,])(\p{L})/gu, (m, p, c) => p + c.toUpperCase());
    else s = s.replace(/(^|[\s(\-\/,])(\p{Lu})(\p{Lu}[\p{Lu}.]*)(?=$|[\s)\-\/,])/gu, (m, p, a, b) => p + a + b.toLowerCase());
    return s.replace(/(\s)(De|Del|La|Las|Los|El|Y|En|A)(?=\s)/g, (m, sp, w) => sp + w.toLowerCase());
  }

  // ---------- Carga de un feed ----------
  function loadFeed(name, read, log) {
    const cfg = FEEDS[name];
    const routes = new Map();
    csv(read(name, 'routes.txt')).forEach(r => { if (cfg.route(r)) routes.set(r.route_id, r); });
    const trips = new Map();
    csv(read(name, 'trips.txt')).forEach(t => { if (routes.has(t.route_id)) trips.set(t.trip_id, t); });
    const st = new Map(); // trip_id → [[seq, stop, min]]
    csv(read(name, 'stop_times.txt'), r => {
      if (!trips.has(r.trip_id)) return;
      const m = toMin(r.departure_time || r.arrival_time); const a = toMin(r.arrival_time || r.departure_time);
      let a2 = st.get(r.trip_id); if (!a2) st.set(r.trip_id, a2 = []);
      a2.push([+r.stop_sequence, r.stop_id, m, a, r.shape_dist_traveled === '' || r.shape_dist_traveled == null ? null : +r.shape_dist_traveled]);
    });
    const allStops = cfg.region ? new Map(csv(read(name, 'stops.txt')).map(x => [x.stop_id, x])) : null;
    const usedStops = new Set(), ends = new Map();
    for (const [tid, a] of st) {
      a.sort((x, y) => x[0] - y[0]);
      // Paradas sin hora (solo hay horas en puntos de control): interpolar por distancia o por posición
      if (a.some(x => x[2] == null)) {
        const pos = a.map((x, i) => x[4] != null ? x[4] : x[0]);
        const monotonic = pos.every((v, i) => i === 0 || v >= pos[i - 1]);
        const P = monotonic ? pos : a.map((x, i) => i);
        let prev = -1;
        for (let i = 0; i < a.length; i++) {
          if (a[i][2] == null) continue;
          if (prev >= 0 && i - prev > 1) for (let j = prev + 1; j < i; j++) {
            const span = P[i] - P[prev] || (i - prev), f = ((P[j] - P[prev]) || (j - prev)) / span;
            a[j][2] = a[j][3] = Math.round(a[prev][2] + (a[i][3] - a[prev][2]) * f);
          }
          prev = i;
        }
        const ok = a.filter(x => x[2] != null); a.length = 0; a.push(...ok);
        if (a.length < 2) { st.delete(tid); continue; }
      }
      if (cfg.region) {
        // origen y destino reales del recorrido completo (para nombrar las rutas que no traen nombre)
        const rid0 = trips.get(tid)?.route_id;
        if (rid0 && !ends.has(rid0)) { const f0 = allStops.get(a[0][1]), l0 = allStops.get(a[a.length - 1][1]); if (f0 && l0) ends.set(rid0, [f0.stop_name, l0.stop_name]); }
        // tramo andaluz continuo que incluye alguna parada del área de Sevilla y alguna fuera de ella
        const pos = a.map(x => { const z = allStops.get(x[1]); return z ? [+z.stop_lat, +z.stop_lon] : [0, 0]; });
        const sev = pos.map(p => inSevilla(p[0], p[1])), and = pos.map(p => inAndalucia(p[0], p[1]));
        const k = sev.indexOf(true);
        if (k < 0) { st.delete(tid); continue; }
        let i0 = k, i1 = k; while (i0 > 0 && and[i0 - 1]) i0--; while (i1 < a.length - 1 && and[i1 + 1]) i1++;
        const seg = a.slice(i0, i1 + 1);
        if (seg.length < 2 || !seg.some((x, j) => !sev[i0 + j])) { st.delete(tid); continue; }
        a.length = 0; a.push(...seg);
      }
      a.forEach(x => usedStops.add(x[1]));
    }
    if (cfg.region) { const keep = new Set(); for (const tid of st.keys()) keep.add(trips.get(tid).route_id); for (const id of [...routes.keys()]) if (!keep.has(id)) routes.delete(id); for (const [tid, t] of [...trips]) if (!st.has(tid)) trips.delete(tid); }
    const stops = new Map();
    (allStops ? [...allStops.values()] : csv(read(name, 'stops.txt'))).forEach(s => { if (usedStops.has(s.stop_id)) stops.set(s.stop_id, s); });
    const freqs = new Map();
    csv(read(name, 'frequencies.txt')).forEach(f => { if (!trips.has(f.trip_id)) return; (freqs.get(f.trip_id) || freqs.set(f.trip_id, []).get(f.trip_id)).push(f); });
    const cal = new Map(); csv(read(name, 'calendar.txt')).forEach(c => cal.set(c.service_id, c));
    const cd = new Map(); csv(read(name, 'calendar_dates.txt')).forEach(c => { (cd.get(c.date) || cd.set(c.date, []).get(c.date)).push(c); });
    let fi = csv(read(name, 'feed_info.txt'))[0] || {};
    let minD = 99999999, maxD = 0;
    cal.forEach(c => { minD = Math.min(minD, +c.start_date); maxD = Math.max(maxD, +c.end_date); });
    cd.forEach((v, k) => { if (v.some(x => x.exception_type === '1')) { minD = Math.min(minD, +k); maxD = Math.max(maxD, +k); } });
    log && log(`${name}: ${routes.size} rutas, ${trips.size} viajes, ${stops.size} paradas, servicio ${minD}–${maxD}`);
    return { name, cfg, routes, trips, st, stops, freqs, cal, cd, ends, info: { version: fi.feed_version || '', start: minD, end: maxD } };
  }
  function activeServices(F, date) {
    const n = ymd(date), wd = WD[date.getUTCDay()], set = new Set();
    F.cal.forEach((c, id) => { if (c[wd] === '1' && +c.start_date <= n && +c.end_date >= n) set.add(id); });
    (F.cd.get(String(n)) || []).forEach(x => { if (x.exception_type === '1') set.add(x.service_id); else set.delete(x.service_id); });
    return set;
  }
  function tripsOn(F, services) { let k = 0; F.trips.forEach(t => { if (services.has(t.service_id)) k++; }); return k; }

  // ---------- Construcción ----------
  function build({ read, feeds = Object.keys(FEEDS), apiParadas = [], apiNucleos = [], start = new Date(), days = 14, log = () => {} }) {
    const F = feeds.map(n => loadFeed(n, read, log));
    // Paradas
    const stops = [], stopIdx = new Map();
    const nucOfCtas = new Map(apiParadas.map(p => [String(p.idParada), +p.idNucleo]));
    for (const f of F) {
      f.stops.forEach((s, id) => {
        const key = f.cfg.prefix + (f.name === 'ctas' ? id.replace(/^\d+_/, '') : id);
        stopIdx.set(f.name + '|' + id, stops.length);
        stops.push({ k: key, n: niceName(s.stop_name), la: +s.stop_lat, lo: +s.stop_lon, m: 0, nu: f.name === 'ctas' ? (nucOfCtas.get(id.replace(/^\d+_/, '')) || 0) : 0, d: f.name === 'metro' ? (s.stop_desc || '') : '' });
      });
    }
    // Rejilla espacial
    const cell = (la, lo) => Math.floor(la / 0.005) + ':' + Math.floor(lo / 0.006);
    const grid = new Map(); stops.forEach((s, i) => { const c = cell(s.la, s.lo); (grid.get(c) || grid.set(c, []).get(c)).push(i); });
    const near = (la, lo, maxM) => { const out = []; const a = Math.floor(la / 0.005), b = Math.floor(lo / 0.006); const r = Math.ceil(maxM / 450);
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const k of grid.get((a + i) + ':' + (b + j)) || []) { const d = dist(la, lo, stops[k].la, stops[k].lo); if (d <= maxM) out.push([k, d]); } return out; };
    // Núcleo para paradas que no son del Consorcio (por cercanía)
    stops.forEach(s => { if (s.nu) return; let best = null; for (const [k, d] of near(s.la, s.lo, 900)) if (stops[k].nu && (!best || d < best[1])) best = [k, d]; if (best) s.nu = stops[best[0]].nu; });
    // Transbordos a pie (≤ 450 m)
    const fp = stops.map(() => []);
    stops.forEach((s, i) => { for (const [k, d] of near(s.la, s.lo, 450)) if (k !== i) fp[i].push(k, Math.max(1, Math.round(d * 1.3 / 75))); });
    // Rutas
    const routes = [], routeIdx = new Map();
    for (const f of F) {
      f.routes.forEach((r, id) => {
        const short = (r.route_short_name || '').trim(), long = (r.route_long_name || '').trim();
        const key = f.cfg.groupByShortName ? f.name + ':' + short : f.name + ':' + id;
        if (!routeIdx.has(key)) {
          let name = short, title = long;
          if (f.name === 'ctas') { const m = /^\s*([A-Z]{1,3}-?\d{1,4}[A-Z]?)\b\s*(.*)$/.exec(long); if (m) { name = m[1]; title = m[2]; } }
          if (f.name === 'renfe') title = long.replace(/\s+-/g, ' – ').replace(/\s+/g, ' ');
          if (f.name === 'metro') title = 'Ciudad Expo – Olivar de Quintos';
          if (f.name === 'renfeld') { name = short || 'Tren'; const e = f.ends && f.ends.get(id), city = x => x.split(/\s*[-\/]\s*/)[0].trim(); title = long ? long.replace(/\s*-\s*/g, ' – ') : e ? city(e[0]) + ' → ' + city(e[1]) : ''; }
          if (f.name === 'alsa') { name = 'ALSA'; title = (long || short).replace(/\s*-\s*/g, ' – '); }
          routeIdx.set(key, routes.length);
          routes.push({ k: key, f: f.name, n: name, t: niceName(title), c: (r.route_color || '').trim() || null, tc: (r.route_text_color || '').trim() || null, m: f.cfg.mode(r), id: f.name === 'ctas' ? id.replace(/^\d+_/, '') : id });
        }
        f.routes.get(id)._ri = routeIdx.get(key);
      });
    }
    // Días
    const out = { days: {}, tt: {}, estimated: {} };
    for (let d = 0; d < days; d++) {
      const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + d));
      const pats = new Map(); const est = [];
      for (const f of F) {
        let svc = activeServices(f, date);
        if (!tripsOn(f, svc)) {
          // Datos caducados o hueco: usamos el mismo día de la semana más reciente con servicio
          for (let back = 7; back <= 7 * 26; back += 7) {
            const alt = new Date(date.getTime() - back * 864e5); const s2 = activeServices(f, alt);
            if (tripsOn(f, s2)) { svc = s2; est.push(f.name); break; }
          }
          if (!tripsOn(f, svc)) for (let fw = 7; fw <= 7 * 8; fw += 7) {
            const alt = new Date(date.getTime() + fw * 864e5); const s2 = activeServices(f, alt);
            if (tripsOn(f, s2)) { svc = s2; est.push(f.name); break; }
          }
        }
        f.trips.forEach((t, tid) => {
          if (!svc.has(t.service_id)) return;
          const seq = f.st.get(tid); if (!seq || seq.length < 2) return;
          const ri = f.routes.get(t.route_id)._ri;
          const sIdx = seq.map(x => stopIdx.get(f.name + '|' + x[1]));
          if (sIdx.some(x => x == null)) return;
          const times = seq.map((x, i) => i === seq.length - 1 ? x[3] : x[2]);
          for (let i = 1; i < times.length; i++) if (times[i] < times[i - 1]) times[i] = times[i - 1];
          const head = niceName(t.trip_headsign || '') || stops[sIdx[sIdx.length - 1]].n;
          const key = ri + '|' + head + '|' + sIdx.join(',');
          let p = pats.get(key); if (!p) pats.set(key, p = { r: ri, h: head, s: sIdx, trips: [] });
          const fr = f.freqs.get(tid);
          if (fr) {
            const off = times.map(x => x - times[0]);
            for (const q of fr) { const a = toMin(q.start_time), b = toMin(q.end_time), hw = Math.max(1, Math.round(+q.headway_secs / 60)); for (let x = a; x < b; x += hw) p.trips.push(off.map(o => x + o)); }
          } else p.trips.push(times);
        });
      }
      // Compactar: separar patrones si un viaje adelanta a otro; perfiles de tiempos compartidos
      const list = [];
      for (const p of pats.values()) {
        p.trips.sort((a, b) => a[0] - b[0]);
        const subs = [];
        for (const tr of p.trips) {
          let placed = false;
          for (const sb of subs) { const last = sb[sb.length - 1]; if (tr.every((x, i) => x >= last[i])) { if (tr[0] !== last[0] || tr.some((x, i) => x !== last[i])) sb.push(tr); placed = true; break; } }
          if (!placed) subs.push([tr]);
        }
        for (const sb of subs) {
          const prof = [], pk = new Map(), t = [];
          for (const tr of sb) { const d = tr.slice(1).map((x, i) => x - tr[i]); const k = d.join(','); if (!pk.has(k)) { pk.set(k, prof.length); prof.push(d); } t.push(tr[0], pk.get(k)); }
          list.push({ r: p.r, h: p.h, s: p.s, p: prof, t });
        }
      }
      list.sort((a, b) => a.r - b.r || a.t[0] - b.t[0]);
      const body = JSON.stringify(list);
      const h = 'tt-' + hash(body);
      out.tt[h] = body;
      out.days[iso(date)] = h;
      if (est.length) out.estimated[iso(date)] = est;
    }
    const nucleos = {}; apiNucleos.forEach(n => { nucleos[n.idNucleo] = [niceName(n.nombre), n.idZona]; });
    const network = {
      stops: stops.map(s => [s.k, s.n, Math.round(s.la * 1e5), Math.round(s.lo * 1e5), s.nu]),
      fp, routes, nucleos
    };
    // modos por parada (a partir de los patrones del primer día)
    const modes = new Uint8Array(stops.length);
    for (const body of Object.values(out.tt)) for (const p of JSON.parse(body)) for (const s of p.s) modes[s] |= MODE_BIT[routes[p.r].m];
    network.stops.forEach((s, i) => s.push(modes[i]));
    const feedsInfo = {}; F.forEach(f => feedsInfo[f.name] = f.info);
    return { network, days: out.days, tt: out.tt, estimated: out.estimated, feeds: feedsInfo };
  }

  const api = { build, csv, FEEDS, MODE_BIT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GTFSCore = api;
})(typeof self !== 'undefined' ? self : this);
