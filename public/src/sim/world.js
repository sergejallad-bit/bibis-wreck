// The static world: a signed distance field over the real street plan, used for collisions,
// path finding, prop placement, the minimap and the ground shader.
import { CITY } from '../data/city.js';
import { clamp, hyp, rng } from './util.js';
import { makeGround, makeDecks, DECK } from './ground.js';
export { DECK };

export const CELL = 0.5, NAV = 3;
export const POTHOLE = { x: -168, z: 163.6, r: 1.7 };
export const SHOPS = CITY.shops.map(([x, z, h, y]) => ({ x, z, h, y, r: 5.5 })); // drive-in repair shops
function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1e-9;
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l, 0, 1);
  return hyp(x - a[0] - dx * t, z - a[1] - dz * t);
}

/** Distance to the nearest polygon edge on a grid, negative inside a polygon, limited to +-max. Stored in millimetres / FX. */
export const FX = 3600;
export function field(polys, x0, z0, w, h, cell, max) {
  const d = new Int16Array(w * h).fill(Math.round(max * FX)), xs = [];
  for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[j], b = p[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-9, l = Math.sqrt(l2);
    const iz0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - max - z0) / cell)), iz1 = Math.min(h - 1, Math.ceil((Math.max(a[1], b[1]) + max - z0) / cell));
    for (let iz = iz0; iz <= iz1; iz++) { const z = z0 + iz * cell; let lo = Math.min(a[0], b[0]) - max, hi = Math.max(a[0], b[0]) + max; if (Math.abs(dz) > .001) { /* only the strip around a slanted edge */ const c = a[0] + (z - a[1]) * dx / dz, e = max * l / Math.abs(dz) + .01; lo = Math.max(lo, c - e); hi = Math.min(hi, c + e); }
      const i1 = Math.min(w - 1, Math.ceil((hi - x0) / cell)); for (let ix = Math.max(0, Math.floor((lo - x0) / cell)), k = iz * w + ix; ix <= i1; ix++, k++) { const px = x0 + ix * cell - a[0], pz = z - a[1]; let t = (px * dx + pz * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = px - dx * t, ez = pz - dz * t, v = Math.sqrt(ex * ex + ez * ez) * FX; if (v < d[k]) d[k] = v; } } }
  // inside: cut every row of the grid with the outline
  for (const p of polys) { let az = 1e9, bz = -1e9; for (const q of p) { az = Math.min(az, q[1]); bz = Math.max(bz, q[1]); }
    for (let iz = Math.max(0, Math.ceil((az - z0) / cell)); iz <= Math.min(h - 1, (bz - z0) / cell); iz++) { const z = z0 + iz * cell; xs.length = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z)) xs.push((b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]); } xs.sort((a, b) => a - b); for (let q = 0; q + 1 < xs.length; q += 2) for (let ix = Math.max(0, Math.ceil((xs[q] - x0) / cell)), e = Math.min(w - 1, Math.floor((xs[q + 1] - x0) / cell)); ix <= e; ix++) { const k = iz * w + ix; if (d[k] > 0) d[k] = -d[k]; } } }
  return d;
}

export function shopPosts() {
  return SHOPS.flatMap(q => { const c = Math.cos(q.h), s = Math.sin(q.h); return [[-4.6, -4.2], [4.6, -4.2], [-4.6, 4.2], [4.6, 4.2]].map(([a, b]) => [q.x + a * c - b * s, q.z + a * s + b * c]); });
}

