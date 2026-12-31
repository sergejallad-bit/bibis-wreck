// Builds downtown Beirut around the real outlines: stone facades, balconies, roofs, square, shop and barriers.
import * as THREE from 'three';
import { CITY } from '../data/city.js';
import { WORLD as W, CLOCK, SHOP, POTHOLE, shopPosts, field } from '../sim/world.js';
import { rng, hyp } from '../sim/util.js';
import { CELLS, SIGN_COUNT, facadeAtlas, groundTextures, signAtlas, canvas, tex, text } from './textures.js';

/** Collects triangles, split in tiles so that the camera only draws what it can see. */
class Batch {
  constructor(mat, opt = {}) { this.mat = mat; this.tiles = new Map(); this.opt = opt; }
  tile(x, z) { const k = Math.floor(x / 80) + ',' + Math.floor(z / 80); let t = this.tiles.get(k); if (!t) this.tiles.set(k, (t = { p: [], n: [], u: [], c: [], i: [] })); return t; }
  quad(a, b, c, d, n, uv, col) { // a,b,c,d counter-clockwise seen from the front
    const t = this.tile(a[0], a[2]), k = t.p.length / 3; t.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { t.n.push(...n); t.c.push(...col); }
    t.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); t.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  tri(pts, n, col) { const t = this.tile(pts[0][0], pts[0][2]), k = t.p.length / 3; for (const p of pts) { t.p.push(...p); t.n.push(...n); t.c.push(...col); t.u.push(p[0] * .3, p[2] * .3); } t.i.push(k, k + 1, k + 2); }
  /** Box standing on a wall line: o origin, r right vector, n outward vector; x along r, y up, z along n. */
  box(o, r, n, x0, x1, y0, y1, z0, z1, col, back = false) {
    const P = (x, y, z) => [o[0] + r[0] * x + n[0] * z, y, o[1] + r[1] * x + n[1] * z], s = .3, N = [n[0], 0, n[1]], Rv = [r[0], 0, r[1]], L = [-r[0], 0, -r[1]], w = (x1 - x0) * s, h = (y1 - y0) * s, d = (z1 - z0) * s;
    this.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), N, [0, 0, w, h], col);
    this.quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), [0, 1, 0], [0, 0, w, d], col); this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), [0, -1, 0], [0, 0, w, d], col);
    this.quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), Rv, [0, 0, d, h], col); this.quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), L, [0, 0, d, h], col);
    if (back) this.quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), [-n[0], 0, -n[1]], [0, 0, w, h], col);
  }
  build(scene) {
    for (const t of this.tiles.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(t.c, 3)); g.setIndex(t.i);
      const m = new THREE.Mesh(g, this.mat); m.castShadow = this.opt.cast ?? true; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); }
  }
}
const lin = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };

function railTexture() {
  const [c, g] = canvas(256, 128); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(-4, 5, 264, 118); g.lineWidth = 4;
  for (let x = 0; x <= 256; x += 21.33) { g.beginPath(); g.moveTo(x, 4); g.lineTo(x, 124); g.stroke(); } for (let x = 10.6; x < 256; x += 42.66) { for (const y of [38, 90]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); } } g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 11); g.fillRect(0, 116, 256, 8); return tex(c, false);
}

