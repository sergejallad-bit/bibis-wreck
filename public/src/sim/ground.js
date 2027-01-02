// The lie of the land and everything above and below it. Street heights come from the real height model (tools/build_map.py):
// flat at every crossing, a slope between two crossings. Bridges and underpasses are strips of road on another level.
// Only + - * / and roots here, so every machine gets the same hill.
import { CITY } from '../data/city.js';
import { clamp, hyp } from './util.js';

const TN = 2; // metres between two height samples
/** Where a street meets the foot of a bridge, the ground rises with the bridge for the first metres, so that the parapet starts behind the
 * corner and not in the mouth of the street: [bridge, metres from its start, metres from its end]. tests/roads.mjs finds missing ones. */
const APRON = [[0, 0, 26], [1, 16, 0]];
/** A bridge that starts in the middle of a street stays flat until it has left it: [bridge, metres]. */
const FLAT = [[11, 7]];

/** Walks along [[x, z, y], ...] and calls f(x, z, y) every st metres. */
export function pace(p, st, f) { for (let i = 0; i + 1 < p.length; i++) { const [ax, az, ay] = p[i], [bx, bz, by] = p[i + 1], l = hyp(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / st)); for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n; f(ax + (bx - ax) * t, az + (bz - az) * t, ay + (by - ay) * t, (bx - ax) / (l || 1), (bz - az) / (l || 1)); } } }

export function makeGround(x0, z0, sx, sz, shops) {
  const B = CITY.base, bh = B.h.length / B.w, base = (x, z) => { const fx = clamp((x - B.x) / B.s, 0, B.w - 1.001), fz = clamp((z - B.z) / B.s, 0, bh - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * B.w + i, h = B.h; return ((h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + B.w] * (1 - u) + h[k + B.w + 1] * u) * v) / 10; };
  const w = Math.ceil(sx / TN) + 1, h = Math.ceil(sz / TN) + 1, H = new Float32Array(w * h), A = new Float32Array(w * h), fix = new Uint8Array(w * h);
  const stamp = (x, z, R, y, k = 1) => { for (let iz = Math.max(0, Math.ceil((z - R - z0) / TN)); iz <= Math.min(h - 1, (z + R - z0) / TN); iz++) for (let ix = Math.max(0, Math.ceil((x - R - x0) / TN)); ix <= Math.min(w - 1, (x + R - x0) / TN); ix++) { const dx = x0 + ix * TN - x, dz = z0 + iz * TN - z, d = dx * dx + dz * dz; if (d > R * R) continue; const q = k / ((d + 2) * (d + 2)), i = iz * w + ix; A[i] += q; H[i] += q * y; } };
  for (const r of CITY.roads) pace(r.p, 1, (x, z, y) => stamp(x, z, r.w + 2.5, y));
  for (const [i, a, b] of APRON) for (const [P, n] of [[CITY.decks[i].p, a], [[...CITY.decks[i].p].reverse(), b]]) { let s = 0, l = null; if (n) pace(P, 1, (x, z, y) => { if (l) s += hyp(x - l[0], z - l[1]); l = [x, z]; if (s <= n) stamp(x, z, CITY.decks[i].w + 2.5, y); }); }
  for (const s of shops) stamp(s.x, s.z, 15, s.y, 60);
  // Away from the streets: the height model, bent so that it meets the streets without a step.
  const D = new Float32Array(w * h), bs = new Float32Array(w * h);
  for (let iz = 0; iz < h; iz++) for (let ix = 0; ix < w; ix++) { const i = iz * w + ix; bs[i] = base(x0 + ix * TN, z0 + iz * TN); if (A[i]) { D[i] = H[i] / A[i] - bs[i]; fix[i] = 1; } else if (!ix || !iz || ix === w - 1 || iz === h - 1) fix[i] = 1; }
  for (let n = 0; n < 44; n++) for (let iz = 1; iz < h - 1; iz++) for (let k = iz * w + 1, e = k + w - 2; k < e; k++) if (!fix[k]) D[k] += 1.75 * ((D[k - w] + D[k + w] + D[k - 1] + D[k + 1]) * .25 - D[k]);
  for (let i = 0; i < H.length; i++) D[i] += bs[i];
  for (let iz = 0; iz < h; iz++) for (let ix = 0; ix < w; ix++) { const i = iz * w + ix; H[i] = ix && iz && ix < w - 1 && iz < h - 1 ? D[i] * .4 + (D[i - 1] + D[i + 1] + D[i - w] + D[i + w]) * .15 : D[i]; }
  const T = (x, z) => { const fx = (x - x0) / TN, fz = (z - z0) / TN; if (fx < 0 || fz < 0 || fx >= w - 1 || fz >= h - 1) return base(x, z); const ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, k = iz * w + ix; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w] * (1 - u) + H[k + w + 1] * u) * v; };
  return { T, H, w, h, TN };
}

