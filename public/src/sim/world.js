// The static world: a signed distance field over the real street plan, used for collisions,
// path finding, prop placement, the minimap and the ground shader.
import { CITY } from '../data/city.js';
import { clamp, hyp, rng } from './util.js';
import { makeGround, makeDecks, openMedian, DECK } from './ground.js';
export { DECK };

export const CELL = 0.5, NAV = 3;
export const POTHOLE = { x: -168, z: 164, r: 1.7 };
export const SHOPS = CITY.shops.map(([x, z, h]) => ({ x, z, h, r: 5.5 })); // drive-in repair shops
function insidePoly(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1e-9;
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l, 0, 1);
  return hyp(x - a[0] - dx * t, z - a[1] - dz * t);
}

/** Distance to the nearest polygon edge on a grid, negative inside a polygon, limited to +-max. */
export function field(polys, x0, z0, w, h, cell, max) {
  const d = new Float32Array(w * h).fill(max);
  for (const p of polys) {
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[j], b = p[i];
      const ix0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - max - x0) / cell)), ix1 = Math.min(w - 1, Math.ceil((Math.max(a[0], b[0]) + max - x0) / cell));
      const iz0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - max - z0) / cell)), iz1 = Math.min(h - 1, Math.ceil((Math.max(a[1], b[1]) + max - z0) / cell));
      for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
        const v = segDist(x0 + ix * cell, z0 + iz * cell, a, b), k = iz * w + ix;
        if (v < d[k]) d[k] = v;
      }
    }
  }
  const inside = new Uint8Array(w * h);
  for (const p of polys) {
    let ax = 1e9, bx = -1e9, az = 1e9, bz = -1e9;
    for (const q of p) { ax = Math.min(ax, q[0]); bx = Math.max(bx, q[0]); az = Math.min(az, q[1]); bz = Math.max(bz, q[1]); }
    for (let iz = Math.max(0, Math.floor((az - z0) / cell)); iz <= Math.min(h - 1, (bz - z0) / cell + 1); iz++)
      for (let ix = Math.max(0, Math.floor((ax - x0) / cell)); ix <= Math.min(w - 1, (bx - x0) / cell + 1); ix++)
        if (insidePoly(p, x0 + ix * cell, z0 + iz * cell)) inside[iz * w + ix] = 1;
  }
  for (let k = 0; k < d.length; k++) if (inside[k]) d[k] = -d[k];
  return d;
}

export function shopPosts() {
  return SHOPS.flatMap(q => { const c = Math.cos(q.h), s = Math.sin(q.h); return [[-4.6, -4.2], [4.6, -4.2], [-4.6, 4.2], [4.6, 4.2]].map(([a, b]) => [q.x + a * c - b * s, q.z + a * s + b * c]); });
}