export function buildCity(scene, quality) {
  const R = rng(1960), A = facadeAtlas(), info = { emissive: [] };
  const wall = new THREE.MeshStandardMaterial({ map: A.map, normalMap: A.normalMap, roughnessMap: A.orm, metalnessMap: A.orm, metalness: 1, roughness: 1, vertexColors: true, envMapIntensity: .9 });
  const [pc, pg] = canvas(256, 256); pg.fillStyle = '#eee'; pg.fillRect(0, 0, 256, 256); for (let i = 0; i < 7000; i++) { pg.fillStyle = `rgba(${R() < .5 ? '60,45,25' : '255,255,255'},${R() * .13})`; pg.fillRect(R() * 256, R() * 256, 1 + R() * 3, 1 + R() * 3); }
  const stone = new THREE.MeshStandardMaterial({ map: tex(pc), vertexColors: true, roughness: .88 }), railT = railTexture();
  const rail = new THREE.MeshStandardMaterial({ color: '#23211f', alphaMap: railT, alphaTest: .4, side: THREE.DoubleSide, roughness: .5, metalness: .6 });
  const signM = new THREE.MeshStandardMaterial({ map: signAtlas(), roughness: .55, vertexColors: true });
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide });
  const B = { wall: new Batch(wall), stone: new Batch(stone), rail: new Batch(rail, { cast: quality > 1 }), sign: new Batch(signM, { cast: false }), cloth: new Batch(cloth) };
  const uvOf = i => { const e = .004, u = (i % 4) / 4, v = 1 - (((i / 4) | 0) + 1) / 4; return [u + e, v + e, u + .25 - e, v + .25 - e]; };
  const TINTS = ['#fff3dc', '#ffeccb', '#f6e2bd', '#fff6e6', '#f1dcb4', '#ffe9c4', '#ecdcc0'].map(h => lin(h)), COOL = ['#f1f1ee', '#dedcd6', '#e9e2d8'].map(h => lin(h));
  const AWN = ['#8e2b25', '#28513f', '#c7a24a', '#274867', '#7d3b5a', '#b9582a'], tanks = [], dishes = []; let sign = 0; const faces = [];

  for (const b of CITY.buildings) {
    const P = b.p, near = b.d < 14, sacred = b.s; let area = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; area += p[0] * q[1] - q[0] * p[1]; });
    const cx = P.reduce((s, p) => s + p[0], 0) / P.length, cz = P.reduce((s, p) => s + p[1], 0) / P.length, size = Math.abs(area) / 2;
    const floors = sacred ? 2 : Math.min(26, b.f || (size < 120 ? 2 : near ? 4 + (R() < .35 ? 1 : 0) : 4 + Math.floor(R() * 3.4))), modern = !sacred && (floors > 6 || (!near && R() < .3));
    const G = sacred ? 6 : 4.7, FH = sacred ? 5 : 3.65, H = G + (floors - 1) * FH, tint = modern ? COOL[(R() * 3) | 0] : TINTS[(R() * TINTS.length) | 0], trim = tint.map(c => c * 1.02);
    const main = R() < .5 ? 'arch' : R() < .5 ? 'rect' : 'archShut', alt = R() < .5 ? 'triple' : 'rectShut', bstep = 2 + ((R() * 2) | 0), doBal = !sacred && !modern;
    P.forEach((p, i) => {
      let q = P[(i + 1) % P.length], a = p; const dx = q[0] - p[0], dz = q[1] - p[1], len = hyp(dx, dz); if (len < .3) return;
      const s = area > 0 ? 1 : -1, n = [(s * dz) / len, (-s * dx) / len], r = [n[1], -n[0]]; if (r[0] * dx + r[1] * dz < 0) a = q; // start at the left end seen from the street
      const at = (x, y, z = 0) => [a[0] + r[0] * x + n[0] * z, y, a[1] + r[1] * x + n[1] * z], N = [n[0], 0, n[1]], bays = Math.max(1, Math.round(len / 3.5)), bw = len / bays, plain = len < 2.2;
      const mid = at(len / 2, 0, 1.2), street = near && W.dist(mid[0], mid[2]) > .3; if (street && len > 9 && !sacred) faces.push({ a, r, n, len, H });
      for (let f = 0; f < floors; f++) { const y0 = f ? G + (f - 1) * FH : 0, y1 = f ? y0 + FH : G, last = f === floors - 1;
        for (let k = 0; k < bays; k++) {
          let set = plain ? 'wall' : modern ? 'modern' : sacred ? (f && k % 2 === 0 ? 'arch' : 'wall') : f === 0 ? (street ? ['shopGlass', 'shopGlass', 'shutter', 'arcadeDark', 'door'][(R() * 5) | 0] : R() < .5 ? 'shutter' : 'arcadeDark') : bays > 2 && k === (bays >> 1) ? alt : last && main === 'arch' ? 'archShut' : main;
          if (f === 0 && modern) set = 'shopGlass'; const cell = CELLS[set][(R() * CELLS[set].length) | 0], x0 = k * bw, x1 = x0 + bw, dim = f === 0 ? .93 : 1;
          B.wall.quad(at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1), N, uvOf(cell), tint.map(c => c * dim));
          if (street && f === 0 && !sacred && !plain && (set === 'shopGlass' || set === 'shutter' || set === 'arcadeDark')) {
            if (R() < .62) { const i = sign++ % SIGN_COUNT, u = (i % 2) / 2, v = 1 - (((i / 2) | 0) + 1) / 8, w = Math.min(bw * .92, 3.4), c = x0 + bw / 2, h = w / 4; B.stone.box(a, r, n, c - w / 2 - .06, c + w / 2 + .06, 3.62 - .06, 3.62 + h + .06, 0, .16, lin('#3a342c')); B.sign.quad(at(c - w / 2, 3.62, .17), at(c + w / 2, 3.62, .17), at(c + w / 2, 3.62 + h, .17), at(c - w / 2, 3.62 + h, .17), N, [u, v, u + .5, v + .125], [1, 1, 1]); }
            if (set !== 'shutter' && R() < .6) { const col = lin(AWN[(R() * AWN.length) | 0]), cream = lin('#efe5cf'), m = 8, d = 1.35, yt = 3.5, yb = 2.85; for (let j = 0; j < m; j++) { const q0 = x0 + .2 + ((bw - .4) * j) / m, q1 = x0 + .2 + ((bw - .4) * (j + 1)) / m, C = j % 2 ? cream : col; const ny = d / hyp(d, yt - yb), nz = (yt - yb) / hyp(d, yt - yb); B.cloth.quad(at(q0, yb, d), at(q1, yb, d), at(q1, yt, .02), at(q0, yt, .02), [n[0] * nz, ny, n[1] * nz], [0, 0, 1, 1], C); B.cloth.quad(at(q0, yb - .26, d), at(q1, yb - .26, d), at(q1, yb, d), at(q0, yb, d), N, [0, 0, 1, 1], C); } }
          }
          if (doBal && b.d < 70 && f > 0 && !plain && bw > 2.6 && k % bstep === (bstep >> 1) && !(last && R() < .4)) {
            const w = Math.min(bw * .84, 3), c = x0 + bw / 2, d = .95, y = y0 + .1; B.stone.box(a, r, n, c - w / 2, c + w / 2, y - .1, y + .08, 0, d, trim); for (const e of [-1, 1]) B.stone.box(a, r, n, c + e * w * .36 - .1, c + e * w * .36 + .1, y - .48, y - .1, 0, d * .62, trim);
            const h = .98, u = w / 1.6; B.rail.quad(at(c - w / 2 + .04, y + .08, d - .05), at(c + w / 2 - .04, y + .08, d - .05), at(c + w / 2 - .04, y + .08 + h, d - .05), at(c - w / 2 + .04, y + .08 + h, d - .05), N, [0, 0, u, 1], [1, 1, 1]);
            for (const e of [-1, 1]) B.rail.quad(at(c + e * (w / 2 - .04), y + .08, 0), at(c + e * (w / 2 - .04), y + .08, d - .05), at(c + e * (w / 2 - .04), y + .08 + h, d - .05), at(c + e * (w / 2 - .04), y + .08 + h, 0), [r[0] * e, 0, r[1] * e], [0, 0, .55, 1], [1, 1, 1]);
            if (near && R() < .3) for (let j = 0; j < 4; j++) { const z = d + .04, lx = c - w / 2 + .2 + j * (w - .4) / 4, lh = .5 + R() * .4, C = lin(['#c9d7e2', '#d8a08c', '#efe9dc', '#5d7a94', '#d9c56a', '#a94c4c'][(R() * 6) | 0]); B.cloth.quad(at(lx, y + h - lh, z), at(lx + w / 5.6, y + h - lh, z), at(lx + w / 5.6, y + h + .06, z), at(lx, y + h + .06, z), N, [0, 0, 1, 1], C); }
          } else if (near && !sacred && f > 0 && R() < .12) { const c = x0 + bw * .86; B.stone.box(a, r, n, c - .42, c + .42, y0 + .5, y0 + 1.1, .05, .42, lin('#d8d8d2')); B.stone.box(a, r, n, c - .3, c + .12, y0 + .57, y0 + 1.03, .42, .435, lin('#3a3c3d')); }
        } }
      if (b.d < 90) { // base, string course, cornice and parapet give the facade its shadow lines
        if (!modern) { B.stone.box(a, r, n, 0, len, 0, .55, 0, .07, trim.map(c => c * .72)); B.stone.box(a, r, n, -.1, len + .1, G - .16, G + .1, 0, .24, trim); if (near && floors > 3) B.stone.box(a, r, n, -.05, len + .05, G + (floors - 2) * FH - .08, G + (floors - 2) * FH + .08, 0, .16, trim); B.stone.box(a, r, n, -.25, len + .25, H - .42, H - .18, 0, .3, trim); }
        B.stone.box(a, r, n, -.4, len + .4, H - .18, H + .12, -.3, modern ? .15 : .55, trim, true);
        if (near && !modern) for (let x = .5; x < len; x += .95) B.stone.box(a, r, n, x - .13, x + .13, H - .44, H - .18, .3, .5, trim);
      }
      B.stone.box(a, r, n, 0, len, H + .1, H + .85, -.28, 0, trim.map(c => c * .97), true);
    });
    const shape = P.map(p => new THREE.Vector2(p[0], p[1])); for (const t of THREE.ShapeUtils.triangulateShape(shape, [])) { const v = t.map(i => [P[i][0], H + .1, P[i][1]]), cr = (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]) - (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]); B.stone.tri(cr > 0 ? [v[0], v[2], v[1]] : v, [0, 1, 0], lin(sacred ? '#cfc3ac' : '#9f9789')); }
    const place = () => { for (let j = 0; j < 12; j++) { const p = P[(R() * P.length) | 0], t = .25 + R() * .45; const x = p[0] + (cx - p[0]) * t, z = p[1] + (cz - p[1]) * t; return [x, H + .1, z]; } };
    if (!sacred && b.d < 120) for (let j = 0; j < 2 + size / 260; j++) { tanks.push(place()); if (R() < .6) dishes.push(place()); }
    if (sacred && size > 60) landmark(scene, B, b, cx, cz, H, size, tint);
  }
  for (const k in B) B[k].build(scene);
  // Rooftop water tanks and satellite dishes.
  const D = new THREE.Object3D(), inst = (geo, mat, list, f) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((p, i) => { D.position.set(p[0], p[1], p[2]); D.rotation.set(0, 0, 0); D.scale.set(1, 1, 1); f && f(D, p, i); D.updateMatrix(); m.setMatrixAt(i, D.matrix); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); return m; };
  const tg = new THREE.CylinderGeometry(.75, .75, 1.7, 14); tg.translate(0, 1.55, 0); const tm = inst(tg, new THREE.MeshStandardMaterial({ roughness: .5 }), tanks, d => (d.scale.setScalar(.8 + R() * .5))); tanks.forEach((_, i) => tm.setColorAt(i, new THREE.Color(R() < .6 ? '#1d2022' : R() < .5 ? '#2b5c8a' : '#c9c9c4')));
  const dg = new THREE.SphereGeometry(.62, 14, 6, 0, 6.29, 0, .85); dg.rotateX(1); dg.translate(0, 1.2, 0); inst(dg, new THREE.MeshStandardMaterial({ color: '#d5d5d0', roughness: .5, side: THREE.DoubleSide }), dishes, d => (d.rotation.y = 2.4 + R() * .4));
  cables(scene, faces, R, info); ground(scene, R); square(scene, stone, trimMat()); shopModel(scene, info); barriers(scene, inst, R); surroundings(scene, inst, R);
  return info;
}
const trimMat = () => new THREE.MeshStandardMaterial({ color: '#d9c49b', roughness: .85 });

