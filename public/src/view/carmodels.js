// The cars: modelled by hand in code, dented by moving their corners, and taken apart piece by piece.
import * as THREE from 'three';
import { Kit, MATS } from './build.js';
import { text, canvas, tex } from './textures.js';
import { clamp } from '../sim/util.js';
import { Frame } from './frame.js';
import { weld, skinned, shadowSkin, NODES, LV, PARTS, TW, TH } from './carskin.js';
import { BUILD, PAL, PAINT, wheel } from './garage.js';
import { carPaint } from './paintwork.js';

const STEEL = '#b9bec2', DARK = '#17181a';
export const colorOf = (car, i) => PAL[car][i % PAL[car].length][0];

let SHADE, SHG; const cache = {}, mats = {}, TV = new THREE.Vector3(), HUB = new THREE.CylinderGeometry(.13, .13, .16, 12).rotateX(Math.PI / 2);
const material = m => (mats[m] ??= MATS[m]());
function decal(t, w, h, at, ry, rx = 0, glow = 0) { const G = new THREE.PlaneGeometry(w, h, 8, 3).toNonIndexed(); G.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(...at)); const m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map: t, roughness: .5, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, emissive: '#fff', emissiveMap: glow ? t : null, emissiveIntensity: glow })); m.userData.orig = G; m.userData.decal = true; m.castShadow = false; m.receiveShadow = true; return m; }
const TX = {}; const tx = (k, ...a) => (TX[k] ??= text(...a));

/** When each part falls off: [zone, damage taken there]. At a bit over half of that it hangs loose first. */
const BREAK = { glassF: ['front', 30], glassB: ['rear', 28], glassL: ['left', 15], glassR: ['right', 15], slider: ['right', 26], crown: ['front', 58], cargo: ['any', 95], load: ['any', 50], luggage: ['any', 40], riders: ['any', 78], spoiler: ['rear', 20], mirrorL: ['left', 5], mirrorR: ['right', 5], fenderL: ['fl', 34], fenderR: ['fr', 34], quarterL: ['rl', 40], quarterR: ['rr', 40], nose: ['front', 58], tail: ['rear', 58], battery: ['front', 70], radiator: ['front', 82], bumperF: ['front', 22], bumperR: ['rear', 22], hood: ['front', 36], boot: ['rear', 40], doorL: ['left', 34], doorR: ['right', 34], beacon: ['any', 60], boom: ['rear', 80], roofsign: ['any', 70] };

