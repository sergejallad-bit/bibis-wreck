// The cars: modelled by hand in code, dented by moving their corners, and taken apart piece by piece.
import * as THREE from 'three';
import { Kit, MATS } from './build.js';
import { text } from './textures.js';
import { clamp } from '../sim/util.js';

const GLASS = '#10181d', DARK = '#17181a', RUB = '#141414', STEEL = '#b9bec2';
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const taper = (belt, top, tumble, x1, L, nose, tail = nose) => v => { const t = smooth(belt, top, v.y); v.z *= 1 - tumble * t; const k = Math.max(0, (Math.abs(v.x) - x1) / (L - x1)); v.z *= 1 - (v.x > 0 ? nose : tail) * k * k; };

function wheel(r, w, rim = STEEL) {
  const k = new Kit(), pr = [[r * .62, -w / 2 + .02], [r * .86, -w / 2], [r * .97, -w * .36], [r, -w * .2], [r, w * .2], [r * .97, w * .36], [r * .86, w / 2], [r * .62, w / 2 - .02]].map(p => new THREE.Vector2(...p)); k.put(new THREE.LatheGeometry(pr, 18), 'trim', RUB, { rot: [Math.PI / 2, 0, 0] });
  for (const s of [1, -1]) { k.put(new THREE.CylinderGeometry(r * .63, r * .63, .02, 26), 'trim', '#3b3e41', { rot: [Math.PI / 2, 0, 0], at: [0, 0, s * (w / 2 - .06)] }); k.put(new THREE.TorusGeometry(r * .6, r * .055, 4, 18), 'trim', rim, { at: [0, 0, s * (w / 2 - .02)] }); k.cyl(r * .17, r * .2, .05, 'trim', rim, [0, 0, s * (w / 2 - .02)], { rot: [Math.PI / 2, 0, 0] }); for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.put(new THREE.BoxGeometry(r * .52, r * .17, .035), 'trim', rim, { at: [Math.cos(a) * r * .36, Math.sin(a) * r * .36, s * (w / 2 - .035)], rot: [0, 0, a] }); } }
  return k.finish().body.trim;
}

const PAL = { icecream: [['#f7a8bf', '#fff3dd', '#7fd0bd'], ['#8fd3f0', '#fffbe9', '#f28fb1'], ['#c9a7ec', '#fff6e2', '#ffd36a']], tow: [['#f08a12', '#1c1c1e'], ['#c42b22', '#ece7da'], ['#2b7d8c', '#f2e6c4']], school: [['#f4f3ee', '#d42a24'], ['#f3cf2b', '#1d1d1f'], ['#8fd05c', '#ffffff']] };
export const colorOf = (car, i) => PAL[car][i % 3][0];

