// The superpowers, as the whole neighbourhood will tell it tomorrow: domes of air, comic words, giant holograms.
import * as THREE from 'three';
import { Kit } from './build.js';
import { canvas, tex } from './textures.js';
import { rubberDuck } from './garage.js';
import { lift } from './street.js'; // all heights given to these effects count from the road

const COL = { gold: [1.5, .9, .2], blue: [.25, .85, 1.7], red: [1.8, .3, .16], white: [1.2, 1.1, .9], green: [.4, 1.5, .5], black: [.5, .42, .4], pink: [1.7, .5, 1] };
export const TINT = { horn: '#ffe9a8', shield: '#ffc632', assist: '#35b4ff', smoke: '#120f0e', stop: '#ff5a3c', checkpoint: '#ffb04a', hook: '#ffd23c', melons: '#ff4a4a', order: '#3fd39a', nosee: '#ff8fc0', spin: '#e8e4da' };
const WORDS = { horn: ['TOOOOT!', '#ffc632', '#8f1d12'], shield: ['BTA3RIF MIN BAYE?', '#ffc632', '#5a2c02'], assist: ['BEEP BEEP!', '#45c4ff', '#0b2f52'], smoke: ['K7 K7 K7!', '#4a4340', '#f3e9d8'], stop: ['NAZZELNE HON!', '#ff6a4d', '#fff4dc'], checkpoint: ['WA22EF 3ENDAK!', '#e8a33a', '#3a1d08'], hook: ['MSAKTAK!', '#ffd23c', '#3a2604'], melons: ['3AL SEKKIN YA BATTIKH!', '#3f9a4a', '#fff4dc'], order: ['SA7TEIN!', '#0f8a66', '#fff4dc'], nosee: ['MA SHEFTAK!', '#ff8fc0', '#4a1030'], spin: ['TASHFIT!', '#f2bd1d', '#1b1d21'], sorry: ['SORRY!', '#ff8fc0', '#4a1030'],
  boing: ['BOING!', '#ffc632', '#8f1d12'], splat: ['SPLAT!', '#e8343a', '#fff4dc'], bye: ['YALLA BYE!', '#ffd23c', '#8f1d12'], smash: ['BAM!', '#45c4ff', '#0b2f52'] };

const glow = (c, side = THREE.FrontSide) => new THREE.ShaderMaterial({ side, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(...c) }, t: { value: 0 }, a: { value: 1 } },
  vertexShader: 'varying vec3 n,v; varying float y; void main(){ y=(modelMatrix*vec4(position,1.)).y; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
  fragmentShader: 'varying vec3 n,v; varying float y; uniform vec3 c; uniform float t,a; void main(){ float f=pow(1.-abs(dot(n,v)),1.8); gl_FragColor=vec4(c*a*(f*1.5+.1+.1*sin(y*16.-t*9.)),1.); }' });
function word([s, bg, fg]) { // a jagged star with one word in it
  const [c, g] = canvas(640, 320); g.translate(320, 160); g.beginPath(); for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283, r = i % 2 ? .8 : 1 - (i % 3) * .03; g.lineTo(Math.cos(a) * 312 * r, Math.sin(a) * 152 * r); } g.closePath(); g.fillStyle = fg; g.fill(); g.save(); g.scale(.94, .9); g.fillStyle = bg; g.fill(); g.restore();
  let z = 130; do g.font = `900 ${z -= 4}px Lalezar, Tahoma, Arial`; while (g.measureText(s).width > 440); g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = /[\u0600-\u06ff]/.test(s) ? 'rtl' : 'ltr'; g.fillStyle = fg; g.fillText(s, 0, 8); const t = tex(c, true, false); return t;
}
const ghostly = () => new THREE.ShaderMaterial({ transparent: true, uniforms: { c: { value: new THREE.Color(1, 1, 1) }, t: { value: 0 }, a: { value: 1 } }, vertexShader: 'attribute vec3 color; varying vec3 n,v,k; varying float y; void main(){ k=color; y=(modelMatrix*vec4(position,1.)).y; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
  fragmentShader: 'varying vec3 n,v,k; varying float y; uniform vec3 c; uniform float t,a; void main(){ float d=max(0.,dot(normalize(n),normalize(vec3(-.4,.8,.5)))), f=pow(1.-abs(dot(normalize(n),normalize(v))),2.2); gl_FragColor=vec4(k*(.45+.9*d)+c*f*1.1+c*.1*step(.8,fract(y*3.-t*1.5)),a*.9); }' });