// Real places of worship stay recognisable, whole and out of play.
function landmark(scene, B, b, cx, cz, H, size, tint) {
  const g = new THREE.Group(), st = new THREE.MeshStandardMaterial({ color: new THREE.Color(...tint).multiplyScalar(.86), roughness: .85 }), add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, big = b.s === 'm' && size > 1500 && cx > 100;
  if (b.s === 'm') {
    const blue = new THREE.MeshStandardMaterial({ color: big ? '#3f7fae' : '#b9ad95', roughness: .4, metalness: big ? .15 : 0 }), r = big ? 11 : Math.min(5, Math.sqrt(size) * .16), y = H + (big ? 12 : .1);
    if (big) { add(new THREE.BoxGeometry(34, 12, 34), st, cx, H + 6, cz); for (const [a, c] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) add(new THREE.SphereGeometry(7, 32, 14, 0, 6.29, 0, 1.57), blue, cx + a * 12, H + 9, cz + c * 12); }
    add(new THREE.CylinderGeometry(r, r, r * .45, 32), st, cx, y + r * .22, cz); add(new THREE.SphereGeometry(r, 40, 20, 0, 6.29, 0, 1.57), blue, cx, y + r * .45, cz); add(new THREE.ConeGeometry(.2, 2.4, 8), blue, cx, y + r * 1.5 + 1, cz);
    const mh = big ? 58 : H + 9, mr = big ? 2 : 1.2; for (const [a, c] of big ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[1, 1]]) { const x = cx + a * (big ? 23 : r * .9), z = cz + c * (big ? 23 : 0); add(new THREE.CylinderGeometry(mr * .85, mr, mh, 14), st, x, mh / 2, z); for (const h of [.55, .78]) add(new THREE.CylinderGeometry(mr * 1.6, mr * 1.1, 1.3, 14), st, x, mh * h, z); add(new THREE.ConeGeometry(mr, mr * 5, 14), blue, x, mh + mr * 2.5, z); }
  } else if (b.s === 'c') {
    const big2 = size > 500, h = big2 ? 27 : 14, w = big2 ? 4.4 : 2.6, x = b.p[0][0] + (cx - b.p[0][0]) * .22, z = b.p[0][1] + (cz - b.p[0][1]) * .22, tile = new THREE.MeshStandardMaterial({ color: '#a3563a', roughness: .8 }); add(new THREE.BoxGeometry(w, h, w), st, x, h / 2, z); add(new THREE.BoxGeometry(w + .6, .5, w + .6), st, x, h * .8, z); const dk = new THREE.MeshStandardMaterial({ color: '#241f1a', roughness: 1 }); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(new THREE.BoxGeometry(a ? .1 : w * .4, h * .12, c ? .1 : w * .4), dk, x + a * w * .5, h * .9, z + c * w * .5);
    const cap = add(new THREE.ConeGeometry(w * .78, w * .8, 4), tile, x, h + w * .4, z); cap.rotation.y = Math.PI / 4; add(new THREE.BoxGeometry(.12, 1.6, .12), dk, x, h + w * .8 + .7, z); add(new THREE.BoxGeometry(.8, .12, .12), dk, x, h + w * .8 + 1, z);
  }
  scene.add(g);
}

