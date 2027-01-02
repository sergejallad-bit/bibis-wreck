// Curved bodywork. A car body is a smooth solid described by a formula; its skin is meshed once, and windows, doors,
// wheel arches and seams are then cut out of that skin, so that everything follows the same curve.
import * as THREE from 'three';

export const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };
export const all = (k, ...v) => { let a = v[0]; for (let i = 1; i < v.length; i++) a = smax(a, v[i], k); return a; };
/** Smooth curve through points sorted by x, without overshoot. */
export function curve(p) {
  const n = p.length, d = [], m = []; for (let i = 0; i + 1 < n; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0])); for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t; return p[i][1] * (2 * t3 - 3 * t2 + 1) + h * m[i] * (t3 - 2 * t2 + t) + p[i + 1][1] * (3 * t2 - 2 * t3) + h * m[i + 1] * (t3 - t2); };
}
/** Signed distance to a convex outline with soft corners. */
export function outline(p, r = .05) {
  const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length, E = p.map((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, c = nx * a[0] + ny * a[1]; if (nx * cx + ny * cy > c) { nx = -nx; ny = -ny; c = -c; } return [nx, ny, c]; });
  return (x, y) => { let v = -1e9; for (const [a, b, c] of E) v = v < -1e8 ? a * x + b * y - c : smax(v, a * x + b * y - c, r * 2); return v; };
}
const onSide = (p, r, z = .3) => { const f = outline(p, r); return (x, y, Z) => [f(x, y), z - Math.abs(Z)]; }, onEnd = (p, r, x0) => { const f = outline(p, r), s = Math.sign(x0) || 1; return (x, y, z) => [f(z, y), (x0 - x) * s]; };
const onPair = (p, r, x0) => { const f = outline(p, r), s = Math.sign(x0) || 1; return (x, y, z) => [f(Math.abs(z), y), (x0 - x) * s]; }, onTop = (p, r) => { const f = outline(p, r); return (x, y, z, a, b) => [f(x, z), .45 - b]; };
export { onSide, onEnd, onPair, onTop };
export const disc = (x0, y0, R, z = .3) => (x, y, Z) => [Math.hypot(x - x0, y - y0) - R, z - Math.abs(Z)];