function build() {
  const P = CITY.arenas.flat(), xs = P.map(p => p[0]), zs = P.map(p => p[1]);
  const x0 = Math.min(...xs) - 6, z0 = Math.min(...zs) - 6;
  const w = Math.ceil((Math.max(...xs) + 6 - x0) / CELL) + 1, h = Math.ceil((Math.max(...zs) + 6 - z0) / CELL) + 1, K = 1 / FX;
  // house: distance to the house fronts and garden walls (outer edge and blocks); solid also knows what carries the bridges, sdf also the medians and posts
  const G = makeGround(x0, z0, (w - 1) * CELL, (h - 1) * CELL, SHOPS), T = G.T;
  const house = field(CITY.blocks, x0, z0, w, h, CELL, 9), edge = field(CITY.arenas, x0, z0, w, h, CELL, 9), med = field(CITY.median, x0, z0, w, h, CELL, 9);
  for (let k = 0; k < house.length; k++) house[k] = Math.min(house[k], -edge[k]);
  const nearest = (A, x, z) => A[clamp(Math.round((z - z0) / CELL), 0, h - 1) * w + clamp(Math.round((x - x0) / CELL), 0, w - 1)] * K, decks = makeDecks(T, (x, z) => nearest(house, x, z));
  const solid = field(decks.flatMap(d => d.solid), x0, z0, w, h, CELL, 9), sdf = med; for (let k = 0; k < sdf.length; k++) { solid[k] = Math.min(solid[k], house[k]); sdf[k] = Math.min(solid[k], sdf[k]); }
  for (const [px, pz] of shopPosts()) for (let iz = Math.floor((pz - 6 - z0) / CELL); iz < (pz + 6 - z0) / CELL; iz++) for (let ix = Math.floor((px - 6 - x0) / CELL); ix < (px + 6 - x0) / CELL; ix++) { const k = iz * w + ix; sdf[k] = Math.min(sdf[k], (hyp(x0 + ix * CELL - px, z0 + iz * CELL - pz) - .3) * FX); }
  const W = { x0, z0, w, h, sdf, solid, house, ground: G, decks };
  // --- levels. Every question about a place takes the height you ask from, because several roads can share it. ---
  const BK = 6, bw = Math.ceil(w * CELL / BK) + 1, bucket = new Map(); // which bridges pass near a 6 m square, and which part of them
  for (const d of decks) for (let i = 0; i < d.count; i++) { const r = d.w + 2; for (let bz = Math.floor((d.Z[i] - r - z0) / BK); bz <= (d.Z[i] + r - z0) / BK; bz++) for (let bx = Math.floor((d.X[i] - r - x0) / BK); bx <= (d.X[i] + r - x0) / BK; bx++) { const k = bz * bw + bx, L = bucket.get(k) || bucket.set(k, []).get(k), q = L.find(e => e.d === d && i - e.b < 12); if (q) q.b = i; else L.push({ d, a: i, b: i }); } }
  const HIT = Array.from({ length: 10 }, () => ({ d: null, s: 0, lat: 0, y: 0, c: 0, end: 9, hole: false, lid: false })), NONE = []; let hits = 0;
  /** Fills HIT with every bridge at a place; returns how many. */
  const look = (x, z, over) => {
    hits = 0; const L = bucket.get(Math.floor((z - z0) / BK) * bw + Math.floor((x - x0) / BK)) || NONE;
    for (const e of L) { const d = e.d; let i = e.a, bd = 1e9; for (let k = e.a; k <= e.b; k += 2) { const q = (d.X[k] - x) ** 2 + (d.Z[k] - z) ** 2; if (q < bd) { bd = q; i = k; } } for (const k of [i - 1, i + 1]) if (k >= 0 && k < d.count) { const q = (d.X[k] - x) ** 2 + (d.Z[k] - z) ** 2; if (q < bd) { bd = q; i = k; } }
      if (bd > (d.w + over + 1) ** 2) continue; const [ux, uz] = d.U[i], dx = x - d.X[i], dz = z - d.Z[i], t = dx * ux + dz * uz, lat = -dx * uz + dz * ux, n = d.count - 1; if (Math.abs(lat) > d.w + over) continue; const capA = d.a === 'c' || d.a === 'p', capB = d.b === 'c' || d.b === 'p'; if ((!i && t < (capA ? -over : -.5)) || (i === n && t > (capB ? over : .5)) || hits > 9) continue;
      const j = clamp(t < 0 ? i - 1 : i + 1, 0, n), u = Math.min(1, Math.abs(t)), h = HIT[hits++]; h.d = d; h.s = i + t; h.lat = lat; h.y = d.Y[i] + (d.Y[j] - d.Y[i]) * u; h.c = d.C[i] + (d.C[j] - d.C[i]) * u; h.end = Math.min(capA ? i + t : 9, capB ? n - i - t : 9); h.hole = d.open[i]; h.lid = d.under && i >= d.cover[0] && i <= d.cover[1]; }
    return hits;
  };
  const LOW = -1e9, STEP = 1.1;
  /** The bridge that carries somebody at height y, or null for the street. Without y: the highest one. Overwritten by the next call. */
  W.deckAt = (x, z, over = .3, y = 1e9) => { const n = look(x, z, over); let b = null, hole = false; for (let i = 0; i < n; i++) { const q = HIT[i]; if (q.hole && Math.abs(q.lat) <= q.d.w) hole = true; if (y > q.y - STEP && (!b || q.y > b.y)) b = q; } if (!b) { if (hole) for (let i = 0; i < n; i++) if (HIT[i].hole) return HIT[i]; return null; } return b.lid && b.c < -DECK.lip && y > T(x, z) - STEP && y < 1e8 ? null : b; };
  const on = (x, z, y, over) => (y === LOW ? null : W.deckAt(x, z, over, y));
  W.land = T;
  /** Every bridge deck at this place, as heights above the street: true when one of them lies between `lo` and `hi`. */
  W.deckIn = (x, z, over, lo, hi) => { const n = look(x, z, over); for (let i = 0; i < n; i++) if (HIT[i].c > lo && HIT[i].c < hi) return true; return false; };
  /** Height of the road for somebody at height y; without y, of the street itself. */
  W.at = (x, z, y = LOW) => { const q = on(x, z, y); return q ? q.y : T(x, z); };
  /** How much the road rises towards x and z. */
  W.slope = (x, z, y = LOW) => { const e = .8, a = W.at(x, z, y); return [(W.at(x + e, z, a + .5) - W.at(x - e, z, a + .5)) / (2 * e), (W.at(x, z + e, a + .5) - W.at(x, z - e, a + .5)) / (2 * e)]; };
  /** The roof over your head: the underside of a bridge or of a street, or nothing. */
  W.roof = (x, z, y) => { let r = 1e9; const n = look(x, z, .3); for (let i = 0; i < n; i++) { const q = HIT[i]; if (y < q.y - STEP) r = Math.min(r, q.y - DECK.thick); if (q.c < -DECK.low && !q.hole && y < T(x, z) - STEP) r = Math.min(r, T(x, z) - DECK.thick); } return r; };
  W.nearShop = (x, z) => Math.min(...SHOPS.map(q => hyp(x - q.x, z - q.z)));
  const grid = (A, x, z) => {
    const fx = clamp((x - x0) / CELL, 0, w - 1.001), fz = clamp((z - z0) / CELL, 0, h - 1.001);
    const ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, k = iz * w + ix;
    return ((A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + w] * (1 - u) + A[k + w + 1] * u) * v) * K;
  };
  /** Free room on one level: bridges that meet at the same height count as one surface, and so does the street where they touch it. */
  const room = (A, x, z, y, smooth) => { const g = () => (smooth ? grid(A, x, z) : nearest(A, x, z)); if (y === LOW) return g(); const q = W.deckAt(x, z, 1.3, y); if (!q) return g(); const h = q.y, n = hits; let m = -9; if (Math.abs(T(x, z) - h) < .7) m = g(); else if (y > (q.d.under ? Math.max(h, T(x, z)) : h) + DECK.wall + .2) /* jumping over the parapet */ m = nearest(house, x, z); for (let i = 0; i < n; i++) { const e = HIT[i]; if (Math.abs(e.y - h) < .7) m = Math.max(m, Math.min(e.d.w - Math.abs(e.lat), e.end)); } return m; };
  /** Room around a point: distance to the nearest wall at that level, negative inside it. */
  W.dist = (x, z, y = LOW) => room(sdf, x, z, y, true);
  /** Same, but only houses and garden walls: a flying car clears the highway median. */
  W.distSolid = (x, z, y = LOW) => room(solid, x, z, y, false);
  /** Houses and garden walls only, as if there were no bridges. */
  W.wall = (x, z) => grid(house, x, z);
  W.normal = (x, z, y = LOW) => {
    const e = 0.4; let nx = W.dist(x + e, z, y) - W.dist(x - e, z, y), nz = W.dist(x, z + e, y) - W.dist(x, z - e, y);
    const l = hyp(nx, nz) || 1; return [nx / l, nz / l];
  };
  /** True when a disc of radius r can drive in a straight line between two points, staying on its own level. */
  W.clear = (ax, az, bx, bz, r = 1.3, y = LOW, yb = null) => {
    const l = hyp(bx - ax, bz - az); let t = 0, H = y === LOW ? LOW : y + .5;
    while (t < l) { const x = ax + ((bx - ax) * t) / l, z = az + ((bz - az) * t) / l, d = W.dist(x, z, H); if (d < r) return false; if (H !== LOW) H = W.at(x, z, H) + .5; t += Math.max(0.5, H === LOW ? d - r : Math.min(3, d - r)); }
    return yb == null || H === LOW || Math.abs(W.at(bx, bz, H) - yb) < 1.5;
  };

  // --- path finding on a coarse grid ---
  const nw = Math.ceil((w * CELL) / NAV), nh = Math.ceil((h * CELL) / NAV), cost = new Float32Array(nw * nh);
  for (let iz = 0; iz < nh; iz++) for (let ix = 0; ix < nw; ix++) {
    const d = W.dist(x0 + (ix + 0.5) * NAV, z0 + (iz + 0.5) * NAV);
    cost[iz * nw + ix] = d < 1.5 ? 0 : 1 + Math.max(0, 3.6 - d) * 1.6;
  }
  // Keep only the largest connected region, so nothing is ever placed in a sealed courtyard.
  const region = new Int32Array(nw * nh); let best = 0, bestN = 0;
  for (let k = 0, id = 0; k < region.length; k++) if (cost[k] && !region[k]) {
    id++; const st = [k]; region[k] = id; let n = 0;
    while (st.length) { const c = st.pop(); n++; for (const o of [1, -1, nw, -nw]) { const q = c + o; if (q >= 0 && q < region.length && cost[q] && !region[q]) { region[q] = id; st.push(q); } } }
    if (n > bestN) { bestN = n; best = id; }
  }
  const keep = new Set([best]); for (let n = 0; n < 4; n++) for (const d of decks) { const at = i => { const r = new Set(); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = Math.floor((d.Z[i] + b * NAV - z0) / NAV) * nw + Math.floor((d.X[i] + a * NAV - x0) / NAV); if (region[k]) r.add(region[k]); } return [...r]; }, A = d.a === 'g' ? at(0) : [], Z = d.b === 'g' ? at(d.count - 1) : []; if (d.a !== 'g' || d.b !== 'g' || [...A, ...Z].some(r => keep.has(r))) for (const r of [...A, ...Z]) keep.add(r); }
  for (let k = 0; k < cost.length; k++) if (!keep.has(region[k])) cost[k] = 0;
  // Bridges are chains of extra nodes behind the grid, tied to it at both ends.
  const NG = nw * nh, bx = [], bz2 = [], by = [], links = new Map(), tie = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) (links.get(p) || links.set(p, []).get(p)).push(q); };
  for (const d of decks) { d.first = NG + bx.length; for (let i = 1; i < d.count; i += 3) { bx.push(d.X[i]); bz2.push(d.Z[i]); by.push(d.Y[i]); const k = NG + bx.length - 1; if (i > 1) tie(k - 1, k); } d.last = NG + bx.length - 1;
    for (const [e, i, kind] of [[d.first, 0, d.a], [d.last, d.count - 1, d.b]]) if (kind === 'g') for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = d.X[i] + a * NAV, z = d.Z[i] + b * NAV, k = Math.floor((z - z0) / NAV) * nw + Math.floor((x - x0) / NAV), t = (x - d.X[i]) * d.U[i][0] + (z - d.Z[i]) * d.U[i][1]; if (cost[k] && (i ? t : -t) > -.5) tie(e, k); } }
  for (const d of decks) for (const o of decks) if (o.id > d.id) for (let p = d.first; p <= d.last; p++) { let b = -1, bd = (d.w + o.w - 1.5) ** 2; for (let q = o.first; q <= o.last; q++) { const e = (bx[p - NG] - bx[q - NG]) ** 2 + (bz2[p - NG] - bz2[q - NG]) ** 2; if (e < bd && Math.abs(by[p - NG] - by[q - NG]) < .6) { bd = e; b = q; } } if (b >= 0) tie(p, b); } // ramps that join
  W.reach = d => (links.get(d.first) || []).length + (links.get(d.last) || []).length;
  const NN = NG + bx.length, PX = k => (k < NG ? x0 + ((k % nw) + 0.5) * NAV : bx[k - NG]), PZ = k => (k < NG ? z0 + (((k / nw) | 0) + 0.5) * NAV : bz2[k - NG]), nodeOf = (x, z, y) => { const q = y == null ? null : on(x, z, y); return q && Math.abs(q.c) > DECK.lip ? q.d.first + clamp(Math.round((q.s - 1) / 3), 0, q.d.last - q.d.first) : cellOf(x, z); };
  const g = new Float64Array(NN), from = new Int32Array(NN), stamp = new Int32Array(NN); let run = 0;
  const cellOf = (x, z) => {
    const cx = clamp(Math.floor((x - x0) / NAV), 1, nw - 2), cz = clamp(Math.floor((z - z0) / NAV), 1, nh - 2);
    for (let r = 0; r < 9; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      const ix = cx + a, iz = cz + b; if (ix > 0 && iz > 0 && ix < nw - 1 && iz < nh - 1 && cost[iz * nw + ix]) return iz * nw + ix;
    }
    return -1;
  };
  W.reachable = (x, z) => { const k = Math.floor((z - z0) / NAV) * nw + Math.floor((x - x0) / NAV); return cost[k] > 0; };
  /** Metres by road from the nearest of many places [x, z, height] to anywhere: a function of x, z, height. */
  W.flood = list => {
    const D = new Float32Array(NN).fill(1e9), B = [], put = (k, v) => { if (v < D[k]) { D[k] = v; (B[v | 0] ??= []).push(k); } }; for (const [x, z, y] of list) { const k = nodeOf(x, z, y + .5); if (k >= 0) put(k, 0); }
    for (let i = 0; i < B.length; i++) for (let j = 0; B[i] && j < B[i].length; j++) { const c = B[i][j], v = D[c]; if ((v | 0) !== i) continue; const L = links.get(c); if (L) for (const q of L) put(q, v + hyp(PX(q) - PX(c), PZ(q) - PZ(c))); if (c >= NG) continue;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = c + b * nw + a; if ((a || b) && cost[q] && !(a && b && (!cost[c + a] || !cost[c + b * nw]))) put(q, v + NAV * (a && b ? 1.414 : 1)); } }
    return (x, z, y) => { const k = nodeOf(x, z, y + .5); return k < 0 ? 1e9 : D[k]; };
  };
  const heapK = new Int32Array(NN * 4), heapF = new Float64Array(NN * 4);
  const extra = new Float32Array(NN);
  /** blockers: [[x, z], ...] cars standing in the way; the path avoids them when it can. */
  W.path = (ax, az, bx, bz, blockers = [], ya = null, yb = null) => {
    const mark = v => { for (const [x, z, y] of blockers) { const q = y == null ? -1 : nodeOf(x, z, y + .5); if (q >= NG) { extra[q] = v; continue; } const cx = Math.floor((x - x0) / NAV), cz = Math.floor((z - z0) / NAV); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const k = (cz + b) * nw + cx + a; if (k >= 0 && k < NG) extra[k] = v; } } };
    mark(14); const r = search(nodeOf(ax, az, ya), nodeOf(bx, bz, yb)); mark(0); return r;
  };
  /** Nearest open spot on your own level: [x, z, road height]. */
  W.openAt = (x, z, y) => { const q = on(x, z, y); if (!q || Math.abs(q.c) < DECK.lip) { const [a, b] = W.open(x, z); return [a, b, T(a, b)]; } const d = q.d, i = clamp(Math.round(q.s), 6, d.count - 7), o = clamp(q.lat, 2 - d.w, d.w - 2), [a, b] = d.side(i, o); return [a, b, d.Y[i]]; };
  /** Nearest open spot in the streets. */
  W.open = (x, z) => { const k = cellOf(x, z); return k < 0 ? [x, z] : [x0 + ((k % nw) + 0.5) * NAV, z0 + (((k / nw) | 0) + 0.5) * NAV]; };
  const search = (s, e) => {
    if (s < 0 || e < 0) return null;
    run++; let n = 0; const ex = PX(e), ez = PZ(e);
    const push = (k, f) => { let i = n++; while (i) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapF[i] = heapF[p]; heapK[i] = heapK[p]; i = p; } heapF[i] = f; heapK[i] = k; };
    const pop = () => { const r = heapK[0], f = heapF[--n], k = heapK[n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= f) break; heapF[i] = heapF[c]; heapK[i] = heapK[c]; i = c; } heapF[i] = f; heapK[i] = k; return r; };
    g[s] = 0; stamp[s] = run; from[s] = -1; push(s, 0);
    let ok = false;
    while (n) {
      const c = pop(); if (c === e) { ok = true; break; }
      const L = links.get(c); if (L) for (const q of L) { const v = g[c] + (hyp(PX(q) - PX(c), PZ(q) - PZ(c)) / NAV) * .72 + extra[q]; if (stamp[q] !== run || v < g[q]) { g[q] = v; stamp[q] = run; from[q] = c; push(q, v + hyp(PX(q) - ex, PZ(q) - ez) / NAV * .72); } }
      if (c >= NG) continue; const cx = c % nw, cz = (c / nw) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const q = c + dz * nw + dx; if (!cost[q]) continue;
        if (dx && dz && (!cost[c + dx] || !cost[c + dz * nw])) continue;
        const v = g[c] + (cost[q] + extra[q]) * (dx && dz ? 1.414 : 1);
        if (stamp[q] !== run || v < g[q]) { g[q] = v; stamp[q] = run; from[q] = c; push(q, v + hyp(PX(q) - ex, PZ(q) - ez) / NAV * .72); }
      }
    }
    if (!ok) return null;
    const out = []; for (let c = e; c >= 0; c = from[c]) out.push([PX(c), PZ(c), c < NG ? T(PX(c), PZ(c)) : by[c - NG]]);
    return out.reverse();
  };
  return W;
}
export const WORLD = build();