function cables(scene, faces, R, info) {
  const seg = [], bulbs = []; let n = 0;
  for (let t = 0; t < 1500 && n < 95; t++) {
    const f = faces[(R() * faces.length) | 0], x = 2 + R() * (f.len - 4), ax = f.a[0] + f.r[0] * x, az = f.a[1] + f.r[1] * x; let d = 1; while (d < 30 && W.dist(ax + f.n[0] * d, az + f.n[1] * d) > .25) d += .5; if (d > 24 || d < 5) continue;
    const bx = ax + f.n[0] * d + f.r[0] * (R() - .5) * 5, bz = az + f.n[1] * d + f.r[1] * (R() - .5) * 5, y0 = 5.3 + R() * 6, y1 = 5.3 + R() * 6, party = n % 7 === 0; n++;
    for (let s = 0; s < (party ? 1 : 1 + R() * 4); s++) { const sag = .5 + R() * 1.3, o = s * .12, pt = u => [ax + (bx - ax) * u, y0 + (y1 - y0) * u - sag * 4 * u * (1 - u) + o, az + (bz - az) * u]; for (let j = 0; j < 12; j++) { seg.push(...pt(j / 12), ...pt((j + 1) / 12)); if (party) bulbs.push(pt((j + .5) / 12)); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3)); scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#1a1816' })));
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.3, 1.1) }), bulbs.length), M = new THREE.Matrix4(); bulbs.forEach((p, i) => m.setMatrixAt(i, M.makeTranslation(p[0], p[1] - .1, p[2]))); m.computeBoundingSphere(); scene.add(m); void info;
}