/** Skin of the solid F < 0 as a list of triangles, each corner [x, y, z, nx, ny, nz]. */
function net(F, [x0, x1, y0, y1, zm], h) {
  const [hx, hy, hz] = Array.isArray(h) ? h : [h, h, h], nx = Math.ceil((x1 - x0) / hx) + 3, ny = Math.ceil((y1 - y0) / hy) + 3, nz = Math.ceil(2 * zm / hz) + 3, X = i => x0 + (i - 1) * hx, Y = j => y0 + (j - 1) * hy, Z = k => (k - (nz - 1) / 2) * hz, V = new Float32Array(nx * ny * nz), id = (i, j, k) => (i * ny + j) * nz + k;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) V[id(i, j, k)] = F(X(i), Y(j), Z(k));
  const e = .003, grad = (x, y, z) => [(F(x + e, y, z) - F(x - e, y, z)) / (2 * e), (F(x, y + e, z) - F(x, y - e, z)) / (2 * e), (F(x, y, z + e) - F(x, y, z - e)) / (2 * e)], vert = new Map();
  for (let i = 0; i + 1 < nx; i++) for (let j = 0; j + 1 < ny; j++) for (let k = 0; k + 1 < nz; k++) {
    let m = 0; const c = []; for (let q = 0; q < 8; q++) { const v = V[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; c.push(v); if (v < 0) m |= 1 << q; } if (m === 0 || m === 255) continue; let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) if ((c[a] < 0) !== (c[b] < 0)) { const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    x = X(i) + x / n * hx; y = Y(j) + y / n * hy; z = Z(k) + z / n * hz; for (let s = 0; s < 4; s++) { const f = F(x, y, z), g = grad(x, y, z), l = g[0] * g[0] + g[1] * g[1] + g[2] * g[2] || 1, t = Math.max(-.05, Math.min(.05, f / l)); x -= g[0] * t; y -= g[1] * t; z -= g[2] * t; } const g = grad(x, y, z), l = Math.hypot(...g) || 1; vert.set(id(i, j, k), [x, y, z, g[0] / l, g[1] / l, g[2] / l]);
  }
  const T = [], quad = (a, b, c, d, flip) => { [a, b, c, d] = [a, b, c, d].map(q => vert.get(q)); if (!a || !b || !c || !d) return; if (flip) [b, d] = [d, b]; const D = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) + .3 * Math.hypot(p[3] - q[3], p[4] - q[4], p[5] - q[5]); if (D(a, c) < D(b, d)) T.push([a, b, c], [a, c, d]); else T.push([a, b, d], [b, c, d]); };
  for (let i = 1; i + 1 < nx; i++) for (let j = 1; j + 1 < ny; j++) for (let k = 1; k + 1 < nz; k++) { const v = V[id(i, j, k)] < 0; if (v !== V[id(i + 1, j, k)] < 0) quad(id(i, j - 1, k - 1), id(i, j, k - 1), id(i, j, k), id(i, j - 1, k), !v); if (v !== V[id(i, j + 1, k)] < 0) quad(id(i - 1, j, k - 1), id(i - 1, j, k), id(i, j, k), id(i, j, k - 1), !v); if (v !== V[id(i, j, k + 1)] < 0) quad(id(i - 1, j - 1, k), id(i, j - 1, k), id(i, j, k), id(i - 1, j, k), !v); }
  return T;
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const peak = v => Array.isArray(v) ? Math.max(...v) : v, grow = (f, d) => (...p) => { const v = f(...p); return Array.isArray(v) ? v.map(a => a - d) : v - d; };
/** Splits triangles along f = 0: [inside, outside]. An f with several values means inside all of them, which keeps corners sharp. */
export function cut(T, f) {
  if (!T.length) return [[], []]; const q = f(...T[0][0]); if (Array.isArray(q)) { let I = T, O = []; for (let i = 0; i < q.length; i++) { const [a, b] = cut(I, (...p) => f(...p)[i]); I = a; O = O.concat(b); } return [I, O]; }
  const I = [], O = []; for (const t of T) {
    const v = t.map(p => f(...p)), n = (v[0] <= 0) + (v[1] <= 0) + (v[2] <= 0); if (n === 3) { I.push(t); continue; } if (n === 0) { O.push(t); continue; } const A = [], B = [];
    for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], x = v[i], y = v[(i + 1) % 3]; (x <= 0 ? A : B).push(a); if ((x <= 0) !== (y <= 0)) { let s = x / (x - y), p = mix(a, b, s); const w = f(...p); if ((w <= 0) === (x <= 0)) s += (1 - s) * (w / (w - y) || 0); else s *= x / (x - w) || 0; p = mix(a, b, Math.min(.999, Math.max(.001, s))); A.push(p); B.push(p); } }
    for (const [P, L] of [[A, I], [B, O]]) for (let i = 2; i < P.length; i++) L.push([P[0], P[i - 1], P[i]]);
  } return [I, O];
}
const C = new THREE.Color();
/** Hands finished triangles to the kit. off: how far to lift them off the surface. */
export function emit(k, T, mat, color, part = 'body', off = 0, move = null) {
  if (mat === 'paint') for (const f of [(x, y, z, a, b, c) => Math.abs(b) - Math.abs(a), (x, y, z, a, b, c) => Math.abs(b) - Math.abs(c), (x, y, z, a, b, c) => Math.abs(c) - Math.abs(a) * .9]) { const [i, o] = cut(T, f); T = i.concat(o); } // where the picture changes from side to top or end
  if (!T.length) return; const n = T.length * 9, p = new Float32Array(n), q = new Float32Array(n), c = new Float32Array(n), uv = new Float32Array(T.length * 6), fn = typeof color === 'function' ? color : null; if (!fn) C.set(color); let i = 0;
  for (const t of T) { if (fn) C.set(fn((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3)); for (const v of t) { for (let j = 0; j < 3; j++) { p[i + j] = v[j] + v[3 + j] * off + (move ? move[j] : 0); q[i + j] = v[3 + j]; } c[i] = C.r; c[i + 1] = C.g; c[i + 2] = C.b; i += 3; } }
  const g = new THREE.BufferGeometry(); for (const [key, a, s] of [['position', p, 3], ['normal', q, 3], ['color', c, 3], ['uv', uv, 2]]) g.setAttribute(key, new THREE.BufferAttribute(a, s)); if (mat === 'paint' && k.uvOf) k.uvOf(g); ((k.groups[part] ??= {})[mat] ??= []).push(g);
}
const sides = (T, f) => { const [R, L] = cut(T, (x, y, z) => -z); f(R, 1); f(L, -1); };
export class Skin {
  constructor(k, F, B, h) { this.k = k; this.F = F; this.T = net(F, B, h); }
  drop(f) { this.T = cut(this.T, f)[1]; return this; }
  take(f) { const [a, b] = cut(this.T, f); this.T = b; return a; }
  /** A window: pane set back into the body, rubber seal and, on old cars, a chrome frame. part: name, or a pair [left, right]. */
  glass(f, part, { seal = .018, chrome = 0, tint = '#141b1f', open = 0 } = {}) {
    const g = this.take(f), ring = this.take(grow(f, seal)); emit(this.k, ring, 'trim', '#0d0d0e'); if (chrome) emit(this.k, this.take(grow(f, seal + chrome)), 'chrome', '#d5d8da', 'body', .006);
    if (Array.isArray(part)) sides(g, (T, s) => { if (!(open & (s > 0 ? 2 : 1))) emit(this.k, T, 'glass', tint, part[s > 0 ? 1 : 0], -.014); }); else if (!open) emit(this.k, g, 'glass', tint, part, -.014); return this;
  }
  seam(f, w = .006, color = '#15130f') { emit(this.k, this.take((...p) => Math.abs(peak(f(...p))) - w), 'trim', color, 'body', -.004); return this; }
  /** A piece that can come off, with a seam around it and something dark behind it. */
  panel(f, part, { under = .035, mat = 'paint', color = '#fff' } = {}) { this.seam(f); const t = this.take(f), one = (T, p) => { emit(this.k, T, 'trim', '#1c1a18', 'body', -under); emit(this.k, T, mat, color, p); }; if (Array.isArray(part)) sides(t, (T, s) => one(T, part[s > 0 ? 1 : 0])); else one(t, part); return this; }
  /** Lays a strip of something on the surface without cutting it. */
  lay(f, off, mat, color, part = 'body') { const t = cut(this.T, f)[0]; if (Array.isArray(part)) sides(t, (T, s) => emit(this.k, T, mat, color, part[s > 0 ? 1 : 0], off)); else emit(this.k, t, mat, color, part, off); return this; }
  swap(f, off, mat, color, part = 'body') { emit(this.k, this.take(f), mat, color, part, off); return this; }
  /** Wheel arch with a rolled lip and a dark liner. */
  arch(x, y, R, W, { lip = .028, out = .014, color = '#fff', mat = 'paint', z = .5 } = {}) {
    this.drop(disc(x, y, R, z)); emit(this.k, this.take((a, b, c) => [Math.hypot(a - x, b - y) - R - lip, z - Math.abs(c), y - .12 - b]), mat, color, 'body', out); const T = [], n = 14, w0 = W - .36, rim = (X, Y) => { let a = .3, b = W; for (let i = 0; i < 9; i++) { const c = (a + b) / 2; if (this.F(X, Y, c) < 0) a = c; else b = c; } return a < .32 ? W - .06 : a - .004; };
    for (const s of [1, -1]) for (let i = 0; i < n; i++) { const P = [i, i + 1].map(j => { const a = -.25 + (Math.PI + .5) * j / n; return [Math.cos(a), Math.sin(a)]; }), v = (q, z) => [x + P[q][0] * R, y + P[q][1] * R, s * z, -P[q][0], -P[q][1], 0], a = v(0, w0), b = v(1, w0), c = v(1, rim(x + P[1][0] * R, y + P[1][1] * R)), d = v(0, rim(x + P[0][0] * R, y + P[0][1] * R)); if (s > 0) T.push([a, b, c], [a, c, d]); else T.push([a, c, b], [a, d, c]); } emit(this.k, T, 'trim', '#0e0d0c'); return this;
  }
  paint(color = '#fff', mat = 'paint') { let T = this.T; for (const f of this.k.slices || []) { const [a, b] = cut(T, f); T = a.concat(b); } emit(this.k, T, mat, color); this.T = []; return this; }
}
/** Pushes a section [[out, y], ...] (counter-clockwise) along a path [[x, z], ...]: bumpers, rails, gutters. */
export function sweep(k, path, sec, mat, color, part = 'body') {
  const n = path.length, N = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if (nx * p[0] + nz * p[1] * .8 < 0) { nx = -nx; nz = -nz; } return [nx, nz]; }), T = [];
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j < sec.length; j++) { const [o0, y0] = sec[j], [o1, y1] = sec[(j + 1) % sec.length], l = Math.hypot(o1 - o0, y1 - y0), no = (y1 - y0) / l, ny = -(o1 - o0) / l, v = (q, o, y) => [path[q][0] + N[q][0] * o, y, path[q][1] + N[q][1] * o, N[q][0] * no, ny, N[q][1] * no], a = v(i, o0, y0), b = v(i + 1, o0, y0), c = v(i + 1, o1, y1), d = v(i, o1, y1); for (const t of [[a, b, c], [a, c, d]]) { const [p, r, s] = t, ux = r[0] - p[0], uy = r[1] - p[1], uz = r[2] - p[2], wx = s[0] - p[0], wy = s[1] - p[1], wz = s[2] - p[2], dot = (uy * wz - uz * wy) * p[3] + (uz * wx - ux * wz) * p[4] + (ux * wy - uy * wx) * p[5]; T.push(dot < 0 ? [p, s, r] : t); } }
  for (const [i, s] of [[0, -1], [n - 1, 1]]) { const a = path[i], b = path[i ? i - 1 : 1], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, d = [(a[0] - b[0]) / l, 0, (a[1] - b[1]) / l], v = sec.map(([o, y]) => [a[0] + N[i][0] * o, y, a[1] + N[i][1] * o, ...d]); for (let j = 2; j < v.length; j++) T.push([v[0], v[j - 1], v[j]], [v[0], v[j], v[j - 1]]); void s; } emit(k, T, mat, color, part);
}
/** Outline of a bumper seen from above: back along the side, round the corner, and bowed across the end. dir: 1 front, -1 rear. */
export function wrap(dir, xs, xe, W, r = .14, bow = .05) { const h = [[xs, W]]; for (let i = 0; i <= 5; i++) { const a = i / 5 * 1.45; h.push([xe - bow - r + Math.sin(a) * r, W - r + Math.cos(a) * r]); } for (let i = 1; i <= 3; i++) { const z = (W - r) * (1 - i / 3); h.push([xe - bow * (z / W) ** 2, z]); } return [...h, ...h.slice(0, -1).reverse().map(([x, z]) => [x, -z])].map(([x, z]) => [x * dir, z]); }