/** The painted tail gate: borders, eyes against jealousy, birds, flowers and wise words. */
function truckArt([a, b, c]) {
  const [q, g] = canvas(1024, 772), w = '#fff8e2', t = '#35b4c0', L = (x, y, s, str, col, fnt = 'Lalezar, Tahoma, Arial') => { g.font = `900 ${s}px ${fnt}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = s * .16; g.strokeStyle = '#1a0d08'; g.lineJoin = 'round'; g.strokeText(str, x, y); g.fillStyle = col; g.fillText(str, x, y); }, E = (x, y, rx, ry, col, ro = 0) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, ro, 0, 7); g.fill(); };
  g.fillStyle = a; g.fillRect(0, 0, 1024, 772); for (const [i, col] of [[0, b], [16, c], [30, w], [38, a]]) { g.fillStyle = col; g.fillRect(i, i, 1024 - 2 * i, 772 - 2 * i); } for (let i = 0; i < 26; i++) for (const y of [15, 757]) E(20 + i * 39.4, y, 8, 8, i % 2 ? w : '#e8453c');
  const mir = f => { g.save(); f(); g.restore(); g.save(); g.translate(1024, 0); g.scale(-1, 1); f(); g.restore(); };
  mir(() => { // curls, bird, flowers and eye on each side
    for (const [y, r, col] of [[150, 62, b], [620, 70, t]]) { g.strokeStyle = col; g.lineWidth = 13; g.beginPath(); for (let k = 0; k < 40; k++) { const an = k * .28, rr = r * (1 - k / 44); g.lineTo(140 + Math.cos(an) * rr, y + Math.sin(an) * rr); } g.stroke(); g.strokeStyle = w; g.lineWidth = 3; g.stroke(); }
    E(150, 385, 88, 52, w); E(150, 385, 76, 42, '#2f7fd0'); E(150, 385, 40, 40, w); E(150, 385, 27, 27, '#4db6e8'); E(150, 385, 14, 14, '#0c1420'); for (let k = 0; k < 7; k++) { g.save(); g.translate(150, 385); g.rotate(-2.3 + k * .24); E(0, -78, 5, 15, b); g.restore(); }
    g.fillStyle = w; g.beginPath(); g.moveTo(330, 250); g.quadraticCurveTo(250, 150, 235, 235); g.quadraticCurveTo(250, 300, 330, 282); g.quadraticCurveTo(400, 290, 398, 215); g.quadraticCurveTo(420, 205, 425, 218); g.quadraticCurveTo(405, 185, 380, 205); g.quadraticCurveTo(378, 250, 330, 250); g.fill(); g.strokeStyle = c; g.lineWidth = 5; g.stroke(); E(393, 205, 4, 4, '#111');
    for (const [x, y] of [[70, 270], [70, 500], [300, 560], [250, 120]]) { for (let k = 0; k < 6; k++) { const an = k * 1.047; E(x + Math.cos(an) * 17, y + Math.sin(an) * 17, 12, 12, [b, '#f283b0', w][(x + y) % 3]); } E(x, y, 10, 10, '#e8453c'); E(x + 32, y + 22, 18, 7, '#4fae4a', .6); E(x - 32, y + 22, 18, 7, '#4fae4a', -.6); }
    g.strokeStyle = b; g.lineWidth = 9; g.beginPath(); g.moveTo(230, 690); g.bezierCurveTo(300, 610, 360, 720, 440, 660); g.stroke(); });
  g.fillStyle = c; g.strokeStyle = b; g.lineWidth = 9; g.beginPath(); g.roundRect(262, 62, 500, 108, 46); g.fill(); g.stroke(); L(512, 118, 62, 'المحبة عالطريق', w);
  g.fillStyle = '#1a0d08'; g.beginPath(); g.roundRect(300, 312, 424, 190, 24); g.fill(); g.strokeStyle = w; g.stroke(); L(512, 380, 104, 'MELON', b); L(512, 463, 56, 'EXPRESS 1974', t); L(512, 590, 66, 'مش مستعجل، البطيخ نايم', w); L(512, 690, 36, 'NOT LATE. THE MELONS ARE SLEEPING.', b);
  // half a melon as a coat of arms
  g.save(); g.translate(512, 236); g.beginPath(); g.arc(0, -6, 62, 0, Math.PI); g.fillStyle = '#2d7a37'; g.fill(); g.beginPath(); g.arc(0, -6, 52, 0, Math.PI); g.fillStyle = w; g.fill(); g.beginPath(); g.arc(0, -6, 46, 0, Math.PI); g.fillStyle = '#ee3b3b'; g.fill(); for (let k = 0; k < 6; k++) E(-28 + k * 11, 8 + (k % 2) * 13, 3, 5, '#1a0d08'); g.restore(); return tex(q, true, false);
}

const sumOf = (z, k) => k === 'any' ? z.front + z.rear + z.left + z.right : k === 'fl' ? z.front * .5 + z.left : k === 'fr' ? z.front * .5 + z.right : k === 'rl' ? z.rear * .6 + z.left * .8 : k === 'rr' ? z.rear * .6 + z.right * .8 : z[k];

/** Cuts the finished body into panels that can leave on their own, and fills the space behind them. */
function panels(geo, meta) {
  const [xf, xr, r] = meta.wheels, B = geo.body, bb = new THREE.Box3(); B.paint.computeBoundingBox(); bb.copy(B.paint.boundingBox); const W = bb.max.z, xn = xf + r + .12, xt = xr - r - .12, top = meta.belt + .02;
  const which = (x, y, z) => y > top ? 'body' : x > xn ? 'nose' : x < xt ? 'tail' : Math.abs(z) > W * .7 && Math.abs(x - xf) < r + .16 ? (z > 0 ? 'fenderR' : 'fenderL') : Math.abs(z) > W * .7 && Math.abs(x - xr) < r + .16 ? (z > 0 ? 'quarterR' : 'quarterL') : 'body';
  for (const m of Object.keys(B)) {
    const g = B[m], P = g.attributes.position.array, bins = {}; for (let t = 0; t < P.length; t += 9) (bins[which((P[t] + P[t + 3] + P[t + 6]) / 3, (P[t + 1] + P[t + 4] + P[t + 7]) / 3, (P[t + 2] + P[t + 5] + P[t + 8]) / 3)] ??= []).push(t / 3);
    for (const p in bins) { const o = new THREE.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k], n = a.itemSize, A = new Float32Array(bins[p].length * 3 * n); bins[p].forEach((v, i) => A.set(a.array.subarray(v * n, (v + 3) * n), i * 3 * n)); o.setAttribute(k, new THREE.BufferAttribute(A, n)); } (geo[p] ??= {})[m] = o; } if (!bins.body) delete B[m];
  }
  // height of the bodywork along the car, so that what is inside stays inside
  const P = []; for (const q of ['body', 'nose', 'tail', 'hood', 'boot']) if (geo[q]?.paint) P.push(geo[q].paint.attributes.position.array); const roof = x => { let h = .4; for (const a of P) for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - x) < .16 && Math.abs(a[i + 2]) < W * .6) h = Math.max(h, a[i + 1]); return Math.min(h, meta.belt) - .13; };
  const k = new Kit(), dark = '#1b1a19', n = 9; k.coarse = true; for (let i = 0; i < n; i++) { const x0 = xt + .06 + (xn - xt - .12) * i / n, w = (xn - xt - .12) / n, h = Math.min(roof(x0), roof(x0 + w)), y0 = Math.max(.2, bb.min.y + .06); if (h > y0 + .1) k.box(w + .01, h - y0, W * 1.24, 'trim', i % 2 ? dark : '#24211f', [x0 + w / 2, (h + y0) / 2, 0], { part: 'core' }); }
  const h1 = roof(xn + .1), y1 = bb.min.y + .1, H = Math.max(.24, h1 - y1), c = (h1 + y1) / 2; for (const s of [1, -1]) k.box(Math.max(.1, bb.max.x - xn - .16), .1, .09, 'chrome', '#a9adb0', [(xn + bb.max.x - .16) / 2, y1 + .05, s * W * .5], { part: 'core' });
  const xR = Math.min(xn + .14, bb.max.x - .16); k.box(.07, H, W * 1.02, 'trim', '#9ea4a7', [xR, c, 0], { part: 'radiator' }); for (let i = 0; i < 9; i++) k.box(.09, .012, W * .98, 'chrome', '#e4e7e8', [xR, y1 + (i + .5) * H / 9, 0], { part: 'radiator' }); for (const z of [-.27, .27]) k.put(new THREE.TorusGeometry(H * .36, .025, 5, 14), 'trim', '#111', { rot: [0, Math.PI / 2, 0], at: [xR + .05, c, z * W], part: 'radiator' }); k.cyl(.035, .035, .3, 'trim', '#0c0c0c', [xR - .1, h1 - .02, W * .3], { rot: [0, 0, 1.2], part: 'radiator' });
  k.box(.2, .2, .28, 'trim', '#1d4fa0', [xR, h1 - .08, -W * .66], { part: 'battery' }); k.box(.21, .05, .29, 'trim', '#f2c53d', [xR, h1 - .08, -W * .66], { part: 'battery' }); for (const [z, q] of [[-.07, '#d8261c'], [.07, '#111111']]) k.cyl(.022, .022, .05, 'chrome', q, [xR, h1 + .04, -W * .66 + z], { part: 'battery' });
  Object.assign(geo, k.finish()); return { W, top: Math.max(bb.max.y, meta.belt + .3) };
}

/** One block of the checkpoint: painted concrete with other people's jokes on it. */
let BG, BM; export class BarrierView {
  constructor(c) { if (!BG) { const s = new THREE.Shape([[-.34, 0], [.34, 0], [.34, .12], [.17, .36], [.11, .92], [-.11, .92], [-.17, .36], [-.34, .12]].map(p => new THREE.Vector2(...p))); BG = new THREE.ExtrudeGeometry(s, { depth: 1.96, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 1 }); BG.translate(0, 0, -.98); BG.rotateY(Math.PI / 2); const [q, g] = canvas(512, 256); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#d9d4c8' : '#9c2a22'; g.fillRect(i * 128, 0, 128, 256); } for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '60,50,40' : '190,185,175'},${Math.random() * .3})`; g.fillRect(Math.random() * 512, Math.random() * 256, 2 + Math.random() * 9, 1 + Math.random() * 5); } const t = tex(q); BM = new THREE.MeshStandardMaterial({ map: t, roughness: .95 }); const p = BG.attributes.position, u = BG.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 2 + .5, p.getY(i)); }
    this.root = new THREE.Group(); const m = new THREE.Mesh(BG, BM); m.castShadow = m.receiveShadow = true; const i = +c.id.slice(1) % 4, t = tx('blk' + i, [['انطر هون', 'WAIT HERE'], ['STOP', 'then stop more'], ['ممنوع المرور', 'unless you know someone'], ['5 MINUTES', 'since 2011']][i], 384, 150, null, '#1d1b18', '900 $px Lalezar, Tahoma, Arial'); this.root.add(m, decal(t, .95, .37, [0, .62, .165], 0, -.1), decal(t, .95, .37, [0, .62, -.165], Math.PI, -.1)); this.h = 0; }
  update(b, dt, steer, ground) { this.h = Math.min(1, this.h + dt * 3.4); this.root.position.set(b.x, b.y + (ground ? ground(b.x, b.z) : 0) + (1 - this.h ** 2) * 11, b.z); this.root.rotation.y = -b.h; }
  detach() { return null; } burn() {} dispose() { this.root.removeFromParent(); }
}

