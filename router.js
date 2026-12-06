/* Planificador de rutas multimodal (algoritmo RAPTOR) sobre los datos de data/.
 * Expone self.Router = { prepareNetwork, prepareDay, plan, accessFromPoint }.
 */
(function (root) {
  'use strict';
  const INF = 1e9;
  const WALK_M_PER_MIN = 75;      // ~4,5 km/h
  const DETOUR = 1.3;             // las calles no son rectas
  const TRANSFER_BUF = 2;         // minutos para cambiar de vehículo en la misma parada

  function dist(a, b, c, d) { const R = 6371e3, r = Math.PI / 180; const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
  const walkMin = m => Math.max(1, Math.round(m * DETOUR / WALK_M_PER_MIN));

  function prepareNetwork(net) {
    const n = net.stops.length;
    const lat = new Float64Array(n), lon = new Float64Array(n);
    net.stops.forEach((s, i) => { lat[i] = s[2] / 1e5; lon[i] = s[3] / 1e5; });
    const byKey = new Map(net.stops.map((s, i) => [s[0], i]));
    return { ...net, n, lat, lon, byKey };
  }

  function prepareDay(tt, N) {
    const pats = tt.map(p => {
      const len = p.s.length, T = p.t.length / 2;
      const times = new Int32Array(T * len);
      for (let k = 0; k < T; k++) {
        const prof = p.p[p.t[2 * k + 1]]; let t = p.t[2 * k];
        times[k * len] = t;
        for (let i = 1; i < len; i++) { t += prof[i - 1]; times[k * len + i] = t; }
      }
      return { r: p.r, h: p.h, s: p.s, len, T, times };
    });
    const at = Array.from({ length: N.n }, () => []);
    pats.forEach((p, pi) => p.s.forEach((s, pos) => at[s].push(pi, pos)));
    return { pats, at };
  }

  // Paradas a las que se puede llegar andando desde un punto
  // mpm = metros por minuto (75 andando, ~230 en bici); detour = rodeo de las calles
  function accessFromPoint(N, la, lo, maxM = 1000, mpm = WALK_M_PER_MIN, detour = DETOUR) {
    const out = new Map();
    const dLa = maxM / 111000 + 0.001, dLo = maxM / (111000 * Math.cos(la * Math.PI / 180)) + 0.001;
    for (let i = 0; i < N.n; i++) {
      if (Math.abs(N.lat[i] - la) > dLa || Math.abs(N.lon[i] - lo) > dLo) continue;
      const d = dist(la, lo, N.lat[i], N.lon[i]);
      if (d <= maxM) out.set(i, { w: Math.max(1, Math.round(d * detour / mpm)), m: Math.round(d) });
    }
    return out;
  }

  function earliestTrip(P, pos, need) {
    let lo = 0, hi = P.T - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (P.times[mid * P.len + pos] >= need) { ans = mid; hi = mid - 1; } else lo = mid + 1; }
    return ans;
  }

  function raptor(N, D, sources, targets, dep, maxRounds) {
    const n = N.n;
    const arr = [new Int32Array(n).fill(INF)], par = [new Map()];
    const best = new Int32Array(n).fill(INF);
    let marked = [];
    for (const [s, a] of sources) { const t = dep + a.w; if (t < arr[0][s]) { arr[0][s] = t; best[s] = t; par[0].set(s, { origin: true, w: a.w, m: a.m }); marked.push(s); } }
    let bestTarget = INF;
    const checkTargets = k => { let imp = null; for (const [s, a] of targets) { const t = arr[k][s] + a.w; if (arr[k][s] < INF && t < bestTarget) { bestTarget = t; imp = s; } } return imp; };
    const found = [];
    const t0 = checkTargets(0); if (t0 != null) found.push({ k: 0, s: t0, arr: bestTarget });
    for (let k = 1; k <= maxRounds; k++) {
      const A = Int32Array.from(arr[k - 1]), Pk = new Map(), prevA = arr[k - 1], prevP = par[k - 1];
      arr.push(A); par.push(Pk);
      const Q = new Map();
      for (const s of marked) { const at = D.at[s]; for (let j = 0; j < at.length; j += 2) { const pi = at[j], pos = at[j + 1]; const q = Q.get(pi); if (q === undefined || pos < q) Q.set(pi, pos); } }
      const newly = new Set();
      for (const [pi, pos0] of Q) {
        const P = D.pats[pi]; let trip = -1, board = -1;
        for (let i = pos0; i < P.len; i++) {
          const s = P.s[i];
          if (trip >= 0) {
            const t = P.times[trip * P.len + i];
            if (t < best[s] && t < bestTarget) { A[s] = t; best[s] = t; Pk.set(s, { pi, trip, from: board, to: i }); newly.add(s); }
          }
          const pv = prevA[s];
          if (pv < INF) {
            const lab = prevP.get(s);
            const buf = !lab || lab.origin ? 0 : lab.pi !== undefined ? TRANSFER_BUF : 1;
            const need = pv + buf;
            if (trip < 0 || need <= P.times[trip * P.len + i]) {
              const nt = earliestTrip(P, i, need);
              if (nt >= 0 && (trip < 0 || nt < trip)) { trip = nt; board = i; }
            }
          }
        }
      }
      // Transbordos andando (sólo desde paradas a las que se llegó en vehículo)
      for (const s of [...newly]) {
        const f = N.fp[s]; const base = A[s];
        for (let j = 0; j < f.length; j += 2) { const to = f[j], w = f[j + 1], t = base + w; if (t < best[to] && t < bestTarget) { A[to] = t; best[to] = t; Pk.set(to, { walkFrom: s, w }); newly.add(to); } }
      }
      const imp = checkTargets(k); if (imp != null) found.push({ k, s: imp, arr: bestTarget });
      marked = [...newly];
      if (!marked.length) break;
    }
    return found.map(f => reconstruct(N, D, arr, par, f, targets.get(f.s)));
  }

  function reconstruct(N, D, arr, par, f, egress) {
    const legs = []; let k = f.k, s = f.s, guard = 0;
    legs.push({ type: 'walk', final: true, from: s, w: egress.w, m: egress.m });
    while (k >= 0 && guard++ < 50) {
      const e = par[k].get(s);
      if (!e) { k--; continue; }
      if (e.origin) { legs.unshift({ type: 'walk', first: true, to: s, w: e.w, m: e.m }); break; }
      if (e.walkFrom !== undefined) { legs.unshift({ type: 'walk', from: e.walkFrom, to: s, w: e.w, m: Math.round(dist(N.lat[e.walkFrom], N.lon[e.walkFrom], N.lat[s], N.lon[s])) }); s = e.walkFrom; continue; }
      const P = D.pats[e.pi];
      const stops = P.s.slice(e.from, e.to + 1), times = Array.from(P.times.subarray(e.trip * P.len + e.from, e.trip * P.len + e.to + 1));
      legs.unshift({ type: 'ride', pi: e.pi, trip: e.trip, r: P.r, h: P.h, stops, times, dep: times[0], arr: times[times.length - 1] });
      s = stops[0]; k--;
    }
    const rides = legs.filter(l => l.type === 'ride');
    const clean = [];
    for (const l of legs.filter(x => x.type === 'ride' || x.w > 0 || x.first || x.final)) {
      const p = clean[clean.length - 1];
      if (p && p.type === 'walk' && l.type === 'walk' && !(p.first && l.final)) { p.w += l.w; p.m = (p.m || 0) + (l.m || 0); if (l.final) { p.final = true; delete p.to; } else p.to = l.to; continue; }
      clean.push({ ...l });
    }
    if (!rides.length) return null;
    const first = rides[0], last = rides[rides.length - 1];
    const accessW = clean[0].type === 'walk' ? clean[0].w : 0;
    const egressW = clean[clean.length - 1].type === 'walk' ? clean[clean.length - 1].w : 0;
    const walkTotal = clean.filter(l => l.type === 'walk').reduce((a, l) => a + l.w, 0);
    return { legs: clean, dep: first.dep - accessW, arr: last.arr + egressW, rides: rides.length, walk: walkTotal, sig: rides.map(r => r.r + '@' + r.dep).join('|') };
  }

  // Varias alternativas: repetir saliendo un poco más tarde y quedarse con las no dominadas
  function prune(list) {
    // quitar dominadas: otra sale igual o más tarde, llega igual o antes y no tiene más transbordos
    list = list.filter(a => !list.some(b => b !== a && b.dep >= a.dep && b.arr <= a.arr && b.rides <= a.rides && (b.dep > a.dep || b.arr < a.arr || b.rides < a.rides)));
    // Un transbordo de más tiene que compensar: ~6 min por vehículo extra
    list = list.filter(a => !list.some(b => b !== a && b.rides < a.rides && b.arr <= a.arr + 6 * (a.rides - b.rides) && b.dep >= a.dep - 5));
    // Trayectos ridículos (un vehículo para 1-2 paradas y menos de 4 min) cuando hay alternativa
    const silly = j => j.legs.some(l => l.type === 'ride' && l.stops.length <= 3 && l.arr - l.dep <= 3) && j.rides > 1;
    list = list.filter(a => !silly(a) || !list.some(b => b !== a && !silly(b) && Math.abs(b.dep - a.dep) <= 10 && b.arr <= a.arr + 5));
    return list;
  }

  // Varias alternativas: repetir saliendo más tarde hasta reunir suficientes opciones útiles
  function plan(N, D, sources, targets, dep, { maxRounds = 4, options = 5, horizon = 300 } = {}) {
    const all = new Map(); let t = dep, lastArr = -1, list = [];
    for (let run = 0; run < 60 && t < dep + horizon; run++) {
      const js = raptor(N, D, sources, targets, t, maxRounds).filter(Boolean);
      if (!js.length) break;
      js.forEach(j => { if (!all.has(j.sig)) all.set(j.sig, j); });
      const fastest = js[js.length - 1];
      const firstRide = fastest.legs.find(l => l.type === 'ride');
      t = Math.max(t + 1, firstRide.dep - (fastest.legs[0].type === 'walk' ? fastest.legs[0].w : 0) + 1);
      if (fastest.arr === lastArr) t += 3; // misma llegada: saltar más rápido
      lastArr = fastest.arr;
      if (run % 4 === 3) { list = prune([...all.values()]); if (list.length >= options) break; }
    }
    list = prune([...all.values()]);
    list.sort((a, b) => a.dep - b.dep || a.arr - b.arr);
    return list.slice(0, options);
  }

  root.Router = { prepareNetwork, prepareDay, plan, accessFromPoint, walkMin, dist };
})(typeof self !== 'undefined' ? self : this);
