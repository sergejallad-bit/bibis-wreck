// What belongs to the roads themselves: painted lines, highway barriers, sign gantries, footbridges,
// road closures at the edge of the map, and the street names, in Arabic and French like the real ones.
import * as THREE from 'three';
import { CITY } from '../data/city.js';
import { WORLD as W } from '../sim/world.js';
import { pace } from '../sim/ground.js';
import { hyp, clamp, rng } from '../sim/util.js';
import { canvas, tex, text } from './textures.js';
import { noise } from './street.js';

const HW = CITY.roads.filter(r => r.c === 'highway' || r.c === 'ramp');
const near = new Map(), put = (m, x, z, v, s) => { const k = Math.floor(x / s) + ',' + Math.floor(z / s); (m.get(k) || m.set(k, []).get(k)).push(v); };
for (const r of CITY.roads) pace(r.p, 3, (x, z) => put(near, x, z, { x, z, r }, 20));
/** Every road whose surface covers this place, except one. */
const covered = (x, z, not, grow = -.4) => { const a = Math.floor(x / 20), b = Math.floor(z / 20); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of near.get((a + i) + ',' + (b + j)) || []) if (q.r !== not && hyp(q.x - x, q.z - z) < q.r.w + grow) return true; return false; };
/** The street you are in: the nearest named road. */
export function streetAt(x, z) { let b = null, m = 1e9; const c = Math.floor(x / 20), d = Math.floor(z / 20); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of near.get((c + i) + ',' + (d + j)) || []) { const l = hyp(q.x - x, q.z - z) - q.r.w * .6; if (q.r.n && l < m) { m = l; b = q.r; } } return m < 6 ? b : null; }

