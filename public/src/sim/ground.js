// The lie of the land. Gemmayzeh climbs from the highway towards Achrafieh, in steps, and steeper than in real life:
// flat at every crossing, a slope between two crossings, and an edge to jump from wherever a slope ends.
// Also the bridges: strips of road on a second level. Only + - * / and roots here, so every machine gets the same hill.
import { CITY } from '../data/city.js';
import { clamp, hyp } from './util.js';

/** Height of the crossings: [x, z, height, half length of the flat part]. */
const MARKS = [
  [-332, 164, 9], [-262, 164, 14, 5], [-207, 164, 14], [-168, 164, 14.5, 10], [-130, 162, 17, 4], [-86, 158, 12.5, 10], [-58, 150, 16, 3], [-40, 145, 15.5], [-16, 138, 11.5, 4], [6, 131, 10.6, 6], [30, 118.5, 8.7, 6], [56, 107, 8.5, 9],
  [88, 99, 12.5, 4], [118, 91, 9.5], [150, 83, 14, 6], [180, 79, 15, 3], [215, 74, 11], [262, 71, 17, 4], [302, 68, 15],
  [-332, 84, 5], [-310, 87, 5], [-288, 95, 5, 5], [-266, 103, 7, 4], [-240, 105, 5, 4], [-205, 104, 5.5], [-165, 101, 9, 4], [-140, 100, 5.5, 4], [-90, 99, 4, 11], [-58, 100, 8, 3], [-25, 101, 6.5], [20, 104, 7.5, 5],
  [-262, 81, 4.6, 5], [-200, 67, 4.5, 4], [-163, 51, 2, 4], [-149, 35, .7], [-149, 8, 0, 14], [-345, 78, 4.5], [-352, -18, 0, 16],
  [-97, -6, 0, 16], [-92, 36, 1.2, 9], [-33, 54, 4.5], [-52, -28, 0, 16], [30, 26, 7.5, 4], [92, 0, 4.8], [92, -8, 4.7, 5], [104, 42, 9, 3], [58, -104, 0, 16], [184, -38, 6], [140, -23, 9, 3], [150, -145, 0, 16],
  [300, 10, 9, 5], [290, -40, 7, 4], [270, -112, 2, 6], [246, -204, 0, 18], [-226, 8, 0, 12], [-228, 50, 2.6, 12], [181, -112, 2, 12], [190, -176, 0, 14],
];
const TN = 2; // metres between two height samples

/** Metres along a polyline, as [s, distance]. */
function along(p, x, z) { let s = 0, bs = 0, bd = 1e9; for (let i = 0; i + 1 < p.length; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], l = hyp(dx, dz), t = clamp(((x - p[i][0]) * dx + (z - p[i][1]) * dz) / (l * l), 0, 1), d = hyp(x - p[i][0] - dx * t, z - p[i][1] - dz * t); if (d < bd) { bd = d; bs = s + l * t; } s += l; } return [bs, bd, s]; }
function at(p, s) { for (let i = 0; i + 1 < p.length; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], l = hyp(dx, dz); if (s <= l || i === p.length - 2) return [p[i][0] + dx * s / l, p[i][1] + dz * s / l]; s -= l; } }
/** Height along one road: straight slopes between flat crossings; a long slope gets a landing halfway. */
function profile(r) {
  const len = along(r.p, ...r.p[0])[2], st = []; for (const [x, z, h, half = 7] of MARKS) { const [s, d] = along(r.p, x, z); if (d < 6.5 || r.c === 'highway' && d < 15 && !h) st.push([s, h, half]); } st.sort((a, b) => a[0] - b[0]);
  const k = []; if (r.c === 'highway') return () => 0; if (!st.length) throw new Error('no height for ' + r.n);
  st.forEach(([s, h, half], i) => { const n = st[i + 1], a = Math.min(half, i ? (s - st[i - 1][0]) * .35 : half), b = Math.min(half, n ? (n[0] - s) * .35 : half); k.push([s - a, h], [s + b, h]); if (n && n[0] - s > 75 && Math.abs(n[1] - h) > 3.5) { const m = (s + n[0]) / 2, q = (h + n[1]) / 2; k.push([m - 7, q], [m + 7, q]); } });
  return s => { if (s <= k[0][0]) return k[0][1]; for (let i = 0; i + 1 < k.length; i++) if (s <= k[i + 1][0]) { const t = (s - k[i][0]) / (k[i + 1][0] - k[i][0] || 1); return k[i][1] + (k[i + 1][1] - k[i][1]) * t; } return k.at(-1)[1]; };
}