const BUILD = {
  icecream(k, [a, b, c]) {
    k.warp = taper(1.25, 2.6, .05, 1.9, 2.75, .1, .03); const W = 1.08;
    k.body([[-2.72, .42], [2.6, .42], [2.75, .62], [2.75, 1.16], [2.42, 1.36], [1.86, 2.36], [1.62, 2.56], [-2.62, 2.6], [-2.75, 2.46]], W, (x, y) => (y < 1.02 ? a : y < 1.13 ? c : b), { wheels: [[-1.7, .4, .5], [1.75, .4, .5]], bevel: .13, cuts: [[1, 1.02], [1, 1.13]] });
    k.pane([2.37, 1.45], [1.9, 2.28], .86, 'glass', GLASS); k.side([[2.2, 1.45], [1.8, 2.16], [1.18, 2.16], [1.18, 1.45]], W + .006, 'glass', GLASS);
    k.side([[.75, 1.22], [.75, 2.2], [-1.75, 2.2], [-1.75, 1.22]], W + .006, 'glass', '#2a1c12', { only: 1 }); // serving hatch
    k.box(2.7, .06, .42, 'trim', '#e9ddc2', [-.5, 1.2, W + .18], { part: 'counter' }); for (let i = 0; i < 8; i++) { const x = -1.72 + i * .35; k.put(new THREE.BoxGeometry(.35, .035, .72, 1, 1, 3), 'trim', i % 2 ? '#fff8ea' : a, { rot: [.42, 0, 0], at: [x, 2.18, W + .3], part: 'awning' }); k.cyl(.175, .175, .03, 'trim', i % 2 ? '#fff8ea' : a, [x, 2.02, W + .62], { rot: [Math.PI / 2, 0, 0], part: 'awning' }); }
    for (let i = 0; i < 6; i++) { k.put(new THREE.ConeGeometry(.07, .22, 9), 'trim', '#d39a4e', { rot: [Math.PI, 0, 0], at: [-1.4 + i * .3, 1.36, W + .16], part: 'counter' }); k.ball(.085, 'trim', [a, '#fff3dd', '#6b4128', c][i % 4], [-1.4 + i * .3, 1.5, W + .16], { part: 'counter' }); }
    const S = ['#e8447a', '#3bb3c9', '#ffd23c', '#7dc855', '#8d5bd0']; for (let i = 0; i < 44; i++) { const q = Math.sin(i * 91.7) * 43758.5, u = q - Math.floor(q), q2 = Math.sin(i * 37.3) * 9758.5, v = q2 - Math.floor(q2), s = i % 2 ? 1 : -1; if (s > 0 && u > .32 && u < .82) continue; k.box(.13, .035, .02, 'trim', S[i % 5], [-2.55 + u * 3.7, 1.25 + v * 1.1, s * (W - (v * .045))], { rot: [0, 0, u * 6] }); }
    // the cone
    const cx = -.6; k.cyl(.66, .5, .16, 'trim', '#d8d2c4', [cx, 2.66, 0], { part: 'cone' }); k.put(new THREE.ConeGeometry(.6, 1.25, 20, 6), 'trim', (x, y) => (Math.floor(y * 9 + x * 9) % 2 ? '#c98d42' : '#e0aa5d'), { rot: [Math.PI, 0, 0], at: [cx, 3.24, 0], part: 'cone' }); k.ball(.64, 'paint', a, [cx, 3.98, 0], { part: 'cone' }); k.ball(.52, 'paint', '#fff0d6', [cx + .06, 4.5, .05], { part: 'cone' }); k.ball(.38, 'paint', c, [cx, 4.94, 0], { part: 'cone' }); k.ball(.13, 'paint', '#c9152b', [cx, 5.33, 0], { part: 'cone' });
    for (let i = 0; i < 9; i++) { const t = i * .7; k.ball(.15, 'paint', a, [cx + Math.cos(t) * .56, 3.72 - (i % 3) * .07, Math.sin(t) * .56], { scale: [1, 1.5, 1], part: 'cone' }); } for (const s of [1, -1]) { k.ball(.09, 'trim', '#1a1a1a', [cx + .6, 4.04, s * .2], { part: 'cone' }); k.cyl(.05, .24, .34, 'chrome', STEEL, [1.2, 2.78, s * .4], { rot: [0, 0, -Math.PI / 2] }); }
    front(k, 2.75, .66, .98, W, .13); bumpers(k, 2.8, -2.8, .5, W, '#e8e2d2'); rearDoors(k, -2.755, .7, 2.3, .9, b); doors(k, [[1.12, .5], [1.12, 1.01], [.2, 1.01], [.2, .5]], W, a);
    mirrors(k, 2.05, 1.75, W); return { wheels: [1.75, -1.7, .43, .27, W - .15], smoke: [2.4, 1.2] };
  },
  tow(k, [a, b]) {
    k.warp = taper(1.2, 2.1, .1, 2, 2.85, .09, 0); const W = 1.04;
    k.body([[-2.8, .5], [2.7, .5], [2.82, .7], [2.8, 1.18], [1.72, 1.32], [1.22, 2.0], [1.05, 2.1], [.12, 2.12], [-.02, 2.0], [-.06, 1.06], [-2.8, 1.06]], W, (x, y) => (y < .78 ? b : x < -.1 && y > 1.02 ? '#3a3c3e' : a), { wheels: [[-1.85, .46, .55], [1.8, .46, .55]], bevel: .09, cuts: [[1, .78], [1, 1.02], [0, -.1]] });
    k.pane([1.69, 1.36], [1.26, 1.95], .84, 'glass', GLASS); k.side([[1.52, 1.36], [1.14, 1.93], [.22, 1.95], [.2, 1.36]], W + .006, 'glass', GLASS); k.pane([-.045, 1.35], [-.025, 1.92], .75, 'glass', GLASS);
    // boom, winch and hook
    for (const s of [1, -1]) { k.box(2.75, .17, .15, 'paint', a, [-1.7, 1.78, s * .27], { rot: [0, 0, -.47], part: 'boom' }); k.box(.14, .95, .14, 'trim', '#2c2e30', [-1.55, 1.42, s * .27], { part: 'boom' }); }
    k.cyl(.2, .2, .7, 'trim', '#55585b', [-.75, 1.27, 0], { rot: [Math.PI / 2, 0, 0], part: 'boom' }); k.cyl(.13, .13, .66, 'chrome', STEEL, [-2.86, 2.36, 0], { rot: [Math.PI / 2, 0, 0], part: 'boom' }); k.cyl(.02, .02, .8, 'trim', '#222', [-2.96, 1.95, 0], { part: 'boom' }); k.put(new THREE.TorusGeometry(.13, .04, 8, 16, 4.6), 'chrome', '#d9a520', { at: [-2.96, 1.45, 0], part: 'boom' });
    for (const s of [1, -1]) { k.box(1.05, .42, .3, 'paint', b, [-.68, 1.27, s * .86]); k.box(.9, .06, .02, 'chrome', STEEL, [-.68, 1.27, s * 1.02]); k.cyl(.065, .065, 1.5, 'chrome', STEEL, [-.16, 1.92, s * .8]); k.cyl(.05, .07, .18, 'trim', DARK, [-.16, 2.7, s * .8]); }
    k.box(.24, .1, 1.3, 'trim', DARK, [.6, 2.17, 0], { part: 'beacon' }); for (const z of [-.5, -.17, .17, .5]) k.cyl(.12, .13, .17, 'glow', '#ff9d14', [.6, 2.29, z], { part: 'beacon' });
    // bull bar: this truck argues with its face
    k.box(.2, .42, 2.0, 'trim', '#25272a', [2.92, .68, 0], { part: 'bumperF' }); for (const z of [-.62, 0, .62]) k.box(.12, .85, .12, 'trim', '#25272a', [2.95, .95, z], { part: 'bumperF' }); k.cyl(.055, .055, 1.5, 'chrome', STEEL, [2.96, 1.33, 0], { rot: [Math.PI / 2, 0, 0], part: 'bumperF' }); k.box(.16, .24, 2.0, 'trim', '#25272a', [-2.86, .62, 0], { part: 'bumperR' }); for (let i = 0; i < 8; i++) k.box(.02, .2, .12, 'trim', i % 2 ? '#e8c31c' : '#1a1a1a', [-2.945, .62, -.9 + i * .257], { part: 'bumperR' });
    front(k, 2.81, .8, 1.06, W, .1); hood(k, [2.74, 1.195], [1.78, 1.32], .86, a); doors(k, [[1.24, .68], [1.24, 1.32], [.16, 1.32], [.16, .68]], W, a); mirrors(k, 1.42, 1.58, W);
    return { wheels: [1.8, -1.85, .47, .32, W - .17], smoke: [2.2, 1.25] };
  },
  school(k, [a, b]) {
    k.warp = taper(.86, 1.42, .17, 1.15, 1.98, .13, .08); const W = .84;
    k.body([[-1.9, .27], [1.9, .25], [1.97, .4], [1.94, .66], [1.78, .78], [.92, .92], [.3, 1.34], [.1, 1.4], [-1.02, 1.43], [-1.3, 1.36], [-1.74, .94], [-1.95, .88], [-1.97, .45]], W, (x, y) => (y > .52 && y < .62 ? b : a), { wheels: [[-1.24, .3, .37], [1.24, .3, .37]], bevel: .09, edge: .22, cuts: [[1, .52], [1, .62]] });
    k.pane([.87, .965], [.36, 1.315], .66, 'glass', GLASS); k.pane([-1.34, 1.31], [-1.7, .98], .62, 'glass', GLASS); k.side([[.72, .93], [.28, 1.27], [-.32, 1.31], [-.32, .92]], W + .005, 'glass', GLASS); k.side([[-.4, .92], [-.4, 1.31], [-1.02, 1.31], [-1.38, .95]], W + .005, 'glass', GLASS);
    // roof sign
    k.box(.34, .1, 1.05, 'trim', '#2a2a2a', [-.35, 1.47, 0], { part: 'roofsign' }); k.box(.26, .4, 1.16, 'paint', '#fffbe8', [-.35, 1.71, 0], { part: 'roofsign' });
    front(k, 1.955, .5, .68, W, .07); bumpers(k, 2.0, -2.0, .37, W, '#2c2d2f'); hood(k, [1.76, .79], [.98, .915], .68, a); doors(k, [[.62, .34], [.7, .9], [-.35, .9], [-.35, .34]], W, a); mirrors(k, .72, .98, W); mirrors(k, .95, .98, W, .8); rearDoors(k, -1.965, .5, .84, .58, a);
    return { wheels: [1.24, -1.24, .31, .2, W - .1], smoke: [1.6, .85] };
  },
};
const PARKC = ['#8f9aa0', '#5b2323', '#d9d4c6', '#2f4358', '#6d6b52'];
BUILD.parked = (k, [a]) => { k.warp = taper(.86, 1.4, .17, 1.3, 2.1, .12, .1); const W = .86;
  k.body([[-2, .27], [2, .27], [2.08, .42], [2.05, .7], [1.9, .8], [.98, .9], [.42, 1.32], [.2, 1.38], [-.85, 1.4], [-1.05, 1.34], [-1.5, .96], [-2.02, .9], [-2.08, .5]], W, a, { wheels: [[-1.3, .3, .37], [1.32, .3, .37]], bevel: .09 }); k.pane([.93, .95], [.48, 1.29], .68, 'glass', GLASS); k.pane([-1.09, 1.3], [-1.46, 1.0], .66, 'glass', GLASS); k.side([[.76, .92], [.38, 1.25], [-.2, 1.29], [-.2, .91]], W + .005, 'glass', GLASS); k.side([[-.28, .91], [-.28, 1.29], [-.86, 1.29], [-1.18, .94]], W + .005, 'glass', GLASS);
  front(k, 2.065, .52, .7, W, .06); bumpers(k, 2.12, -2.12, .38, W, '#3a3b3c'); mirrors(k, .8, .98, W); return { wheels: [1.32, -1.3, .31, .2, W - .1], smoke: [1.8, .9] }; };