/** lip: below this a bridge and the street are one surface. low: lowest place to drive under. wall: parapet. */
export const DECK = { lip: .35, thick: .7, wall: 1, low: 4.3 };
/** Bridges and underpasses, one sample per metre. Y: height, C: height above the street (negative in an underpass). */
export function makeDecks(T, house) {
  const L = CITY.decks.map((d, id) => {
    const X = [], Z = [], Y = []; pace(d.p, 1, (x, z, y) => { X.push(x); Z.push(z); Y.push(y); }); const n = X.length, soft = (A, r0) => A.map((_, i) => { const r = Math.min(r0, i, n - 1 - i); let s = 0; for (let j = i - r; j <= i + r; j++) s += A[j]; return s / (2 * r + 1); });
    const q = { id, n: d.n, w: d.w, a: d.a, b: d.b, under: !!d.t, count: 0, X: soft(X, 5), Z: soft(Z, 5), Y: soft(Y, 7) }; q.count = n;
    for (const [e, i0, s] of [[d.a, 0, 1], [d.b, n - 1, -1]]) if (e === 'g') { const o = T(q.X[i0], q.Z[i0]) - q.Y[i0], m = Math.min(24, n >> 1); for (let k = 0; k < m; k++) { const t = 1 - k / m; q.Y[i0 + s * k] += o * t * t * (3 - 2 * t); } }
    q.hold = [0, 0]; q.U = q.X.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), l = hyp(q.X[b] - q.X[a], q.Z[b] - q.Z[a]) || 1; return [(q.X[b] - q.X[a]) / l, (q.Z[b] - q.Z[a]) / l]; }); q.side = (i, o) => [q.X[i] - q.U[i][1] * o, q.Z[i] + q.U[i][0] * o];
    q.cover = d.k && d.k.length ? d.k.map(m => { let i = 1, l = 0; while (i < n && (l += hyp(X[i] - X[i - 1], Z[i] - Z[i - 1])) < m) i++; return i; }) /* metres to samples */ : [0, -1]; return q;
  });
  const near = (d, x, z) => { let b = 0, bd = 1e9; for (let i = 0; i < d.count; i++) { const e = (d.X[i] - x) ** 2 + (d.Z[i] - z) ** 2; if (e < bd) { bd = e; b = i; } } return [b, Math.sqrt(bd)]; };
  // Where a ramp joins a bridge it takes over its height.
  for (const d of L) for (const [e, i0, s] of [[d.a, 0, 1], [d.b, d.count - 1, -1]]) if (e === 'j') { let to = null, bi = 0, bd = 9; for (const o of L) if (o !== d) { const [i, q] = near(o, d.X[i0], d.Z[i0]); if (q < bd && o.id < d.id + (o.a === 'j' ? 0 : 99)) { bd = q; to = o; bi = i; } } const g = to ? to.Y[bi] : T(d.X[i0], d.Z[i0]), m = Math.min(46, d.count >> 1); let same = 0; if (to) while (same < m - 8) { const k = i0 + s * same, [i, q] = near(to, d.X[k], d.Z[k]); if (q > to.w + d.w) break; d.Y[k] = to.Y[i]; same++; } d.hold[i0 ? 1 : 0] = same; const o = (to ? to.Y[near(to, d.X[i0 + s * same], d.Z[i0 + s * same])[0]] : g) - d.Y[i0 + s * same], m2 = Math.min(30, d.count - same - 1); for (let k = 0; k < m2; k++) { const t = 1 - k / m2; d.Y[i0 + s * (same + k)] += o * t * t * (3 - 2 * t); } }
  for (const d of L) if (!d.under) for (let i = 0; i < d.count; i++) d.Y[i] = Math.max(d.Y[i], T(d.X[i], d.Z[i])); // a bridge never dives into the hill
  for (const [k, m] of FLAT) { const d = L[k]; for (let i = 0; i <= m; i++) d.Y[i] = T(d.X[i], d.Z[i]); d.hold[0] = m + 1; }
  // Nothing steeper than a car park ramp; ends that touch something else stay where they are.
  for (const d of L) { const n = d.count, a = Math.max(1, d.hold[0]), b = n - Math.max(1, d.hold[1]); for (let k = 0; k < 400; k++) for (let i = a; i <= b; i++) { const e = d.Y[i] - d.Y[i - 1], x = Math.abs(e) - .15; if (x <= 0) continue; const s = e > 0 ? x : -x, l = i - 1 >= a, r = i < b; if (l && r) { d.Y[i - 1] += s / 2; d.Y[i] -= s / 2; } else if (l) d.Y[i - 1] += s; else if (r) d.Y[i] -= s; } }
  for (const d of L) { const n = d.count; d.G = d.X.map((x, i) => T(x, d.Z[i])); d.C = d.Y.map((y, i) => y - d.G[i]); d.solid = []; d.open = d.X.map((_, i) => d.under && d.C[i] < -DECK.lip && (i < d.cover[0] || i > d.cover[1]));
    const run = (a, b, w) => { for (let i = a; i < b; i += 6) { const j = Math.min(b, i + 6); d.solid.push([d.side(i, w), d.side(j, w), d.side(j, -w), d.side(i, -w)]); } }; let a = -1;
    for (let i = 0; i < n; i++) { const on = d.under ? d.open[i] : d.C[i] > DECK.lip && d.C[i] < DECK.low; if (on && a < 0) a = i; if ((!on || i === n - 1) && a >= 0) { run(a, i, d.w + (d.under ? .35 : 0)); a = -1; } }
    // Columns: wherever nobody drives below.
    d.piersAt = []; if (!d.under) for (let i = 9, last = -99; i < n - 6; i++) if (d.C[i] >= DECK.low + .5 && i - last >= 22 && house(d.X[i], d.Z[i]) < -1.2 && L.every(o => o === d || near(o, d.X[i], d.Z[i])[1] > o.w + 1 || o.Y[near(o, d.X[i], d.Z[i])[0]] > d.Y[i] - 1)) { d.piersAt.push(i); last = i; } }
  return L;
}