function ground(scene) {
  const T = groundTextures(), M = 110, x0 = W.x0 - M, z0 = W.z0 - M, sx = W.w * .5 + M * 2, sz = W.h * .5 + M * 2, w = Math.ceil(sx), h = Math.ceil(sz);
  const f = field(CITY.buildings.filter(b => b.d < 120).map(b => b.p), x0, z0, w, h, 1, 5), px = new Uint8Array(w * h); for (let i = 0; i < f.length; i++) px[i] = Math.max(0, Math.min(255, (f[i] + 1) / 6 * 255));
  const sdf = new THREE.DataTexture(px, w, h, THREE.RedFormat); sdf.magFilter = sdf.minFilter = THREE.LinearFilter; sdf.needsUpdate = true;
  const [c, g] = canvas(2048, Math.round((2048 * sz) / sx)), k = 2048 / sx, X = p => (p[0] - x0) * k, Y = p => (p[1] - z0) * k; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.lineJoin = g.lineCap = 'round';
  const line = (p, wd, col, dash) => { g.strokeStyle = col; g.lineWidth = wd * k; g.setLineDash(dash ? dash.map(d => d * k) : []); g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(X(q), Y(q)) : g.moveTo(X(q), Y(q)))); g.stroke(); };
  g.fillStyle = '#00f'; for (const q of CITY.green) { g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p)))); g.fill(); }
  const car = CITY.roads.filter(r => !['pedestrian', 'footway', 'steps', 'path', ''].includes(r.c)), wide = r => (['primary', 'secondary', 'trunk', 'motorway'].includes(r.c) ? 15 : r.c === 'tertiary' ? 13 : 9);
  for (const r of CITY.roads) if (r.c === 'pedestrian') line(r.p, 13, '#000'); for (const r of car) line(r.p, wide(r), '#f00'); for (const r of car) if (wide(r) > 9) { g.globalCompositeOperation = 'lighter'; line(r.p, .2, '#0f0', [2.6, 3.2]); g.globalCompositeOperation = 'source-over'; }
  const mask = tex(c, false, false); mask.flipY = false; mask.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ roughness: .95 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tA: { value: T.asphalt }, nA: { value: T.asphaltN }, tS: { value: T.sett }, nS: { value: T.settN }, tL: { value: T.slab }, nL: { value: T.slabN }, uSdf: { value: sdf }, uMask: { value: mask }, uO: { value: new THREE.Vector4(x0, z0, sx, sz) }, uHole: { value: new THREE.Vector3(POTHOLE.x, POTHOLE.z, POTHOLE.r) } });
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    s.fragmentShader = 'varying vec3 vW; uniform sampler2D tA,nA,tS,nS,tL,nL,uSdf,uMask; uniform vec4 uO; uniform vec3 uHole; vec3 gN; float gR;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 g = (vW.xz - uO.xy) / uO.zw, p = vW.xz; float d = texture2D(uSdf, g).r * 6. - 1.; vec3 m = texture2D(uMask, g).rgb;
        float macro = texture2D(tA, p * .021).r * 1.5 + texture2D(tS, p * .0071).r * .5;
        vec3 a = texture2D(tA, p / 6.).rgb, an = texture2D(nA, p / 6.).rgb, q = texture2D(tS, p / 3.).rgb, qn = texture2D(nS, p / 3.).rgb, l = texture2D(tL, p / 3.).rgb, ln = texture2D(nL, p / 3.).rgb;
        float road = smoothstep(.35, .6, m.r), walk = 1. - smoothstep(1.42, 1.5, d), curb = smoothstep(1.30, 1.36, d) * (1. - smoothstep(1.52, 1.58, d));
        a = mix(a, vec3(.78, .74, .62), m.g * smoothstep(.12, .3, a.r) * .75);
        vec3 col = mix(q, a, road), nn = mix(qn, an, road); col = mix(col, l, walk); nn = mix(nn, ln, walk); col = mix(col, vec3(.62, .57, .47) * (.8 + .4 * a.r), curb); 
        float grass = smoothstep(.4, .7, m.b) * smoothstep(1.6, 2., d); col = mix(col, vec3(.13, .17, .055) * (.6 + a.r * 3.), grass);
        float hd = length(p - uHole.xy) + (a.r - .3) * 1.6; float hole = 1. - smoothstep(uHole.z - .25, uHole.z, hd); col = mix(col, vec3(.045, .038, .03), hole); col *= 1. - .5 * (smoothstep(uHole.z + .5, uHole.z, hd) - hole);
        float gut = 1. - smoothstep(0., .5, abs(d - 1.75)); col *= (.72 + macro * .62) * (1. - .28 * gut) * mix(.5, 1., smoothstep(-.1, 1.1, d));
        diffuseColor.rgb *= col; gN = nn; gR = mix(mix(.72, .9, road), .8, walk) - gut * .25 + grass * .1;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR, .3, 1.);')
      .replace('#include <normal_fragment_maps>', 'vec3 wn = normalize(vec3((gN.x - .5) * 2., (gN.z - .5) * 2. + .2, (gN.y - .5) * 2.)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);');
  };
  const geo = new THREE.PlaneGeometry(1400, 1400, 1, 1); geo.rotateX(-Math.PI / 2); geo.translate(-50, 0, 0); const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; scene.add(mesh);
}

