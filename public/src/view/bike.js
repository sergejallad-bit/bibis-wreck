// The delivery scooter: a tired silver step-through, somebody in a hurry, and a box that was hot when it left.
// The company is invented. Same axes as the cars: forward +x, up +y, right +z.
import * as THREE from 'three';
import { canvas, tex } from './textures.js';

const H = Math.PI / 2, DARK = '#191a1b', CH = '#cfd3d5', SKIN = '#b9805a';
export const BIKE = 1.13; // a little larger than life, so that you can find yourself between the trucks

function rod(k, p, q, r, mat, c, part = 'body', r2 = r) { const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), 12); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); k.put(g, mat, c, { at: a.add(b).multiplyScalar(.5).toArray(), part }); }
/** A limb: two rounded ends and what is between them. */
function limb(k, p, q, r, c, r2 = r) { rod(k, p, q, r, 'trim', c, 'driver', r2); k.ball(r, 'trim', c, p, { part: 'driver' }); k.ball(r2, 'trim', c, q, { part: 'driver' }); }

export function bike(k, [silver, green]) {
  k.local = { s: BIKE, o: [0, 0, 0] };
  const body = (pts, hw, c, o = {}) => { const s = new THREE.Shape(new THREE.SplineCurve([...pts, pts[0]].map(p => new THREE.Vector2(...p))).getPoints(pts.length * 5)), b = o.bevel ?? .05, g = new THREE.ExtrudeGeometry(s, { depth: (hw - b) * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 5, curveSegments: 1 }); g.translate(0, 0, b - hw); const p = g.attributes.position; if (o.warp) for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * o.warp(p.getX(i), p.getY(i))); g.deleteAttribute('uv'); const q = g.index ? g.toNonIndexed() : g; q.computeVertexNormals(); k.put(q, o.mat || 'enamel', c, { part: o.part || 'body' }); };
  const tube = (x, y, z, r, l, mat, c, part = 'body', rz = H) => k.cyl(r, r, l, mat, c, [x, y, z], { rot: [0, 0, rz], part });
  // fork, mudguard and the shield that keeps the rain off the knees
  for (const s of [1, -1]) rod(k, [.67, .25, s * .085], [.53, .74, s * .07], .022, 'chrome', '#9da1a3');
  { const g = new THREE.TorusGeometry(.275, .075, 8, 20, 2.3); g.scale(1, 1, 1.05); k.put(g, 'enamel', silver, { at: [.67, .25, 0], rot: [0, 0, .45], part: 'nose' }); }
  body([[.5, .36], [.58, .5], [.6, .78], [.52, 1.03], [.43, 1.08], [.42, .9], [.43, .6], [.4, .38]], .235, silver, { bevel: .06, warp: (x, y) => .62 + .45 * Math.min(1, Math.max(0, (y - .36) / .5)) });
  body([[.435, .45], [.445, .95], [.4, 1.0], [.385, .7], [.39, .44]], .19, DARK, { mat: 'trim', bevel: .02 }); // the inside of the shield
  k.box(.02, .3, .09, 'trim', '#101112', [.605, .68, 0]); for (let i = 0; i < 4; i++) k.box(.03, .012, .12, 'trim', '#5e6264', [.605, .58 + i * .06, 0]);
  for (const s of [1, -1]) { k.ball(.05, 'glow', '#e8790c', [.575, .87, s * .15], { scale: [.5, .7, 1] }); }
  // handlebars with a lamp that looks at the sky
  body([[.36, 1.04], [.5, 1.02], [.57, 1.1], [.5, 1.2], [.38, 1.2], [.33, 1.12]], .13, silver, { bevel: .05 }); k.ball(.085, 'glow', '#fff4d6', [.535, 1.115, 0], { scale: [.55, .9, 1.25] }); k.box(.09, .02, .16, 'trim', '#0d0d0e', [.38, 1.21, 0], { rot: [0, 0, .3] }); k.box(.012, .11, .07, 'glow', '#7fd0ff', [.335, 1.27, .0], { rot: [0, 0, .35] });
  rod(k, [.4, 1.13, -.36], [.4, 1.13, .36], .016, 'chrome', CH); for (const s of [1, -1]) { rod(k, [.4, 1.13, s * .22], [.39, 1.13, s * .37], .024, 'trim', '#0e0e0e'); rod(k, [.46, 1.13, s * .18], [.47, 1.12, s * .34], .008, 'chrome', CH); const p = s > 0 ? 'mirrorR' : 'mirrorL'; rod(k, [.42, 1.15, s * .2], [.36, 1.4, s * .33], .008, 'trim', '#111', p); k.ball(.075, 'trim', '#151516', [.36, 1.42, s * .35], { scale: [.3, .7, 1], part: p }); k.box(.006, .07, .11, 'chrome', '#dfe8ee', [.334, 1.42, s * .35], { part: p }); }
  // floor, tail and the seat that has been through a lot
  body([[.46, .3], [.44, .385], [.1, .375], [-.12, .38], [-.14, .28], [.1, .25]], .19, DARK, { mat: 'trim', bevel: .03 }); body([[.44, .33], [.4, .365], [.05, .355], [-.1, .32], [.1, .27]], .205, silver, { bevel: .03 });
  body([[-.02, .36], [.03, .55], [-.02, .75], [-.3, .77], [-.72, .86], [-1.0, .9], [-1.04, .84], [-.9, .68], [-.62, .56], [-.34, .5], [-.2, .36]], .2, silver, { bevel: .07, warp: x => 1 - .35 * Math.max(0, (-x - .55) / .5) });
  body([[.02, .72], [0, .82], [-.25, .83], [-.48, .9], [-.78, .95], [-.84, .9], [-.6, .82], [-.3, .76]], .165, '#1c1a1d', { mat: 'trim', bevel: .045 });
  for (const s of [1, -1]) { body([[-.1, .5], [-.1, .56], [-.5, .68], [-.86, .8], [-.84, .76], [-.5, .62]], .008, '#2a2c2e', { mat: 'trim', bevel: .003 }); k.ball(.045, 'glow', '#e8790c', [-.97, .8, s * .11], { scale: [.9, .7, .8] }); void s; }
  k.ball(.085, 'glow', '#b01712', [-1.0, .84, 0], { scale: [.5, .62, 1.15] });
  // what makes the noise
  k.box(.42, .2, .2, 'trim', '#3a3c3d', [-.42, .33, -.04]); k.cyl(.12, .12, .1, 'trim', '#4b4d4e', [-.3, .3, -.14], { rot: [H, 0, 0] }); k.cyl(.11, .11, .09, 'trim', '#2a2b2c', [-.62, .25, -.14], { rot: [H, 0, 0] }); k.box(.4, .13, .09, 'trim', '#2e3031', [-.46, .28, -.15]); for (let i = 0; i < 5; i++) k.box(.012, .15, .03, 'trim', '#77797a', [-.52 + i * .05, .36, .07]);
  rod(k, [-.2, .24, .13], [-.5, .27, .19], .022, 'trim', '#6b5f55', 'bumperR'); rod(k, [-.46, .28, .2], [-.92, .44, .2], .07, 'trim', '#242425', 'bumperR', .078); rod(k, [-.9, .433, .2], [-.95, .45, .2], .055, 'chrome', '#a79c8d', 'bumperR'); rod(k, [-.944, .449, .2], [-.956, .452, .2], .035, 'trim', '#020202', 'bumperR'); rod(k, [-.62, .27, .12], [-.66, .7, .1], .02, 'chrome', '#8e2a22');
  { const g = new THREE.TorusGeometry(.285, .07, 8, 14, 1.35); k.put(g, 'trim', DARK, { at: [-.63, .25, 0], rot: [0, 0, 1.9], part: 'bumperR' }); } k.box(.02, .24, .2, 'trim', DARK, [-1.0, .62, 0], { rot: [0, 0, -.32], part: 'bumperR' });
  // rack and the box itself, held by hope and two straps
  for (const s of [1, -1]) { rod(k, [-.5, .9, s * .12], [-1.0, .965, s * .12], .012, 'trim', '#111'); rod(k, [-.95, .86, s * .1], [-1.0, .965, s * .12], .012, 'trim', '#111'); }
  const F = { part: 'foodbox' }, bx = -.79, by = 1.235, [W, T, D] = [.5, .52, .54]; { const g = new THREE.BoxGeometry(W, T, D, 6, 6, 6), p = g.attributes.position, v = new THREE.Vector3(), q = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const r = .05; q.set(Math.sign(v.x) * Math.min(Math.abs(v.x), W / 2 - r), Math.sign(v.y) * Math.min(Math.abs(v.y), T / 2 - r), Math.sign(v.z) * Math.min(Math.abs(v.z), D / 2 - r)); v.sub(q); if (v.length() > 0) v.normalize().multiplyScalar(r); v.add(q); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); k.put(g, 'trim', green, { at: [bx, by, 0], ...F }); }
  k.box(W + .012, .02, D + .012, 'trim', '#0f1513', [bx, by + .17, 0], F); for (const s of [1, -1]) { k.box(.03, T + .012, D + .012, 'trim', '#141a18', [bx + s * .13 + .02, by, 0], F); for (const z of [1, -1]) k.box(.014, T - .04, .014, 'trim', '#0f1513', [bx + s * (W / 2 - .012), by, z * (D / 2 - .012)], F); } k.box(.16, .035, .05, 'trim', '#101010', [bx, by + T / 2 + .015, 0], F);
  // the rider. Nobody has ever seen them without the helmet.
  const o = { part: 'driver' }, shirt = green, jeans = '#55687d'; k.put(new THREE.CapsuleGeometry(.155, .34, 6, 14), 'trim', shirt, { ...o, at: [-.17, 1.2, 0], rot: [0, 0, -.2] }); k.ball(.155, 'trim', jeans, [-.22, .96, 0], { ...o, scale: [1.1, .8, 1.05] }); k.put(new THREE.CapsuleGeometry(.085, .26, 4, 12), 'trim', shirt, { ...o, at: [-.1, 1.39, 0], rot: [H, 0, 0] });
  for (const s of [1, -1]) { limb(k, [-.1, 1.39, s * .17], [.06, 1.2, s * .29], .066, shirt, .056); limb(k, [.06, 1.2, s * .29], [.37, 1.15, s * .29], .043, SKIN, .034); k.ball(.045, 'trim', SKIN, [.395, 1.145, s * .29], o); limb(k, [-.2, .94, s * .09], [.19, .88, s * .17], .088, jeans, .072); limb(k, [.19, .88, s * .17], [.12, .47, s * .15], .068, jeans, .05); k.ball(.075, 'trim', '#d8cdb4', [.17, .41, s * .15], { ...o, scale: [1.75, .62, .8] }); }
  rod(k, [-.1, 1.42, 0], [-.07, 1.54, 0], .05, 'trim', SKIN, 'driver'); const hx = -.03, hy = 1.64, shell = (r, a, b, t0, t1, mat, c, sx = 1.05) => { const g = new THREE.SphereGeometry(r, 26, 10, a, b, t0, t1); g.scale(sx, 1, .97); k.put(g, mat, c, { ...o, at: [hx - .012, hy + .03, 0] }); };
  k.ball(.14, 'trim', SKIN, [hx + .018, hy - .012, 0], { ...o, scale: [1, 1.12, .93] }); k.ball(.026, 'trim', SKIN, [hx + .162, hy - .012, 0], o); for (const s of [1, -1]) { k.ball(.021, 'trim', '#f4f1ea', [hx + .142, hy + .022, s * .046], o); k.ball(.012, 'trim', '#0a0a0a', [hx + .16, hy + .022, s * .046], o); k.box(.012, .1, .03, 'trim', '#111', [hx + .03, hy - .1, s * .125], { ...o, rot: [s * .35, 0, 0] }); }
  k.put(new THREE.CapsuleGeometry(.014, .07, 3, 8), 'trim', '#21150f', { ...o, rot: [H, 0, 0], at: [hx + .153, hy - .052, 0] }); k.ball(.145, 'trim', '#15181a', [hx - .035, hy - .005, 0], { ...o, scale: [.95, 1.1, 1.06] });
  shell(.178, 0, 6.2832, 0, 1.38, 'enamel', green); shell(.178, Math.PI + 1.0, 6.2832 - 2.0, 1.38, .78, 'enamel', green); shell(.184, 0, 6.2832, 1.33, .07, 'trim', '#eef2ec'); shell(.187, Math.PI - 1.05, 2.1, 1.1, .5, 'glass', '#2a3a40');
  k.local = null; const S = BIKE, r = .25 * S; return { bike: true, L: 1.06 * S, W: .4 * S, belt: 1.0 * S, top: 1.85 * S, wheels: [.67 * S, -.62 * S, r, .13 * S, .0005], plate: [null, 0, 0, 0, 0], smoke: [-.5, .7], style: 'steel', rim: '#8f9394' };
}