function father() { // arms crossed, sunglasses on, already disappointed in you
  const S = '#c98d5c', H = '#17110e', J = '#1d2a4a', k = new Kit(), b = (r, c, at, scale) => k.ball(r, 'trim', c, at, { scale }), x = (w, h, d, c, at, rot) => k.box(w, h, d, 'trim', c, at, { rot });
  b(.5, S, [0, 2.42, 0], [.92, 1.12, .86]); b(.53, H, [-.1, 2.66, 0], [.92, .7, .92]); b(.13, S, [.5, 2.34, 0], [1.2, 1, .8]); x(.05, .05, .7, H, [.47, 2.56, 0]); k.cyl(.3, .36, .3, 'trim', S, [0, 1.9, 0]);
  for (const s of [-1, 1]) { x(.09, .19, .33, '#050505', [.45, 2.47, s * .19]); b(.2, H, [.47, 2.19, s * .17], [.5, .42, 1.15]); b(.12, S, [0, 2.4, s * .46], [.7, 1.2, .5]); b(.42, J, [0, 1.5, s * .62], [.9, .9, .9]); k.cyl(.21, .25, .85, 'trim', J, [.12, 1.12, s * .86], { rot: [s * .12, 0, .3] }); k.cyl(.19, .22, 1.25, 'trim', J, [.56, .86 + s * .13, s * .12], { rot: [Math.PI / 2, 0, 0] }); b(.19, S, [.56, .86 + s * .13, -s * .62]); }
  k.cyl(.62, .52, 1.3, 'trim', J, [0, 1.05, 0]); b(.5, '#f2efe6', [.2, 1.5, 0], [.9, .8, .6]); x(.07, .7, .15, '#b3261e', [.63, 1.4, 0], [0, 0, .1]); x(.3, .1, .3, '#e2b23a', [.56, .99, -.42]); return k.finish().body.trim;
}
function fingers() { // the hand that says: wait
  const S = '#cf9464', k = new Kit(); k.ball(.5, 'trim', S, [0, .95, 0], { scale: [.85, 1.05, 1] }); k.cyl(.33, .36, .7, 'trim', S, [0, .35, 0]); k.cyl(.47, .47, .2, 'trim', '#f2efe6', [0, .05, 0]); k.cyl(.5, .55, .6, 'trim', '#b3261e', [0, -.3, 0]);
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + .3, c = Math.cos(a), s = Math.sin(a), g = new THREE.CapsuleGeometry(.155, .8, 4, 12); g.rotateZ(c * .36); g.rotateX(-s * .36); k.put(g, 'trim', S, { at: [c * .27, 1.72, s * .27] }); } return k.finish().body.trim;
}

function notLooking() { // both hands over the eyes: officially, nothing happened
  const S = '#bd7f52', P = '#f6d2ae', k = new Kit(), b = (r, c, at, scale) => k.ball(r, 'trim', c, at, { scale }); b(.75, S, [0, 1.1, 0], [.92, 1.12, .9]); b(.8, '#24406e', [-.08, 1.5, 0], [.95, .72, .95]); k.box(.7, .07, .8, 'trim', '#1b3050', [-.85, 1.48, 0]); b(.16, S, [.72, .98, 0], [1.1, .9, 1]); k.box(.06, .07, .42, 'trim', '#8a2f2a', [.62, .62, 0]);
  for (const s of [-1, 1]) { b(.2, S, [0, 1.1, s * .7], [.7, 1.2, .5]); b(.25, P, [.72, 1.2, s * .38], [.55, .9, 1]); for (let i = 0; i < 4; i++) k.put(new THREE.CapsuleGeometry(.07, .3, 3, 8), 'trim', i % 2 ? P : '#e8bd94', { at: [.76 - i * .01, 1.38 - i * .125, s * .2], rot: [Math.PI / 2, 0, 0] }); k.cyl(.14, .19, .9, 'trim', P, [.5, .72, s * .74], { rot: [s * .45, 0, -.35] }); k.cyl(.24, .27, .4, 'trim', '#b8433a', [.3, .28, s * .96], { rot: [s * .45, 0, -.35] }); } k.cyl(.3, .36, .4, 'trim', S, [0, .25, 0]); k.cyl(.7, .8, .3, 'trim', '#b8433a', [0, .02, 0]); return k.finish().body.trim;
}
function duck() { const k = new Kit(); rubberDuck(k, [0, .75, 0], .9); return k.finish().body.trim; }