function square(scene, stone, mat) {
  const g = new THREE.Group(), add = (geo, m, y, x = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, dark = new THREE.MeshStandardMaterial({ color: '#2a241d', roughness: .9 }), pale = new THREE.MeshStandardMaterial({ color: '#e6d5b2', roughness: .8 });
  [[5.2, .32], [4.5, .64], [3.8, .96]].forEach(([r, y]) => { add(new THREE.CylinderGeometry(r, r, y, 48), pale, y / 2); });
  add(new THREE.BoxGeometry(4.4, 4.6, 4.4), mat, 3.2); add(new THREE.BoxGeometry(4.9, .35, 4.9), pale, 5.6); add(new THREE.BoxGeometry(3.3, 12, 3.3), mat, 11.7);
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { add(new THREE.BoxGeometry(.6, 13, .6), pale, 11.8, x * 1.6, z * 1.6); add(new THREE.BoxGeometry(.5, 2.6, .5), pale, 20.9, x * 1.25, z * 1.25); }
  add(new THREE.BoxGeometry(4.3, .45, 4.3), pale, 18.2); add(new THREE.BoxGeometry(3.4, 1.3, 3.4), mat, 19); add(new THREE.BoxGeometry(3.3, .3, 3.3), pale, 22.2); add(new THREE.CylinderGeometry(.3, 1.6, 1.5, 4), mat, 23).rotation.y = Math.PI / 4; add(new THREE.BoxGeometry(1.6, 2.4, 1.6), dark, 20.8);
  const [c, k] = canvas(256, 256); k.fillStyle = '#f7f0dc'; k.beginPath(); k.arc(128, 128, 126, 0, 7); k.fill(); k.strokeStyle = '#1d1a16'; k.lineWidth = 9; k.beginPath(); k.arc(128, 128, 120, 0, 7); k.stroke(); for (let i = 0; i < 12; i++) { k.save(); k.translate(128, 128); k.rotate((i * Math.PI) / 6); k.fillStyle = '#1d1a16'; k.fillRect(-4, -110, 8, i % 3 ? 16 : 28); k.restore(); }
  for (const [a, l, w] of [[1.9, 58, 11], [4.45, 88, 7]]) { k.save(); k.translate(128, 128); k.rotate(a); k.fillRect(-w / 2, -l, w, l + 12); k.restore(); } const face = new THREE.MeshStandardMaterial({ map: tex(c, true, false), roughness: .4 });
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, s = Math.sin(a), q = Math.cos(a); const d = add(new THREE.CircleGeometry(1.12, 40), face, 15.8, s * 1.72, q * 1.72); d.rotation.y = a; for (const [y, h, w, o] of [[9.4, 5.2, .9, 1.66], [3.1, 3.2, 1.7, 2.21]]) { const p = add(new THREE.PlaneGeometry(w, h), dark, y, s * o, q * o); p.rotation.y = a; const t = add(new THREE.CircleGeometry(w / 2, 20, 0, Math.PI), dark, y + h / 2, s * o, q * o); t.rotation.y = a; } }
  g.position.set(CLOCK.x, 0, CLOCK.z); g.rotation.y = .12; scene.add(g);
}

