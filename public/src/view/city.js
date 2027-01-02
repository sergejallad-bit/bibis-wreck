// Builds Gemmayzeh and Mar Mikhael on the real street plan. Everything near the street is real geometry:
// recessed windows, open shops, balconies with life on them, tiled roofs, kerbs, stairs, the highway and the port.
import * as THREE from 'three';
import { CITY } from '../data/city.js';
import { WORLD as W, SHOPS, POTHOLE, CELL, FX, field } from '../sim/world.js';
import { rng, hyp, clamp } from '../sim/util.js';
import { pool, GLOWS, SIGNS } from './sky.js';
import { facadeAtlas, stoneBlocks, rollShutter, paperAtlas, groundTextures, signAtlas, louvre, plaster, roofTile, canvas, tex, text, soften } from './textures.js';
import { Face, lin, mul, S, LIFT } from './face.js';
import { Pack } from './pack.js';
import { bridges } from './bridges.js';
import { houses, infill, split, PLASTER, toHighway, wild } from './houses.js';
import { leafMat, gardenTree, bush, climber, potPlant } from './trees.js';
import { roads, medians } from './roads.js';
import { port, portHouses, isPort } from './port.js';
import { noise, poles, kerbs, ground2, streetLife } from './street.js';
export { KERB, kerb } from './street.js';

/** Small things far away are switched off; see lod() */
const LOD = [];
let shed = 0; export function lod(x, z, k = 1) { shed++; for (const o of LOD) { const d = hyp(o.x - x, o.z - z); o.m.visible = d < o.far * k && d >= (o.near || 0) * k; if (!o.drop) continue; if (o.m.visible) o.at = shed; else if (o.at && shed - o.at > 12 && d > o.far * k + 60) { o.at = 0; o.m.geometry.dispose(); } } }

/** Collects quads and triangles, split in tiles so that the camera only draws what it can see. */
class Batch {
  constructor(mat, opt = {}) { this.mat = mat; this.tiles = new Map(); this.opt = opt; }
  tile(x, z) { const q = this.opt.tile || 80, a = Math.floor(x / q), b = Math.floor(z / q), k = a * 4096 + b; let t = this.tiles.get(k); if (!t) this.tiles.set(k, (t = new Pack((a + .5) * q, (b + .5) * q, this.opt))); return t; }
  quad(a, b, c, d, n, uv, col) {
    if (this.opt.fine && Math.min(hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]), hyp(d[0] - a[0], d[1] - a[1], d[2] - a[2])) < .24) return this.opt.fine.quad(a, b, c, d, n, uv, col); // mouldings: too thin to see from far or to throw a shadow
    const t = this.tile(a[0], a[2]), y = LIFT.y, B = this.opt.base ? y : null, whole = this.opt.uv === 1, u = whole ? 0 : Math.floor(Math.min(uv[0], uv[2])), v = whole ? 0 : Math.floor(Math.min(uv[1], uv[3]));
    t.vert(a[0], a[1] + y, a[2], n, col, uv[0] - u, uv[1] - v, B); t.vert(b[0], b[1] + y, b[2], n, col, uv[2] - u, uv[1] - v, B); t.vert(c[0], c[1] + y, c[2], n, col, uv[2] - u, uv[3] - v, B); t.vert(d[0], d[1] + y, d[2], n, col, uv[0] - u, uv[3] - v, B);
  }
  tri(pts, n, col) { const t = this.tile(pts[0][0], pts[0][2]), y = LIFT.y, B = this.opt.base ? y : null, u = Math.floor(pts[0][0] * .3), v = Math.floor(pts[0][2] * .3); for (const i of [0, 1, 2, 2]) { const p = pts[i]; t.vert(p[0], p[1] + y, p[2], n, col, p[0] * .3 - u, p[2] * .3 - v, B); } }
  build(scene, name) { for (const t of this.tiles.values()) { const m = t.mesh(this.mat), c = m.userData.c; m.name = name; m.castShadow = this.opt.cast ?? true; m.receiveShadow = this.opt.receive ?? true; scene.add(m); LOD.push({ m, x: c.x, z: c.z, far: (this.opt.far || SIGHT) + c.r * .7, drop: 1 }); } this.tiles = null; }
}
/** Houses are drawn with everything on them up to here, and as plain blocks behind it. */
export const SIGHT = 300;
/** Anything else that may disappear in the distance. */
export function far(m, d) { const p = m.position; LOD.push({ m, x: p.x, z: p.z, far: d }); return m; }
class Mass { // the plain blocks: outline, height, colour
  constructor(mat) { this.b = new Batch(mat, { tile: 160, uv: 1, far: 9999, q: 64 }); this.out = new Batch(mat, { tile: 250, uv: 1, far: 9999, cast: false, q: 64 }); }
  add(Q, y0, H, col, roof, area, always) { if (always) { const b = this.b; this.b = this.out; this.add(Q, y0, H, col, roof, area); this.b = b; return; } const old = LIFT.y; LIFT.y = 0; const s = area > 0 ? 1 : -1, cx = Q.reduce((a, p) => a + p[0], 0) / Q.length, cz = Q.reduce((a, p) => a + p[1], 0) / Q.length; Q = Q.map(p => { const l = hyp(p[0] - cx, p[1] - cz) || 1, k = Math.max(0, 1 - .35 / l); return [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k]; }); Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length], l = hyp(q[0] - p[0], q[1] - p[1]); if (l < 1) return; const n = [s * (q[1] - p[1]) / l, 0, -s * (q[0] - p[0]) / l], a = s > 0 ? q : p, b = s > 0 ? p : q; this.b.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], H, b[1]], [a[0], H, a[1]], n, [0, 0, Math.max(1, Math.round(l / 3.4)) / 6, Math.round((H - y0) / 3.5) / 16], col); });
    for (const t of THREE.ShapeUtils.triangulateShape(Q.map(p => new THREE.Vector2(p[0], p[1])), [])) { const v = t.map(i => [Q[i][0], H - .4, Q[i][1]]), cr = (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]) - (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]), w = cr > 0 ? [v[0], v[2], v[1]] : v, T = this.b.tile(Q[0][0], Q[0][1]); for (const i of [0, 1, 2, 2]) T.vert(...w[i], [0, 1, 0], roof, .005, .003, null); } LIFT.y = old; }
  build(scene) { const n = LOD.length; this.b.build(scene, 'far houses'); for (let i = n; i < LOD.length; i++) { const o = LOD[i]; o.near = SIGHT - 6 - o.far + 9999 - 30; o.m.castShadow = false; } this.out.build(scene, 'city around'); }
}
const WHITE = lin('#dfd5bd');

