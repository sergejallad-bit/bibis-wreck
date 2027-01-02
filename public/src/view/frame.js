// The skeleton of a car: a lattice of nodes joined by some two thousand beams. A crash pushes the real shape of the
// obstacle into it; beams give, stay bent, and snap when stretched too far. The bodywork is skinned to the nodes.
const NX = 11, NY = 5, NZ = 5, N = NX * NY * NZ, id = (i, j, k) => (i * NY + j) * NZ + k;
const BEAMS = []; // [a, b] shared by every car: straight ones, and diagonals that resist shear
for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (let k = 0; k < NZ; k++) for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, -1, 0], [1, 0, 1], [1, 0, -1], [0, 1, 1], [0, 1, -1]]) { const x = i + a, y = j + b, z = k + c; if (x < NX && y >= 0 && y < NY && z >= 0 && z < NZ) BEAMS.push(id(i, j, k), id(x, y, z)); }
const NB = BEAMS.length / 2, AB = Uint16Array.from(BEAMS);
export const BEAM_COUNT = NB;

export class Frame {
  constructor(L, W, belt, top) {
    this.L = L; this.W = W; this.X = Float32Array.from({ length: NX }, (_, i) => -L - .06 + (2 * L + .12) * i / (NX - 1)); this.Y = [.12, belt * .55, belt, belt + (top - belt) * .5, top]; this.Z = Float32Array.from({ length: NZ }, (_, k) => -W - .04 + (2 * W + .08) * k / (NZ - 1));
    this.q = new Float32Array(N * 3); this.p = new Float32Array(N * 3); this.c = new Float32Array(N); this.im = new Float32Array(N); this.r0 = new Float32Array(NB); this.r = new Float32Array(NB); this.cut = new Uint8Array(NB); this.snapped = 0;
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (let k = 0; k < NZ; k++) this.q.set([this.X[i], this.Y[j], this.Z[k]], id(i, j, k) * 3);
    for (let e = 0; e < NB; e++) { const a = AB[e * 2] * 3, b = AB[e * 2 + 1] * 3; this.r0[e] = Math.hypot(this.q[a] - this.q[b], this.q[a + 1] - this.q[b + 1], this.q[a + 2] - this.q[b + 2]); } this.reset();
  }
  reset() { this.p.set(this.q); this.r.set(this.r0); this.cut.fill(0); this.c.fill(0); this.snapped = 0; this.bent = false; }
  /** inside(x, y, z, s): how far a point must move along (dx, dz) to leave the obstacle once that has advanced by s. Returns beams snapped. */
  hit(inside, dx, dz, depth, px, pz) {
    const { p, q, r, r0, cut, im } = this, was = (this.was ??= new Float32Array(N * 3)); was.set(p); let s = -.12, touch = false; for (; s < 1.7 && !touch; s += .07) for (let i = 0; i < N * 3 && !touch; i += 3) touch = inside(p[i], p[i + 1], p[i + 2], s) > 0; if (!touch) return 0; s -= .07;
    const R = .7 + depth, before = this.snapped; for (let n = 0, i = 0; n < N; n++, i += 3) { const d = Math.hypot(p[i] - px, p[i + 2] - pz), a = Math.abs(q[i]) / this.L, core = a < .34 && Math.abs(q[i + 2]) < this.W * .6 ? .3 : 1; im[n] = core * (d < R ? 1 : Math.max(0, 1 - (d - R) / 1.3)); if (d < R && n % 3 === 0) p[i + 1] += (Math.random() - .3) * depth * .12; }
    const K = 5 + Math.ceil(depth * 9); for (let step = 1; step <= K; step++) {
      const at = s + depth * step / K, press = () => { for (let i = 0; i < N * 3; i += 3) { const t = inside(p[i], p[i + 1], p[i + 2], at); if (t > 0) { const g = Math.min(t, .3, Math.max(0, depth + .15 - (p[i] - was[i]) * dx - (p[i + 2] - was[i + 2]) * dz)); p[i] += dx * g; p[i + 2] += dz * g; } if (p[i + 1] < .05) p[i + 1] = .05; } }; press();
      for (let it = 0; it < 3; it++) for (let e = 0; e < NB; e++) { if (cut[e]) continue; const A = AB[e * 2], B = AB[e * 2 + 1], w = im[A] + im[B]; if (w <= 0) continue; const a = A * 3, b = B * 3, X = p[b] - p[a], Y = p[b + 1] - p[a + 1], Z = p[b + 2] - p[a + 2], l = Math.sqrt(X * X + Y * Y + Z * Z) || .001, f = (l - r[e]) / l / w * .8, fa = f * im[A], fb = f * im[B]; p[a] += X * fa; p[a + 1] += Y * fa; p[a + 2] += Z * fa; p[b] -= X * fb; p[b + 1] -= Y * fb; p[b + 2] -= Z * fb; }
      press(); for (let e = 0; e < NB; e++) { if (cut[e]) continue; const a = AB[e * 2] * 3, b = AB[e * 2 + 1] * 3, l = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), k = l / r[e] - 1; if (k > .45) { cut[e] = 1; this.snapped++; } else if (k > .03 || k < -.03) r[e] = Math.min(r0[e] * 1.5, Math.max(r0[e] * .34, r[e] + (l - r[e]) * .65)); }
      this.hold(was);
    }
    this.bent = true; this.squeeze(); return this.snapped - before;
  }
  /** Metal crumples into the car, it never runs away from it: a node that slid along a wall once pulled a spike several metres long. */
  hold(was) {
    const { p, q } = this, X = this.L + .32, Z = this.W + .3, Y = this.Y[NY - 1] + .25, mx = this.L * .55, mz = this.W * .95, lim = (v, a, b) => (v < a ? a : v > b ? b : v);
    for (let i = 0; i < N * 3; i += 3) { if (!Number.isFinite(p[i] + p[i + 1] + p[i + 2])) { p[i] = was[i]; p[i + 1] = was[i + 1]; p[i + 2] = was[i + 2]; } p[i] = lim(p[i], Math.max(-X, q[i] - mx), Math.min(X, q[i] + mx)); p[i + 1] = lim(p[i + 1], .05, Y); p[i + 2] = lim(p[i + 2], Math.max(-Z, q[i + 2] - mz), Math.min(Z, q[i + 2] + mz)); }
  }
  /** Where the metal got shorter it has to go somewhere: that number drives the folds. */
  squeeze() { const { p, c } = this; for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (let k = 0; k < NZ; k++) { let l = 0, o = 0; for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + x, K = k + z; if (I < 0 || I >= NX || K < 0 || K >= NZ) continue; const a = id(i, j, k) * 3, b = id(I, j, K) * 3; l += Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]); o += Math.hypot(this.q[a] - this.q[b], this.q[a + 2] - this.q[b + 2]); } c[id(i, j, k)] = Math.max(0, 1 - l / o); } }
  /** Which cell of the lattice each corner of a mesh sits in, worked out once per model. */
  bind(pos) {
    const n = pos.length / 3, cell = new Uint16Array(n), w = new Float32Array(n * 3), find = (A, v) => { let i = 0; while (i < A.length - 2 && v > A[i + 1]) i++; return [i, Math.min(1, Math.max(0, (v - A[i]) / (A[i + 1] - A[i])))]; };
    for (let v = 0; v < n; v++) { const [i, a] = find(this.X, pos[v * 3]), [j, b] = find(this.Y, pos[v * 3 + 1]), [k, c] = find(this.Z, pos[v * 3 + 2]); cell[v] = id(i, j, k); w[v * 3] = a; w[v * 3 + 1] = b; w[v * 3 + 2] = c; } return { cell, w };
  }
  /** Displacement of one bound corner, written to o as [x, y, z, squeeze]. */
  sample(skin, v, o) {
    const n = skin.cell[v], a = skin.w[v * 3], b = skin.w[v * 3 + 1], c = skin.w[v * 3 + 2], { p, q } = this; let X = 0, Y = 0, Z = 0, S = 0;
    for (let e = 0; e < 8; e++) { const m = n + (e & 1 ? NY * NZ : 0) + (e & 2 ? NZ : 0) + (e & 4 ? 1 : 0), f = (e & 1 ? a : 1 - a) * (e & 2 ? b : 1 - b) * (e & 4 ? c : 1 - c), i = m * 3; X += (p[i] - q[i]) * f; Y += (p[i + 1] - q[i + 1]) * f; Z += (p[i + 2] - q[i + 2]) * f; S += this.c[m] * f; } o[0] = X; o[1] = Y; o[2] = Z; o[3] = S;
  }
}
/** The true shape of whatever was hit, seen from the damaged car, so that metal folds around corners and bumpers. */
export function obstacle(c, e, d, match, W) {
  const B = e.p ? { x: e.p[0], z: e.p[1], h: e.p[2], g: e.p[3] } : c.b, co = Math.cos(B.h), si = Math.sin(B.h); /* online the crash is told a moment later, with the places it happened at */ if (e.cause === 'wall') return (x, y, z, s) => { const X = x - d[0] * s, Z = z - d[1] * s; return -W.distSolid(B.x + X * co - Z * si, B.z + X * si + Z * co, B.g + .5) + .02; };
  if (e.cause === 'pole') { const R = .16; return (x, y, z, s) => { const X = x - e.l[0] - d[0] * (s - R), Z = z - e.l[1] - d[1] * (s - R), a = X * d[0] + Z * d[1], b = X * d[1] - Z * d[0]; return Math.abs(b) < R + .1 && a > -R ? Math.max(0, R * 1.5 - Math.abs(b) * .5 - a) : 0; }; }
  const o = e.by && match.byId[e.by]; if (e.cause !== 'ram' || !o) return undefined; const O = e.q ? { x: e.q[0], z: e.q[1], h: e.q[2] } : o.b, gx = O.x - B.x, gz = O.z - B.z, ox = gx * co + gz * si, oz = -gx * si + gz * co, h = O.h - B.h, a = Math.cos(h), n = Math.sin(h), { hl, hw, ht } = o.spec, u = d[0] * a + d[1] * n, w = -d[0] * n + d[1] * a;
  return (x, y, z, s) => { if (y > ht) return 0; const X = x - ox - d[0] * s, Z = z - oz - d[1] * s, p = X * a + Z * n, q = -X * n + Z * a, L = hl - .22 * (q / hw) ** 4; if (Math.abs(p) > L || Math.abs(q) > hw) return 0; const tu = Math.abs(u) > .05 ? (Math.sign(u) * L - p) / u : 9, tw = Math.abs(w) > .05 ? (Math.sign(w) * hw - q) / w : 9; return Math.min(tu, tw); };
}