class Tiles { // triangles in 160 m tiles
  constructor() { this.t = new Map(); }
  quad(a, b, c, d, n, uv, col) { const k = Math.floor(a[0] / 160) + ',' + Math.floor(a[2] / 160); let t = this.t.get(k); if (!t) this.t.set(k, (t = { p: [], n: [], u: [], c: [] })); for (const i of [0, 1, 2, 0, 2, 3]) { t.p.push(...[a, b, c, d][i]); t.n.push(...n); t.u.push(...uv[i]); t.c.push(...col); } }
  build(scene, mat, name, cast = false) { for (const t of this.t.values()) { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', t.p, 3], ['normal', t.n, 3], ['uv', t.u, 2], ['color', t.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); } }
}
const WHITE = [.86, .83, .74], YELLOW = [.82, .58, .12], UP = [0, 1, 0], UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

/** Lines are thin strips that lie on the asphalt, worn through here and there. */
function lines(scene) {
  const T = new Tiles(), g = (x, z) => [x, W.land(x, z) + .03, z], ok = (x, z) => W.dist(x, z) > .25;
  const run = (r, o, wd, dash, col, test = true) => { let s = 0, last = null; pace(r.p, 1.5, (x, z, y, ux, uz) => { const X = x - uz * o, Z = z + ux * o, p = [X, Z, ux, uz]; if (last) { const l = hyp(X - last[0], Z - last[1]), on = !dash || (s % (dash[0] + dash[1])) < dash[0]; s += l; if (on && l < 4 && ok(X, Z) && (!test || !covered(X, Z, r))) { const h = wd / 2; T.quad(g(last[0] - last[3] * h, last[1] + last[2] * h), g(X - uz * h, Z + ux * h), g(X + uz * h, Z - ux * h), g(last[0] + last[3] * h, last[1] - last[2] * h), UP, UV, col); } } last = p; }); };
  for (const r of CITY.roads) { if (r.c === 'highway') { const w = r.w - .55, L = r.w > 7 ? [-r.w / 2, 0, r.w / 2] : [-r.w / 3, r.w / 3]; run(r, w, .2, null, WHITE); run(r, -w, .2, null, r.o ? YELLOW : WHITE); for (const o of L) run(r, o, .17, [3, 6], WHITE); } else if (r.c === 'ramp') { run(r, r.w - .5, .16, null, WHITE); run(r, .5 - r.w, .16, null, WHITE); } else if (/^Armenia|Arménie/.test(r.n)) run(r, 0, .16, [2.4, 3], WHITE); }
  // zebra crossings where a street meets another one
  const done = []; for (const r of CITY.roads) if (r.c === 'side' || r.c === 'main') for (const e of [0, 1]) { const P = e ? [...r.p].reverse() : r.p; let s = 0, at = null; pace(P, 1, (x, z, y, ux, uz) => { if (++s === 9) at = [x, z, ux, uz]; }); if (!at || done.some(q => hyp(q[0] - at[0], q[1] - at[1]) < 40)) continue; const [x, z, ux, uz] = at; if (covered(x, z, r, .6)) continue; done.push(at); for (let j = -5; j <= 5; j++) { const a = x - uz * j * .95, b = z + ux * j * .95; if (W.dist(a, b) < 1.8) continue; const q = (s, o) => g(a + ux * s - uz * o, b + uz * s + ux * o); T.quad(q(-1.4, .25), q(1.4, .25), q(1.4, -.25), q(-1.4, -.25), UP, UV, WHITE); } }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); m.onBeforeCompile = s => { s.uniforms.tN = { value: noise() }; s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;'); s.fragmentShader = 'varying vec3 vW; uniform sampler2D tN;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ float a = texture2D(tN, vW.xz * .4).r, b = texture2D(tN, vW.xz * .03).r; diffuseColor.rgb *= .55 + a; diffuseColor.a *= .9 * smoothstep(.16, .32, a * .6 + b * .5); }'); };
  T.build(scene, m, 'lines');
}

/** The strips between the carriageways: concrete barriers, and palms where there is room. */
function medians(out) {
  const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  let n = 0; for (const P of CITY.median) { let a = P[0], b = P[0], best = 0; for (const p of P) for (const q of P) { const l = hyp(p[0] - q[0], p[1] - q[1]); if (l > best) { best = l; a = p; b = q; } } const ux = (b[0] - a[0]) / best, uz = (b[1] - a[1]) / best; let last = null;
    for (let s = .4; s < best; s += 2.35) { const x = a[0] + ux * s, z = a[1] + uz * s; let lo = 9, hi = -9; for (let o = -6; o <= 6; o += .1) if (inside(P, x - uz * o, z + ux * o)) { lo = Math.min(lo, o); hi = Math.max(hi, o); } if (hi < lo) { last = null; continue; } const o = (lo + hi) / 2, p = [x - uz * o, z + ux * o], ang = last ? Math.atan2(-(p[1] - last[1]), p[0] - last[0]) : Math.atan2(-uz, ux); last = p; if (W.deckAt(p[0], p[1], 1, W.land(...p) + .5)) continue;
      if (hi - lo > 2.6) { for (const e of [lo + .4, hi - .4]) out.jersey.push([x - uz * e, 0, z + ux * e, ang]); if (n++ % 4 === 0 && !W.deckAt(p[0], p[1], 3)) out.palms.push([p[0], 0, p[1]]); } else out.jersey.push([p[0], 0, p[1], ang]); } }
}

/** Nearest highway place to a given x, and how far the asphalt reaches on both sides. */
function across(x, z) { let b = null, m = 1e9; for (const r of HW) if (r.c === 'highway') pace(r.p, 2, (X, Z, y, ux, uz) => { const d = hyp(X - x, (Z - z) * .5); if (d < m) { m = d; b = { x: X, z: Z, ux, uz, r }; } }); if (b.ux < 0) { b.ux = -b.ux; b.uz = -b.uz; } const go = s => { let t = 0; while (t < 46 && W.distSolid(b.x - b.uz * t * s, b.z + b.ux * t * s) > .6) t += .5; return t; }; b.R = go(1); b.L = go(-1); return b; }
function gantries(scene, far) {
  const std = (c, m = 0, r = .6) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), steel = std('#8f979c', .5, .45), box = (g, m, w, h, d, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, group = b => { const g = new THREE.Group(), o = (b.R - b.L) / 2, x = b.x - b.uz * o, z = b.z + b.ux * o; g.position.set(x, W.land(x, z), z); g.rotation.y = Math.atan2(-b.uz, b.ux) - Math.PI / 2; scene.add(far(g, 450)); return [g, (b.R + b.L) / 2]; };
  const J = [[['طرابلس  TRIPOLI', 'iza mech 3aj2a'], ['DOWNTOWN', 's2al 7ada']], [['LEFT LANE', 'lal a7bab'], ['RIGHT LANE', 'parking']], [['MAR MIKHAEL', 'more bars than walls'], ['MOUNTAINS', 'where it is cooler']], [['SHWAY SHWAY', '3am nemza7'], ['TOLL', 'emotional only']]], bg = '#0e6b3f';
  [[-560, -80], [60, -115], [520, -318], [960, -230], [1330, -140]].forEach(([x, z], i) => { const b = across(x, z), [g, w] = group(b); if (w < 7 || W.deckAt(b.x, b.z, 12)) { scene.remove(g); return; } for (const e of [-1, 1]) box(g, steel, .4, 9.4, .4, e * (w - .3), 4.7, 0); box(g, steel, w * 2, .35, .35, 0, 9.2, 0); box(g, steel, w * 2, .2, .2, 0, 8.5, 0); const q = Math.min(9, w * .85); J[i % 4].forEach((t, j) => { const X = (j ? 1 : -1) * w * .48, tx = text(t, 768, 300, bg, '#fff', '900 $px Lalezar, Arial'), h = q * .39; box(g, std('#cfd5d2'), q + .3, h + .3, .16, X, 9.2, 0); for (const f of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(q, h), new THREE.MeshStandardMaterial({ map: tx, roughness: .5 })); p.position.set(X, 9.2, f * .1); if (f < 0) p.rotation.y = Math.PI; g.add(p); } }); });
  // Two real footbridges: the only people here who look both ways.
  const con = std('#cdbf9f', 0, .9), red = std('#b8443a', .1, .5); [[615, -310, ['SHOUF YAMIN, SHOUF CHMEL,', 'W RKOD']], [1165, -180, ['MAMNOU3 EL SIYARAT', '(7atta siyartak)']]].forEach(([x, z, t]) => { const b = across(x, z), [g, w0] = group(b), w = w0 + .6; box(g, con, w * 2 + 3, .45, 2.8, 0, 6.6, 0); for (const f of [1, -1]) { for (const y of [7.2, 7.95]) box(g, red, w * 2 + 3, .1, .08, 0, y, f * 1.3); for (let X = -w; X <= w; X += 1.9) box(g, red, .08, 1.2, .08, X, 7.4, f * 1.3); } for (const e of [-1, 1]) { box(g, con, 1.2, 6.6, 2.2, e * (w + .5), 3.3, 0); for (let i = 0; i < 17; i++) box(g, con, 1.7, .39, .5, e * (w + 2), .2 + i * .39, e * (9.4 - i * .5)); } for (const f of [1, -1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(13, 2), new THREE.MeshStandardMaterial({ map: text(t, 1300, 200, '#efe3c6', '#9b2b22', '900 $px Lalezar, Arial'), roughness: .8 })); q.position.set(0, 7.55, f * 1.38); if (f < 0) q.rotation.y = Math.PI; g.add(q); } });
}