function front(k, x, y0, y1, W, lift) { const m = (y0 + y1) / 2, h = y1 - y0; k.box(.04, h, W * .95, 'trim', DARK, [x - .02 + lift * .1, m, 0]); for (let i = 0; i < 4; i++) k.box(.05, .02, W * .9, 'chrome', STEEL, [x + .004 + lift * .1, y0 + (i + .5) * h / 4, 0]); for (const s of [1, -1]) { k.cyl(h * .44, h * .44, .07, 'chrome', STEEL, [x - .03, m, s * W * .69], { rot: [0, 0, Math.PI / 2] }); k.cyl(h * .37, h * .37, .09, 'glow', '#fff4d6', [x - .025, m, s * W * .69], { rot: [0, 0, Math.PI / 2] }); } }
function bumpers(k, f, r, y, W, col) { for (const [x, p] of [[f, 'bumperF'], [r, 'bumperR']]) { k.put(new THREE.CapsuleGeometry(.1, W * 1.72, 4, 10, 8), 'trim', col, { rot: [Math.PI / 2, 0, 0], at: [x, y, 0], part: p }); } for (const s of [1, -1]) k.box(.05, .16, .14, 'glow', '#d11a14', [r + .045, y + .3, s * W * .74]); }
function hood(k, a, b, hw, col) { k.pane(a, b, hw, 'trim', '#2b2a29', { lift: .008 }); k.pane(a, b, hw, 'paint', col, { lift: .03, part: 'hood' }); }
function doors(k, pts, W, col) { k.side(pts, W + .004, 'trim', '#262524'); k.side(pts, W + .022, 'paint', col, { part: s => (s > 0 ? 'doorR' : 'doorL') }); const y = pts[1][1] - .13, x = pts[2][0] + .14; for (const s of [1, -1]) k.box(.16, .035, .03, 'chrome', STEEL, [x, y, s * (W + .035)], { part: s > 0 ? 'doorR' : 'doorL', warp: true }); }
function mirrors(k, x, y, W, sc = 1) { for (const s of [1, -1]) { k.box(.05, .03, .2 * sc, 'trim', DARK, [x, y - .06, s * (W + .02)], { part: s > 0 ? 'mirrorR' : 'mirrorL' }); k.box(.09, .17 * sc, .2 * sc, 'trim', DARK, [x, y, s * (W + .13)], { part: s > 0 ? 'mirrorR' : 'mirrorL' }); k.box(.01, .13 * sc, .16 * sc, 'chrome', '#dfe8ee', [x - .05, y, s * (W + .13)], { part: s > 0 ? 'mirrorR' : 'mirrorL' }); } }
function rearDoors(k, x, y0, y1, hw, col) { k.box(.02, y1 - y0, hw * 2, 'trim', '#262524', [x, (y0 + y1) / 2, 0]); k.box(.03, y1 - y0, hw * 2 - .02, 'paint', col, [x - .015, (y0 + y1) / 2, 0], { part: 'boot' }); k.box(.04, .03, .2, 'chrome', STEEL, [x - .04, y0 + (y1 - y0) * .4, 0], { part: 'boot' }); }

