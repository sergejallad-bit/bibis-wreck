// The two bridges: a flyover along the highway, and one that passes the balconies of Medawar Street over Pasteur Street.
import * as THREE from 'three';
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
export function bridges(scene, inst) {
  const con = new Strip(), road = new Strip(), rail = new Strip(), G = groundTextures.cache ??= groundTextures(), R = rng(77), lamps = [], UP = [0, 1, 0];
  const C = [.62, .58, .5], K = [.5, .47, .41], A = [1, 1, 1], white = [5.2, 5, 4.4], yellow = [6.5, 4.6, 1];
  for (const d of W.decks) {
    const at = (i, o, y) => { const [x, z] = d.side(i, o); return [x, d.Y[i] + y, z]; }, N = i => { const a = Math.max(0, i - 1), b = Math.min(d.n - 1, i + 1), s = (d.Y[b] - d.Y[a]) / (b - a), l = hyp(s, 1); return [-d.U[i][0] * s / l, 1 / l, -d.U[i][1] * s / l]; }, step = 2;
    for (let i = 0; i < d.n - 1; i += step) {
      const j = Math.min(d.n - 1, i + step), w = d.w, n = N(i), L = i, M = j, q = d.U[i], out = [-q[1], 0, q[0]], inn = [q[1], 0, -q[0]];
      const strip = (S, a, b, y, c) => S.quad(at(i, a, y), at(i, b, y), at(j, b, y), at(j, a, y), n, c, [[a, L], [b, L], [b, M], [a, M]]);
      strip(road, -w, w, .012, A); // asphalt
      for (const s of [-1, 1]) strip(road, s * (w - .55) - .06, s * (w - .55) + .06, .022, white); if (i % 8 < 4) strip(road, -.08, .08, .022, yellow);
      if (i % 14 === 0 && d.C[i] > 2) { const e = (o, s) => { const p = at(i, o, .024); return [p[0] + q[0] * s, p[1], p[2] + q[1] * s]; }; con.quad(e(-w, 0), e(w, 0), e(w, .22), e(-w, .22), UP, [.1, .1, .1]); } // expansion joint: ta-dum
      if (d.C[i] < DECK.lip && d.C[j] < DECK.lip) continue;
      for (const s of [-1, 1]) { const o = s * w, O = s * (w + .28), y0 = d.C[i] < DECK.low ? -d.C[i] - .8 : -DECK.thick, y1 = d.C[j] < DECK.low ? -d.C[j] - .8 : -DECK.thick, f = s > 0 ? out : inn, b = s > 0 ? inn : out, side = (a, c, ya, yb, za, zb, n, col) => con.quad(at(i, a, ya), at(j, a, yb), at(j, c, zb), at(i, c, za), n, col);
        side(o, s * (w - .2), .9, .9, 0, 0, b, C); side(O, o, .9, .9, .9, .9, UP, C); side(O, O, y0, y1, .9, .9, f, C); side(s * (w + .4), O, -.16, -.16, .06, .06, f, C); side(s * (w + .4), O, -.16, -.16, -.16, -.16, [0, -1, 0], K); // wall with a splayed foot, and a drip edge
        for (const h of [1.06, 1.26]) { rail.quad(at(i, s * (w + .1), h), at(j, s * (w + .1), h), at(j, s * (w + .1), h + .07), at(i, s * (w + .1), h + .07), b, [.34, .36, .37]); rail.quad(at(i, s * (w + .1), h + .07), at(j, s * (w + .1), h + .07), at(j, s * (w + .18), h + .07), at(i, s * (w + .18), h + .07), UP, [.4, .42, .43]); }
        if (i % 4 === 0) { const a = at(i, s * (w + .14), .9), b2 = [a[0] + q[0] * .08, a[1], a[2] + q[1] * .08], t = p => [p[0], p[1] + .42, p[2]]; rail.quad(a, b2, t(b2), t(a), b, [.3, .32, .33]); } }
      if (d.C[i] >= DECK.low - 1) { con.quad(at(i, w + .28, -DECK.thick), at(i, -w - .28, -DECK.thick), at(j, -w - .28, -DECK.thick), at(j, w + .28, -DECK.thick), [0, -1, 0], K); for (const o of [-w * .62, 0, w * .62]) for (const e of [-.3, .3]) con.quad(at(i, o + e, -DECK.thick - .55), at(j, o + e, -DECK.thick - .55), at(j, o + e, -DECK.thick), at(i, o + e, -DECK.thick), e > 0 ? out : inn, K); for (const o of [-w * .62, 0, w * .62]) con.quad(at(i, o - .3, -DECK.thick - .55), at(j, o - .3, -DECK.thick - .55), at(j, o + .3, -DECK.thick - .55), at(i, o + .3, -DECK.thick - .55), [0, -1, 0], K); }
    }
    for (let i = 1; i < d.n; i++) { const a = d.C[i - 1] < DECK.low, b = d.C[i] < DECK.low; if (a === b) continue; const q = d.U[i], s = a ? 1 : -1; con.quad(at(i, -d.w - .28, -d.C[i] - .5), at(i, d.w + .28, -d.C[i] - .5), at(i, d.w + .28, -.3), at(i, -d.w - .28, -.3), [q[0] * s, 0, q[1] * s], C); } // the end walls of the earth ramps
    for (const i of d.piersAt) { const q = d.U[i], h = Math.atan2(-q[1], q[0]), top = d.Y[i] - DECK.thick - .55, y = W.land(d.X[i], d.Z[i]), box = (w, H, t, yc, mat = con) => { const g = new THREE.BoxGeometry(w, H, t).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, c = Math.cos(h), s = Math.sin(h); for (let k = 0; k < p.count; k++) { const X = p.getX(k), Z = p.getZ(k); mat.p.push(d.X[i] + X * c + Z * s, yc + p.getY(k), d.Z[i] - X * s + Z * c); mat.n.push(n.getX(k) * c + n.getZ(k) * s, n.getY(k), -n.getX(k) * s + n.getZ(k) * c); mat.c.push(...C); mat.u.push(0, 0); } };
      box(1.3, top - y, 2.4, (top + y) / 2); box(1.5, .7, d.w * 1.7, top - .35); box(1.55, .9, 2.7, y + .45); for (let k = 0; k < 4; k++) { const g = [[-.68, 0], [.68, 0]]; void g; } }
    for (let i = 14; i < d.n - 10; i += 26) if (d.C[i] > 2) for (const s of d.n > 150 ? [1, -1] : [(i / 26 | 0) % 2 ? 1 : -1]) { const [x, z] = d.side(i, s * (d.w + .15)); lamps.push([x, d.Y[i] + .8 - W.land(x, z), z, Math.atan2(-d.U[i][1], d.U[i][0]) + (s > 0 ? Math.PI / 2 : -Math.PI / 2)]); }
    signs(scene, d);
  }
  const asphalt = new THREE.MeshStandardMaterial({ map: G.asphalt, normalMap: G.asphaltN, vertexColors: true, roughness: .9, side: THREE.DoubleSide }); road.mesh(scene, asphalt, false); con.mesh(scene, concrete(), true); rail.mesh(scene, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .5, side: THREE.DoubleSide }), true);
  const pole = new THREE.CylinderGeometry(.05, .08, 5.4, 7); pole.translate(0, 2.7, 0); inst(pole, new THREE.MeshStandardMaterial({ color: '#767b7c', roughness: .6, metalness: .3 }), lamps, null, true); const arm = new THREE.BoxGeometry(1.5, .07, .07); arm.translate(.7, 5.4, 0); inst(arm, new THREE.MeshStandardMaterial({ color: '#767b7c', roughness: .6 }), lamps, null, false, 200); const head = new THREE.BoxGeometry(.6, .1, .24); head.translate(1.4, 5.36, 0); inst(head, new THREE.MeshStandardMaterial({ color: '#a9adab', roughness: .5 }), lamps, null, false, 200); void R;
}
/** You cannot miss the way up: a big sign over each end, arrows on the road, and the truth about the opening date. */
function signs(scene, d) {
  const std = (c, r = .6) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: .2 }), fly = d.piers > 0, front = text(fly ? ['جسر الهوا', 'THE FLYOVER  ↑', 'finally open'] : ['جسر البلكون', 'BALCONY BRIDGE  ↑', 'wave to the neighbours'], 1024, 420, '#0e5f3a', '#fff', '900 $px Lalezar, Tahoma, Arial'), arrow = text(['▲', '▲'], 256, 512, null, '#ffffff', '900 $px Arial');
  for (const e of [0, 1]) {
    const i = e ? d.n - 1 : 0, s = e ? -1 : 1, [ux, uz] = d.U[i], g = new THREE.Group(), q = e ? Math.max(0, d.n - 1 - 4) : 4, W0 = d.w + .35; g.position.set(d.X[q], d.Y[q], d.Z[q]); g.rotation.y = Math.atan2(-uz * s, ux * s); // x runs up the bridge
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, steel = std('#7c8386', .5); for (const k of [-1, 1]) add(new THREE.BoxGeometry(.26, 7.4, .26), steel, 0, 3.4, k * W0); add(new THREE.BoxGeometry(.2, .2, W0 * 2), steel, 0, 7, 0); add(new THREE.BoxGeometry(.2, .2, W0 * 2), steel, 0, 5.2, 0);
    const H = 2.7, B = H * 1024 / 420; add(new THREE.BoxGeometry(.14, H + .2, B + .2), std('#d9dcd8'), -.12, 6.1, 0); const p = new THREE.Mesh(new THREE.PlaneGeometry(B, H), new THREE.MeshStandardMaterial({ map: front, roughness: .5, emissive: '#ffffff', emissiveMap: front, emissiveIntensity: .18 })); p.position.set(-.2, 6.1, 0); p.rotation.y = -Math.PI / 2; g.add(p);
    for (const k of [-1, 1]) for (let j = 0; j < 4; j++) add(new THREE.BoxGeometry(.5, .25, .32), std(j % 2 ? '#1c1c1c' : '#e0ab1f'), .2, .12 + j * .25 - .1, k * W0); // striped ends that even a taxi driver can see
    const a = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.2), new THREE.MeshBasicMaterial({ map: arrow, transparent: true, opacity: .75, color: '#f1e6c8', depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 })); a.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); const Q = new THREE.Group(), x = d.X[i] - ux * s * 7, z = d.Z[i] - uz * s * 7; Q.position.set(x, W.land(x, z) + .05, z); Q.rotation.y = g.rotation.y; Q.add(a); scene.add(Q); scene.add(g);
  }
}
