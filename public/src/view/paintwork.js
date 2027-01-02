// What is on the paint: liveries, sun, dust, rust, scratches. One picture per car, seen from the side, the top and both ends.
import { TOUCH } from './device.js';
import * as THREE from 'three';
import { canvas } from './textures.js';
import { rng } from '../sim/util.js';

const SZ = 1.35; // half width reserved for the top and for each end, in metres
/** Sizes of the picture of one car; L half length, H height. */
export const sheet = (L, H) => { const l = L + .12, h = H + .1, S = Math.min(330, 1760 / (2 * l)) * (TOUCH ? .7 : 1); return { l, h, S, w: Math.ceil(2 * l * S), t: Math.ceil((2 * h + SZ) * S) }; };
/** Flat projection from the nearest of side, top, front and rear. */
export const mapper = (L, H) => { const { l, h, S, w, t } = sheet(L, H); return g => {
  const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv.array; for (let i = 0, k = 0; i < p.length; i += 9, k += 6) { const a = n[i] + n[i + 3] + n[i + 6], b = n[i + 1] + n[i + 4] + n[i + 7], c = Math.abs(n[i + 2] + n[i + 5] + n[i + 8]), side = c >= Math.abs(a) * .9 && c >= Math.abs(b), top = !side && Math.abs(b) > Math.abs(a);
    for (let j = 0; j < 3; j++) { const x = p[i + j * 3], y = p[i + j * 3 + 1], z = Math.abs(p[i + j * 3 + 2]), X = side || top ? x + l : a > 0 ? z : z + SZ, Y = side ? h - y : top ? h + z : 2 * h + SZ - y; u[k + j * 2] = X * S / w; u[k + j * 2 + 1] = 1 - Y * S / t; } } }; };

const cache = {};
/** draw(side, top, front, rear): each takes a function (g, u) => … working in metres. wear: 0 showroom, 1 has seen everything. */
export function carPaint(key, L, H, base, wear, xs, draw, matte) {
  if (cache[key]) return cache[key]; const { l, h, S, w, t } = sheet(L, H), [c, g] = canvas(w, t), q = .5, [c2, g2] = canvas(Math.ceil(w * q), Math.ceil(t * q)), R = rng(key.length * 77 + key.charCodeAt(0) * 13 + key.charCodeAt(key.length - 1));
  g.fillStyle = base; g.fillRect(0, 0, w, t); g2.fillStyle = matte ? 'rgb(255,170,0)' : 'rgb(255,82,0)'; g2.fillRect(0, 0, c2.width, c2.height);
  const view = (k, A) => (f, both) => { for (const [G, m] of both ? [[g, 1], [g2, q]] : [[g, 1]]) { G.save(); G.setTransform(A[0] * m, 0, 0, A[3] * m, A[4] * m, A[5] * m); G.beginPath(); G.rect(...k); G.clip(); f(G, G === g2); G.restore(); } };
  const V = { side: view([-l, 0, 2 * l, h], [S, 0, 0, -S, l * S, h * S]), top: view([-l, 0, 2 * l, SZ], [S, 0, 0, S, l * S, h * S]), front: view([0, 0, SZ, h], [S, 0, 0, -S, 0, (2 * h + SZ) * S]), rear: view([0, 0, SZ, h], [S, 0, 0, -S, SZ * S, (2 * h + SZ) * S]) };
  if (draw) draw(V, g, R);
  // sun, dust and rust
  const col = (G, rough, c, a) => { G.fillStyle = rough ? `rgba(0,${c === 'rust' ? 245 : 190},0,${a})` : c === 'rust' ? `rgba(${92 + R() * 40 | 0},${44 + R() * 16 | 0},${20 + R() * 10 | 0},${a})` : c === 'dust' ? `rgba(150,128,98,${a})` : `rgba(58,48,38,${a})`; };
  const blob = (G, x, y, r, n = 9) => { G.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * 6.283, k = r * (.55 + R() * .6); G[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * k * 1.35, y + Math.sin(a) * k); } G.fill(); };
  const spot = (v, f) => { const seed = R() * 1e9; for (let i = 0; i < 1; i++) V[v]((G, r) => f(G, r), true); void seed; };
  for (const v of ['side', 'front', 'rear']) spot(v, (G, r) => { for (let i = 0; i < 26; i++) { const y = .15 + i * .03; col(G, r, 'mud', (.03 + .1 * wear) * (1 - i / 26)); G.fillRect(-l, 0, 2 * l, y + .1); } for (let i = 0; i < 60 * wear + 8; i++) { col(G, r, 'dust', .03 + R() * .05 * (wear + .2)); blob(G, -l + R() * 2 * l, R() * h * .8, .05 + R() * .28); } });
  spot('side', (G, r) => { for (const x of xs) for (let i = 0; i < 26; i++) { col(G, r, 'mud', .1 * (wear + .15)); blob(G, x - .35 - R() * .55, .2 + R() * .5, .02 + R() * .12); } for (let i = 0; i < 70 * wear; i++) { col(G, r, 'mud', .05 + R() * .06); const x = -l + R() * 2 * l, y = .5 + R() * (h - .6), d = .1 + R() * .5; G.fillRect(x, y - d, .006 + R() * .012, d); } });
  spot('top', (G, r) => { for (let i = 0; i < 90 * wear + 10; i++) { col(G, r, 'dust', .03 + .05 * wear * R()); blob(G, -l + R() * 2 * l, R() * SZ, .06 + R() * .3); } });
  const n = wear * wear * 46 | 0; if (wear > .2) { spot('side', (G, r) => { for (let i = 0; i < n * 1.7; i++) { const near = R() < .6, x = near ? xs[(R() * xs.length) | 0] + (R() < .5 ? -1 : 1) * (.42 + R() * .22) : -l + R() * 2 * l, y = near ? .25 + R() * .45 : R() < .6 ? .24 + R() * .14 : .4 + R() * h * .7, s = .008 + R() * R() * .05; col(G, r, 'rust', .75); blob(G, x, y, s); col(G, r, 'rust', .16); G.fillRect(x - s * .5, y - s * 7, s, s * 7); blob(G, x, y, s * 1.9); } }); for (const v of ['top', 'front', 'rear']) spot(v, (G, r) => { for (let i = 0; i < n * .6; i++) { col(G, r, 'rust', .6); blob(G, v === 'top' ? -l + R() * 2 * l : R() * SZ, v === 'top' ? R() * SZ : .3 + R() * h * .7, .006 + R() * R() * .035); } }); }
  spot('side', (G, r) => { G.lineWidth = .004; for (let i = 0; i < 24 * wear; i++) { G.strokeStyle = r ? 'rgba(60,200,0,.6)' : R() < .5 ? 'rgba(235,230,220,.35)' : 'rgba(40,36,32,.4)'; const x = -l + R() * 2 * l, y = .4 + R() * .7; G.beginPath(); G.moveTo(x, y); G.lineTo(x + (R() - .5) * 1.2, y + (R() - .5) * .07); G.stroke(); } });
  const T = (cv, srgb) => { const x = new THREE.CanvasTexture(cv); if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; }, map = T(c, true), k = T(c2, false);
  return (cache[key] = new THREE.MeshPhysicalMaterial({ map, vertexColors: true, roughness: 1, roughnessMap: k, metalness: .08, clearcoat: matte ? .08 : 1 - wear * .45, clearcoatMap: k, clearcoatRoughness: .08 + wear * .22, envMapIntensity: 1 }));
}