/** What the eyes see glides towards what the rules say: dents unfold in a fraction of a second instead of popping. */
const ease = (dt, rate) => 1 - Math.exp(-dt * rate), E3 = new THREE.Euler(), M4 = new THREE.Matrix4();
const GONE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), NEAR = 34;

export class CarView {
  constructor(car, color = 0) {
    this.car = car; this.hang = {}; this.lv = { f: 0, r: 0, l: 0, t: 0, q: 0 }; this.skew = color % 2 ? 1 : -1; this.lostW = [0, 0, 0, 0]; this.sag = { x: 0, z: 0, y: 0 }; const key = car + (color % PAL[car].length); this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt);
    const P = PAL[car][color % PAL[car].length]; if (!cache[key]) { const k = new Kit(), meta = BUILD[car](k, P); const geo = k.finish(), size = panels(geo, meta), [wear, art, matte] = PAINT[car]; cache[key] = { geo, meta, size, skin: weld(geo), paint: carPaint(key, meta.L, meta.top, P[0], wear, meta.wheels.slice(0, 2), art && ((V, g, R) => art(V, g, P, R)), matte), wheel: wheel(meta.wheels[2], meta.wheels[3], meta.style, meta.rim || STEEL) }; }
    const { geo, meta, size, skin, paint, wheel: wg } = cache[key], FR = this.frame = new Frame(meta.L, size.W, meta.belt, size.top); this.meta = meta; this.lost = new Set(); this.paint = paint;
    const D = this.data = new Float32Array(TW * TH * 4); this.goal = new Float32Array(NODES * 4 + 5); this.map = new THREE.DataTexture(D, TW, TH, THREE.RGBAFormat, THREE.FloatType); this.map.needsUpdate = true; this.easing = false;
    const U = this.U = { tCar: { value: this.map }, uBox: { value: new THREE.Vector4(FR.X[0], 1 / (FR.X[1] - FR.X[0]), FR.Z[0], 1 / (FR.Z[1] - FR.Z[0])) }, uBd: { value: new THREE.Vector4(meta.L, meta.belt, this.skew, 0) }, uY: { value: FR.Y } };
    this.parts = {}; skin.names.forEach((n, i) => { const q = this.parts[n] = { name: n, i, visible: true, geo: geo[n], stuck: [], box: null, pos: new THREE.Vector3(), rot: new THREE.Euler() }; Object.defineProperty(q, 'box', { get() { const b = geo[n].box ??= Object.values(geo[n]).reduce((b, g) => (g.isBufferGeometry ? (g.computeBoundingBox(), b.union(g.boundingBox)) : b), new THREE.Box3()); return b; } }); });
    this.mine = []; for (const m in skin.mats) { const { g, full, low } = skin.mats[m], M = skinned((m === 'paint' ? paint : material(m)).clone(), U), mesh = new THREE.Mesh(g, M); mesh.receiveShadow = m !== 'glass'; this.mine.push(M); mesh.onBeforeRender = (r, s, cam) => { const e = this.root.position; if (Math.hypot(e.x - cam.position.x, e.z - cam.position.z) < NEAR) g.setDrawRange(0, full); else g.setDrawRange(full, low); }; this.tilt.add(mesh); }
    { const s = new THREE.Mesh(skin.shade, GONE), n = skin.shade.attributes.position.count; s.castShadow = true; s.customDepthMaterial = shadowSkin(U); this.mine.push(s.customDepthMaterial); s.onBeforeRender = () => skin.shade.setDrawRange(0, -1); s.onBeforeShadow = () => skin.shade.setDrawRange(0, n); this.tilt.add(s); }
    const [xf, xr, r, , z] = meta.wheels; this.wheels = [[xf, -z], [xf, z], [xr, -z], [xr, z]].map(([x, zz], i) => { const h = new THREE.Group(), m = new THREE.Mesh(wg, material('trim')); m.castShadow = car !== 'parked'; h.add(m); h.position.set(x, r, zz); this.root.add(h); return { h, m, front: i < 2, off: 0, toe: 0, seen: [0, 0, 0, 0] }; }); this.r = r; for (const w of this.wheels) { w.x0 = w.tx = w.h.position.x; w.z0 = w.tz = w.h.position.z; } this.L = meta.L; this.belt = meta.belt; this.spin = 0; this.p = this.q = this.vp = this.vq = 0; this.lift = null; this.gp = this.gr = 0;
    const M = Math.PI / 2, F = '900 $px Lalezar, Tahoma, Arial', put = (p, ...d) => this.stick(p, decal(...d)), ends = (p, t, w, h, x, y, z) => { put(p, t, w, h, [x, y, z], 0); put(p, t, w, h, [x, y, -z], Math.PI); };
    if (car === 'tow') { const t = tx('tow', ['THE REPOSSESSOR', 'you park, we profit'], 512, 120, null, '#1d1a14', F); put('doorR', t, .95, .24, [2.05, 1.2, 1.062], 0); put('doorL', t, .95, .24, [2.05, 1.2, -1.062], Math.PI); put('body', tx('tow2', ['ونش  •  توصيل سريع لعند الونش'], 768, 90, null, '#1d1a14', F), 1.4, .17, [3.04, 2.2, 0], M, -.3); }
    if (car === 'taxi') for (const q of [1, -1]) put('roofsign', tx('taxi', ['TAXI تاكسي'], 256, 84, '#eab01a', '#1a1408', F), .6, .18, [-.1 + q * .088, 1.62, 0], q * M, 0, .25);
    if (car === 'suv') put('boot', tx('suv', ['ONLY 84 EASY PAYMENTS'], 512, 70, '#e9e6dc', '#a32018', F), .9, .12, [-2.19, .72, 0], -M);
    if (car === 'van') { put('body', tx('van1', ['سريع، بس مش مستعجل'], 768, 110, null, '#8a2a44', F), 1.0, .14, [1.335, 1.735, 0], M, -.84); put('boot', tx('van2', ['لا تدقّ، الباب مفتوح', 'DO NOT KNOCK, IT IS OPEN'], 768, 220, null, '#3c4f66', F), 1.1, .3, [-2.425, .84, 0], -M); put('doorL', tx('van3', ['VAN 404', 'stop not found'], 512, 170, null, '#7c2f3a', F), .62, .2, [1.02, .78, -.884], Math.PI); }
    if (car === 'bus') { put('body', tx('bus1', ['وين ما كان  •  WHEREVER'], 768, 110, null, '#f3ead2', F), 1.7, .22, [2.572, 2.6, 0], M); put('body', tx('bus2', ['PLEASE HONK', 'the brakes are shy'], 512, 170, '#e9e0cb', '#8a1f16', F), 1.0, .32, [-3.885, 1.2, 0], -M); ends('body', tx('bus3', ['خط أربعة ونص  •  LINE 4½'], 768, 90, null, '#f3ead2', F), 1.6, .18, -1.9, 1.22, 1.158); ends('tail', tx('bus4', ['ما شاء الله', 'ع البريك'], 256, 120, null, '#5a2a22', F), .5, .22, -3.4, .8, 1.145); }
    if (car === 'hummer') { ends('body', tx('hum1', ['WAIT HERE', 'انطر هون'], 512, 200, null, '#d8d2b4', F), .7, .24, .98, .98, 1.1); put('tail', tx('hum2', ['NO RUSH. NO DOORS.'], 512, 80, null, '#d8d2b4', F), 1.1, .17, [-2.412, 1.12, 0], -M); }
    if (car === 'truck') { put('cargo', (TX['art' + color % 3] ??= truckArt(P)), 2.2, 1.66, [-3.185, 1.92, 0], -M); ends('cargo', tx('mel' + color % 3, ['بطيخ عالسكين'], 768, 170, P[2], '#f3ead2', F), 2.3, .5, -.9, 2.02, 1.225); put('crown', tx('crown' + color % 3, ['ملك الطريق', 'KING OF THE ROAD (slow lane)'], 768, 200, null, P[1], F), 1.6, .4, [2.512, 2.58, 0], M); put('bumperR', tx('lost', ['لا تلحقني، أنا كمان ضايع'], 768, 90, '#b04a20', '#fff6d8', F), 1.45, .17, [-3.345, .56, .22], -M); }
    const [pl, py, both, pf, pr] = meta.plate, PL = pl || ['B 2 LATE', 'WAS 4 SALE', 'MOM 111'][color % 3], red = /taxi|bus|van/.test(car), pt = tx('pl' + PL, [PL], 320, 76, red ? '#a8281f' : '#e9e6da', red ? '#ffffff' : '#1a2a5b', '900 $px Arial'); if (both) put('bumperF', pt, .5, .12, [pf + .03, py, 0], M); put('bumperR', pt, .5, .12, [pr - .03, py, meta.plate[5] || 0], -M);
    if (!SHADE) { const [c, g] = canvas(128, 128), q = g.createRadialGradient(64, 64, 8, 64, 64, 64); q.addColorStop(0, 'rgba(0,0,0,.95)'); q.addColorStop(.62, 'rgba(0,0,0,.7)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); SHADE = new THREE.MeshBasicMaterial({ map: tex(c, true, false), transparent: true, depthWrite: false, opacity: .72, polygonOffset: true, polygonOffsetFactor: -3 }); SHG = new THREE.PlaneGeometry(1, 1).rotateX(-M); } this.shade = new THREE.Mesh(SHG, SHADE); this.shade.scale.set(meta.L * 2.3, 1, size.W * 2.7); this.root.add(this.shade);
    if (this.parts.engine) this.parts.engine.visible = false; for (const n in this.parts) this.place(this.parts[n]);
  }
  /** A picture on a panel. It bends, hangs and leaves with it. */
  stick(p, m) { const q = this.parts[p]; if (!q) return; const g = m.geometry; g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(q.i + .5), 1)); g.computeBoundingSphere(); g.boundingSphere.radius += .8; m.userData.base = m.material; m.material = skinned(m.material.clone(), this.U, true); this.mine.push(m.material); m.onBeforeRender = null; m.onBeforeRender = () => {}; q.stuck.push(m); this.tilt.add(m); }
  /** Writes where a panel hangs, or nothing at all when it has left. */
  place(q) { const o = (PARTS + q.i * 3) * 4, D = this.data; if (!q.visible) D.fill(0, o, o + 12); else { const e = M4.makeRotationFromEuler(q.rot).elements; for (let r = 0; r < 3; r++) { D[o + r * 4] = e[r]; D[o + r * 4 + 1] = e[r + 4]; D[o + r * 4 + 2] = e[r + 8]; D[o + r * 4 + 3] = q.pos.getComponent(r); } } this.map.needsUpdate = true; }
  /** x,z local hit point; dx,dz local push direction; inside = shape of the obstacle, see Frame.hit. Returns the number of beams snapped. */
  dent(x, z, dx, dz, amount, zones, inside) {
    const depth = Math.min(.9, .06 + amount * .03); inside ??= (px, py, pz, s) => { const R = .5, X = px - (x + dx * (s - R)), Z = pz - (z + dz * (s - R)), a = X * dx + Z * dz, b = X * dz - Z * dx, k = R * R - b * b; return k > 0 && a > -R && py < 1.2 ? Math.sqrt(k) - a : 0; };
    const n = this.frame.hit(inside, dx, dz, depth, x, z); for (const w of this.wheels) { const d = Math.hypot(w.x0 - x, w.z0 - z); if (d < 1.3) w.off = clamp(w.off + (Math.random() - .5) * amount * .03, -.45, .45); } this.setDamage(zones); return n;
  }
  setDamage(z) { const k = (v, h) => 1 - Math.exp(-v / h); this.lv = { f: k(z.front, 34), r: k(z.rear, 40), l: k(z.left, 42), t: k(z.right, 42), q: k(z.front + z.rear + z.left + z.right, 120) }; this.aim(); }
  /** The new shape to unfold into. */
  aim() {
    const { p, q, c } = this.frame, G = this.goal, d = [0, 0, 0, 0], F = this.frame; for (let i = 0, a = 0, b = 0; i < NODES; i++, a += 4, b += 3) { G[a] = p[b] - q[b]; G[a + 1] = p[b + 1] - q[b + 1]; G[a + 2] = p[b + 2] - q[b + 2]; G[a + 3] = c[i]; } const k = NODES * 4, v = this.lv; G[k] = v.f; G[k + 1] = v.r; G[k + 2] = v.l; G[k + 3] = v.t; G[k + 4] = v.q; this.data[(LV + 1) * 4 + 1] = F.bent || this.data[(LV + 1) * 4 + 1] ? 1 : 0;
    this.wskin ??= F.bind(Float32Array.from(this.wheels.flatMap(w => [w.x0, this.r, w.z0]))); this.wheels.forEach((w, i) => { F.sample(this.wskin, i, d); w.tx = w.x0 + clamp(d[0], -.4, .4) * .8; w.tz = w.z0 + clamp(d[2], -.3, .3) * .7; w.toe = clamp((d[2] - d[0]) * .5 * (w.z0 > 0 ? 1 : -1), -.35, .35); }); this.easing = true;
  }
  unfold(k) { const D = this.data, G = this.goal; let far = 0; for (let i = 0; i < G.length; i++) { const e = G[i] - D[i]; D[i] += e * k; if (e > far) far = e; else if (-e > far) far = -e; } this.map.needsUpdate = true; if (far * (1 - k) < .001) this.easing = false; }
  settle() { this.unfold(1); }
  /** One corner of the body where the crash has put it: the same sums as in carskin.js. */
  bend(x, y, z, o) {
    const { f, r, l, t, q } = this.lv, a = x / this.L, h = y - this.belt; o[0] = x; o[1] = y + (l + t) * .08 * a * a; o[2] = z + (t - l) * .2 * a * a; if (h > 0) { o[1] -= q * h * .24; o[2] += q * h * .14 * this.skew + (l - t) * h * .1; o[0] -= (f - r) * h * .12; }
  }
  /** A bent copy of a panel, for when it leaves the car. */
  bake(g) {
    const F = this.frame, G = g.clone(), p = G.attributes.position.array, q = g.attributes.position.array, skin = F.bind(q), o = [0, 0, 0], d = [0, 0, 0, 0]; for (let i = 0; i < p.length; i += 3) { const x = q[i], y = q[i + 1], z = q[i + 2]; this.bend(x, y, z, o); if (F.bent) { F.sample(skin, i / 3, d); o[0] += d[0]; o[1] += d[1] + d[3] * Math.sin(x * 13 + z * 2.3) * .13; o[2] += d[2] + d[3] * Math.sin(x * 10 + y * 9) * .07; } p[i] = o[0]; p[i + 1] = Math.max(.05, o[1]); p[i + 2] = o[2]; }
    const n = G.attributes.normal, was = n.array.slice(); G.computeVertexNormals(); for (let i = 0; i < was.length; i++) n.array[i] = n.array[i] * .5 + was[i] * .5; G.normalizeNormals(); G.deleteAttribute('aPart'); return G;
  }
  /** Parts that start to flap: hinged on one edge until they finally let go. */
  loosen(zones) { const out = []; for (const p in BREAK) { if (/^(fender|quarter|nose|tail|battery|radiator|glass)/.test(p)) continue; const g = this.parts[p]; if (!g || this.lost.has(p) || this.hang[p]) continue; const [z, lim] = BREAK[p]; if (lim < 6 || sumOf(zones, z) < lim * .5) continue; const b = g.box; const c = b.getCenter(new THREE.Vector3()), s = this.skew, k = p.startsWith('bumper') ? 'drag' : p === 'hood' ? 'hood' : p === 'boot' ? 'boot' : p.startsWith('door') ? 'door' : 'top'; this.hang[p] = { k, s: p === 'doorL' ? -1 : p === 'doorR' ? 1 : s, h: b.max.z - b.min.z, v: k === 'drag' ? new THREE.Vector3(c.x, c.y, s > 0 ? b.max.z : b.min.z) : k === 'hood' ? new THREE.Vector3(b.min.x, b.max.y, 0) : k === 'boot' ? new THREE.Vector3(c.x, c.y, s > 0 ? b.max.z : b.min.z) : k === 'door' ? new THREE.Vector3(b.max.x, c.y, c.z) : new THREE.Vector3(c.x, b.min.y, c.z), ph: Math.random() * 6 }; if (p === 'hood' && this.parts.engine) this.show('engine'); out.push(p); } return out; }
  /** Loose panels swing, slowly enough to look heavy. */
  flap(u, lat, dt) {
    const sp = Math.min(1, Math.abs(u) / 20); this.beat = (this.beat || 0) + dt * (5 + sp * 5); this.lat = (this.lat || 0) + (lat - (this.lat || 0)) * ease(dt, 5); const L = this.lat; for (const p in this.hang) { const h = this.hang[p], g = this.parts[p], j = Math.sin(this.beat + h.ph) * .5; if (this.lost.has(p)) continue; h.in = Math.min(1, (h.in || 0) + dt * 3); const r = g.rot.set(0, 0, 0); if (h.k === 'drag') r.x = -h.s * (Math.asin(Math.min(.95, (h.v.y - .1) / h.h)) + j * .05 * sp); else if (h.k === 'hood') r.z = .2 + sp * .5 + j * .13 * (.2 + sp); else if (h.k === 'boot') r.y = h.s * clamp(.5 + Math.abs(L) * .02 + j * .3 * (.2 + sp), .1, 1.6); else if (h.k === 'door') r.y = h.s * clamp(.35 + L * .03 * h.s + j * .22 * (.2 + sp), .05, 1.2); else { r.x = h.s * .16 + j * .09 * (.2 + sp) + clamp(L * .01, -.2, .2); r.z = -.05 + j * .04 * sp; }
      r.x *= h.in; r.y *= h.in; r.z *= h.in; g.pos.copy(h.v).sub(TV.copy(h.v).applyEuler(r)); this.place(g); } }
  /** A wheel leaves; the car sags onto its axle. Returns the wheel as a loose object. */
  loseWheel(i) { const w = this.wheels[i]; if (this.lostW[i]) return null; this.lostW[i] = 1; this.root.updateMatrixWorld(true); const m = new THREE.Mesh(w.m.geometry, w.m.material), o = new THREE.Group(); m.castShadow = true; o.add(m); w.m.getWorldPosition(o.position); w.m.getWorldQuaternion(o.quaternion); o.userData.size = new THREE.Vector3(this.r * 2, this.r * 2, this.r * 2); w.m.visible = false; w.hub ??= new THREE.Mesh(HUB, material('chrome')); w.h.add(w.hub); w.hub.visible = true; return o; }
  /** Fire damage: the paint around the engine turns to charcoal. */
  char(k) { this.data[(LV + 1) * 4 + 2] = k; this.map.needsUpdate = true; }
  /** Parts that should come off now, given the damage per zone. */
  shed(zones) { const out = []; for (const p in BREAK) if (this.parts[p] && !this.lost.has(p)) { const [z, lim] = BREAK[p]; if (sumOf(zones, z) >= lim) out.push(p); } return out; }
  /** Removes a part from the car and returns it as a loose object in world space. */
  detach(p) {
    const q = this.parts[p]; if (!q || this.lost.has(p)) return null; this.lost.add(p); this.root.updateMatrixWorld(true); const c = new THREE.Group(), bb = new THREE.Box3(), add = (g, m) => { const b = this.bake(g), e = new THREE.Mesh(b, m); b.computeBoundingBox(); bb.union(b.boundingBox); e.castShadow = e.receiveShadow = true; c.add(e); }; for (const m in q.geo) if (q.geo[m].isBufferGeometry) add(q.geo[m], m === 'paint' ? this.paint : material(m)); for (const d of q.stuck) { add(d.geometry, d.userData.base); c.children.at(-1).castShadow = false; d.visible = false; }
    q.visible = false; this.place(q); const mid = bb.getCenter(new THREE.Vector3()), o = new THREE.Group(); c.position.copy(mid).negate(); if (p === 'hood' && this.parts.engine) this.show('engine'); o.add(c); o.position.copy(mid).applyMatrix4(this.tilt.matrixWorld); o.quaternion.copy(this.root.quaternion); o.userData.size = bb.getSize(new THREE.Vector3()); return o;
  }
  show(n) { const q = this.parts[n]; if (q && !q.visible && !this.lost.has(n)) { q.visible = true; this.place(q); } }
  repair() { this.lost.clear(); this.hang = {}; this.lostW = [0, 0, 0, 0]; this.lv = { f: 0, r: 0, l: 0, t: 0, q: 0 }; this.frame.reset(); this.char(0); this.aim(); for (const n in this.parts) { const g = this.parts[n]; g.visible = n !== 'engine'; g.rot.set(0, 0, 0); g.pos.set(0, 0, 0); this.place(g); for (const d of g.stuck) d.visible = true; } for (const w of this.wheels) { w.off = w.toe = 0; w.m.visible = true; if (w.hub) w.hub.visible = false; } }
  burn() { this.data[(LV + 1) * 4 + 3] = 1; if (this.parts.driver) { this.parts.driver.visible = false; this.place(this.parts.driver); } this.map.needsUpdate = true; this.burnt = true; }
  /** ground: height of the pavement at a point, so that wheels climb a kerb one after the other. */
  update(b, dt, steer = 0, ground = null) {
    if (this.easing) this.unfold(ease(dt, 15)); const s = b.spec, R = this.root, c = Math.cos(b.h), n = Math.sin(b.h), sr = Math.abs(Math.sin(b.roll)), over = clamp((Math.abs(b.roll) - .12) / .5, 0, 1); let gy = 0, gp = 0, gr = 0;
    if (ground) { const g = this.wheels.map(w => ground(b.x + c * w.x0 - n * w.z0, b.z + n * w.x0 + c * w.z0)); gy = (g[0] + g[1] + g[2] + g[3]) / 4; gp = Math.atan2(g[0] + g[1] - g[2] - g[3], 2 * (this.wheels[0].x0 - this.wheels[2].x0)); gr = Math.atan2(g[0] + g[2] - g[1] - g[3], 4 * this.wheels[1].z0); }
    const e1 = this.lift == null ? 1 : ease(dt, 11); this.lift = (this.lift ?? 0) + (gy - (this.lift ?? 0)) * e1; this.gp += (gp - this.gp) * e1; this.gr += (gr - this.gr) * e1; const ly = b.y + this.lift; b.gy = ly;
    const lift = ly + over * over * (3 - 2 * over) * (sr * s.hw * .9 + (Math.cos(b.roll) < 0 ? -Math.cos(b.roll) * s.ht * .92 : 0)); R.position.set(b.x, lift, b.z); this.shade.position.y = .035 + this.lift - lift; this.shade.visible = b.y < .25 && lift - this.lift < .35; R.rotation.order = 'YXZ'; R.rotation.set(b.roll + this.gr, -b.h, b.pitch + this.gp);
    const u = b.vx * c + b.vz * n, lat = u * b.w, tp = clamp(b.accelF * .0028, -.07, .06), tq = clamp(lat * -.0062, -.12, .12) * (s.ht > 2 ? 1.15 : 1);
    for (let t = Math.min(dt, .05); t > 1e-5; t -= 1 / 120) { const h = Math.min(t, 1 / 120); this.vp += ((tp - this.p) * 90 - this.vp * 13) * h; this.p += this.vp * h; this.vq += ((tq - this.q) * 90 - this.vq * 13) * h; this.q += this.vq * h; }
    let sx = 0, sz = 0, sy = 0; this.lostW.forEach((v, i) => { if (v) { sx += (i % 2 ? 1 : -1) * .07; sz += (i < 2 ? -1 : 1) * .045; sy -= .05; } }); const e = ease(dt, 5), G = this.sag; G.x += (sx - G.x) * e; G.z += (sz - G.z) * e; G.y += (sy - G.y) * e; const limp = sx || sz ? Math.sin(this.spin * .5) * .006 * Math.min(1, Math.abs(u) / 6) : 0;
    this.tilt.rotation.set(this.q + G.x + limp, 0, this.p + G.z); this.tilt.position.y = G.y + Math.sin(performance.now() * .05) * .003; this.flap(u, lat, dt); if (this.parts.driver?.visible) { const T = performance.now() * .001, d = this.parts.driver; d.rot.z = Math.sin(T * 11) * .012; d.pos.y = Math.sin(T * 13) * .008; this.place(d); }
    this.spin -= (u / this.r) * dt; const k = ease(dt, 15); for (const w of this.wheels) { const q = w.seen; q[0] += (w.tx - w.x0 - q[0]) * k; q[1] += (w.tz - w.z0 - q[1]) * k; q[2] += (w.toe - q[2]) * k; q[3] += (w.off - q[3]) * k; w.h.position.x = w.x0 + q[0]; w.h.position.z = w.z0 + q[1]; w.h.rotation.y = (w.front ? -steer * .5 : 0) + q[3] + q[2]; w.h.rotation.x = q[3] * .9 + Math.sin(this.spin) * q[3] * .2; w.m.rotation.z = this.spin; }
  }
  dispose() { for (const m of this.mine) m.dispose(); for (const n in this.parts) for (const d of this.parts[n].stuck) { d.geometry.dispose(); d.userData.base.dispose(); } this.map.dispose(); this.root.removeFromParent(); }
}