function shopModel(scene, info) {
  const g = new THREE.Group(), M = (c, r = .6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  g.position.set(SHOP.x, 0, SHOP.z); g.rotation.y = -SHOP.h; const red = M('#b3261e', .45), steel = M('#8d9296', .4, .7);
  for (const [a, b] of [[-4.6, -4.2], [4.6, -4.2], [-4.6, 4.2], [4.6, 4.2]]) { add(new THREE.CylinderGeometry(.17, .17, 4.3, 14), steel, a, 2.15, b); add(new THREE.CylinderGeometry(.33, .36, 1, 14), M('#e2b21b'), a, .5, b); }
  add(new THREE.BoxGeometry(10.6, .22, 9.8), M('#d9d4c8'), 0, 4.4, 0); add(new THREE.BoxGeometry(10.8, .75, .16), red, 0, 4.6, 4.95); add(new THREE.BoxGeometry(10.8, .75, .16), red, 0, 4.6, -4.95); add(new THREE.BoxGeometry(.16, .75, 10), red, 5.35, 4.6, 0); add(new THREE.BoxGeometry(.16, .75, 10), red, -5.35, 4.6, 0);
  const t = new THREE.MeshStandardMaterial({ map: text(['ABU FIX-IT  •  كاراج أبو تصليح', '"it was like this when it came"'], 1024, 200, '#fff4d8', '#a01d16', '900 $px Lalezar, "Arial Narrow", Tahoma, Arial'), roughness: .5, emissive: '#fff', emissiveIntensity: .12 }); for (const s of [1, -1]) { add(new THREE.BoxGeometry(.12, 1.55, 7.4), M('#fff4d8'), s * 5.2, 5.75, 0); const p = add(new THREE.PlaneGeometry(7.2, 1.4), t, s * 5.27, 5.75, 0); p.rotation.y = s * Math.PI / 2; }
  const [c, k] = canvas(512, 512); k.fillStyle = '#5a5650'; k.fillRect(0, 0, 512, 512); k.fillStyle = '#e8b71d'; for (let i = -16; i < 32; i++) { k.save(); k.beginPath(); k.rect(0, 0, 512, 512); k.rect(464, 48, -416, 416); k.clip('evenodd'); k.beginPath(); k.moveTo(i * 44, 0); k.lineTo(i * 44 + 22, 0); k.lineTo(i * 44 + 22 - 512, 512); k.lineTo(i * 44 - 512, 512); k.fill(); k.restore(); } k.fillStyle = 'rgba(20,16,12,.5)'; for (let i = 0; i < 12; i++) { k.beginPath(); k.ellipse(90 + Math.random() * 330, 90 + Math.random() * 330, 20 + Math.random() * 40, 12 + Math.random() * 26, 1, 0, 7); k.fill(); }
  const pad = add(new THREE.PlaneGeometry(8.4, 7.4), new THREE.MeshStandardMaterial({ map: tex(c, true, false), roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }), 0, .015, 0); pad.rotation.x = -Math.PI / 2; pad.castShadow = false;
  const ty = new THREE.TorusGeometry(.33, .14, 10, 20), rub = M('#161616', .9); for (const [a, b, n] of [[-4.6, -3.3, 4], [4.6, 3.3, 5], [4.6, -3.4, 3]]) for (let i = 0; i < n; i++) { const o = add(ty, rub, a, .14 + i * .27, b); o.rotation.x = Math.PI / 2; } add(new THREE.BoxGeometry(.7, 1.1, .5), red, -4.6, .55, 3.2); add(new THREE.BoxGeometry(.72, .04, .52), steel, -4.6, 1.12, 3.2);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, .07, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(.4, 2.6, .9), transparent: true, opacity: .8 })); ring.rotation.x = Math.PI / 2; ring.position.y = .1; g.add(ring); info.shopRing = ring;
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(5, .08, .3), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.9, 2.5) })); lamp.position.y = 4.24; g.add(lamp); info.shopLamp = lamp; scene.add(g);
}

function barriers(scene, inst, R) {
  const A = CITY.arena, list = [], signs = [];
  A.forEach((p, i) => { const q = A[(i + 1) % A.length], dx = q[0] - p[0], dz = q[1] - p[1], l = hyp(dx, dz), n = Math.floor(l / 2.45); for (let j = 0; j < n; j++) { const t = (j + .5) / n, x = p[0] + dx * t, z = p[1] + dz * t, k = Math.round((z - W.z0) / .5) * W.w + Math.round((x - W.x0) / .5); if (W.solid[k] > .5) { list.push([x, 0, z, Math.atan2(-dz, dx)]); if (list.length % 11 === 4) signs.push([x, z, Math.atan2(-dz, dx)]); } } });
  const s = new THREE.Shape(); s.moveTo(-.42, 0); s.lineTo(.42, 0); s.lineTo(.42, .14); s.lineTo(.2, .42); s.lineTo(.13, 1.05); s.lineTo(-.13, 1.05); s.lineTo(-.2, .42); s.lineTo(-.42, .14); const g = new THREE.ExtrudeGeometry(s, { depth: 2.3, bevelEnabled: false }); g.translate(0, 0, -1.15); g.rotateY(Math.PI / 2);
  const m = inst(g, new THREE.MeshStandardMaterial({ roughness: .95 }), list, (d, p) => { d.rotation.y = p[3] + (R() - .5) * .07; }); list.forEach((_, i) => m.setColorAt(i, new THREE.Color(i % 9 === 0 ? '#b8442f' : i % 9 === 1 ? '#e6dfce' : '#a9a294').multiplyScalar(.8 + R() * .3)));
  const jokes = [['ROAD CLOSED', 'temporarily, since 1997'], ['DETOUR', 'ask anyone, get 5 answers'], ['WORK IN PROGRESS', '(the coffee break part)'], ['NO ENTRY', 'except for my cousin'], ['CITY LIMITS', 'patience limits: 2 km ago']];
  signs.forEach(([x, z, h], i) => { const j = jokes[i % jokes.length], b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1, .06), [0, 1, 2, 3].map(() => new THREE.MeshStandardMaterial({ color: '#d8a11e' })).concat([0, 1].map(() => new THREE.MeshStandardMaterial({ map: text(j, 512, 196, i % 2 ? '#e5ad22' : '#b32a20', i % 2 ? '#191512' : '#fff'), roughness: .5 })))); b.position.set(x, 1.62, z); b.rotation.y = h; b.castShadow = true; scene.add(b); });
}