/** Things that stand in the street. Placement is fixed so everyone learns the map. */
export const PROP_TYPES = {
  //           radius, mass, tokens
  crate:   { r: .55, m: 14 }, melon: { r: 1.1, m: 60, tokens: 1 }, bin: { r: .45, m: 25 }, chair: { r: .4, m: 3 },
  table:   { r: .6, m: 10 }, cone: { r: .3, m: 3 }, sign: { r: .35, m: 12 }, meter: { r: .2, m: 20, tokens: 1 },
  cake:    { r: .9, m: 12, tokens: 2 }, scooter: { r: .7, m: 70 }, genset: { r: 1.0, m: 260 }, gas: { r: .4, m: 18 },
  tree: { r: .22, m: 260 }, dump: { r: .95, m: 150 }, bags: { r: .6, m: 9 }, bollard: { r: .16, m: 9 }, post: { r: .12, m: 9 }, bistro: { r: .35, m: 4 }, scooter: { r: .5, m: 45 }, sofa: { r: .95, m: 35 }, reserve: { r: .35, m: 14 }, valet: { r: .3, m: 6 }, tyre: { r: .4, m: 12 },
  lamp: { r: .25, m: 90 }, planter: { r: .6, m: 80 }, umbrella: { r: .8, m: 14 }, kaak: { r: .9, m: 50, tokens: 1 },
};
export function layout() {
  const R = rng(1943), W = WORLD, K = W.w * CELL / 690, TRY = 40000 * K, props = [], parked = [], taken = [];
  const clearOfBridges = (t, x, z) => !W.deckIn(x, z, t === 'tree' ? 2.5 : 1, -DECK.low, t === 'tree' ? 9 : t === 'lamp' ? 7.5 : 3); // where bridges cross, every one of them counts
  const free = (x, z, r) => taken.every(t => hyp(t[0] - x, t[1] - z) > r + t[2]) && W.nearShop(x, z) > 11;
  const add = (t, x, z, a = 0) => { if (!clearOfBridges(t, x, z)) return; if (!/cake|cone|chair/.test(t) && W.distSolid(x, z) > W.dist(x, z) + .7) return; /* nothing grows in the middle of the highway */ props.push({ t, x, z, a }); taken.push([x, z, PROP_TYPES[t].r]); };
  // The pothole's birthday party (the neighbours stopped waiting for a repair).
  { const { x, z } = POTHOLE; taken.push([x, z, 1.7]); add('cake', x + .2, z - 2.8); for (let i = 0; i < 6; i++) { const a = i * 1.05 + .4; add(i % 3 ? 'chair' : 'cone', x + Math.cos(a) * 3.1, z + Math.sin(a) * 3.1, a); } }
  // Ficus trees along the two long streets, on alternating sides, so that the crowns meet over the road.
  for (const r of CITY.roads) { if (!/^(Gouraud|Armenia) Street/.test(r.n)) continue; let e = 1; for (let i = 0; i + 1 < r.p.length; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], l = hyp(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l; for (let s = 4; s < l - 3; s += 7.5) { e = -e; const x0 = ax + (bx - ax) * s / l, z0 = az + (bz - az) * s / l; let t = 0; while (t < 10 && W.dist(x0 + nx * e * t, z0 + nz * e * t) > 1.25) t += .2; const x = x0 + nx * e * t, z = z0 + nz * e * t; if (t > 2 && t < 10 && R() < .8 && free(x, z, 2.5)) add('tree', x, z, R() * 6); } } }
  // Street lamps at a regular distance, both sides. They do not survive the first match.
  for (const r of CITY.roads) { const hw = r.c === 'highway'; if (hw) continue; for (let i = 0; i + 1 < r.p.length; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], l = hyp(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l; for (let s = 9; s < l - 6; s += 24) for (const e of [1, -1]) { const x0 = ax + (bx - ax) * s / l + (e > 0 ? 0 : (bx - ax) / l * 6), z0 = az + (bz - az) * s / l + (e > 0 ? 0 : (bz - az) / l * 6); let t = 0; while (t < 10 && W.dist(x0 + nx * e * t, z0 + nz * e * t) > 1.35) t += .25; const x = x0 + nx * e * t, z = z0 + nz * e * t; if (t > 2 && t < 10 && free(x, z, 1.5)) add('lamp', x, z, Math.atan2(-nz * e, -nx * e)); } } }
  // What every street here has: green containers with their overflow, yellow and black bollards, somebody's old sofa, and things that keep a parking place.
  { const side = (lo, hi, gap, max, f) => { const at = []; let g = 0; while (at.length < max * K && g++ < TRY) { const x = W.x0 + R() * W.w * CELL, z = W.z0 + R() * W.h * CELL, d = W.dist(x, z); if (d < lo || d > hi) continue; const n = W.normal(x, z); if (!W.reachable(x + n[0] * 2.5, z + n[1] * 2.5) || at.some(q => hyp(q[0] - x, q[1] - z) < gap) || !free(x, z, 1.1)) continue; at.push([x, z]); f(x, z, -n[1], n[0], Math.atan2(n[1], n[0])); } }, put = (t, x, z, a, lo = .4, hi = 9) => { const d = W.dist(x, z); if (d > lo && d < hi && taken.every(q => hyp(q[0] - x, q[1] - z) > PROP_TYPES[t].r * .8 + q[2] * .8) && W.nearShop(x, z) > 9) add(t, x, z, a); };
    side(1.12, 1.4, 15, 55, (x, z, tx, tz, a) => put('tree', x, z, R() * 6, .9)); // the ficus trees along the pavement
    side(1.0, 1.35, 42, 24, (x, z, tx, tz, a) => { const m = 1 + ((R() * 2.6) | 0); for (let i = 0; i < m; i++) put('dump', x + tx * i * 1.75, z + tz * i * 1.75, a + (R() - .5) * .3, .8); for (let i = 0; i < R() * 1.6; i++) { const o = R() < .5 ? -1.6 - R() : (m - 1) * 1.75 + 1.6 + R(); put('bags', x + tx * o - tz * R() * .3, z + tz * o + tx * R() * .3, R() * 6); } });
    side(1.4, 1.5, 24, 30, (x, z, tx, tz) => { for (let i = 0, m = 4 + R() * 5; i < m; i++) { const px = x + tx * i * 1.9, pz = z + tz * i * 1.9, d = W.dist(px, pz); if (d > 1.15 && d < 1.7) put('bollard', px, pz, 0); } });
    side(1.55, 1.62, 22, 30, (x, z, tx, tz) => { for (let i = 0, m = 4 + R() * 6; i < m; i++) { const px = x + tx * i * 2.3, pz = z + tz * i * 2.3, d = W.dist(px, pz); if (d > 1.2 && d < 1.8) put('post', px, pz, 0); } });
    side(1.9, 2.2, 30, 22, (x, z, tx, tz, a) => { for (let i = 0; i < 1 + R() * 2.5; i++) put('scooter', x + tx * i * 1.15, z + tz * i * 1.15, a + .5); });
    side(.9, 1.2, 90, 5, (x, z, tx, tz, a) => { put('sofa', x, z, a + (R() - .5) * .5, .8); });
    side(1.9, 2.3, 20, 26, (x, z, tx, tz, a) => { const t = R() < .5 ? 'reserve' : R() < .5 ? 'valet' : 'tyre'; put(t, x, z, a); if (t === 'reserve') put(R() < .5 ? 'reserve' : 'chair', x + tx * 2.4, z + tz * 2.4, a); });
    side(.7, 1.3, 40, 6, (x, z, tx, tz, a) => put('bags', x, z, a)); }
  const fixed = props.length; let guard = 0;
  while (props.length < fixed + 170 * K && guard++ < TRY * 2) {
    const x = W.x0 + R() * W.w * CELL, z = W.z0 + R() * W.h * CELL, d = W.dist(x, z);
    if (d < .7 || d > 1.5 || !W.reachable(x + W.normal(x, z)[0] * 2.5, z + W.normal(x, z)[1] * 2.5) || !free(x, z, 1.6)) continue;
    const n = W.normal(x, z), tx = -n[1], tz = n[0], a = Math.atan2(n[1], n[0]), k = R();
    const group = (t, m, gap, off = 0) => { for (let i = 0; i < m; i++) { const px = x + tx * i * gap + n[0] * off, pz = z + tz * i * gap + n[1] * off; if (W.dist(px, pz) > .45) add(t, px, pz, a + (R() - .5) * .5); } };
    if (k < .1) group('planter', 2, 1.7, .1); else if (k < .15) group('kaak', 1, 1, .3); else if (k < .3) { if (R() < .5) group('umbrella', 1, 1, .1); else group('table', 1, 1); for (const s of [-1, 1]) if (W.dist(x + tx * s, z + tz * s) > .4) add(R() < .7 ? 'bistro' : 'chair', x + tx * s, z + tz * s, a + (s > 0 ? -1.57 : 1.57)); }
    else if (k < .38) group('crate', 3, 1.05); else if (k < .46) group('melon', 1, 1, .5); else if (k < .58) group('bin', 2, 1);
    else if (k < .68) group('cone', 4, 1.6, .5); else if (k < .76) group('sign', 1, 1, .2); else if (k < .86) group('meter', 1, 1, .3);
    else if (k < .93) group('scooter', 2, 1.3, .4); else if (k < .96) group('genset', 1, 1, .5); else group('gas', 3, .8);
  }
  // Double parking, a local art form.
  guard = 0;
  while (parked.length < 18 * K && guard++ < TRY * 2) {
    const x = W.x0 + R() * W.w * CELL, z = W.z0 + R() * W.h * CELL, d = W.dist(x, z);
    if (d < 1.5 || d > 2.1) continue; const n = W.normal(x, z);
    if (W.dist(x + n[0] * 4.6, z + n[1] * 4.6) < 2.5 || !W.reachable(x + n[0] * 4, z + n[1] * 4) || parked.some(p => hyp(p.x - x, p.z - z) < 26) || W.nearShop(x, z) < 17 || hyp(x - POTHOLE.x, z - POTHOLE.z) < 9) continue;
    const h = Math.atan2(n[0], -n[1]) + (R() < .5 ? Math.PI : 0) + (R() - .5) * .16;
    if (W.dist(x + Math.cos(h) * 2.3, z + Math.sin(h) * 2.3) < 1 || W.dist(x - Math.cos(h) * 2.3, z - Math.sin(h) * 2.3) < 1) continue;
    parked.push({ x, z, h, v: Math.floor(R() * 5) });
  }
  const props2 = props.filter(p => parked.every(q => hyp(p.x - q.x, p.z - q.z) > 2.8));
  // Bolts hide: behind containers, planters, generators and badly parked cars, and in the corners of the small streets.
  const coins = [], H = CITY.roads.filter(r => r.c === 'highway'), onHwy = (x, z) => H.some(r => r.p.some((p, i) => i && segDist(x, z, r.p[i - 1], p) < r.w + 2)), far = (x, z, d) => coins.every(c => hyp(c[0] - x, c[1] - z) > d), put = (x, z) => coins.push([x, z, 1, -1]), clearOf = (x, z) => props2.every(q => hyp(q.x - x, q.z - z) > PROP_TYPES[q.t].r + .55) && parked.every(q => hyp(q.x - x, q.z - z) > 2.9);
  const hide = [...props2.filter(p => /dump|planter|genset|kaak|sofa|tree/.test(p.t)).map(p => [p.x, p.z, PROP_TYPES[p.t].r + (p.t === 'tree' ? .9 : .75)]), ...parked.map(p => [p.x, p.z, 3.1])]; for (let i = hide.length - 1; i > 0; i--) { const k = (R() * (i + 1)) | 0; [hide[i], hide[k]] = [hide[k], hide[i]]; }
  for (const [x, z, r] of hide) { if (coins.length >= 34 * K) break; const n = W.normal(x, z), e = R() < .5 ? 1 : -1; for (const q of [e, -e]) { const a = x - n[1] * q * r - n[0] * .25, b = z + n[0] * q * r - n[1] * .25; if (W.dist(a, b) > .7 && W.reachable(a + n[0] * 1.6, b + n[1] * 1.6) && far(a, b, 17) && clearOf(a, b) && W.nearShop(a, b) > 9 && (!onHwy(a, b) || R() < .15)) { put(a, b); break; } } }
  guard = 0; const want = coins.length + 26 * K;
  while (coins.length < want && guard++ < TRY * 3) { const x = W.x0 + R() * W.w * CELL, z = W.z0 + R() * W.h * CELL, d = W.dist(x, z); if (d < .75 || d > 1.05) continue; const n = W.normal(x, z); if (W.dist(x + n[0] * 4, z + n[1] * 4) > 1.7 && W.reachable(x + n[0] * 1.4, z + n[1] * 1.4) && far(x, z, 15) && clearOf(x, z) && W.nearShop(x, z) > 9 && !onHwy(x, z)) put(x, z); }
  W.decks.forEach(d => { for (const [f, o] of [[.3, -1], [.45, 1], [.62, -1]]) { const i = Math.round(f * d.count); if (d.C[i] < DECK.low) continue; const [x, z] = d.side(i, o * (d.w - 1)); coins.push([x, z, 1, -1, d.Y[i]]); } });
  // No street and no bridge without a bolt: where the next hiding place is far away, one more behind something that stands there, or at the very edge of the road.
  { const spots = coins.map(c => [c[0], c[1], c[4] ?? W.at(c[0], c[1])]), near = (x, z, y, r) => spots.some(s => Math.abs(s[2] - y) < 4 && hyp(s[0] - x, s[1] - z) < r && W.clear(x, z, s[0], s[1], .5, y)), more = (x, z, y, deck) => { spots.push([x, z, y]); coins.push(deck ? [x, z, 1, -1, y] : [x, z, 1, -1]); };
    const ok = (a, b) => { const n = W.normal(a, b); return W.dist(a, b) > .7 && W.dist(a, b) < 1.5 && W.reachable(a + n[0] * 1.6, b + n[1] * 1.6) && clearOf(a, b) && W.nearShop(a, b) > 9 && W.clear(...W.open(a, b), a, b, .5) /* or computer drivers look for it behind the wrong wall */ && !W.deckIn(a, b, 1, -DECK.low, 2.5) && spots.every(s => hyp(s[0] - a, s[1] - b) > 15); };
    let e = 1; for (const r of CITY.roads) for (let i = 1, s = 6; i < r.p.length; i++) { const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], l = hyp(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l; for (; s < l; s += 12) { const x = ax + ux * s, z = az + uz * s; if (!W.reachable(x, z) || near(x, z, W.at(x, z), 45)) continue;
      let at = null; for (const [hx, hz, hr] of hide) { if (hyp(hx - x, hz - z) > 30) continue; const n = W.normal(hx, hz); for (const q of [1, -1]) { const a = hx - n[1] * q * hr - n[0] * .25, b = hz + n[0] * q * hr - n[1] * .25; if (!at && ok(a, b) && W.clear(x, z, a, b, .5)) at = [a, b]; } if (at) break; }
      e = -e; for (const q of [e, -e]) { let t = 0; while (!at && t < 16 && W.dist(x - uz * q * t, z + ux * q * t) > .95) t += .1; if (!at && t > 1 && ok(x - uz * q * t, z + ux * q * t)) at = [x - uz * q * t, z + ux * q * t]; }
      if (at) more(at[0], at[1], W.at(at[0], at[1])); } s -= l; }
    for (const d of W.decks) for (let i = 12; i < d.count - 8; i += 12) { const y = d.Y[i]; if (Math.abs(d.C[i]) < DECK.low || near(d.X[i], d.Z[i], y + .5, 45)) continue; e = -e; for (const q of [e, -e]) { const [x, z] = d.side(i, q * (d.w - 1)), v = W.dist(x, z, y + .5); if (v > .7 && v < 1.5) { more(x, z, y, true); break; } } } }
  // Starting places: spread out, each pointing down its street.
  const spawns = []; guard = 0;
  while (spawns.length < 110 && guard++ < TRY) {
    const x = W.x0 + R() * W.w * CELL, z = W.z0 + R() * W.h * CELL;
    if (W.dist(x, z) < 3 || !W.reachable(x, z) || spawns.some(s => hyp(s.x - x, s.z - z) < 38) || parked.some(p => hyp(p.x - x, p.z - z) < 9)) continue;
    let bh = 0, bd = 0; for (let i = 0; i < 24; i++) { const h = (i / 24) * 6.283; let t = 0; while (t < 60 && W.dist(x + Math.cos(h) * t, z + Math.sin(h) * t) > 1.7) t += 1; if (t > bd) { bd = t; bh = h; } }
    if (bd > 28) spawns.push({ x, z, h: bh });
  }
  return { props: props2, parked, coins, spawns };
}
export const LAYOUT = layout();