/** Blue enamel plates with the real street names. */
function names(scene) {
  const list = [], idx = new Map(), R = rng(12); for (const r of CITY.roads) { if (!r.n || r.c === 'highway' || r.c === 'ramp') continue; let L = 0; pace(r.p, 1, () => L++); if (L < 20) continue; for (const e of [0, 1]) { let s = 0, at = null; pace(e ? [...r.p].reverse() : r.p, 1, (x, z, y, ux, uz) => { if (++s === 11) at = [x, z, ux, uz]; }); if (!at) continue; const [x, z, ux, uz] = at; if (covered(x, z, r, 1) || list.some(q => q.n === r.n && hyp(q.x - x, q.z - z) < 90)) continue; let p = null; for (const o of R() < .5 ? [1, -1] : [-1, 1]) { let t = 0; while (t < 10 && W.dist(x - uz * o * t, z + ux * o * t) > .75) t += .2; if (t > 2 && t < 10 && !W.deckAt(x - uz * o * t, z + ux * o * t, 1)) { p = [x - uz * o * t, z + ux * o * t]; break; } } if (!p) continue; if (!idx.has(r.n)) idx.set(r.n, [idx.size, r.a || '']); list.push({ n: r.n, x: p[0], z: p[1], ux, uz, i: idx.get(r.n)[0] }); } }
  const N = idx.size, rows = Math.ceil(N / 4), [c, g] = canvas(2048, rows * 150); g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [n, [i, a]] of idx) { const X = (i % 4) * 512, Y = (i >> 2) * 150; g.fillStyle = '#1b3f78'; g.fillRect(X, Y, 512, 150); g.strokeStyle = '#e9ecef'; g.lineWidth = 5; g.strokeRect(X + 9, Y + 9, 494, 132); g.fillStyle = '#f3f4f2'; const fit = (t, s, y, f) => { do g.font = f.replace('$', s); while (g.measureText(t).width > 460 && (s -= 2) > 10); g.fillText(t, X + 256, Y + y); }; fit(a || n, 62, a ? 52 : 75, '700 $px "Readex Pro", Tahoma, Arial'); if (a) fit(n, 40, 110, '600 $px "Readex Pro", Arial'); }
  const T = new Tiles(), P = new Tiles(), w = .85, h = .25, G = [.3, .32, .33]; for (const q of list) { const y = W.land(q.x, q.z), u0 = (q.i % 4) / 4, v1 = 1 - (q.i >> 2) / rows, u1 = u0 + .25, v0 = v1 - 1 / rows, n = [-q.ux, 0, -q.uz], rx = q.uz, rz = -q.ux; for (const f of [1, -1]) { const a = (s, Y, d = .03) => [q.x + rx * s * f + n[0] * d * f, y + Y, q.z + rz * s * f + n[2] * d * f]; T.quad(a(-w, 2.55), a(w, 2.55), a(w, 2.55 + h * 2), a(-w, 2.55 + h * 2), n.map(v => v * f), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [1, 1, 1]); } for (let k = 0; k < 4; k++) { const a = k * 1.5708, b = a + 1.5708, r = .045, c = (t, Y) => [q.x + Math.cos(t) * r, y + Y, q.z + Math.sin(t) * r]; P.quad(c(b, 0), c(a, 0), c(a, 3.1), c(b, 3.1), [Math.cos(a + .785), 0, Math.sin(a + .785)], UV, G); } }
  T.build(scene, new THREE.MeshStandardMaterial({ map: tex(c, true, false), vertexColors: true, roughness: .35, emissive: '#fff', emissiveIntensity: .05 }), 'names'); P.build(scene, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .4, side: THREE.DoubleSide }), 'names');
  return list;
}
export function roads(scene, far) { lines(scene); gantries(scene, far); names(scene); }
export { medians };