function build() {
  const xs = CITY.arena.map(p => p[0]), zs = CITY.arena.map(p => p[1]);
  const x0 = Math.min(...xs) - 6, z0 = Math.min(...zs) - 6;
  const w = Math.ceil((Math.max(...xs) + 6 - x0) / CELL) + 1, h = Math.ceil((Math.max(...zs) + 6 - z0) / CELL) + 1;
  // solid: distance to the house fronts and garden walls (outer edge and blocks); sdf also knows the medians and posts
  const G = makeGround(x0, z0, (w - 1) * CELL, (h - 1) * CELL, SHOPS), T = G.T, decks = makeDecks(T);
  const solid = field(CITY.blocks, x0, z0, w, h, CELL, 9), edge = field([CITY.arena], x0, z0, w, h, CELL, 9), med = field(openMedian(CITY.median, decks), x0, z0, w, h, CELL, 9), under = field(decks.flatMap(d => d.solid), x0, z0, w, h, CELL, 9);
  const sdf = new Float32Array(w * h), discs = shopPosts().map(p => [p[0], p[1], 0.3]);
  for (let k = 0; k < sdf.length; k++) { solid[k] = Math.min(solid[k], -edge[k]); sdf[k] = Math.min(solid[k], med[k]); }
  const house = solid.slice(); for (let k = 0; k < sdf.length; k++) { solid[k] = Math.min(solid[k], under[k]); sdf[k] = Math.min(sdf[k], under[k]); } // house: without the bridges and what carries them
  for (const c of discs) for (let iz = Math.floor((c[1] - 6 - z0) / CELL); iz < (c[1] + 6 - z0) / CELL; iz++) for (let ix = Math.floor((c[0] - 6 - x0) / CELL); ix < (c[0] + 6 - x0) / CELL; ix++) { const k = iz * w + ix; sdf[k] = Math.min(sdf[k], hyp(x0 + ix * CELL - c[0], z0 + iz * CELL - c[1]) - c[2]); }
  const W = { x0, z0, w, h, sdf, solid, house, ground: G, decks };
  // --- heights. Every question about a place takes the height you ask from, because two roads can share it. ---
  const near = new Uint16Array(w * h); // 0, or deck * 1000 + sample + 1
  decks.forEach((d, q) => { const best = new Map(); for (let i = 0; i < d.n; i++) for (let iz = Math.floor((d.Z[i] - 7 - z0) / CELL); iz < (d.Z[i] + 7 - z0) / CELL; iz++) for (let ix = Math.floor((d.X[i] - 7 - x0) / CELL); ix < (d.X[i] + 7 - x0) / CELL; ix++) { const e = hyp(x0 + ix * CELL - d.X[i], z0 + iz * CELL - d.Z[i]), k = iz * w + ix; if (e < 7 && e < (best.get(k) ?? 9)) { best.set(k, e); near[k] = q * 1000 + i + 1; } } });
  const spot = { d: null, s: 0, lat: 0, y: 0, c: 0 };
  /** The bridge at a place, or null. The answer is overwritten by the next call. */
  W.deckAt = (x, z, over = .3) => {
    const k = near[clamp(Math.round((z - z0) / CELL), 0, h - 1) * w + clamp(Math.round((x - x0) / CELL), 0, w - 1)]; if (!k) return null;
    const d = decks[((k - 1) / 1000) | 0], i = (k - 1) % 1000, [ux, uz] = d.U[i], dx = x - d.X[i], dz = z - d.Z[i], t = dx * ux + dz * uz, lat = -dx * uz + dz * ux; if (Math.abs(lat) > d.w + over || (!i && t < -.5) || (i === d.n - 1 && t > .5)) return null;
    const j = clamp(t < 0 ? i - 1 : i + 1, 0, d.n - 1), u = Math.min(1, Math.abs(t)); spot.d = d; spot.s = i + t; spot.lat = lat; spot.y = d.Y[i] + (d.Y[j] - d.Y[i]) * u; spot.c = d.C[i] + (d.C[j] - d.C[i]) * u; return spot;
  };
  const LOW = -1e9, STEP = 1.1, on = (x, z, y, over) => { if (y === LOW) return null; const q = W.deckAt(x, z, over); return q && y > q.y - STEP ? q : null; };
  W.land = T;
  /** Height of the road for somebody at height y; without y, of the street itself. */
  W.at = (x, z, y = LOW) => { const q = on(x, z, y); return q ? q.y : T(x, z); };
  /** How much the road rises towards x and z. */
  W.slope = (x, z, y = LOW) => { const e = .8, a = W.at(x, z, y); return [(W.at(x + e, z, a + .5) - W.at(x - e, z, a + .5)) / (2 * e), (W.at(x, z + e, a + .5) - W.at(x, z - e, a + .5)) / (2 * e)]; };
  /** The roof over your head: the underside of a bridge, or nothing. */
  W.roof = (x, z, y) => { const q = W.deckAt(x, z); return q && y < q.y - STEP ? q.y - DECK.thick : 1e9; };
  W.nearShop = (x, z) => Math.min(...SHOPS.map(q => hyp(x - q.x, z - q.z)));
  const grid = (A, x, z) => {
    const fx = clamp((x - x0) / CELL, 0, w - 1.001), fz = clamp((z - z0) / CELL, 0, h - 1.001);
    const ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, k = iz * w + ix;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + w] * (1 - u) + A[k + w + 1] * u) * v;
  };
  /** Room around a point: distance to the nearest wall at that level, negative inside it. */
  W.dist = (x, z, y = LOW) => { const q = on(x, z, y, 1.3); if (!q) return grid(sdf, x, z); const a = Math.abs(q.lat); return q.c < DECK.lip ? q.d.open - a : y > q.y + DECK.wall + .2 ? grid(house, x, z) : q.d.w - a; };
  /** Same, but only houses and garden walls: a flying car clears the highway median. */
  W.distSolid = (x, z, y = LOW) => { const q = on(x, z, y, 1.3); if (q) { const a = Math.abs(q.lat); if (q.c < DECK.lip) return q.d.open - a; if (y <= q.y + DECK.wall + .2) return q.d.w - a; } return (q ? house : solid)[clamp(Math.round((z - z0) / CELL), 0, h - 1) * w + clamp(Math.round((x - x0) / CELL), 0, w - 1)]; };
  /** Houses and garden walls only, as if there were no bridges. */
  W.wall = (x, z) => house[clamp(Math.round((z - z0) / CELL), 0, h - 1) * w + clamp(Math.round((x - x0) / CELL), 0, w - 1)];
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
  for (let k = 0; k < cost.length; k++) if (region[k] !== best) cost[k] = 0;
  // Bridges are chains of extra nodes behind the grid, tied to it at both ends.
  const NG = nw * nh, bx = [], bz2 = [], by = [], links = new Map(), tie = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) (links.get(p) || links.set(p, []).get(p)).push(q); };
  for (const d of decks) { d.first = NG + bx.length; for (let i = 1; i < d.n; i += 3) { bx.push(d.X[i]); bz2.push(d.Z[i]); by.push(d.Y[i]); const k = NG + bx.length - 1; if (i > 1) tie(k - 1, k); } d.last = NG + bx.length - 1; for (const [e, i] of [[d.first, 0], [d.last, d.n - 1]]) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = d.X[i] + a * NAV, z = d.Z[i] + b * NAV, k = Math.floor((z - z0) / NAV) * nw + Math.floor((x - x0) / NAV), t = (x - d.X[i]) * d.U[i][0] + (z - d.Z[i]) * d.U[i][1]; if (cost[k] && (i ? t : -t) > -.5) tie(e, k); } }
  W.reach = d => (links.get(d.first) || []).length + (links.get(d.last) || []).length;
  const NN = NG + bx.length, PX = k => (k < NG ? x0 + ((k % nw) + 0.5) * NAV : bx[k - NG]), PZ = k => (k < NG ? z0 + (((k / nw) | 0) + 0.5) * NAV : bz2[k - NG]), nodeOf = (x, z, y) => { const q = y == null ? null : on(x, z, y); return q && q.c > DECK.lip ? q.d.first + clamp(Math.round((q.s - 1) / 3), 0, q.d.last - q.d.first) : cellOf(x, z); };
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
  const heapK = new Int32Array(NN * 4), heapF = new Float64Array(NN * 4);
  const extra = new Float32Array(NN);
  /** blockers: [[x, z], ...] cars standing in the way; the path avoids them when it can. */
  W.path = (ax, az, bx, bz, blockers = [], ya = null, yb = null) => {
    const mark = v => { for (const [x, z, y] of blockers) { const q = y == null ? -1 : nodeOf(x, z, y + .5); if (q >= NG) { extra[q] = v; continue; } const cx = Math.floor((x - x0) / NAV), cz = Math.floor((z - z0) / NAV); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const k = (cz + b) * nw + cx + a; if (k >= 0 && k < NG) extra[k] = v; } } };
    mark(14); const r = search(nodeOf(ax, az, ya), nodeOf(bx, bz, yb)); mark(0); return r;
  };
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