export function makeGround(x0, z0, sx, sz, shops) {
  const w = Math.ceil(sx / TN) + 1, h = Math.ceil(sz / TN) + 1, H = new Float32Array(w * h), A = new Float32Array(w * h), fix = new Uint8Array(w * h);
  const stamp = (x, z, R, y, k = 1) => { for (let iz = Math.max(0, Math.ceil((z - R - z0) / TN)); iz <= Math.min(h - 1, (z + R - z0) / TN); iz++) for (let ix = Math.max(0, Math.ceil((x - R - x0) / TN)); ix <= Math.min(w - 1, (x + R - x0) / TN); ix++) { const dx = x0 + ix * TN - x, dz = z0 + iz * TN - z, d = dx * dx + dz * dz; if (d > R * R) continue; const q = k / ((d + 2) * (d + 2)), i = iz * w + ix; A[i] += q; H[i] += q * y; } };
  for (const r of CITY.roads) { const f = profile(r), len = along(r.p, ...r.p[0])[2]; for (let s = 0; s <= len; s += 1) stamp(...at(r.p, s), r.w + (r.c === 'highway' ? 3 : 2.5), f(s)); }
  for (const s of shops) { const m = MARKS.find(q => hyp(q[0] - s.x, q[1] - s.z) < 3); stamp(s.x, s.z, 14, m[2], 60); }
  for (let i = 0; i < H.length; i++) if (A[i]) { H[i] /= A[i]; fix[i] = 1; }
  // Everything that is not a street hangs between the streets like a cloth. The far edge in the south keeps climbing.
  for (let iz = 0; iz < h; iz++) for (let ix = 0; ix < w; ix++) { const i = iz * w + ix; if (iz === h - 1) { let k = i, n = 0; while (k >= 0 && !fix[k]) { k -= w; n++; } H[i] = (k >= 0 ? H[k] : 8) + n * TN * .13; fix[i] = 2; } else if (!iz) { H[i] = 0; fix[i] = 1; } else if (!fix[i]) H[i] = clamp((z0 + iz * TN + 10) / 11, 0, 20); }
  for (let n = 0; n < 260; n++) for (let iz = 1; iz < h - 1; iz++) for (let ix = 0; ix < w; ix++) { const i = iz * w + ix; if (!fix[i]) H[i] += 1.8 * ((H[i - w] + H[i + w] + H[ix ? i - 1 : i + 1] + H[ix < w - 1 ? i + 1 : i - 1]) * .25 - H[i]); }
  { const B = H.slice(); for (let iz = 1; iz < h - 1; iz++) for (let ix = 1; ix < w - 1; ix++) { const i = iz * w + ix; H[i] = B[i] * .4 + (B[i - 1] + B[i + 1] + B[i - w] + B[i + w]) * .15; } }
  const T = (x, z) => { const fx = clamp((x - x0) / TN, 0, w - 1.001), fz = clamp((z - z0) / TN, 0, h - 1.001), ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, k = iz * w + ix, far = z - z0 - (h - 1) * TN; return (far > 0 ? Math.min(far, 240) * .11 : 0) + (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w] * (1 - u) + H[k + w + 1] * u) * v; };
  return { T, H, w, h, TN };
}