/** What is printed on the box. Nobody at the company saw the problem. */
export function label(kind, green) {
  const [c, g] = canvas(512, 512), L = (s, x, y, t, col, a = 'center', f = 'Lalezar, Tahoma, Arial') => { g.font = `900 ${s}px ${f}`; g.textAlign = a; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(t, x, y); }; g.clearRect(0, 0, 512, 512);
  const pot = (x, y, s) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(0, 0, 50, 0, Math.PI); g.fill(); g.fillRect(-64, -12, 128, 14); g.strokeStyle = '#fff6e0'; g.lineWidth = 9; g.lineCap = 'round'; for (const q of [-26, 0, 26]) { g.beginPath(); g.moveTo(q, -24); g.bezierCurveTo(q + 18, -42, q - 18, -52, q, -74); g.stroke(); } g.restore(); };
  if (kind === 'back') { pot(256, 128, 1.05); L(150, 256, 258, 'سخن', '#fff6e0'); L(92, 256, 358, 'SEKHEN', '#ffb02e'); L(50, 256, 428, 'byousal bered', '#fff6e0'); L(34, 256, 480, 'N° 84', '#d6efe2'); }
  else { L(122, 256, 130, 'SEKHEN', '#ffb02e'); L(74, 256, 226, 'أنا وصلت', '#fff6e0'); L(44, 256, 296, 'men se3a w noss', '#fff6e0'); pot(256, 428, .9); }
  void green; return tex(c, true, false);
}