/** Improvised jump ramps. x,z is the middle, h the uphill direction. */
export const RAMP = { len: 6.4, w: 3.3, top: 1.5 };
function findRamps() {
  const R = rng(61), W = WORLD, out = []; let guard = 0;
  while (out.length < 8 && guard++ < 60000) {
    const x = W.x0 + R() * W.w * CELL, z = W.z0 + R() * W.h * CELL, d = W.dist(x, z); if (d < 2.3 || !W.reachable(x, z) || W.nearShop(x, z) < 34 || hyp(x - POTHOLE.x, z - POTHOLE.z) < 30 || out.some(r => hyp(r.x - x, r.z - z) < 70)) continue; { const [a, b] = W.slope(x, z); if (hyp(a, b) > .05 || W.deckAt(x, z, 3)) continue; }
    const n = W.normal(x, z), h = Math.atan2(n[0], -n[1]) + (R() < .5 ? Math.PI : 0), c = Math.cos(h), s = Math.sin(h);
    // room to pass beside it, a run-up before it and a landing strip after it
    let side = 0; while (side < 9 && W.dist(x + n[0] * side, z + n[1] * side) > .3) side += .5; if (side < 5.2) continue;
    if (W.clear(x - c * 24, z - s * 24, x + c * 27, z + s * 27, 1.7)) out.push({ x, z, h, c, s });
  }
  return out;
}
export const RAMPS = findRamps();
/** Height of a wooden ramp above the road it stands on. */
WORLD.ramp = (x, z) => { for (const r of RAMPS) { const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > 16) continue; const l = dx * r.c + dz * r.s, w = -dx * r.s + dz * r.c; if (Math.abs(w) < RAMP.w / 2 && Math.abs(l) < RAMP.len / 2) return RAMP.top * (l / RAMP.len + .5); } return 0; };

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
  const R = rng(1943), W = WORLD, props = [], parked = [], taken = [];
  const free = (x, z, r) => taken.every(t => hyp(t[0] - x, t[1] - z) > r + t[2]) && RAMPS.every(q => hyp(q.x - x, q.z - z) > 6) && W.nearShop(x, z) > 11;
  const add = (t, x, z, a = 0) => { if (!/cake|cone|chair/.test(t) && W.distSolid(x, z) > W.dist(x, z) + .7) return; /* nothing grows in the middle of the highway */ props.push({ t, x, z, a }); taken.push([x, z, PROP_TYPES[t].r]); };
  // The pothole's birthday party (the neighbours stopped waiting for a repair).
  { const { x, z } = POTHOLE; taken.push([x, z, 1.7]); add('cake', x + .2, z - 2.8); for (let i = 0; i < 6; i++) { const a = i * 1.05 + .4; add(i % 3 ? 'chair' : 'cone', x + Math.cos(a) * 3.1, z + Math.sin(a) * 3.1, a); } }
  // Ficus trees along the two long streets, on alternating sides, so that the crowns meet over the road.
  for (const r of CITY.roads) { if (r.n !== 'Gouraud' && r.n !== 'Armenia') continue; let e = 1; for (let i = 0; i + 1 < r.p.length; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], l = hyp(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l; for (let s = 4; s < l - 3; s += 7.5) { e = -e; const x0 = ax + (bx - ax) * s / l, z0 = az + (bz - az) * s / l; let t = 0; while (t < 10 && W.dist(x0 + nx * e * t, z0 + nz * e * t) > 1.25) t += .2; const x = x0 + nx * e * t, z = z0 + nz * e * t; if (t > 2 && t < 10 && R() < .8 && free(x, z, 2.5)) add('tree', x, z, R() * 6); } } }
  // Street lamps at a regular distance, both sides. They do not survive the first match.
  for (const r of CITY.roads) { const hw = r.c === 'highway'; if (hw) continue; for (let i = 0; i + 1 < r.p.length; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], l = hyp(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l; for (let s = 9; s < l - 6; s += 24) for (const e of [1, -1]) { const x0 = ax + (bx - ax) * s / l + (e > 0 ? 0 : (bx - ax) / l * 6), z0 = az + (bz - az) * s / l + (e > 0 ? 0 : (bz - az) / l * 6); let t = 0; while (t < 10 && W.dist(x0 + nx * e * t, z0 + nz * e * t) > 1.35) t += .25; const x = x0 + nx * e * t, z = z0 + nz * e * t; if (t > 2 && t < 10 && free(x, z, 1.5)) add('lamp', x, z, Math.atan2(-nz * e, -nx * e)); } } }
  // What every street here has: green containers with their overflow, yellow and black bollards, somebody's old sofa, and things that keep a parking place.
  { const side = (lo, hi, gap, max, f) => { const at = []; let g = 0; while (at.length < max && g++ < 40000) { const x = W.x0 + R() * W.w * CELL, z = W.z0 + R() * W.h * CELL, d = W.dist(x, z); if (d < lo || d > hi) continue; const n = W.normal(x, z); if (!W.reachable(x + n[0] * 2.5, z + n[1] * 2.5) || at.some(q => hyp(q[0] - x, q[1] - z) < gap) || !free(x, z, 1.1)) continue; at.push([x, z]); f(x, z, -n[1], n[0], Math.atan2(n[1], n[0])); } }, put = (t, x, z, a, lo = .4, hi = 9) => { const d = W.dist(x, z); if (d > lo && d < hi && taken.every(q => hyp(q[0] - x, q[1] - z) > PROP_TYPES[t].r * .8 + q[2] * .8) && W.nearShop(x, z) > 9) add(t, x, z, a); };
    side(1.12, 1.4, 15, 55, (x, z, tx, tz, a) => put('tree', x, z, R() * 6, .9)); // the ficus trees along the pavement
    side(1.0, 1.35, 42, 24, (x, z, tx, tz, a) => { const m = 1 + ((R() * 2.6) | 0); for (let i = 0; i < m; i++) put('dump', x + tx * i * 1.75, z + tz * i * 1.75, a + (R() - .5) * .3, .8); for (let i = 0; i < R() * 1.6; i++) { const o = R() < .5 ? -1.6 - R() : (m - 1) * 1.75 + 1.6 + R(); put('bags', x + tx * o - tz * R() * .3, z + tz * o + tx * R() * .3, R() * 6); } });
    side(1.4, 1.5, 24, 30, (x, z, tx, tz) => { for (let i = 0, m = 4 + R() * 5; i < m; i++) { const px = x + tx * i * 1.9, pz = z + tz * i * 1.9, d = W.dist(px, pz); if (d > 1.15 && d < 1.7) put('bollard', px, pz, 0); } });
    side(1.55, 1.62, 22, 30, (x, z, tx, tz) => { for (let i = 0, m = 4 + R() * 6; i < m; i++) { const px = x + tx * i * 2.3, pz = z + tz * i * 2.3, d = W.dist(px, pz); if (d > 1.2 && d < 1.8) put('post', px, pz, 0); } });
    side(1.9, 2.2, 30, 22, (x, z, tx, tz, a) => { for (let i = 0; i < 1 + R() * 2.5; i++) put('scooter', x + tx * i * 1.15, z + tz * i * 1.15, a + .5); });
    side(.9, 1.2, 90, 5, (x, z, tx, tz, a) => { put('sofa', x, z, a + (R() - .5) * .5, .8); });
    side(1.9, 2.3, 20, 26, (x, z, tx, tz, a) => { const t = R() < .5 ? 'reserve' : R() < .5 ? 'valet' : 'tyre'; put(t, x, z, a); if (t === 'reserve') put(R() < .5 ? 'reserve' : 'chair', x + tx * 2.4, z + tz * 2.4, a); });
    side(.7, 1.3, 40, 6, (x, z, tx, tz, a) => put('bags', x, z, a)); }
  const fixed = props.length; let guard = 0;
  while (props.length < fixed + 170 && guard++ < 60000) {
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
  while (parked.length < 18 && guard++ < 60000) {
    const x = W.x0 + R() * W.w * CELL, z = W.z0 + R() * W.h * CELL, d = W.dist(x, z);
    if (d < 1.5 || d > 2.1) continue; const n = W.normal(x, z);
    if (W.dist(x + n[0] * 4.6, z + n[1] * 4.6) < 2.5 || !W.reachable(x + n[0] * 4, z + n[1] * 4) || RAMPS.some(q => hyp(q.x - x, q.z - z) < 11 || (Math.abs(-(x - q.x) * q.s + (z - q.z) * q.c) < 4 && Math.abs((x - q.x) * q.c + (z - q.z) * q.s) < 28)) || parked.some(p => hyp(p.x - x, p.z - z) < 26) || W.nearShop(x, z) < 17 || hyp(x - POTHOLE.x, z - POTHOLE.z) < 9) continue;
    const h = Math.atan2(n[0], -n[1]) + (R() < .5 ? Math.PI : 0) + (R() - .5) * .16;
    if (W.dist(x + Math.cos(h) * 2.3, z + Math.sin(h) * 2.3) < 1 || W.dist(x - Math.cos(h) * 2.3, z - Math.sin(h) * 2.3) < 1) continue;
    parked.push({ x, z, h, v: Math.floor(R() * 5) });
  }
  const props2 = props.filter(p => parked.every(q => hyp(p.x - q.x, p.z - q.z) > 2.8));
  // Tokens hug the walls and corners, or hang in the air behind a ramp. None lie on the racing line.
  const coins = []; guard = 0;
  while (coins.length < 56 && guard++ < 40000) {
    const x = W.x0 + R() * W.w * CELL, z = W.z0 + R() * W.h * CELL;
    const d = W.dist(x, z), n = d > 0 && d < 2 ? W.normal(x, z) : [0, 0];
    if (d > .75 && d < 1.05 && W.dist(x + n[0] * 5, z + n[1] * 5) > 1.7 && W.reachable(x + n[0] * 1.4, z + n[1] * 1.4) && RAMPS.every(q => hyp(q.x - x, q.z - z) > 6) && parked.every(q => hyp(q.x - x, q.z - z) > 5) && W.nearShop(x, z) > 9 && props2.every(q => (q.t !== 'dump' && q.t !== 'sofa') || hyp(q.x - x, q.z - z) > 1.9) && coins.every(c => hyp(c[0] - x, c[1] - z) > 15)) coins.push([x, z, 1, -1]);
  }
  RAMPS.forEach((r, i) => { for (const [l, y] of [[4, 3.3], [8, 3.7], [12, 3]]) coins.push([r.x + r.c * (RAMP.len / 2 + l), r.z + r.s * (RAMP.len / 2 + l), y, i]); });
  // And on the bridges: a row in the middle of each, one in the air where the slope throws you off.
  W.decks.forEach(d => { for (const [f, o, y] of [[.3, -2, 1], [.42, 2, 1], [.56, 0, 3], [.6, 0, 3.2], [.64, 0, 2.6]]) { const i = Math.round(f * d.n), [x, z] = d.side(i, o); coins.push([x, z, y, y > 1 ? 99 : -1, d.Y[i]]); } });
  // Starting places: spread out, each pointing down its street.
  const spawns = []; guard = 0;
  while (spawns.length < 10 && guard++ < 90000) {
    const x = W.x0 + R() * W.w * CELL, z = W.z0 + R() * W.h * CELL;
    if (W.dist(x, z) < 3 || !W.reachable(x, z) || spawns.some(s => hyp(s.x - x, s.z - z) < 78 - guard / 2500) || parked.some(p => hyp(p.x - x, p.z - z) < 9) || RAMPS.some(p => hyp(p.x - x, p.z - z) < 12)) continue;
    let bh = 0, bd = 0; for (let i = 0; i < 24; i++) { const h = (i / 24) * 6.283; let t = 0; while (t < 60 && W.dist(x + Math.cos(h) * t, z + Math.sin(h) * t) > 1.7) t += 1; if (t > bd) { bd = t; bh = h; } }
    if (bd > 28) spawns.push({ x, z, h: bh });
  }
  return { props: props2, parked, coins, spawns };
}
export const LAYOUT = layout();