const cache = {}, mats = {};
const material = m => (mats[m] ??= MATS[m]());
function decal(t, w, h, at, ry, rx = 0, glow = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .5, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, emissive: '#fff', emissiveMap: glow ? t : null, emissiveIntensity: glow })); m.position.set(...at); m.rotation.order = 'YXZ'; m.rotation.set(rx, ry, 0); m.castShadow = false; m.receiveShadow = true; return m; }
const TX = {}; const tx = (k, ...a) => (TX[k] ??= text(...a));

/** When each part falls off: [zone, damage taken there]. */
const BREAK = { bumperF: ['front', 14], bumperR: ['rear', 16], hood: ['front', 38], boot: ['rear', 42], doorL: ['left', 34], doorR: ['right', 34], mirrorL: ['left', 6], mirrorR: ['right', 6], awning: ['right', 22], counter: ['right', 28], cone: ['any', 74], beacon: ['any', 52], boom: ['rear', 80], roofsign: ['any', 48] };

export class CarView {
  constructor(car, color = 0) {
    this.car = car; const key = car + (color % (car === 'parked' ? 5 : 3)); this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt);
    if (!cache[key]) { const k = new Kit(), meta = BUILD[car](k, car === 'parked' ? [PARKC[color % 5]] : PAL[car][color % 3]); cache[key] = { geo: k.finish(), meta, wheel: wheel(meta.wheels[2], meta.wheels[3], car === 'tow' ? '#d8d2c0' : car === 'icecream' ? '#f1e8d4' : STEEL) }; }
    const { geo, meta, wheel: wg } = cache[key]; this.meta = meta; this.parts = {}; this.lost = new Set();
    for (const p in geo) { const g = new THREE.Group(); g.name = p; for (const m in geo[p]) { const G = geo[p][m].clone(), mesh = new THREE.Mesh(G, material(m)); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.orig = geo[p][m]; g.add(mesh); } this.tilt.add(g); this.parts[p] = g; }
    const [xf, xr, r, , z] = meta.wheels; this.wheels = [[xf, -z], [xf, z], [xr, -z], [xr, z]].map(([x, zz], i) => { const h = new THREE.Group(), m = new THREE.Mesh(wg, material('trim')); m.castShadow = true; h.add(m); h.position.set(x, r, zz); this.root.add(h); return { h, m, front: i < 2, off: 0 }; }); this.r = r; this.spin = 0; this.bob = 0; this.p = this.q = this.vp = this.vq = 0;
    if (car === 'icecream') { const t = tx('ice', ['Sir Meltsalot', 'ice cream & cold revenge'], 512, 150, null, '#d63a6c', 'italic 900 $px Georgia, serif'); this.parts.body.add(decal(t, 2.5, .72, [-.75, 1.72, -1.045], Math.PI, 0)); this.parts.body.add(decal(tx('ice2', ['بوظة'], 256, 110, null, '#d63a6c', '900 $px Lalezar, Tahoma, Arial'), .9, .36, [2.79, 1.22, 0], Math.PI / 2)); }
    if (car === 'tow') { const t = tx('tow', ['THE REPOSSESSOR', 'you park, we profit'], 512, 120, null, '#fff7e0', '900 $px Lalezar, "Arial Narrow", Impact, Arial'); for (const s of [1, -1]) this.parts[s > 0 ? 'doorR' : 'doorL'].add(decal(t, .98, .3, [.7, 1.02, s * 1.072], s > 0 ? 0 : Math.PI)); }
    if (car === 'school') { const t = tx('sch', ['LEARNER', 'تعليم قيادة'], 512, 176, '#fffbe8', '#c91d1d', '900 $px Lalezar, Tahoma, Arial'), L = tx('L', ['L'], 128, 128, '#fff', '#d21616'), z = tx('zero', ['DAYS WITHOUT', 'ACCIDENT:  0'], 512, 150, null, '#c91d1d', '900 $px Lalezar, "Arial Narrow", Arial'); for (const s of [1, -1]) { this.parts.roofsign.add(decal(t, 1.12, .37, [-.35 + s * .134, 1.71, 0], s * Math.PI / 2, 0, .25)); this.parts[s > 0 ? 'doorR' : 'doorL'].add(decal(z, .9, .26, [.13, .76, s * .872], s > 0 ? 0 : Math.PI)); } const h = decal(L, .42, .42, [1.36, .895, 0], Math.PI / 2, -1.42); this.parts.hood.add(h); }
    this.glow = material('glow');
  }
  /** x,z local hit point; dx,dz local push direction; amount = damage points */
  dent(x, z, dx, dz, amount) {
    const depth = Math.min(.42, .05 + amount * .016), r = Math.min(1.7, .55 + amount * .034), y0 = this.car === 'icecream' ? 1.1 : .72;
    this.tilt.traverse(m => { const o = m.userData.orig; if (!o) return; const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, p = P.array, q = o.attributes.position.array; let any = false;
      for (let t = 0; t < p.length; t += 9) { let hit = false; for (let i = t; i < t + 9; i += 3) { const a = p[i] - x, b = (p[i + 1] - y0) * .62, c = p[i + 2] - z, d = Math.sqrt(a * a + b * b + c * c); if (d > r) continue; const s = Math.sin(q[i] * 5.3 + q[i + 1] * 7.1 + 1) * Math.sin(q[i + 2] * 6.7 + q[i + 1] * 3.3), f = (1 - d / r) ** 1.4 * depth * (.85 + .4 * s); let nx = p[i] + dx * f, ny = p[i + 1] - f * .16 + s * f * .12, nz = p[i + 2] + dz * f; const ox = nx - q[i], oy = ny - q[i + 1], oz = nz - q[i + 2], l = Math.sqrt(ox * ox + oy * oy + oz * oz), M = .62; if (l > M) { nx = q[i] + ox * M / l; ny = q[i + 1] + oy * M / l; nz = q[i + 2] + oz * M / l; } p[i] = nx; p[i + 1] = ny; p[i + 2] = nz; hit = true; }
        if (hit) { any = true; const ax = p[t + 3] - p[t], ay = p[t + 4] - p[t + 1], az = p[t + 5] - p[t + 2], bx = p[t + 6] - p[t], by = p[t + 7] - p[t + 1], bz = p[t + 8] - p[t + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, n = N.array; for (let i = t; i < t + 9; i += 3) { n[i] = n[i] * .35 + nx / l * .65; n[i + 1] = n[i + 1] * .35 + ny / l * .65; n[i + 2] = n[i + 2] * .35 + nz / l * .65; } } }
      if (any) { P.needsUpdate = N.needsUpdate = true; } });
    for (const w of this.wheels) { const d = Math.hypot(w.h.position.x - x, w.h.position.z - z); if (d < 1.1) w.off = clamp(w.off + (Math.random() - .5) * amount * .012, -.3, .3); }
  }
  /** Parts that should come off now, given the damage per zone. */
  shed(zones) { const all = zones.front + zones.rear + zones.left + zones.right, out = []; for (const p in BREAK) if (this.parts[p] && !this.lost.has(p)) { const [z, lim] = BREAK[p]; if ((z === 'any' ? all : zones[z]) >= lim) out.push(p); } return out; }
  /** Removes a part from the car and returns it as a loose object in world space. */
  detach(p) { const g = this.parts[p]; if (!g || this.lost.has(p)) return null; this.lost.add(p); this.root.updateMatrixWorld(true); const c = g.clone(); c.traverse(m => { if (m.geometry && m.userData.orig) m.geometry = m.geometry.clone(); }); g.visible = false; const bb = new THREE.Box3(); g.children.forEach(m => { if (m.userData.orig) { m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox); } }); const mid = bb.getCenter(new THREE.Vector3()); const o = new THREE.Group(); c.position.copy(mid).negate(); c.visible = true; o.add(c); o.position.copy(mid).applyMatrix4(this.tilt.matrixWorld); o.quaternion.copy(this.root.quaternion); o.userData.size = bb.getSize(new THREE.Vector3()); return o; }
  repair() { this.lost.clear(); this.tilt.traverse(m => { const o = m.userData.orig; if (o) { m.geometry.attributes.position.array.set(o.attributes.position.array); m.geometry.attributes.normal.array.set(o.attributes.normal.array); m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true; } }); for (const p in this.parts) this.parts[p].visible = true; for (const w of this.wheels) w.off = 0; }
  burn() { this.tilt.traverse(m => { if (m.geometry && m.geometry.attributes.color && m.userData.orig) { const a = m.geometry.attributes.color; for (let i = 0; i < a.count; i++) { const k = .05 + .1 * Math.random(); a.setXYZ(i, a.getX(i) * k + .012, a.getY(i) * k + .01, a.getZ(i) * k + .008); } a.needsUpdate = true; } else if (m.isMesh) m.visible = false; }); this.burnt = true; }
  update(b, dt, steer = 0) {
    const s = b.spec, R = this.root, lift = b.y + (Math.abs(Math.cos(b.roll)) - 1) * 0 + (Math.abs(b.roll) > .3 ? Math.abs(Math.sin(b.roll)) * s.hw * .9 + (Math.cos(b.roll) < 0 ? -Math.cos(b.roll) * s.ht * .92 : 0) : 0);
    R.position.set(b.x, lift, b.z); R.rotation.order = 'YXZ'; R.rotation.set(b.roll, -b.h, b.pitch);
    const c = Math.cos(b.h), n = Math.sin(b.h), u = b.vx * c + b.vz * n, lat = u * b.w; const tp = clamp(b.accelF * .0028, -.07, .06), tq = clamp(lat * -.0062, -.12, .12) * (s.ht > 2 ? 1.25 : 1);
    this.vp += ((tp - this.p) * 90 - this.vp * 9) * dt; this.p += this.vp * dt; this.vq += ((tq - this.q) * 90 - this.vq * 9) * dt; this.q += this.vq * dt; this.tilt.rotation.set(this.q, 0, this.p); this.tilt.position.y = Math.sin(performance.now() * .05) * .004;
    this.spin -= (u / this.r) * dt; for (const w of this.wheels) { w.h.rotation.y = (w.front ? -steer * .5 : 0) + w.off; w.h.rotation.x = w.off * .7; w.m.rotation.z = this.spin; }
  }
  dispose() { this.tilt.traverse(m => m.userData.orig && m.geometry.dispose()); this.root.removeFromParent(); }
}