/** Age on the walls: soot at street level, rain marks, sun-bleached clouds and plaster that gave up and shows the stone. */
function grime(m, stone) {
  m.onBeforeCompile = s => { s.uniforms.tN = { value: noise() }; s.vertexShader = 'varying vec3 vW, vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vW.y -= color.a * 63.75 - 4.; vO = normal;'); s.fragmentShader = 'varying vec3 vW, vO; uniform sampler2D tN;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    { float h = vW.x * .83 + vW.z * .61; vec2 q = vec2(h, vW.y); float n1 = texture2D(tN, q * .034).r, n2 = texture2D(tN, q * .21 + .3).r, st = texture2D(tN, vec2(h * .33, vW.y * .016)).r, fine = texture2D(tN, q * .9).r, up = step(.5, abs(vO.y));
      diffuseColor.rgb *= .74 + n1 * .62 + (n2 - .3) * .5; float lo = 1. - smoothstep(0., 2.4, vW.y - (n2 - .3) * 5.); diffuseColor.rgb *= mix(vec3(1.), vec3(.6, .55, .49), lo * .75); diffuseColor.rgb *= mix(vec3(1.), vec3(.66, .61, .54), smoothstep(.33, .46, st + (fine - .3) * .2) * (1. - up) * .85);
      ${stone ? '' : `float peel = smoothstep(.435, .445, n1 * .62 + n2 * .3 + fine * .12 + .02 * sin(vW.y * 1.3)) * (1. - up); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .29, .2) * (.5 + fine * 1.7), peel * .9); diffuseColor.rgb *= 1. - .35 * (smoothstep(.425, .437, n1 * .62 + n2 * .3 + fine * .12 + .02 * sin(vW.y * 1.3)) - peel) * (1. - up);`} }`); }; return m;
}
export function buildCity(scene, quality) {
  const R = rng(2207), A = facadeAtlas(), P = plaster(), info = { glows: GLOWS, signs: SIGNS }, pick = a => a[(R() * a.length) | 0];
  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const B = {
    wall: new Batch(grime(std({ map: P.map, normalMap: P.normalMap, roughness: .92 })), { base: 1 }), glass: new Batch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .07, metalness: .35, envMapIntensity: 1.5 }), { cast: false, uv: 0 }),
    stone: new Batch(grime(std({ ...stoneBlocks(), roughness: .95 }), 1), { base: 1 }), roll: new Batch(std({ ...rollShutter(), roughness: .6, metalness: .2 }), { cast: false }), paper: new Batch(std({ map: paperAtlas(), roughness: .95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { cast: false, far: 90, uv: 1 }),
    metal: new Batch(std({ roughness: .55, metalness: .25 }), { cast: quality > 1, far: 80, tile: 45, uv: 0 }), shut: new Batch(std({ ...louvre(), roughness: .75 }), { cast: false, far: 170 }), goods: new Batch(std({ map: A.map, roughness: .8 }), { cast: false, uv: 1, far: 110 }), sign: new Batch(std({ map: signAtlas(), roughness: .5 }), { cast: false, far: 150, uv: 1 }),
    cloth: new Batch(std({ roughness: .95, side: THREE.DoubleSide }), { far: 150, uv: 0 }), rail: new Batch(std({ color: '#1f1d1c', alphaMap: railTexture(), alphaTest: .4, side: THREE.DoubleSide, roughness: .5, metalness: .5 }), { cast: quality > 1, far: 140 }),
    glow: new Batch(new THREE.MeshBasicMaterial({ vertexColors: true }), { cast: false, receive: false, far: 140, uv: 0, bright: 1 }), roof: new Batch(std({ ...roofTile(), roughness: .85 })), tin: new Batch(std({ map: tinTexture(), roughness: .55, metalness: .25 })),
  };
  B.glass.mat.defines.WINDOWS = ''; info.glows.push([B.glow.mat, .7, 1.5]); info.signs.push([B.sign.mat, .75]);
  for (const k of ['wall', 'stone']) B[k].opt.fine = new Batch(B[k].mat, { cast: false, far: 120, tile: 45, base: 1 }); soften(B.cloth.mat, { near: [1.5, 5] }); soften(B.rail.mat, { px: 512, cut: .45, gain: 1.15, near: [1, 4], uv: 'vAlphaMapUv' });
  const people = [], pots = [], tanks = [], dishes = [], faces = [], huts = [], vines = [];
  const bf = field(CITY.buildings.filter(b => b.d < 14).map(b => b.p), W.x0, W.z0, W.w, W.h, CELL, 6), houseAt = (x, z) => bf[clamp(Math.round((z - W.z0) / CELL), 0, W.h - 1) * W.w + clamp(Math.round((x - W.x0) / CELL), 0, W.w - 1)] / FX;
  const extra = infill(houseAt, R), full = field([...CITY.buildings, ...extra].filter(b => b.d < 14).map(b => b.p), W.x0, W.z0, W.w, W.h, CELL, 6), built = (x, z) => full[clamp(Math.round((z - W.z0) / CELL), 0, W.h - 1) * W.w + clamp(Math.round((x - W.x0) / CELL), 0, W.w - 1)] / FX;
  const mass = new Mass(new THREE.MeshStandardMaterial({ vertexColors: true, map: farWalls(), roughness: .95 })); mass.b.mat && (mass.b.mat.defines.FARWINDOWS = '');
  const NEON = [[1, .8, .55], [1, .75, .5], [.95, .95, 1], [1, .35, .45], [.35, .8, 1], [.45, 1, .6], [1, .6, .2]];
  houses(split([...CITY.buildings, ...extra], R), B, R, { people, pots, tanks, dishes, faces, huts, vines, scene, mass });
  const bushes = [], trees = [], palms = [], jersey = []; gardenWalls(B, R, built, { bushes, trees, palms, jersey, faces }, scene, pick); medians({ jersey, palms }); LIFT.y = 0; roofBoards(scene, faces, R, info); for (const f of faces) for (let s = 3; s < f.len - 1; s += 6) if (R() < .55) { const c = NEON[(R() * NEON.length) | 0]; pool(f.a[0] + f.r[0] * s + f.n[0] * 1.5, f.a[1] + f.r[1] * s + f.n[1] * 1.5, 5 + R() * 2.5, c, .35 + R() * .45); } stairs(B, trees, pots); LIFT.y = 0;
  for (const k of ['wall', 'stone']) { B[k + 'Fine'] = B[k].opt.fine; }
  portHouses(B, rng(70)); const yard = port(scene); for (const k in B) B[k].build(scene, k); around(mass, scene); mass.build(scene);

  const D = new THREE.Object3D(), inst = (geo, mat, list, f, cast = true, far = 0) => { if (!list.length) return null; if (!geo.boundingSphere) geo.computeBoundingSphere(); if (geo.boundingSphere.radius < .6) cast = false; const by = new Map(); list.forEach((p, i) => { const k = Math.floor(p[0] / 110) + ',' + Math.floor(p[2] / 110); (by.get(k) || by.set(k, []).get(k)).push([p, i]); }); const out = []; for (const L of by.values()) { const m = new THREE.InstancedMesh(geo, mat, L.length); L.forEach(([p, i], j) => { D.position.set(p[0], p[1] + W.land(p[0], p[2]), p[2]); D.rotation.set(0, p[3] || 0, 0); D.scale.setScalar(1); const c = f && f(D, p, i); D.updateMatrix(); m.setMatrixAt(j, D.matrix); if (c) m.setColorAt(j, TMP.set(c)); }); m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); m.matrixAutoUpdate = false; scene.add(m); const bs = m.boundingSphere; LOD.push({ m, x: bs.center.x, z: bs.center.z, far: (far || (cast ? 260 : 90)) + bs.radius * .7 }); out.push(m); } return out; }, TMP = new THREE.Color();
  const dg = new THREE.SphereGeometry(.62, 12, 5, 0, 6.29, 0, .85); dg.rotateX(1); dg.translate(0, 1.2, 0); inst(dg, new THREE.MeshStandardMaterial({ color: '#e5e5e0', roughness: .5, side: THREE.DoubleSide }), dishes, d => { d.rotation.y = 2.4 + R() * .4; }, false);
  for (const L of [trees, palms]) for (let i = L.length - 1; i >= 0; i--) { const [x, , z] = L[i], low = W.deckIn(x, z, 3.2, -99, 10); if (low || W.dist(x, z) > .3) L.splice(i, 1); } for (let i = bushes.length - 1; i >= 0; i--) if (W.deckIn(bushes[i][0], bushes[i][2], 1.7, -99, 5)) bushes.splice(i, 1); // never on a road, in an underpass or through a bridge
  nature(inst, { bushes, trees, palms, pots, vines }, R); roofLife(inst, tanks, huts, R); spectators(inst, people, R, info); inst(jerseyGeo(), new THREE.MeshStandardMaterial({ roughness: .95 }), jersey, (d, p, i) => (i % 7 === 0 ? '#c9402f' : i % 7 === 1 ? '#f3ead6' : '#bdb4a2'));
  poles(scene, inst, R, (m, far) => { m.geometry.computeBoundingSphere(); const c = m.geometry.boundingSphere; LOD.push({ m, x: c.center.x, z: c.center.z, far: far + c.radius * .7 }); }); kerbs(scene, (m, far) => { const c = m.userData.c; LOD.push({ m, x: c.x, z: c.z, far: far + c.r * .7, drop: 1 }); }); ground2(scene); streetLife(inst); roads(scene, far); for (const o of scene.children) if (o.name === 'names' || o.name === 'lines') { const c = (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere); LOD.push({ m: o, x: c.center.x, z: c.center.z, far: (o.name === 'names' ? 110 : 420) + c.radius }); } for (const s of SHOPS) shopModel(scene, info, s); { const shut = bridges(scene, inst); inst(jerseyGeo(), new THREE.MeshStandardMaterial({ roughness: .95 }), shut, (d, p, i) => (i % 2 ? '#c9402f' : '#f3ead6')); } nature(inst, { bushes: yard.hedge.map(p => [p[0], 0, p[2]]), trees: [], palms: [], pots: [], vines: [] }, rng(8)); skyline(scene, inst, R); return info;
}

/** Stair huts, tin sheds, water tanks on stilts and a forest of antennas. */
function roofLife(inst, tanks, huts, R) {
  const M = (c, r = .9) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), up = (g, y, x = 0, z = 0) => (g.translate(x, y, z), g), C = ['#c9bfa9', '#b6ab96', '#d8d0bf', '#a79c88'];
  inst(up(new THREE.BoxGeometry(3.4, 2.7, 3), 1.35), M('#ffffff'), huts, (d, p, i) => C[i % 4]); inst(up(new THREE.BoxGeometry(3.8, .16, 3.4), 2.78), M('#a49a87'), huts); inst(up(new THREE.BoxGeometry(.9, 1.9, .06), .95, .4, 1.5), M('#4b4038'), huts); inst(up(new THREE.BoxGeometry(2.6, .07, 2.2), 2.1, 3, .2), M('#8b7a68', .6), huts.filter((_, i) => i % 2)); for (const x of [1.9, 4.1]) inst(up(new THREE.BoxGeometry(.07, 2.1, .07), 1.05, x, 1.2), M('#6b655c'), huts.filter((_, i) => i % 2));
  inst(up(new THREE.CylinderGeometry(.62, .62, 1.3, 14), 1.75), M('#ffffff', .5), tanks, (d, p, i) => ['#26282a', '#c6c3ba', '#26282a', '#56708a'][i % 4]); inst(up(new THREE.CylinderGeometry(.28, .6, .16, 14), 2.48), M('#2b2d2f', .5), tanks); for (const [x, z] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) inst(up(new THREE.BoxGeometry(.07, 1.1, .07), .55, x, z), M('#55504a'), tanks);
  const mast = new THREE.CylinderGeometry(.025, .035, 4, 5), L = huts.filter((_, i) => i % 3); inst(up(mast, 4.6, -1), M('#6b6b68'), L, null, false, 200); for (let i = 0; i < 4; i++) inst(up(new THREE.BoxGeometry(1.1 - i * .2, .03, .03), 5.4 + i * .3, -1), M('#8b8b88'), L, null, false, 160);
}
/** Corrugated roof sheets, 2 m wide and 2 m long, a little rust at the joints. */
function tinTexture() { const [c, g] = canvas(256, 256), Q = rng(9); g.fillStyle = '#e2e2de'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 8; y++) { const q = g.createLinearGradient(0, y * 32, 0, y * 32 + 32); q.addColorStop(0, 'rgba(0,0,0,.34)'); q.addColorStop(.3, 'rgba(0,0,0,0)'); q.addColorStop(.6, 'rgba(255,255,255,.3)'); q.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = q; g.fillRect(0, y * 32, 256, 32); } for (let i = 0; i < 22; i++) { g.fillStyle = `rgba(120,70,35,${.06 + Q() * .16})`; g.fillRect(Q() * 200, Q() * 250, 30 + Q() * 90, 4 + Q() * 12); } g.fillStyle = 'rgba(60,40,25,.4)'; g.fillRect(0, 0, 5, 256); return tex(c); }
/** Wrought iron: thin bars with scrolls between them and a belly of curls. */
function railTexture() { const [c, g] = canvas(512, 320); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 320); g.strokeStyle = '#fff'; g.lineCap = 'round'; const sp = (x, y, r, d) => { g.beginPath(); for (let i = 0; i <= 22; i++) { const t = i / 22 * 8, q = r * (1 - i / 26); g.lineTo(x + Math.cos(t * d + 1.57) * q, y + Math.sin(t * d + 1.57) * q); } g.stroke(); }; for (let k = 0; k < 4; k++) { const x = k * 128; g.lineWidth = 8; for (const o of [0, 64]) { g.beginPath(); g.moveTo(x + o + 1, 4); g.lineTo(x + o + 1, 316); g.stroke(); } g.lineWidth = 6; for (const o of [32, 96]) { const s = o < 64 ? 1 : -1; sp(x + o - 2 * s, 92, 24, s); sp(x + o + 2 * s, 222, 24, -s); g.beginPath(); g.moveTo(x + o + 14 * s, 76); g.bezierCurveTo(x + o + 20 * s, 150, x + o - 20 * s, 160, x + o - 14 * s, 238); g.stroke(); } } g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 16); g.fillRect(0, 34, 512, 7); g.fillRect(0, 272, 512, 7); g.fillRect(0, 302, 512, 14); return tex(c, false); }

/** Where no house touches the street: garden walls with murals, hedges over the top, or highway barriers. */
function gardenWalls(B, R, built, out, scene, pick) {
  const ends = CITY.roads.flatMap(r => [r.p[0], r.p.at(-1)].map(p => [p[0], p[1], r.w]));
  const MUR = ['#9c4f42', '#b8964a', '#5f8a86', '#66748f', '#d8cfba', '#e0d8c6', '#7d8a62']; let run = 0, hgt = 2, col = lin('#e8d9b5'), murals = [];
  for (const ring of [...CITY.arenas, ...CITY.blocks]) for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], l = hyp(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 2.4)); let nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l; const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (W.distSolid(mx + nx * 1.2, mz + nz * 1.2) < W.distSolid(mx - nx * 1.2, mz - nz * 1.2)) { nx = -nx; nz = -nz; }
    const N = [nx, nz], r = [N[1], -N[0]], fwd = r[0] * (q[0] - p[0]) + r[1] * (q[1] - p[1]) > 0, a = fwd ? p : q, F = new Face(a, r, N, B), w = l / n;
    for (let k = 0; k < n; k++) { const x = (k + .5) * w, c = F.p(x, 0, -.35), hw = toHighway(c[0], c[2]) < 4.5; if (built(c[0], c[2]) < .45 || W.deckIn(c[0], c[2], .5, -99, 4.2) /* not up through a low bridge */ || hyp(c[0] - CITY.stairs[0], c[2] - CITY.stairs[1]) < 6) { run = 0; continue; } LIFT.y = W.land(c[0], c[2]);
      if (CITY.arenas.includes(ring) && (hw || ends.some(e => hyp(e[0] - c[0], e[1] - c[2]) < e[2] + 2.5))) { if (hw || k % 1 === 0) out.jersey.push([c[0], 0, c[2], Math.atan2(-r[1], r[0])]); if (R() < .2) out.palms.push([...F.p(x, 0, -3)]); continue; }
      if (run-- <= 0) { run = 3 + ((R() * 8) | 0); hgt = hw ? 2.6 : 1.3 + R() * 1.3; col = pick(PLASTER); if (hw && R() < .7) murals.push([F, x, w]); }
      F.box('wall', x - w / 2, x + w / 2, -1.5, hgt, -.35, 0, hw ? lin('#d8d2c2') : col, true); F.box('wall', x - w / 2, x + w / 2, hgt, hgt + .14, -.42, .08, WHITE, true); if (R() < .14) F.box('wall', x - .22, x + .22, 0, hgt + .5, -.4, .12, WHITE, true);
      if (hyp(c[0] - CITY.stairs[0], c[2] - CITY.stairs[1]) < 16) continue; if (R() < .38) out.bushes.push([...F.p(x, hgt - .1, -.3), R() * 6]); if (R() < .22) { const t = F.p(x, 0, -2.6 - R() * 3); if (built(t[0], t[2]) > 2.1) out.trees.push([...t, R() * 6]); } // never half inside a house if (hw || R() < .4) { const u = R() * 4 | 0; for (let j = 0; j < 3; j++) { const px = x - w / 2 + R() * w * .6, py = .3 + R() * (hgt - 1.1), s = .3 + R() * .5; F.front('cloth', px, px + s * 1.3, py, py + s, .012 + j * .004, mul(lin(MUR[(u + j * 2) % 7]), .8)); } }
    } }
  const T = [['WELCOME TO', 'THE FAST LANE*', '*speed not included'], ['HONK IF', 'YOU ARE HONKING'], ['THIS WALL IS', 'UNDER RENOVATION', 'since the wall'], ['LOVE THY', 'NEIGHBOUR', '(not his parking)'], ['بيروت ما بتنام', 'BEIRUT MA BTNEM', '(sawt el moteur 3ale)']], bg = ['#a5513f', '#c39f4a', '#4f807b', '#55688f', '#a86f72'];
  const onWall = ([F, x]) => [-1.6, 0, 1.6, 3.2, 4.8].every(o => { const a = F.p(x + o, 0, .5), b = F.p(x + o, 0, -.5), d = W.distSolid(a[0], a[2]); return d > .05 && d < .9 && W.distSolid(b[0], b[2]) < 0 && built(b[0], b[2]) > .4; }); // a mural needs a whole wall behind it
  murals.filter(onWall).slice(0, 26).forEach(([F, x], i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 2.2), new THREE.MeshStandardMaterial({ map: T.cache?.[i % 5] || ((T.cache ??= [])[i % 5] = text(T[i % 5], 768, 256, bg[i % 5], i % 5 === 1 ? '#2a1d12' : '#fff8e6', '900 $px Lalezar, Arial')), roughness: .95 })); const p = F.p(x + 1.6, 1.32, .035); m.position.set(p[0], p[1] + W.land(p[0], p[2]), p[2]); m.rotation.y = Math.atan2(F.n[0], F.n[1]); m.receiveShadow = true; scene.add(m); });
}

function roofBoards(scene, faces, R, info) {
  const J = [['NEED A LOAN?', 'same here'], ['POWER CUT SALE', 'everything unseen must go'], ['THIS SPACE', 'available since 2003'], ['LAWYER JOJO', 'Ba3ref wa7ad. Ana.'], ['DIET CLINIC', 'above the bakery'], ['VALET PARKING', 'we also lost ours']], C = [['#d8332a', '#fff'], ['#171a2b', '#ffd23f'], ['#f7f1e1', '#26211b'], ['#1c5f8a', '#fff'], ['#f283b0', '#40122a'], ['#1f7a55', '#fff']]; let n = 0;
  const L = faces.filter(f => f.len > 8); for (let t = 0; t < 400 && n < 12; t++) { const f = L[(R() * L.length) | 0]; if (f.used || L.some(g => g.used && hyp(g.a[0] - f.a[0], g.a[1] - f.a[1]) < 45)) continue; f.used = true; const w = Math.min(f.len * .8, 9), h = w * .36, x = f.a[0] + f.r[0] * f.len / 2 - f.n[0] * 1.2, z = f.a[1] + f.r[1] * f.len / 2 - f.n[1] * 1.2, g = new THREE.Group(), i = n++ % 6; g.position.set(x, f.H + 2, z); g.rotation.y = Math.atan2(f.n[0], f.n[1]) + (R() - .5) * .5; const st = new THREE.MeshStandardMaterial({ color: '#3a3d40', roughness: .6, metalness: .4 }); for (const e of [-1, 0, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.16, 3.4, .16), st); p.position.set(e * w * .4, -.6, -.2); g.add(p); } const b = new THREE.Mesh(new THREE.BoxGeometry(w + .3, h + .3, .25), st); b.position.set(0, h / 2 + .6, 0); const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: text(J[i], 768, 276, ...C[i], '900 $px Lalezar, Arial'), roughness: .5 })); info.signs.push([s.material, .7]); s.position.set(0, h / 2 + .6, .14); b.castShadow = true; g.add(b, s); scene.add(g); }
}

/** The painted stairs, a real Beirut habit: too steep for cars, ideal for spectators. */
function stairs(B, trees, pots) {
  const [x, z] = CITY.stairs, n0 = pots.length; LIFT.y = W.land(x, z - 1); const F = new Face([x - 5.6, z], [1, 0], [0, -1], B), C = ['#b8483c', '#c97b40', '#cfae4c', '#7d9c5a', '#5796a0', '#556fa8', '#84639c', '#c07c94']; F.r = [1, 0]; F.R = [1, 0, 0]; F.L = [-1, 0, 0];
  for (let i = 0; i < 34; i++) { const y = i * .3, d = -.6 - i * .85; for (let j = 0; j < 6; j++) { const a = .8 + j * 1.6, c = lin(C[(i + j) % 8]); F.B.cloth.quad(F.p(a, y, d), F.p(a + 1.6, y, d), F.p(a + 1.6, y + .3, d), F.p(a, y + .3, d), [0, 0, -1], [0, 0, 1, 1], c); } F.B.wall.quad(F.p(.8, y + .3, d), F.p(10.4, y + .3, d), F.p(10.4, y + .3, d - .85), F.p(.8, y + .3, d - .85), [0, 1, 0], [0, 0, 3, .3], WHITE); if (i % 5 === 2) for (const a of [1.2, 10]) pots.push([...F.p(a, y + .3, d - .4), 1.4]); }
  for (const a of [0, 10.4]) for (let i = 0; i < 9; i++) F.box('wall', a, a + .8, 0, 1.4 + i * 1.15, -1 - i * 3.2 - 3.2, -.2 - i * 3.2, lin('#e9cfa0'), true); for (const p of pots.slice(n0)) p[1] += LIFT.y - W.land(p[0], p[2]); trees.push([x - 8, 0, z + 14, 1], [x + 8.5, 0, z + 12, 2]);
}

function nature(inst, { bushes, trees, palms, pots, vines }, R) {
  const M = leafMat(), part = (L, n) => Array.from({ length: n }, (_, k) => L.filter((_, i) => i % n === k)), BOUG = ['#a83a6c', '#b84a7c', '#94305c'];
  part(bushes, 4).forEach((L, k) => inst(bush(20 + k, k === 3 ? BOUG : undefined), M, L, d => { d.scale.set(1 + R() * .7, .8 + R() * .6, 1); d.rotation.y = R() * 6; }));
  part(trees, 3).forEach((L, k) => inst(gardenTree(40 + k), M, L, d => { d.scale.setScalar(.9 + R() * .7); d.rotation.y = R() * 6; }));
  part(vines, 2).forEach((L, k) => inst(climber(60 + k, BOUG), M, L, d => { d.scale.setScalar(.8 + R() * .6); }, false, 140));
  const pg = new THREE.CylinderGeometry(.17, .12, .28, 8); pg.translate(0, .14, 0); inst(pg, new THREE.MeshStandardMaterial({ color: '#a4603f', roughness: .9 }), pots, (d, p) => { d.scale.setScalar(p[3]); d.rotation.y = 0; }, false); part(pots, 2).forEach((L, k) => inst(potPlant(80 + k), M, L, (d, p) => { d.scale.setScalar(p[3]); d.rotation.y = R() * 6; }, false));
  const [T, L] = palmGeo(), rs = palms.map(() => .85 + R() * .5); inst(T, new THREE.MeshStandardMaterial({ color: '#8a7355', roughness: 1 }), palms, (d, p, i) => { d.rotation.y = i; d.scale.setScalar(rs[i]); }); inst(L, frondMat(), palms, (d, p, i) => { d.rotation.y = i; d.scale.setScalar(rs[i]); });
}
/** Achrafieh on the hill behind: white concrete towers, and the cranes that build the next ones. */
/** Windows for houses seen from far: 6 across, 16 floors. */
function farWalls() { const [c, g] = canvas(192, 512), R = rng(3); g.fillStyle = '#fff'; g.fillRect(0, 0, 192, 512); for (let y = 0; y < 16; y++) { g.fillStyle = '#d8d3c8'; g.fillRect(0, y * 32 + 29, 192, 3); for (let x = 0; x < 6; x++) { g.fillStyle = ['#6d675e', '#57524a', '#7d6a58', '#8a8377'][(R() * 4) | 0]; g.fillRect(x * 32 + 9, y * 32 + 7, 14, 19); } } g.fillStyle = '#fff'; g.fillRect(0, 508, 4, 4); return tex(c); }
/** The rest of the city, which nobody can reach: plain houses up the hill, in Bourj Hammoud behind the river, and west towards downtown. */
function around(mass, scene) {
  const R = rng(515), near = new Map(), key = (x, z) => Math.floor(x / 30) + ',' + Math.floor(z / 30); for (const b of CITY.buildings) for (const p of b.p) near.set(key(p[0], p[1]), 1); const bed = (x, z) => Math.abs(x - 1598 + z * .12) < 38, C = ['#d9d4c8', '#c9c2b2', '#d3c7ae', '#b9b2a4', '#cdbfa6', '#c2a98c'];
  for (let x = -1560; x < 2260; x += 25) for (let z = -330; z < 760; z += 25) { const X = x + R() * 9, Z = z + R() * 9; if (R() < .12 || (X > -1030 && X < 1560 && Z < 205 - Math.max(0, X - 300) * .05) || (X < 0 && Z < -250) || bed(X, Z) || [-1, 0, 1].some(a => [-1, 0, 1].some(b => near.has(key(X + a * 24, Z + b * 24))))) continue;
    const w = 7 + R() * 4, d = 7 + R() * 4, a = (R() - .5) * .5 + (X > 1600 ? .15 : 0), c = Math.cos(a), s = Math.sin(a), y = W.land(X, Z), h = X > 1600 ? 11 + R() * 14 : 12 + R() * R() * 46, P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => [X + p * c - q * s, Z + p * s + q * c]); mass.add(P, y - 6, y + h, mul(lin(C[(R() * 6) | 0]), .8), lin(R() < .15 ? '#a2542f' : '#a79d8a'), 1, true); }
  // the river in its concrete bed
  const g = new THREE.PlaneGeometry(1, 1, 1, 40), p = g.attributes.position; g.rotateX(-Math.PI / 2); for (const [w, lift, m] of [[62, .25, new THREE.MeshStandardMaterial({ color: '#a39c8c', roughness: .95 })], [34, .5, new THREE.MeshStandardMaterial({ color: '#4b5a4f', roughness: .12 })]]) { const q = g.clone(), v = q.attributes.position; for (let i = 0; i < p.count; i++) { const z = -400 + (v.getZ(i) + .5) * 1100, x = 1598 - z * .12 + v.getX(i) * w; v.setXYZ(i, x, W.land(x, z) + lift, z); } q.computeVertexNormals(); const o = new THREE.Mesh(q, m); o.receiveShadow = true; scene.add(o); }
}
function skyline(scene, inst, R) {
  const [c, g] = canvas(256, 512); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 512); for (let y = 0; y < 16; y++) { g.fillStyle = '#b9b4aa'; g.fillRect(0, y * 32, 256, 4); for (let x = 0; x < 6; x++) { g.fillStyle = R() < .3 ? '#a8a294' : ['#4a5158', '#5d6468', '#3b4045'][(R() * 3) | 0]; g.fillRect(x * 43 + 6, y * 32 + 9, x % 3 ? 22 : 33, 17); } } const map = tex(c), C = ['#d9d4c8', '#c9c2b2', '#e2ddd2', '#b9b2a4', '#cdbfa6'], L = [];
  for (let i = 0; i < 90; i++) { const e = i % 6 === 0, x = e ? (R() < .5 ? -1060 - R() * 320 : 1640 + R() * 420) : -1150 + R() * 2700, z = e ? -250 + R() * 470 : 235 + clamp((x - 200) / 900, 0, 1) * -60 + R() * 420; if (L.every(p => hyp(p[0] - x, p[2] - z) > 24) && CITY.buildings.every(b => hyp(b.p[0][0] - x, b.p[0][1] - z) > 26)) L.push([x, 0, z, (R() - .5) * .8, 26 + R() * R() * 75]); }
  const b = new THREE.BoxGeometry(1, 1, 1); b.translate(0, .5, 0); inst(b, new THREE.MeshStandardMaterial({ map, roughness: .9 }), L, (d, p) => { d.scale.set(14 + R() * 12, p[4], 13 + R() * 9); return C[(R() * 5) | 0]; }, false);
  const M = new THREE.MeshStandardMaterial({ color: '#c0a04a', roughness: .7 }); for (const [x, z, h, a] of [[-540, 262, 74, .6], [120, 250, 82, 2.4], [-1080, 120, 66, -.4], [820, 190, 70, 1.2], [1290, 250, 76, 2]]) { const G = new THREE.Group(), q = (w, H, d, X, Y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), M); m.position.set(X, Y, 0); G.add(m); }; q(1.5, h, 1.5, 0, h / 2); q(46, 1.1, 1.1, 16, h); q(1, 9, 1, 0, h + 4); q(4, 3, 2, -6.5, h - 1); q(.15, 20, .15, 26, h - 10); G.position.set(x, W.land(x, z) - 1, z); G.rotation.y = a; scene.add(G); }
}
/** Date palm: ringed trunk, a skirt of dry leaves, and arched fronds cut out of a picture of leaflets. */
function palmGeo() {
  const T = new THREE.CylinderGeometry(.17, .27, 7, 9, 28), p = T.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 3.5, k = 1 + (Math.round(y * 4) % 2) * .13; p.setXYZ(i, p.getX(i) * k + Math.sin(y * .25) * .35, y, p.getZ(i) * k); } T.computeVertexNormals(); const P = [], N = [], U = [], C = [], I = [], Q = rng(5);
  for (let f = 0; f < 34; f++) { const dry = f > 28, a = f * 2.4, up = dry ? -.9 : 1.25 - (f / 29) * 1.5, L = dry ? 1.7 : 3.1 + Q() * .8, n = 7, sx = -Math.sin(a), sz = Math.cos(a), tw = (Q() - .5) * .5; let x = Math.sin(1.75) * .35, y = 6.95, z = 0; for (let s = 0; s <= n; s++) { const t = s / n, e = up - t * t * (dry ? .5 : 1.75), w = .62 * (dry ? .7 : 1) * Math.sqrt(Math.sin((t * .86 + .09) * Math.PI)), d = .34 * w, g = dry ? [.5, .36, .18] : [.62 + t * .3, .8 + t * .2, .42 + Q() * .1];
      for (const q of [-1, 0, 1]) { P.push(x + sx * w * q, y - Math.abs(q) * d + q * tw * w, z + sz * w * q); N.push(-Math.cos(a) * .3 + sx * q * .35, .9, -Math.sin(a) * .3 + sz * q * .35); U.push(.5 + q * .5, t); C.push(...g); } if (s < n) { const k = P.length / 3 - 3; for (const q of [0, 1]) I.push(k + q, k + q + 1, k + q + 3, k + q + 1, k + q + 4, k + q + 3); } x += Math.cos(a) * Math.cos(e) * L / n; y += Math.sin(e) * L / n; z += Math.sin(a) * Math.cos(e) * L / n; } }
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(I); return [T, g];
}
function frondMat() {
  const [c, g] = canvas(256, 512), Q = rng(6); g.lineCap = 'round'; for (let y = 14; y < 506; y += 9) for (const s of [-1, 1]) { g.strokeStyle = `rgb(${92 + Q() * 40},${120 + Q() * 40},${66 + Q() * 24})`; g.lineWidth = 5.5; g.beginPath(); g.moveTo(128, 512 - y); g.quadraticCurveTo(128 + s * 64, 512 - y - 20, 128 + s * (104 + Q() * 20), 512 - y - 48 - Q() * 14); g.stroke(); } g.strokeStyle = '#a9a06a'; g.lineWidth = 7; g.beginPath(); g.moveTo(128, 512); g.lineTo(128, 10); g.stroke();
  return soften(new THREE.MeshStandardMaterial({ map: tex(c, true, false), vertexColors: true, alphaTest: .4, side: THREE.DoubleSide, roughness: .7 }), { px: 256, cut: .4, gain: 1.5, near: [2, 7] });
}
/** Neighbours on balconies. They have seen worse driving, but not by much. */
function spectators(inst, people, R, info) {
  const body = new THREE.CapsuleGeometry(.24, .5, 3, 9); body.scale(1.15, 1, .85); body.translate(0, .75, 0); const head = new THREE.SphereGeometry(.21, 12, 9); head.translate(0, 1.42, .06); const hair = new THREE.SphereGeometry(.225, 12, 7, 0, 6.29, 0, 1.75); hair.rotateX(-.5); hair.translate(0, 1.46, .03); const arm = new THREE.CapsuleGeometry(.065, .5, 2, 6); arm.rotateZ(.5); arm.rotateX(-1); arm.translate(.3, 1.02, .22); const arm2 = arm.clone(); arm2.scale(-1, 1, 1); for (let i = 0, a = arm2.index.array; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; }
  const M = () => new THREE.MeshStandardMaterial({ roughness: .9 }), C = ['#a8463c', '#4a6f96', '#c2a055', '#6f8a62', '#756082', '#b98a90', '#e0d8c8', '#2f3036'], SK = ['#e9b58f', '#c98f66', '#f1c9a5', '#a9714b'], H = ['#ece8e2', '#2a1d16', '#5b3a22', '#c9c4bd', '#8a2f1c'], cs = people.map(() => [C[(R() * 8) | 0], SK[(R() * 4) | 0], H[(R() * 5) | 0]]); info.people = [];
  for (const [g, k] of [[body, 0], [head, 1], [hair, 2], [arm, 1], [arm2, 1]]) info.people.push(...(inst(g, M(), people, (d, p, i) => cs[i][k], false) || []));
}

function jerseyGeo() { const s = new THREE.Shape(); s.moveTo(-.42, 0); s.lineTo(.42, 0); s.lineTo(.42, .14); s.lineTo(.2, .42); s.lineTo(.13, 1.05); s.lineTo(-.13, 1.05); s.lineTo(-.2, .42); s.lineTo(-.42, .14); const g = new THREE.ExtrudeGeometry(s, { depth: 2.32, bevelEnabled: false }); g.translate(0, 0, -1.16); g.rotateY(Math.PI / 2); return g; }
function shopModel(scene, info, SHOP) {
  const g = new THREE.Group(), M = (c, r = .6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  g.position.set(SHOP.x, W.land(SHOP.x, SHOP.z), SHOP.z); g.rotation.y = -SHOP.h; const red = M('#d3322a', .45), steel = M('#8d9296', .4, .7), cream = M('#fff4d8');
  for (const [a, b] of [[-4.6, -4.2], [4.6, -4.2], [-4.6, 4.2], [4.6, 4.2]]) { add(new THREE.CylinderGeometry(.17, .17, 4.9, 14), steel, a, 2.45, b); add(new THREE.CylinderGeometry(.33, .36, 1, 14), M('#e2b21b'), a, .5, b); }
  add(new THREE.BoxGeometry(10.6, .22, 9.8), cream, 0, 5, 0); for (const s of [1, -1]) { add(new THREE.BoxGeometry(10.8, .8, .16), red, 0, 5.2, s * 4.95); add(new THREE.BoxGeometry(.16, .8, 10), red, s * 5.35, 5.2, 0); }
  // the giant spanner you can see from three streets away
  const sp = new THREE.Group(); const sh = add(new THREE.BoxGeometry(.7, 5.6, .5), M('#2fae6a', .35, .3), 0, 0, 0); const hd = add(new THREE.TorusGeometry(1, .42, 10, 24, 4.4), sh.material, 0, 3.4, 0); hd.rotation.z = -.63 + Math.PI / 2; const lo = add(new THREE.TorusGeometry(.7, .36, 10, 20), sh.material, 0, -3.2, 0); sp.add(sh, hd, lo); sp.position.set(0, 11.2, 0); g.add(sp); info.spanners = [...(info.spanners || []), sp];
  const t = new THREE.MeshStandardMaterial({ map: text(['ABOU TOSLI7  •  كاراج أبو تصليح', '"ejit hek, ma da22ayna fiya"'], 1024, 200, '#fff4d8', '#a01d16', '900 $px Lalezar, Tahoma, Arial'), roughness: .5, emissive: '#fff', emissiveIntensity: .1 }); info.signs.push([t, .7]); for (const s of [1, -1]) { add(new THREE.BoxGeometry(.12, 1.7, 8.2), cream, s * 5.2, 6.4, 0); const p = add(new THREE.PlaneGeometry(8, 1.55), t, s * 5.27, 6.4, 0); p.rotation.y = s * Math.PI / 2; }
  const [c, k] = canvas(512, 512); k.fillStyle = '#5a5650'; k.fillRect(0, 0, 512, 512); k.fillStyle = '#e8b71d'; for (let i = -16; i < 32; i++) { k.save(); k.beginPath(); k.rect(0, 0, 512, 512); k.rect(464, 48, -416, 416); k.clip('evenodd'); k.beginPath(); k.moveTo(i * 44, 0); k.lineTo(i * 44 + 22, 0); k.lineTo(i * 44 + 22 - 512, 512); k.lineTo(i * 44 - 512, 512); k.fill(); k.restore(); } const pad = add(new THREE.PlaneGeometry(8.4, 7.4), new THREE.MeshStandardMaterial({ map: tex(c, true, false), roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }), 0, .015, 0); pad.rotation.x = -Math.PI / 2; pad.castShadow = false;
  const ty = new THREE.TorusGeometry(.33, .14, 10, 20), rub = M('#161616', .9); for (const [a, b, n] of [[-4.6, -5.3, 4], [4.6, 5.3, 6], [3.6, 5.3, 3], [4.6, -5.4, 3]]) for (let i = 0; i < n; i++) { const o = add(ty, rub, a, .14 + i * .27, b); o.rotation.x = Math.PI / 2; } add(new THREE.BoxGeometry(.7, 1.1, .5), red, -4.6, .55, 5.4); add(new THREE.BoxGeometry(.72, .04, .52), steel, -4.6, 1.12, 5.4); add(new THREE.CylinderGeometry(.35, .35, 1, 14), M('#2b6cb0'), 1, .5, 5.6); add(new THREE.CylinderGeometry(.35, .35, 1, 14), M('#d3322a'), 1.8, .5, 5.5);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, .07, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(.4, 2.6, .9), transparent: true, opacity: .8 })); ring.rotation.x = Math.PI / 2; ring.position.y = .1; g.add(ring); (info.shopRings ??= []).push(ring);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(5, .08, .3), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.9, 2.5) })); lamp.position.y = 4.84; info.glows.push([lamp.material, .8, 1.2]); g.add(lamp); scene.add(far(g, 330));
}



// Real places of worship stay recognisable, whole and out of play.
export function landmark(scene, b, cx, cz, H, size) {
  const g = new THREE.Group(); g.position.y = LIFT.y; const st = new THREE.MeshStandardMaterial({ color: '#ead9b2', roughness: .85 }), add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  if (b.s === 'm') { const r = Math.min(5, Math.sqrt(size) * .16), pale = new THREE.MeshStandardMaterial({ color: '#c9bd9f', roughness: .5 }); add(new THREE.CylinderGeometry(r, r, r * .45, 32), st, cx, H + r * .22, cz); add(new THREE.SphereGeometry(r, 40, 20, 0, 6.29, 0, 1.57), pale, cx, H + r * .45, cz); }
  else { const w = 3.6, h = H + 9, tile = new THREE.MeshStandardMaterial({ color: '#b4532f', roughness: .8 }), dk = new THREE.MeshStandardMaterial({ color: '#241f1a', roughness: 1 }); add(new THREE.BoxGeometry(w, h, w), st, cx, h / 2, cz); add(new THREE.BoxGeometry(w + .6, .5, w + .6), st, cx, h * .8, cz); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(new THREE.BoxGeometry(a ? .1 : w * .4, h * .12, c ? .1 : w * .4), dk, cx + a * w * .5, h * .9, cz + c * w * .5); add(new THREE.ConeGeometry(w * .78, w * .8, 4), tile, cx, h + w * .4, cz).rotation.y = Math.PI / 4; add(new THREE.BoxGeometry(.12, 1.6, .12), dk, cx, h + w * .8 + .7, cz); add(new THREE.BoxGeometry(.8, .12, .12), dk, cx, h + w * .8 + 1, cz); }
  scene.add(g);
}