/** The bridges. line: where it runs; w: half width; up: [metres from the start, height]; the ends meet the street. */
export const DECK = { lip: .35, thick: .7, wall: 1, low: 4.3 };
const LINES = () => { const hw = CITY.roads.find(r => r.c === 'highway').p, cut = (p, a, b) => { const o = []; for (let s = a; s <= b; s += 1) o.push(at(p, s)); return o; }, med = CITY.roads.find(r => r.n === 'Medawar').p; return [
  { n: 'Flyover', line: cut(hw, 212, 426), w: 4.6, open: 15, ease: 14, up: [[0, 0], [56, 7], [84, 7], [104, 8.6], [124, 7], [158, 7], [214, 0]], piers: 15 },
  { n: 'Balcony Bridge', line: cut(med, 8, 126), w: 4.3, open: 5.5, ease: 3, up: [[0, null], [14, 13.2], [72, 12.6], [76, 12.3], [112, null], [118, null]], piers: 0 },
]; };
export function makeDecks(T) {
  return LINES().map(d => { const L = d.line, n = L.length, sm = (i, k) => { let s = 0, c = 0; const r = Math.min(d.ease, i, n - 1 - i); for (let j = i - r; j <= i + r; j++) { s += L[j][k]; c++; } return s / c; }, X = L.map((_, i) => sm(i, 0)), Z = L.map((_, i) => sm(i, 1));
    const y0 = X.map((x, i) => { let j = 0; while (j < d.up.length - 2 && i > d.up[j + 1][0]) j++; const [a, p] = d.up[j], [b, q] = d.up[j + 1], P = p ?? T(X[a], Z[a]), Q = q ?? T(X[Math.min(n - 1, b)], Z[Math.min(n - 1, b)]); return P + (Q - P) * (i - a) / (b - a); }), Y = y0.map((_, i) => { const r = Math.min(3, i, n - 1 - i); let s = 0; for (let j = i - r; j <= i + r; j++) s += y0[j]; return Math.max(s / (2 * r + 1), T(X[i], Z[i])); });
    const U = X.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), l = hyp(X[b] - X[a], Z[b] - Z[a]); return [(X[b] - X[a]) / l, (Z[b] - Z[a]) / l]; }), G = X.map((x, i) => T(x, Z[i])), C = Y.map((y, i) => y - G[i]);
    const side = (i, o) => [X[i] - U[i][1] * o, Z[i] + U[i][0] * o], solid = [], run = (a, b) => { for (let i = a; i < b; i += 6) { const j = Math.min(b, i + 6); solid.push([side(i, d.w), side(j, d.w), side(j, -d.w), side(i, -d.w)]); } };
    let a = -1; for (let i = 0; i < n; i++) { const on = C[i] > DECK.lip && C[i] < DECK.low; if (on && a < 0) a = i; if ((!on || i === n - 1) && a >= 0) { run(a, i); a = -1; } }
    const piers = []; if (d.piers) for (let i = 8; i < n; i += d.piers) if (C[i] >= DECK.low + .6) { piers.push(i); const o = (s, e) => [X[i] + U[i][0] * s - U[i][1] * e, Z[i] + U[i][1] * s + U[i][0] * e]; solid.push([o(-.7, -1.3), o(.7, -1.3), o(.7, 1.3), o(-.7, 1.3)]); }
    return { ...d, line: null, n, X, Z, Y, U, C, side, solid, piersAt: piers }; });
}
/** The highway barrier has to let cars onto the flyover. Cuts the strips where the bridge stands. */
export function openMedian(polys, decks) {
  const d = decks[0], a = d.U[0], b = d.U[d.n - 1], A = [d.X[0] - a[0] * 20, d.Z[0] - a[1] * 20], Bq = [d.X[d.n - 1] + b[0] * 20, d.Z[d.n - 1] + b[1] * 20];
  const cut = (P, q, n) => { const o = []; for (let i = 0; i < P.length; i++) { const s = P[i], e = P[(i + 1) % P.length], da = (s[0] - q[0]) * n[0] + (s[1] - q[1]) * n[1], db = (e[0] - q[0]) * n[0] + (e[1] - q[1]) * n[1]; if (da >= 0) o.push(s); if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); o.push([s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t]); } } return o; };
  return polys.flatMap(p => [cut(p, A, [-a[0], -a[1]]), cut(p, Bq, b)]).filter(p => p.length > 2);
}