function palmGeo() {
  const parts = [], T = new THREE.CylinderGeometry(.17, .27, 7, 9, 8), p = T.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 3.5; p.setX(i, p.getX(i) + Math.sin(y * .25) * .35); p.setY(i, y); } T.computeVertexNormals(); const leaf = [], nn = [], idx = [];
  for (let f = 0; f < 17; f++) { const a = f * 2.4, up = .75 - (f / 17) * 1.3, L = 2.9; let px = Math.sin(1.75) * .35, py = 7, pz = 0; for (let s = 0; s < 7; s++) { const t = s / 6, e = up - t * t * 1.7, x1 = px + Math.cos(a) * Math.cos(e) * L / 7, y1 = py + Math.sin(e) * L / 7, z1 = pz + Math.sin(a) * Math.cos(e) * L / 7, w = .5 * Math.sin((t * .85 + .12) * 3.1); for (const sd of [-1, 1]) { const k = leaf.length / 3, wx = -Math.sin(a) * w * sd, wz = Math.cos(a) * w * sd; leaf.push(px, py, pz, x1, y1, z1, (px + x1) / 2 + wx + Math.cos(a) * .15, (py + y1) / 2 - w * .5, (pz + z1) / 2 + wz + Math.sin(a) * .15); for (let q = 0; q < 3; q++) nn.push(-Math.cos(a) * .2, .95, -Math.sin(a) * .2); idx.push(k, k + 1, k + 2); } px = x1; py = y1; pz = z1; } }
  const Lg = new THREE.BufferGeometry(); Lg.setAttribute('position', new THREE.Float32BufferAttribute(leaf, 3)); Lg.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); Lg.setIndex(idx); void parts; return [T, Lg];
}
function surroundings(scene, inst, R) {
  const [T, L] = palmGeo(), spots = [], far = (x, z) => { let d = 1e9; for (const b of CITY.buildings) for (const p of b.p) d = Math.min(d, hyp(p[0] - x, p[1] - z)); return d; };
  const A = CITY.arena; A.forEach((p, i) => { const q = A[(i + 1) % A.length], l = hyp(q[0] - p[0], q[1] - p[1]); for (let s = 6; s < l; s += 11) { const t = s / l, nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l; for (const sg of [1, -1]) { const x = p[0] + (q[0] - p[0]) * t + nx * 3 * sg, z = p[1] + (q[1] - p[1]) * t + nz * 3 * sg; if (W.dist(x, z) < -1.5 && far(x, z) > 5) spots.push([x, 0, z]); } } });
  for (const g of CITY.green) for (let i = 0; i < 9; i++) { const p = g[(R() * g.length) | 0], q = g[(R() * g.length) | 0], x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2; if (W.dist(x, z) < 0 && far(x, z) > 5) spots.push([x, 0, z]); }
  const rot = spots.map(() => [R() * 6.28, .8 + R() * .5]), f = (d, _, i) => { d.rotation.y = rot[i][0]; d.scale.setScalar(rot[i][1]); };
  inst(T, new THREE.MeshStandardMaterial({ color: '#7a654c', roughness: 1 }), spots, f); inst(L, new THREE.MeshStandardMaterial({ color: '#566b2c', roughness: .8, side: THREE.DoubleSide }), spots, f);
  // Mount Lebanon to the east, the sea to the north.
  const v = [], c = [], ix = [], n = 150; for (let i = 0; i <= n; i++) { const a = -1.25 + (i / n) * 3, r = 2300, h = 210 + 170 * Math.sin(i * .11 + 1) * Math.sin(i * .043) + 46 * Math.sin(i * .37) + 22 * Math.sin(i * .93); for (const [y, col] of [[-10, [.62, .68, .72]], [h * .55, [.5, .57, .64]], [h, [.42, .5, .6]]]) { v.push(Math.cos(a) * r, y, Math.sin(a) * r); c.push(...col); } if (i < n) for (const o of [0, 1]) { const k = i * 3 + o; ix.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })));
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 2400), new THREE.MeshStandardMaterial({ color: '#2d5f78', roughness: .25, metalness: .1 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, .05, -1900); scene.add(sea); void shopPosts;
}