export class Spectacle {
  constructor(scene, light) {
    this.scene = scene; this.light = light; this.time = 0; const pool = (n, f) => Array.from({ length: n }, () => { const m = f(); m.visible = false; m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return { m, t: 9, d: 1 }; });
    const half = new THREE.SphereGeometry(1, 40, 14, 0, 6.2832, 0, 1.5708), ring = new THREE.TorusGeometry(1, .035, 6, 72); ring.rotateX(Math.PI / 2); const ball = new THREE.SphereGeometry(1, 24, 14);
    this.domes = pool(6, () => new THREE.Mesh(half, glow(COL.gold, THREE.DoubleSide))); this.rings = pool(8, () => new THREE.Mesh(ring, glow(COL.gold))); this.ghosts = pool(8, () => new THREE.Mesh(ball, glow(COL.blue)));
    this.beams = pool(4, () => { const g = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); g.translate(0, .5, 0); return new THREE.Mesh(g, glow(COL.gold, THREE.DoubleSide)); });
    this.tex = {}; for (const k in WORDS) this.tex[k] = word(WORDS[k]); this.words = pool(6, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.horn, transparent: true, depthWrite: false, depthTest: false })); s.renderOrder = 9; return s; });
    const g = { shield: [father(), COL.gold], stop: [fingers(), COL.red], nosee: [notLooking(), COL.pink], spin: [duck(), COL.gold] }; this.holo = pool(3, () => new THREE.Mesh(g.shield[0], ghostly())); this.shape = g;
    const link = new THREE.TorusGeometry(.17, .05, 6, 12); link.scale(1.35, 1, 1); this.chain = new THREE.InstancedMesh(link, new THREE.MeshStandardMaterial({ color: '#e9b23a', metalness: .8, roughness: .3, emissive: '#a04a00', emissiveIntensity: .8 }), 90); this.chain.count = 0; this.chain.frustumCulled = false; this.chain.castShadow = !light; scene.add(this.chain); this.O = new THREE.Object3D();
  }
  take(list) { let b = list[0]; for (const p of list) if (p.t / p.d > b.t / b.d) b = p; b.t = 0; b.at = null; b.m.visible = true; return b; }
  /** A half sphere of pressure that outruns everybody. */
  dome(x, y, z, R, d = .5, c = 'gold', wait = 0) { const p = this.take(this.domes); p.m.position.set(x, y + lift(x, z), z); p.R = R; p.d = d; p.t = -wait; p.m.material.uniforms.c.value.setRGB(...COL[c]); }
  ring(x, y, z, R, d = .5, c = 'gold', wait = 0) { const p = this.take(this.rings); p.m.position.set(x, y + .35 + lift(x, z), z); p.R = R; p.d = d; p.t = -wait; p.m.material.uniforms.c.value.setRGB(...COL[c]); }
  beam(x, y, z, r, h, d = .6, c = 'gold') { const p = this.take(this.beams); p.m.position.set(x, y + lift(x, z), z); p.R = r; p.h = h; p.d = d; p.m.material.uniforms.c.value.setRGB(...COL[c]); }
  /** What is left of a car that is already somewhere else. */
  ghost(b, s, d = .5, c = 'blue') { const p = this.take(this.ghosts); p.m.position.set(b.x, b.y + s.ht * .5 + lift(b.x, b.z), b.z); p.m.rotation.set(0, -b.h, 0); p.s = [s.hl * 1.05, s.ht * .62, s.hw * 1.1]; p.d = d; p.m.material.uniforms.c.value.setRGB(...COL[c]); }
  word(k, x, y, z, size = 1, d = 1.1) { const p = this.take(this.words); p.m.material.map = this.tex[k]; y += lift(x, z); p.m.position.set(x, y, z); p.y = y; p.R = size * 7.5; p.d = d; p.m.material.rotation = (Math.random() - .5) * .3; }
  /** at() gives the place every frame, so that the giant rides along. */
  giant(k, at, d = 1.9, size = 1.5) { const p = this.take(this.holo); p.m.geometry = this.shape[k][0]; p.m.material.uniforms.c.value.setRGB(...this.shape[k][1]); p.at = at; p.d = d; p.R = size; p.k = k; }
  links(A, B, n0 = 0) { const O = this.O, d = B.clone().sub(A), l = d.length(), n = Math.min(90 - n0, Math.max(2, Math.ceil(l / .36))), h = Math.atan2(-d.z, d.x), p = Math.asin(d.y / (l || 1)); for (let i = 0; i < n; i++) { const t = (i + .5) / n; O.position.copy(A).addScaledVector(d, t); O.position.y -= Math.sin(t * 3.1416) * Math.max(0, 1.1 - l * .09); O.rotation.set(i % 2 ? 1.571 : 0, h, p, 'YZX'); O.scale.setScalar(1); O.updateMatrix(); this.chain.setMatrixAt(n0 + i, O.matrix); } return n0 + n; }
  clear() { for (const L of [this.domes, this.rings, this.ghosts, this.beams, this.words, this.holo]) for (const p of L) { p.t = 9; p.d = 1; p.m.visible = false; } this.chain.count = 0; }
  show() { for (const L of [this.domes, this.rings, this.ghosts, this.beams, this.words, this.holo]) L[0].m.visible = true; }
  update(dt, cam) {
    this.time += dt; const T = this.time, run = (L, f) => { for (const p of L) { if (!p.m.visible) continue; p.t += dt; const k = p.t / p.d; if (k >= 1) { p.m.visible = false; continue; } f(p, Math.max(0, k), p.m); if (p.m.material.uniforms) p.m.material.uniforms.t.value = T; } }, out = k => 1 - (1 - k) ** 3;
    run(this.domes, (p, k, m) => { const r = .5 + out(k) * p.R; m.scale.set(r, r * .62, r); m.material.uniforms.a.value = (p.t < 0 ? 0 : 1) * (1 - k) ** 1.5; });
    run(this.rings, (p, k, m) => { const r = .5 + out(k) * p.R; m.scale.set(r, 6 + r, r); m.material.uniforms.a.value = (p.t < 0 ? 0 : 2.2) * (1 - k); });
    run(this.beams, (p, k, m) => { const w = p.R * (1 - k * .8); m.scale.set(w, p.h * out(Math.min(1, k * 3)), w); m.material.uniforms.a.value = (1 - k) * 1.1; });
    run(this.ghosts, (p, k, m) => { const s = 1 + k * .15; m.scale.set(p.s[0] * s, p.s[1] * s, p.s[2] * s); m.material.uniforms.a.value = (1 - k) * .9; });
    run(this.words, (p, k, m) => { const a = Math.min(1, p.t / .16), s = p.R * (a < 1 ? a * 1.35 : 1 + .35 * Math.exp(-(p.t - .16) * 16)) * Math.max(.3, Math.min(1, cam.position.distanceTo(m.position) / 16)); m.scale.set(s, s / 2, 1); m.position.y = p.y + k * .7; m.material.opacity = k < .7 ? 1 : (1 - k) / .3; });
    run(this.holo, (p, k, m) => { const q = p.at(); if (!q) { m.visible = false; return; } const a = Math.min(1, p.t / .22), s = p.R * out(a) * (1 + .12 * Math.exp(-p.t * 9) * Math.sin(p.t * 40)); m.position.set(q.x, q.y + (p.k === 'stop' ? Math.abs(Math.sin(p.t * 6.5)) * .7 : Math.sin(p.t * 3) * .1), q.z); m.scale.setScalar(s); m.rotation.y = p.k === 'spin' ? -p.t * 9 : Math.atan2(-(cam.position.z - q.z), cam.position.x - q.x); m.material.uniforms.a.value = k > .72 ? (1 - k) / .28 : 1; });
  }
}
