// Real-looking greenery: leaf cards around soft volumes, one texture for bark and leaves so that a tree is one draw.
import * as THREE from 'three';
import { rng } from '../sim/util.js';
import { canvas, tex, soften } from './textures.js';

let MAT; export function leafMat() {
  if (MAT) return MAT; const S = 512, [c, g] = canvas(S, S), R = rng(12); g.clearRect(0, 0, S, S);
  for (let i = 0; i < 210; i++) { const a = R() * 6.28, r = 205 * Math.sqrt(R()), x = 232 + Math.cos(a) * r, y = 268 + Math.sin(a) * r * .95, l = 17 + R() * 17, w = l * (.36 + R() * .16), t = i / 210; g.save(); g.translate(x, y); g.rotate(a + (R() - .5) * 1.8); const v = 120 + t * 105 + R() * 30; g.fillStyle = `rgb(${v * .96},${v},${v * .82})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w * 1.5, l, 0); g.quadraticCurveTo(0, w * 1.5, -l, 0); g.fill(); g.strokeStyle = 'rgba(40,50,20,.4)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); }
  g.fillStyle = '#fff'; g.fillRect(448, 0, 64, 64); const t = tex(c, true, false); return (MAT = soften(new THREE.MeshStandardMaterial({ map: t, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, roughness: .82 }), { px: 512, cut: .42, gain: 1.25, near: [2, 7] }));
}
const Cc = new THREE.Color();
class Plant {
  constructor(seed) { this.R = rng(seed); this.p = []; this.n = []; this.u = []; this.c = []; }
  limb(a, b, r0, r1, col) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), k = 7, v = new THREE.Vector3(); Cc.set(col); const at = (i, e) => { const t = i / k * 6.2832; v.set(Math.cos(t), 0, Math.sin(t)).applyQuaternion(q); const r = e ? r1 : r0, o = e ? b : a; return [[o[0] + v.x * r, o[1] + v.y * r, o[2] + v.z * r], [v.x, v.y, v.z]]; }; for (let i = 0; i < k; i++) { const A = at(i, 0), B = at(i + 1, 0), C = at(i + 1, 1), D = at(i, 1), s = .75 + this.R() * .4; for (const [p, n] of [A, C, B, A, D, C]) { this.p.push(...p); this.n.push(...n); this.u.push(.94, .94); this.c.push(Cc.r * s, Cc.g * s, Cc.b * s); } } }
  /** n leaf cards on and in an ellipsoid. */
  puff(x, y, z, rx, ry, rz, n, size, cols) { const R = this.R; for (let i = 0; i < n; i++) { const a = R() * 6.2832, h = R() * 2 - 1, q = Math.sqrt(1 - h * h), d = .62 + .4 * Math.sqrt(R()), nx = q * Math.cos(a), ny = h, nz = q * Math.sin(a), px = x + nx * rx * d, py = y + ny * ry * d, pz = z + nz * rz * d, s = size * (.7 + R() * .6), t = new THREE.Vector3(R() - .5, R() - .5, R() - .5).normalize(), N = new THREE.Vector3(nx + (R() - .5) * 1.2, ny + .25 + (R() - .5), nz + (R() - .5) * 1.2).normalize(), U = new THREE.Vector3().crossVectors(N, t).normalize(), V = new THREE.Vector3().crossVectors(N, U); Cc.set(cols[(R() * cols.length) | 0]); const sh = (.5 + .5 * (ny * .5 + .5)) * (.55 + .5 * d) * (.8 + R() * .35), nn = new THREE.Vector3(nx, ny + .35, nz).normalize(); for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { this.p.push(px + U.x * s * e / 2 + V.x * s * f / 2, py + U.y * s * e / 2 + V.y * s * f / 2, pz + U.z * s * e / 2 + V.z * s * f / 2); this.n.push(nn.x, nn.y, nn.z); this.u.push(.455 + e * .41, .47 + f * .4); this.c.push(Cc.r * sh, Cc.g * sh, Cc.b * sh); } } }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g; }
}
export const GREEN = ['#5d7a2e', '#6f8c38', '#4c6a2a', '#7e9a45', '#58742f'], DARK = ['#4a662c', '#3f5a28', '#5a7433'];
/** The ficus of every Beirut pavement: pale forked trunk, heavy uneven crown that hangs over the road. */
export function streetTree(seed, far = 0) {
  const P = new Plant(seed), R = P.R, n = far ? .4 : 1, z = far ? 1.5 : 1, bark = '#9a8f7e', f = [.1 + R() * .15, 1.75 + R() * .3, (R() - .5) * .2]; P.limb([0, 0, 0], [f[0] * .2, .9, .05], .19, .15, bark); P.limb([f[0] * .2, .9, .05], f, .15, .14, bark);
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + R() * .7, m = [f[0] + Math.cos(a) * .65, 3 + R() * .3, f[2] + Math.sin(a) * .65]; P.limb(f, m, .1, .07, bark); for (let j = 0; j < 3; j++) { const b = a + (j - 1) * .8, r = 1.35 + R() * .95, e = [f[0] + Math.cos(b) * r, 3.9 + R() * 1.5, f[2] + Math.sin(b) * r]; P.limb(m, e, .055, .02, bark); P.puff(e[0], e[1], e[2], .85 + R() * .35, .6 + R() * .3,  .85 + R() * .35, 36 * n, .6 * z, j % 2 ? GREEN : DARK); P.puff(e[0] * 1.3, e[1] - .55, e[2] * 1.3, .5, .4, .5, 9 * n, .5 * z, GREEN); } }
  P.puff(f[0], 5.3, f[2], 1.35, .85, 1.35, 70 * n, .64 * z, GREEN); P.puff(f[0], 4.3, f[2], 1.5, .7, 1.5, 34 * n, .7 * z, DARK); return P.geo();
}
export function gardenTree(seed) { const P = new Plant(seed), R = P.R; P.limb([0, 0, 0], [.1, 2.6, 0], .2, .13, '#6b5a48'); for (let i = 0; i < 6; i++) { const a = i * 1.05 + R(), e = [Math.cos(a) * (1 + R() * .7), 3.4 + R() * 1.7, Math.sin(a) * (1 + R() * .7)]; P.limb([.1, 2.5, 0], e, .09, .03, '#6b5a48'); P.puff(e[0], e[1], e[2], 1.1, .85, 1.1, 26, 1.0, i % 2 ? GREEN : DARK); } P.puff(0, 4.8, 0, 1.4, 1.1, 1.4, 40, 1.05, GREEN); return P.geo(); }
export function bush(seed, cols = GREEN) { const P = new Plant(seed), R = P.R; for (let i = 0; i < 4; i++) P.puff((i - 1.5) * .55 + (R() - .5) * .3, .1 + R() * .3, .15 + (R() - .5) * .4, .55, .45, .45, 17, .58, i % 2 ? cols : GREEN); return P.geo(); }
/** Climber that falls from a balcony or a wall. */
export function climber(seed, cols) { const P = new Plant(seed), R = P.R; for (let i = 0; i < 5; i++) P.puff((R() - .5) * 1.1, -i * .32, .1 + R() * .15, .5 - i * .05, .3, .2, 11, .46, i % 3 ? GREEN : cols); return P.geo(); }
export function potPlant(seed) { const P = new Plant(seed); P.puff(0, .5, 0, .24, .32, .24, 15, .36, GREEN); return P.geo(); }
