// The two bridges: a flyover along the highway, and one that passes the balconies of Medawar Street over Pasteur Street.
import * as THREE from 'three';
import { pool, GLOWS } from './sky.js';
import { WORLD as W, DECK } from '../sim/world.js';
import { rng, hyp } from '../sim/util.js';
import { groundTextures, text } from './textures.js';
import { noise } from './street.js';

/** Triangles with colour and metres as texture coordinates. */
class Strip {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  quad(a, b, c, d, n, col, uv) { uv ||= [[a[0] + a[2], a[1]], [b[0] + b[2], b[1]], [c[0] + c[2], c[1]], [d[0] + d[2], d[1]]]; for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...[a, b, c, d][i]); this.n.push(...n); this.c.push(...col); this.u.push(uv[i][0] / 5, uv[i][1] / 5); } }
  mesh(scene, mat, cast) { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'bridge'; scene.add(m); return m; }
}
/** Concrete that has seen thirty winters: streaks below the edge, soot near the ground. */
function concrete() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .93, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.tN = { value: noise() }; s.vertexShader = 'varying vec3 vW, vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vO = normal;');
    s.fragmentShader = 'varying vec3 vW, vO; uniform sampler2D tN;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float h = vW.x * .83 + vW.z * .61, side = 1. - step(.7, abs(vO.y)); float n1 = texture2D(tN, vec2(h, vW.y) * .05).r, n2 = texture2D(tN, mix(vW.xz, vec2(h, vW.y), side) * .3).r, st = texture2D(tN, vec2(h * .4, vW.y * .02)).r; diffuseColor.rgb *= .72 + n1 * .6 + (n2 - .3) * .55; diffuseColor.rgb *= mix(vec3(1.), vec3(.62, .57, .5), smoothstep(.32, .44, st) * side * .8);
        float j = abs(fract(h / 2.4) - .5) * 2.4; diffuseColor.rgb *= 1. - .25 * side * (1. - smoothstep(.01, .05, j)) * (1. - smoothstep(.02, .2, fwidth(h))); }`); }; return m;
}
/** A closed bridge carries on behind the barrier, over the river, so that the road does not end in the air. */
function beyond(d, e) {
  const n = d.count, i0 = e ? n - 1 : 0, s = e ? 1 : -1, [ux, uz] = d.U[i0], k = 190, q = { ...d, a: 'x', b: 'x', count: k, X: [], Z: [], Y: [], U: [], C: [], G: [], open: [], piersAt: [], ghost: true };
  for (let i = 0; i < k; i++) { q.X.push(d.X[i0] + ux * s * i); q.Z.push(d.Z[i0] + uz * s * i); q.Y.push(d.Y[i0] - i * i * .00012); q.U.push([ux * s, uz * s]); q.G.push(W.land(q.X[i], q.Z[i])); q.C.push(q.Y[i] - q.G[i]); q.open.push(false); if (i % 24 === 12) q.piersAt.push(i); }
  q.side = (i, o) => [q.X[i] - q.U[i][1] * o, q.Z[i] + q.U[i][0] * o]; return q;
}
export function bridges(scene, inst) {
  const G = groundTextures.cache ??= groundTextures(), lamps = [], UP = [0, 1, 0], glow = new Strip(), jersey = [];
  const asphalt = new THREE.MeshStandardMaterial({ map: G.asphalt, normalMap: G.asphaltN, vertexColors: true, roughness: .9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -30 }), grey = concrete(), steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .5, side: THREE.DoubleSide });
  const C = [.62, .58, .5], K = [.5, .47, .41], A = [1, 1, 1], white = [5.2, 5, 4.4], yellow = [6.5, 4.6, 1];
  const all = []; for (const d of W.decks) { all.push(d); if (d.a === 'c') all.push(beyond(d, 0)); if (d.b === 'c') all.push(beyond(d, 1)); }
  for (const d of all) { let con = new Strip(), road = new Strip(), rail = new Strip(); const flush = () => { for (const [S, m, c] of [[con, grey, true], [road, asphalt, false], [rail, steel, true]]) if (S.p.length) S.mesh(scene, m, c); con = new Strip(); road = new Strip(); rail = new Strip(); };
    const n0 = d.count, at = (i, o, y) => { const [x, z] = d.side(i, o); return [x, d.Y[i] + y, z]; }, N = i => { const a = Math.max(0, i - 1), b = Math.min(n0 - 1, i + 1), s = (d.Y[b] - d.Y[a]) / (b - a), l = hyp(s, 1); return [-d.U[i][0] * s / l, 1 / l, -d.U[i][1] * s / l]; }, step = 2;
    /* another bridge at the same height takes over here, so there is no wall in between */ const joined = (i, o) => { if (d.ghost) return false; const [x, z] = d.side(i, o); /* open to the eye only where a car fits through: no wall where the road goes on, a wall where two roads only nearly touch */ { const s = Math.sign(o); let lo = 9, pinch = false; for (let q = -.6; q < 4.5; q += .3) { const [X, Z] = d.side(i, s * (d.w + q)), r = W.dist(X, Z, d.Y[i] + .3); if (r < lo) lo = r; else if (r > lo + 1 && lo < .95) { pinch = true; break; } if (r < -1) break; } const [X, Z] = d.side(i, s * (d.w + .15)); if (pinch || W.dist(X, Z, d.Y[i] + .3) < .25) return false; } return W.decks.some(e => { if (e === d) return false; for (let k = 0; k < e.count; k += 2) if (Math.abs(e.X[k] - x) < e.w + 1 && Math.abs(e.Z[k] - z) < e.w + 1 && hyp(e.X[k] - x, e.Z[k] - z) < e.w + .35 && Math.abs(e.Y[k] - d.Y[i]) < .7) return true; return false; }); };
    for (let i = 0; i < n0 - 1; i += step) {
      if (i && i % 160 === 0) flush();
      const j = Math.min(n0 - 1, i + step), w = d.w, n = N(i), L = i, M = j, q = d.U[i], out = [-q[1], 0, q[0]], inn = [q[1], 0, -q[0]], up = d.C[i] >= DECK.lip || d.C[j] >= DECK.lip, down = d.C[i] < -DECK.lip || d.C[j] < -DECK.lip;
      const strip = (S, a, b, y, c) => S.quad(at(i, a, y), at(i, b, y), at(j, b, y), at(j, a, y), n, c, [[a, L], [b, L], [b, M], [a, M]]), J = [-1, 1].map(s => joined(i, s * (w + .5)) || joined(j, s * (w + .5)));
      if (d.under || up || i > 0 || d.a !== 'g') strip(road, -w, w, .03 + (d.id % 3) * .004, A);
      [-1, 1].forEach((s, k) => { if (!J[k]) strip(road, s * (w - .55) - .07, s * (w - .55) + .07, .045, s < 0 ? yellow : white); }); for (const o of w > 7 ? [-w / 2, 0, w / 2] : w > 5.5 ? [-w / 3, w / 3] : [0]) if (i % 9 < 3) strip(road, o - .07, o + .07, .045, white);
      if (i % 14 === 0 && d.C[i] > 2) { const e = (o, s) => { const p = at(i, o, .034); return [p[0] + q[0] * s, p[1], p[2] + q[1] * s]; }; con.quad(e(-w, 0), e(w, 0), e(w, .22), e(-w, .22), UP, [.1, .1, .1]); } // expansion joint: ta-dum
      if (d.under) { if (!down) continue; const op = d.open[i] && d.open[j], cov = !d.open[i] && !d.open[j];
        for (const s of [-1, 1]) { const o = s * w, b = s > 0 ? inn : out, y0 = op || !cov ? -d.C[i] : Math.min(-d.C[i], 5.1), y1 = op || !cov ? -d.C[j] : Math.min(-d.C[j], 5.1); con.quad(at(i, o, 0), at(j, o, 0), at(j, o, y1), at(i, o, y0), b, C); con.quad(at(i, s * (w - .02), 1.0), at(j, s * (w - .02), 1.0), at(j, s * (w - .02), 1.35), at(i, s * (w - .02), 1.35), b, [.75, .55, .1]);
          if (op) { const e = s * (w + .32), t0 = y0 + .95, t1 = y1 + .95; con.quad(at(i, o, y0), at(j, o, y1), at(j, o, t1), at(i, o, t0), b, C); con.quad(at(i, e, y0 - .3), at(j, e, y1 - .3), at(j, e, t1), at(i, e, t0), s > 0 ? out : inn, C); con.quad(at(i, o, t0), at(j, o, t1), at(j, e, t1), at(i, e, t0), UP, [.7, .66, .58]); }
          if (cov && i % 8 < 2) glow.quad(at(i, s * (w - .9), 4.95), at(j, s * (w - .9), 4.95), at(j, s * (w - 1.2), 4.95), at(i, s * (w - 1.2), 4.95), [0, -1, 0], [3, 2.3, 1.2]); }
        if (cov) con.quad(at(i, w, 5), at(i, -w, 5), at(j, -w, 5), at(j, w, 5), [0, -1, 0], K); if (d.open[i] !== d.open[j] && -d.C[d.open[i] ? j : i] > 3) { // only the mouth of the tunnel, not the top of the ramp
          const k = d.open[i] ? j : i, s = d.open[i] ? -1 : 1; con.quad(at(k, -w, 4.6), at(k, w, 4.6), at(k, w, .95 - d.C[k]), at(k, -w, .95 - d.C[k]), [q[0] * s, 0, q[1] * s], C); con.quad(at(k, -w, 4.6), at(k, w, 4.6), at(k, w, 4.95), at(k, -w, 4.95), [q[0] * s, 0, q[1] * s], [.8, .6, .1]); }
        continue; }
      if (!up) continue;
      [-1, 1].forEach((s, k) => { if (J[k]) return; const o = s * w, O = s * (w + .28), y0 = d.C[i] < DECK.low ? -d.C[i] - .8 : -DECK.thick, y1 = d.C[j] < DECK.low ? -d.C[j] - .8 : -DECK.thick, f = s > 0 ? out : inn, b = s > 0 ? inn : out, side = (a, c, ya, yb, za, zb, n, col) => con.quad(at(i, a, ya), at(j, a, yb), at(j, c, zb), at(i, c, za), n, col);
        side(o, s * (w - .2), .9, .9, 0, 0, b, C); side(O, o, .9, .9, .9, .9, UP, C); side(O, O, y0, y1, .9, .9, f, C); side(s * (w + .4), O, -.16, -.16, .06, .06, f, C); side(s * (w + .4), O, -.16, -.16, -.16, -.16, [0, -1, 0], K); // wall with a splayed foot, and a drip edge
        rail.quad(at(i, s * (w + .1), 1.2), at(j, s * (w + .1), 1.2), at(j, s * (w + .1), 1.29), at(i, s * (w + .1), 1.29), b, [.34, .36, .37]); rail.quad(at(i, s * (w + .1), 1.29), at(j, s * (w + .1), 1.29), at(j, s * (w + .18), 1.29), at(i, s * (w + .18), 1.29), UP, [.4, .42, .43]);
        if (i % 4 === 0) { const a = at(i, s * (w + .14), .9), b2 = [a[0] + q[0] * .08, a[1], a[2] + q[1] * .08], t = p => [p[0], p[1] + .36, p[2]]; rail.quad(a, b2, t(b2), t(a), b, [.3, .32, .33]); } });
      if (d.C[i] >= DECK.low - 1) { con.quad(at(i, w + .28, -DECK.thick), at(i, -w - .28, -DECK.thick), at(j, -w - .28, -DECK.thick), at(j, w + .28, -DECK.thick), [0, -1, 0], K); for (const o of [-w * .62, 0, w * .62]) { for (const e of [-.3, .3]) con.quad(at(i, o + e, -DECK.thick - .55), at(j, o + e, -DECK.thick - .55), at(j, o + e, -DECK.thick), at(i, o + e, -DECK.thick), e > 0 ? out : inn, K); con.quad(at(i, o - .3, -DECK.thick - .55), at(j, o - .3, -DECK.thick - .55), at(j, o + .3, -DECK.thick - .55), at(i, o + .3, -DECK.thick - .55), [0, -1, 0], K); } }
    }
    if (!d.under) for (let i = 1; i < n0; i++) { const a = d.C[i - 1] < DECK.low, b = d.C[i] < DECK.low; if (a === b) continue; const q = d.U[i], s = a ? 1 : -1; con.quad(at(i, -d.w - .28, -d.C[i] - .5), at(i, d.w + .28, -d.C[i] - .5), at(i, d.w + .28, -.3), at(i, -d.w - .28, -.3), [q[0] * s, 0, q[1] * s], C); } // the end walls of the earth ramps
    for (const i of d.piersAt) { const q = d.U[i], h = Math.atan2(-q[1], q[0]), top = d.Y[i] - DECK.thick - .55, y = W.land(d.X[i], d.Z[i]) - (d.ghost ? 6 : 0), box = (w, H, t, yc) => { const g = new THREE.BoxGeometry(w, H, t).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, c = Math.cos(h), s = Math.sin(h); for (let k = 0; k < p.count; k++) { const X = p.getX(k), Z = p.getZ(k); con.p.push(d.X[i] + X * c + Z * s, yc + p.getY(k), d.Z[i] - X * s + Z * c); con.n.push(n.getX(k) * c + n.getZ(k) * s, n.getY(k), -n.getX(k) * s + n.getZ(k) * c); con.c.push(...C); con.u.push(0, 0); } };
      box(1.3, top - y, 2.4, (top + y) / 2); box(1.5, .7, d.w * 1.7, top - .35); box(1.55, .9, 2.7, y + .45); }
    flush();
    for (let i = 14; i < n0 - 10; i += 27) if (d.C[i] > 2) { const s = (i / 27 | 0) % 2 ? 1 : -1; if (joined(i, s * (d.w + .5))) continue; const [x, z] = d.side(i, s * (d.w + .15)); lamps.push([x, d.Y[i] + .8 - W.land(x, z), z, Math.atan2(-d.U[i][1], d.U[i][0]) + (s > 0 ? Math.PI / 2 : -Math.PI / 2)]); }
    if (!d.ghost) for (const [e, k] of [[0, d.a], [1, d.b]]) { const i = e ? n0 - 1 : 0; if (k === 'g' && !d.under && hyp(d.X[i] - d.X[n0 - 1 - i], d.Z[i] - d.Z[n0 - 1 - i]) > 60) signs(scene, d, e); if (k === 'c' || k === 'p') { for (let o = -d.w + 1.2; o < d.w; o += 2.4) { const [x, z] = d.side(i, o); jersey.push([x, d.Y[i] - W.land(x, z), z, Math.atan2(-d.U[i][1], d.U[i][0]) + Math.PI / 2]); } if (k === 'c') closed(scene, d, i, e ? -1 : 1); } }
  }
  if (glow.p.length) { const tube = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); GLOWS.push([tube, 1, 1.1]); glow.mesh(scene, tube, false); }
  const pole = new THREE.CylinderGeometry(.05, .08, 5.4, 7); pole.translate(0, 2.7, 0); inst(pole, new THREE.MeshStandardMaterial({ color: '#767b7c', roughness: .6, metalness: .3 }), lamps, null, true); const arm = new THREE.BoxGeometry(1.5, .07, .07); arm.translate(.7, 5.4, 0); inst(arm, new THREE.MeshStandardMaterial({ color: '#767b7c', roughness: .6 }), lamps, null, false, 200); const head = new THREE.BoxGeometry(.6, .1, .24); head.translate(1.4, 5.36, 0); { const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.25, .75) }); GLOWS.push([lit, .4, 1.8]); inst(head, lit, lamps, null, false, 200); for (const l of lamps) pool(l[0] + Math.cos(l[3]) * 1.4, l[2] - Math.sin(l[3]) * 1.4, 14, [1, .7, .38], .9); }
  return jersey;
}
const AR = { 'Charles Helou Viaduct': 'جسر شارل حلو', 'Port Ramp': 'المرفأ', 'Port Bridge': 'جسر المرفأ', 'River Bridge': 'جسر النهر', 'Corniche Ramp': 'كورنيش النهر', 'River Ramp': 'كورنيش النهر', 'Armenia Bridge': 'جسر برج حمود' };
const std = (c, r = .6) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: .2 });
/** The far bank is not part of the game. The sign says so. */
function closed(scene, d, i, s) { const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.9), new THREE.MeshStandardMaterial({ map: text(['الطريق مسكرة', 'TARI2 MSAKKRA. RJA3.'], 900, 285, '#c8342a', '#fff', '900 $px Lalezar, Tahoma, Arial'), roughness: .6, side: THREE.DoubleSide })); m.position.set(d.X[i], d.Y[i] + 2.5, d.Z[i]); m.rotation.y = Math.atan2(d.U[i][0] * s, d.U[i][1] * s); scene.add(m); for (const k of [-2.6, 2.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.12, 3.4, .12), std('#7c8386')), [x, z] = d.side(i, k); p.position.set(x, d.Y[i] + 1.7, z); p.castShadow = true; scene.add(p); } }
/** You cannot miss the way up: the name of the bridge over its entrance, and striped ends. */
function signs(scene, d, e) {
  let q = e ? d.count - 7 : 6; for (let k = 0; k < 60 && d.C[q] < DECK.lip + .1; k++) q += e ? -1 : 1; // the posts stand where the parapet has begun, never in the mouth of a street
  const front = (AR.cache ??= {})[d.n] ??= text([AR[d.n] || d.n, d.n.toUpperCase() + '  ↑'], 1024, 340, '#0e5f3a', '#fff', '900 $px Lalezar, Tahoma, Arial');
  const i = e ? d.count - 1 : 0, s = e ? -1 : 1, [ux, uz] = d.U[i], g = new THREE.Group(), W0 = d.w + .35; g.position.set(d.X[q], d.Y[q], d.Z[q]); g.rotation.y = Math.atan2(-uz * s, ux * s); // x runs up the bridge
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, steel = std('#7c8386', .5); for (const k of [-1, 1]) add(new THREE.BoxGeometry(.26, 7.4, .26), steel, 0, 3.4, k * W0); add(new THREE.BoxGeometry(.2, .2, W0 * 2), steel, 0, 7, 0); add(new THREE.BoxGeometry(.2, .2, W0 * 2), steel, 0, 5.4, 0);
  const H = 2.2, B = H * 1024 / 340; add(new THREE.BoxGeometry(.14, H + .2, B + .2), std('#565d5f', .6), -.12, 6.2, 0); const p = new THREE.Mesh(new THREE.PlaneGeometry(B, H), new THREE.MeshStandardMaterial({ map: front, roughness: .5, emissive: '#ffffff', emissiveMap: front, emissiveIntensity: .18 })); p.position.set(-.2, 6.2, 0); p.rotation.y = -Math.PI / 2; g.add(p); for (let k = -2; k <= 2; k++) add(new THREE.BoxGeometry(.1, H + .2, .12), steel, .0, 6.2, k * B / 4.3);
  for (const k of [-1, 1]) for (let j = 0; j < 4; j++) add(new THREE.BoxGeometry(.5, .25, .32), std(j % 2 ? '#1c1c1c' : '#e0ab1f'), .2, .12 + j * .25 - .1, k * W0); scene.add(g);
}
