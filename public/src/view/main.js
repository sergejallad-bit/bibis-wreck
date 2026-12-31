// Ties the rules (sim/) to the screen: scene, camera, controls, display and sound.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { createMatch, powerTarget, CARS, CAR_IDS, DT, RULES } from '../sim/match.js';
import { WORLD as W, SHOP, CLOCK, CELL } from '../sim/world.js';
import { makeBrain, aiInput } from '../sim/ai.js';
import { clamp, lerp, wrap, hyp } from '../sim/util.js';
import { buildCity } from './city.js';
import { CarView } from './carmodels.js';
import { Fx } from './fx.js';
import * as snd from './audio.js';

const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = { get(k, d) { try { return localStorage.getItem('bw-' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('bw-' + k, v); } catch { /* private window */ } } };
const ICON = { jingle: '<svg viewBox="0 0 24 24"><path d="M7 11l5 11 5-11zM6 11a6 6 0 1112 0zM12 3v2"/></svg>', hook: '<svg viewBox="0 0 24 24"><path d="M12 2v8m0 0a5 5 0 11-5 6M9 2h6"/></svg>', swap: '<svg viewBox="0 0 24 24"><path d="M3 8h15l-4-4m7 12H6l4 4"/></svg>' };

let renderer, scene, camera, composer, gradePass, aoPass, sun, fx, info, match = null, views = new Map(), parkedViews = new Map(), me = null, mode = 'menu', pick = store.get('car', 'icecream'), quality = +store.get('q', 1), camMode = 0;
if (!CARS[pick]) pick = 'icecream';
const SUN = new THREE.Vector3(-.6, .74, .46).normalize(), keys = new Set(), cam = { x: 0, y: 5, z: 0, h: 0, shake: 0, fov: 62, look: new THREE.Vector3() };
let acc = 0, last = 0, slow = 0, auto = null, manual = false, showcase = null, fpsT = 0, fpsN = 0, res = 1;

const Grade = { uniforms: { tDiffuse: { value: null }, blur: { value: 0 }, sat: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float blur,sat; varying vec2 u; void main(){ vec2 d=u-vec2(.5,.46); float r=dot(d,d); vec3 c=vec3(0.); if(blur>.002){ for(int i=0;i<8;i++){ c+=texture2D(tDiffuse,u-d*r*blur*float(i)/8.).rgb; } c/=8.; } else c=texture2D(tDiffuse,u).rgb;
    float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.1*sat); c=mix(c,c*vec3(1.05,1.,.92),.6); c*=1.-r*.45; gl_FragColor=vec4(c,1.); }` };

async function boot() {
  const wait = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]); try { await wait(Promise.all([document.fonts.load('40px Lalezar', 'Aع'), document.fonts.load('16px "Readex Pro"')]), 2500); } catch { /* system fonts will do */ }
  try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch (e) { $('failtext').textContent = 'Your browser could not start WebGL. Turn on hardware acceleration in its settings, or try another browser.'; $('fail').hidden = false; $('menu').hidden = true; return; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .84; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(62, 1, .3, 5000);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3800, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: SUN } }, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.; a*=.5; } return s; }
    void main(){ vec3 v=normalize(d); float y=max(v.y,0.),s=max(dot(v,sun),0.); vec3 c=mix(vec3(.92,.86,.74),vec3(.24,.52,.98),pow(smoothstep(0.,.42,y),.55)); c=mix(c,vec3(.07,.24,.66),smoothstep(.25,1.,y)); vec2 q=v.xz/(y+.12); float k=smoothstep(.5,.82,fb(q*.9+3.))*smoothstep(.02,.2,y); c=mix(c,vec3(1.25,1.16,1.04)*(.75+.5*fb(q*2.)),k*.75); c+=vec3(1.,.72,.4)*(pow(s,7.)*.3+pow(s,160.)*1.2)+vec3(1.,.86,.62)*smoothstep(.9994,.9998,s)*18.; gl_FragColor=vec4(c*.95,1.); }` }));
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), low = new THREE.Mesh(new THREE.SphereGeometry(900, 16, 8, 0, 6.3, 1.62, 1.6), new THREE.MeshBasicMaterial({ color: '#8d7d64', side: THREE.BackSide })); es.add(sky, low); scene.environment = pm.fromScene(es, 0, 1, 5000).texture; scene.environmentIntensity = .62; scene.add(sky); scene.fog = new THREE.FogExp2('#d3cdbd', .0011);
  sun = new THREE.DirectionalLight('#ffe2b4', 5.2); sun.castShadow = true; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; scene.add(sun, sun.target); scene.add(new THREE.HemisphereLight('#c9dcf0', '#a88d64', .55));
  await new Promise(r => setTimeout(r, 20)); info = buildCity(scene, quality); fx = new Fx(scene, quality); setup(); buildMenu(); newMatch(true); drawMap();
  $('start').disabled = false; $('start').textContent = 'Drive'; resize(); addEventListener('resize', resize); requestAnimationFrame(frame);
}

function setup() {
  const c = sun.shadow.camera, r = quality === 2 ? 95 : 75; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 330; c.updateProjectionMatrix(); const s = [1024, 2048, 4096][quality]; if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(s, s); sun.userData.texel = (r * 2) / s;
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality ? 4 : 0 })); composer.addPass(new RenderPass(scene, camera)); aoPass = null;
  if (quality === 2) { aoPass = new GTAOPass(scene, camera, 4, 4); aoPass.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.6, thickness: 1.2, scale: 1.1, samples: 12 }); aoPass.blendIntensity = .85; composer.addPass(aoPass); }
  if (quality) composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), .22, .5, 1.1)); composer.addPass(new OutputPass()); gradePass = new ShaderPass(Grade); composer.addPass(gradePass);
}
function resize() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio, [1, 1.5, 2][quality]) * res; renderer.setPixelRatio(d); renderer.setSize(w, h, false); composer.setPixelRatio(d); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); for (const p of [fx.smoke, fx.spark]) p.mat.uniforms.h.value = h * d / (2 * Math.tan(camera.fov * Math.PI / 360)); }

// ---------- menu ----------
function buildMenu() {
  $('cars').innerHTML = CAR_IDS.map(id => { const c = CARS[id]; return `<button role="radio" aria-checked="${id === pick}" data-car="${id}"><em>${c.kind}</em><h2>${c.name}</h2><p><b>${c.powerName}.</b> ${c.powerText}</p><div class="stats">${Object.entries(c.bars).map(([k, v]) => `<span>${k}<i style="--h:${v * 20}%"></i></span>`).join('')}</div></button>`; }).join('');
  $('cars').onclick = e => { const b = e.target.closest('[data-car]'); if (b) choose(b.dataset.car); };
  $('quality').value = quality; $('quality').onchange = e => { quality = +e.target.value; res = 1; store.set('q', quality); setup(); resize(); };
  $('start').onclick = start; $('again').onclick = start; $('resume').onclick = () => pause(false); for (const b of ['quit', 'other']) $(b).onclick = toMenu; $('watch').onclick = () => { $('end').hidden = true; mode = 'watch'; };
}
function choose(id) { pick = id; store.set('car', id); for (const b of $('cars').children) b.setAttribute('aria-checked', b.dataset.car === id); setShowcase(); }
function setShowcase() { if (showcase) showcase.dispose(); showcase = new CarView(pick, 0); scene.add(showcase.root); }
function toMenu() { snd.stopAll(); mode = 'menu'; for (const s of ['pause', 'end', 'hud']) $(s).hidden = true; $('labels').innerHTML = ''; $('menu').hidden = false; newMatch(true); }
function start() { snd.startAudio(); snd.stopAll(); for (const s of ['pause', 'end', 'menu']) $(s).hidden = true; $('hud').hidden = false; document.activeElement?.blur?.(); newMatch(false); mode = 'count'; count = 3.2; }
function pause(p) { if (p && (mode === 'play' || mode === 'watch' || mode === 'count')) { pausedFrom = mode; mode = 'pause'; $('pause').hidden = false; snd.quiet(true); } else if (!p && mode === 'pause') { mode = pausedFrom; $('pause').hidden = true; snd.quiet(false); } }
let count = 0, pausedFrom = 'play';

function newMatch(demo, seed = (Math.random() * 1e9) | 0) {
  for (const v of views.values()) v.dispose(); for (const v of parkedViews.values()) v.dispose(); views.clear(); parkedViews.clear(); fx.resetProps(); auto = null; if (showcase) { showcase.dispose(); showcase = null; }
  const others = [...CAR_IDS, ...CAR_IDS]; others.splice(others.indexOf(pick), 1); const used = { [pick]: 1 };
  const players = [{ car: pick, human: true, name: 'You', color: 0 }, ...others.map(c => ({ car: c, color: (used[c] = (used[c] ?? 0) + 1) - 1 + (c === pick ? 0 : 1) }))];
  match = createMatch({ seed, players }); me = match.byId.c0;
  for (const c of match.cars) { const v = new CarView(c.car, c.color); v.prev = snap(c.b); if (!demo) scene.add(v.root); views.set(c.id, v); }
  for (const c of match.parked) { const v = new CarView('parked', c.v); v.prev = snap(c.b); v.update(c.b, 0); scene.add(v.root); parkedViews.set(c.id, v); }
  if (demo) { setShowcase(); return; }
  cam.h = me.b.h; cam.x = me.b.x - Math.cos(cam.h) * 9; cam.z = me.b.z - Math.sin(cam.h) * 9; cam.y = 3; cam.shake = 0;
  $('rivals').innerHTML = match.cars.map(c => `<div id="r-${c.id}" class="${c === me ? 'me' : ''}">${esc(c.name)}<i></i></div>`).join(''); $('labels').innerHTML = match.cars.filter(c => c !== me).map(c => `<div class="tag" id="t-${c.id}"><span></span>${esc(c.name)}<i></i></div>`).join(''); $('feed').innerHTML = ''; $('pic').innerHTML = ICON[me.spec.power]; $('pname').textContent = me.spec.powerName; $('myname').textContent = me.spec.name; hudCache.clear(); acc = 0;
}
const snap = b => ({ x: b.x, z: b.z, h: b.h, y: b.y, roll: b.roll, pitch: b.pitch });

// ---------- controls ----------
addEventListener('keydown', e => { if (mode === 'menu') { if (e.code === 'Enter' && !$('start').disabled && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SELECT') start(); if (/^Arrow(Left|Right)$/.test(e.code) && e.target.tagName !== 'SELECT') { const i = CAR_IDS.indexOf(pick) + (e.code === 'ArrowRight' ? 1 : -1); choose(CAR_IDS[(i + CAR_IDS.length) % CAR_IDS.length]); } return; }
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code); if (e.code === 'KeyP' || e.code === 'Escape') pause(mode !== 'pause'); if (e.code === 'KeyM') call(snd.toggleMute() ? 'Sound off' : 'Sound on', '', .8); if (e.code === 'KeyC') camMode = (camMode + 1) % 3; if (e.code === 'KeyH') snd.horn(1); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (!manual) pause(true); });
function readInput() {
  const k = (...a) => a.some(c => keys.has(c)), i = { throttle: (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0), steer: (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0), hand: k('Space') ? 1 : 0, power: k('ShiftLeft', 'ShiftRight', 'KeyF') ? 1 : 0, boost: k('KeyE') ? 1 : 0, reset: k('KeyR') ? 1 : 0 };
  const g = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); if (g) { const B = n => (g.buttons[n] ? g.buttons[n].value : 0), x = g.axes[0] || 0; if (Math.abs(x) > .12) i.steer = Math.sign(x) * Math.pow((Math.abs(x) - .12) / .88, 1.5); const t = B(7) - B(6); if (Math.abs(t) > .05) i.throttle = t; if (B(0) || B(5)) i.hand = 1; if (B(2) || B(1)) i.power = 1; if (B(3)) i.boost = 1; if (B(8)) i.reset = 1; } return i;
}

// ---------- what the match reports, shown and heard ----------
const near = (x, z) => clamp(1 - hyp(x - cam.x, z - cam.z) / 85, 0, 1) ** 1.6, viewOf = id => views.get(id) || parkedViews.get(id);
function feed(html) { const p = document.createElement('p'); p.innerHTML = html; $('feed').append(p); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => p.remove(), 5200); }
let callT = 0; function call(a, b = '', t = 1.8) { $('call').innerHTML = `${esc(a)}${b ? `<small>${esc(b)}</small>` : ''}`; $('call').classList.add('on'); callT = t; }
function say(c, kind) { if (!c || !c.brain || c.dead || match.t < (c.sayT || 0)) return; c.sayT = match.t + 7; const l = c.brain.who.says[kind], t = $('t-' + c.id); if (!t) return; const q = document.createElement('q'); q.textContent = l[(Math.random() * l.length) | 0]; t.firstChild.replaceChildren(q); setTimeout(() => q.remove(), 2600); }
const local = (b, x, z) => { const c = Math.cos(b.h), n = Math.sin(b.h); return [x * c + z * n, -x * n + z * c]; };
function shed(c, v, dir, amount) { for (const p of v.shed(c.zones)) { const o = v.detach(p); if (o) { const k = 2 + Math.min(9, amount * .22); fx.throwPart(o, c.b.vx * .6 + dir[0] * k + (Math.random() - .5) * 4, 2.5 + Math.random() * 3 + k * .3, c.b.vz * .6 + dir[1] * k + (Math.random() - .5) * 4); fx.shards(o.position.x, o.position.y, o.position.z, 8, ['#9aa0a4', '#333', '#c8d4da'], 4); } } }

const on = {
  crash(e) { const v = near(e.x, e.z); snd.crash(e.v, v); if (e.v > 4) { fx.sparks(e.x, .7, e.z, Math.min(46, e.v * 2.2), 3 + e.v * .28); fx.puff(e.x, .4, e.z, Math.min(7, e.v * .4), { life: 1, s1: 2.2, a: .3 }); } if (e.v > 9) fx.shards(e.x, .8, e.z, Math.min(26, e.v * 1.2), ['#b9c6cc', '#7d8a90', '#2a2a2a', '#d9e4ea'], 2 + e.v * .22);
    if (e.a === me.id || e.b === me.id) { cam.shake = Math.max(cam.shake, Math.min(1.1, e.v * .045)); if (e.v > 12) slow = Math.min(.16, .05 + e.v * .004); rumble(e.v); } const A = match.byId[e.a], B = match.byId[e.b]; if (e.v > 9 && Math.random() < .5) { say(A, 'hit'); if (Math.random() < .4) say(B, 'hurt'); } },
  damage(e) { const c = match.byId[e.id], v = viewOf(e.id); if (!v || v.burnt) return; if (e.amount > .8 && e.l) { const d = local(c.b, e.dir[0], e.dir[1]); v.dent(e.l[0], e.l[1], d[0], d[1], e.amount); shed(c, v, e.dir, e.amount); } if (c === me && e.amount > 1.5) $('hurt').animate([{ opacity: Math.min(.8, .15 + e.amount * .02) }, { opacity: 0 }], { duration: 420 }); if (e.by === me.id && e.amount > 24) call(e.amount > 40 ? 'Insurance fraud!' : 'Good one!', `${Math.round(e.amount)} damage to ${c.name}`, 1.1); },
  wall(e) { const v = near(e.x, e.z); if (e.v > 3) { snd.crash(e.v * .75, v * .8); fx.sparks(e.x, .6, e.z, Math.min(24, e.v * 1.5), 3, e.nx * .8, e.nz * .8); fx.puff(e.x, .4, e.z, Math.min(6, e.v * .4), { r: .82, gg: .74, b: .6 }); if (e.id === me.id) cam.shake = Math.max(cam.shake, Math.min(.7, e.v * .03)); } },
  land(e) { const c = match.byId[e.id]; snd.crash(e.v, near(c.b.x, c.b.z) * .7); fx.puff(c.b.x, .2, c.b.z, 6); if (c === me) cam.shake = Math.max(cam.shake, .3); },
  prop(e) { fx.hitProp(e); const v = near(e.x, e.z); snd.clatter(v); if (e.id === me.id) { if (e.tokens) { snd.coin(e.tokens); popTokens(); } if (e.kind === 'cake') call('You ruined the pothole\'s birthday', 'It was turning 12. +2 tokens', 2.4); else if (e.kind === 'melon') call('Fresh juice!', '+1 token', 1.1); else if (e.kind === 'meter') call('Finally, free parking', '+1 token', 1.2); } },
  coin(e) { fx.sparks(e.x, 1, e.z, 8, 2); if (e.id === me.id) { snd.coin(); popTokens(); } },
  wreck(e) { const c = match.byId[e.id], v = views.get(e.id), k = e.by && match.byId[e.by]; boom(c, v); feed(k ? `<b>${esc(k.name)}</b> wrecked ${esc(c.name)}` : `${esc(c.name)} wrecked themselves`); if (k) say(k, 'kill');
    if (c === me) { snd.stopEngine(me.id); setTimeout(() => finish(false), 2300); call('Wrecked', 'A parking attendant is already writing you a ticket.', 2.6); } else if (k === me) { call('Wrecked!', `${c.name} is out. +${RULES.tokensPerWreck} tokens`, 2.2); snd.coin(5); popTokens(); slow = .35; } },
  wreckParked(e) { const c = match.byId[e.id]; boom(c, parkedViews.get(e.id)); if (hyp(c.b.x - me.b.x, c.b.z - me.b.z) < 14 && !me.dead) call('Someone was double parked there', 'Was.', 1.6); },
  towed(e) { const v = viewOf(e.id), c = match.byId[e.id]; fx.puff(c.b.x, .6, c.b.z, 14, { s1: 5 }); if (v) v.root.visible = false; },
  power(e) { const c = match.byId[e.id], t = e.target && match.byId[e.target], v = near(c.b.x, c.b.z); if (e.power === 'jingle') snd.jingle(Math.max(.15, v)); if (e.power === 'hook' && v > .1) snd.hook(); if (e.power === 'swap') snd.swap(Math.max(.1, v)); if (t === me) call(e.power === 'hook' ? 'You are being towed!' : 'First lesson: steering and pedals are swapped!', e.power === 'hook' ? `${c.name} says you were parked illegally` : 'Drive backwards. In your head.', 2.6); else if (c === me) call(c.spec.powerName + '!', e.power === 'jingle' ? 'Here they come' : e.power === 'hook' ? `${t.name} is hooked. Swing them into a wall!` : `${t.name} forgot how to drive`, 1.7); },
  powerEnd() {}, slick(e) { fx.slick(e.x, e.z); }, noTarget(e) { if (e.id === me.id) { snd.deny(); call('Nobody in range', '', .8); } }, boost(e) { if (e.id === me.id) { snd.ready(); popTokens(); } },
  repairStart(e) { if (e.id === me.id) { call('Abu Fix-It is on it', 'Stay on the pad. Everyone can see you.', 2.2); popTokens(); } }, repairDone(e) { const v = views.get(e.id); if (v) v.repair(); const c = match.byId[e.id]; if (c === me) { call('Good as new. Almost.', '', 1.3); snd.ready(); } for (const z in c.zones) c.zones[z] = 0; }, repairStop() {},
  repairPoor(e) { if (e.id === me.id) { snd.deny(); call('No tokens, no mercy', `A repair costs ${e.price} tokens`, 1.6); } }, reset(e) { const c = match.byId[e.id]; views.get(e.id).prev = snap(c.b); fx.puff(c.b.x, .5, c.b.z, 8); if (c === me) cam.snap = true; },
  over() { if (!me.dead) setTimeout(() => finish(true), 1900); },
};
function boom(c, v) { fx.explode(c.b.x, 1, c.b.z); snd.boom(Math.max(.18, near(c.b.x, c.b.z))); const d = hyp(c.b.x - cam.x, c.b.z - cam.z); cam.shake = Math.max(cam.shake, clamp(1.3 - d / 40, 0, 1.1)); if (!v) return; for (const p of Object.keys(v.parts)) if (p !== 'body' && !v.lost.has(p) && Math.random() < .8) { const o = v.detach(p), a = Math.random() * 6.28; if (o) fx.throwPart(o, c.b.vx * .5 + Math.cos(a) * 6, 6 + Math.random() * 6, c.b.vz * .5 + Math.sin(a) * 6); } v.burn(); c.fire = 12; }
function popTokens() { const t = $('tokens'); t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); }
function rumble(v) { const g = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 120 + v * 8, strongMagnitude: Math.min(1, v / 18), weakMagnitude: .4 }).catch?.(() => {}); }
function finish(win) {
  if (mode === 'menu' || !$('end').hidden || (win && me.dead)) return; snd.fanfare(win); const order = [...match.cars].sort((a, b) => (a.dead ? a.place : 0) - (b.dead ? b.place : 0)), n = match.alive().length;
  $('etitle').textContent = win ? 'Last car running!' : `Wrecked in place ${me.place}`; $('etext').textContent = win ? 'The neighbourhood is proud, and would like you to leave.' : 'Ticket on your burning car: "Parked over the line." Fine: everything you have.';
  $('board').innerHTML = '<tr><th>Place<th>Driver<th>Wrecks<th>Damage</tr>' + order.map(c => `<tr class="${c === me ? 'me' : ''}"><td>${c.dead ? c.place : win ? 1 : 'running'}<td>${esc(c.name)}, ${esc(c.spec.kind.toLowerCase())}<td>${c.wrecks}<td>${Math.round(c.dealt)}</tr>`).join(''); $('watch').hidden = win || n < 2 || match.over; $('end').hidden = false; $('again').focus();
}

// ---------- frame ----------
function stepSim() {
  for (const c of match.cars) views.get(c.id).prev = snap(c.b); for (const c of match.parked) if (!c.rest) parkedViews.get(c.id).prev = snap(c.b);
  let inp; if (auto) inp = aiInput(match, me, DT); else inp = mode === 'play' && !me.dead ? readInput() : { throttle: 0, steer: 0, hand: 1 }; const evs = match.step({ c0: inp }); for (const e of evs) on[e.type]?.(e);
}
function blend(c, v, a) { const p = v.prev, b = c.b; return { ...b, x: lerp(p.x, b.x, a), z: lerp(p.z, b.z, a), y: lerp(p.y, b.y, a), h: p.h + wrap(b.h - p.h) * a, roll: p.roll + wrap(b.roll - p.roll) * a, pitch: lerp(p.pitch, b.pitch, a) }; }
function frame(t) { if (manual) return; requestAnimationFrame(frame); const dt = Math.min(.1, (t - last) / 1000 || 0); last = t; advance(dt); render(); adapt(dt); }
function adapt(dt) { // keep it smooth: drop the resolution a little when the computer struggles
  if (mode !== 'play' || document.hidden) { fpsT = fpsN = 0; return; } fpsT += dt; fpsN++; if (fpsT > 2.5) { const f = fpsN / fpsT; fpsT = fpsN = 0; if (f < 44 && res > .55) { res = Math.max(.55, res * .86); resize(); } else if (f > 58.5 && res < 1) { res = Math.min(1, res * 1.06); resize(); } } }

function advance(dt) {
  if (mode === 'pause') return; let a = 1;
  if (mode === 'count') { const n = Math.ceil(count - .2); count -= dt; if (count > .2) { if (n !== count.n) call(String(Math.max(1, Math.ceil(count - .2))), 'Wreck everyone. Be the last car running.', .5); } else { mode = 'play'; call('Yalla!', '', 1); snd.horn(.8); } }
  if (mode === 'play' || mode === 'watch') { slow = Math.max(0, slow - dt); acc += dt * (slow > 0 ? .28 : 1); let n = 0; while (acc >= DT && n++ < 7) { acc -= DT; stepSim(); } if (n >= 7) acc = 0; a = acc / DT; }
  for (const c of match.cars) { const v = views.get(c.id); if (c.gone) continue; const b = blend(c, v, a); v.vis = b; v.update(b, dt, mode === 'menu' ? 0 : c.steerIn || 0); if (mode !== 'menu') trail(c, v, b, dt); }
  for (const c of match.parked) if (!c.rest && !c.gone) { const v = parkedViews.get(c.id); v.update(blend(c, v, a), dt); if (c.fire > 0) burnFx(c, v, dt); }
  ropes(); fx.update(dt, mode === 'menu' ? [] : match.coins); if (info.shopRing) { const ready = match.shop.ready <= match.t, busy = match.shop.user; info.shopRing.material.color.setRGB(...(busy ? [3, 2.1, .3] : ready ? [.4, 2.6, .9] : [2.4, .35, .25])); info.shopRing.scale.setScalar(1 + Math.sin(fx.time * 4) * .02); if (busy && Math.random() < dt * 14) { const c = match.byId[busy]; fx.sparks(c.b.x + (Math.random() - .5) * 2, 1, c.b.z + (Math.random() - .5) * 2, 7, 4); if (near(c.b.x, c.b.z) > .2 && Math.random() < .3) snd.wrench(); } }
  if (mode === 'menu') menuCam(dt); else { chase(dt); hud(dt); sounds(); }
}
function burnFx(c, v, dt) { c.fire -= dt; const b = c.b; if (Math.random() < dt * 26) fx.spark.add({ x: b.x + (Math.random() - .5) * 1.8, y: b.y + .9, z: b.z + (Math.random() - .5) * 1.8, vy: 2.6, vx: .6, drag: .6, life: .55, s0: 1.3, s1: .3, r: 2.2, gg: .75, b: .15, a: .75 }); if (Math.random() < dt * 9) fx.smoke.add({ x: b.x, y: b.y + 1.6, z: b.z, vy: 3.2, vx: 1.1, vz: .3, drag: .3, life: 3.4, s0: 1.2, s1: 6, r: .07, gg: .065, b: .06, a: .62 }); }
function trail(c, v, b, dt) {
  const co = Math.cos(b.h), n = Math.sin(b.h), W0 = c.spec.hw * .8, L = c.spec.hl * .62, slip = c.b.slip > 1.7 && !c.b.air; for (const s of [-1, 1]) { const x = b.x - co * L - n * s * W0, z = b.z - n * L + co * s * W0; fx.skid(c.id + s, x, z, slip && !c.dead, Math.min(.6, c.b.slip * .09)); if (slip && Math.random() < dt * 22) fx.puff(x, .25, z, 1, { a: Math.min(.34, c.b.slip * .05), s1: 2.6, r: .85, gg: .83, b: .8 }); }
  if (c.dead) { if (c.fire > 0) burnFx(c, v, dt); return; } const [sx, sy] = v.meta.smoke, X = b.x + co * sx * .8, Z = b.z + n * sx * .8; if (c.hp < 45 && Math.random() < dt * (6 + (45 - c.hp) * .35)) { const d = c.hp < 22 ? .13 : .5; fx.smoke.add({ x: X, y: sy + b.y, z: Z, vy: 1.8, vx: c.b.vx * .3, vz: c.b.vz * .3, drag: 1, life: 1.7, s0: .5, s1: 2.7, r: d, gg: d, b: d, a: .5 }); } if (c.hp < 20 && Math.random() < dt * 22) fx.spark.add({ x: X, y: sy + b.y, z: Z, vy: 2, vx: c.b.vx * .6, vz: c.b.vz * .6, drag: .7, life: .35, s0: .8, s1: .2, r: 2.2, gg: .7, b: .12, a: .75 });
  if (c.active === 'jingle' && Math.random() < dt * 9) fx.spark.add({ x: b.x, y: 3.5, z: b.z, vx: (Math.random() - .5) * 7, vy: 3, vz: (Math.random() - .5) * 7, drag: 1, life: 1, s0: .4, s1: .1, r: 1.6, gg: .7, b: 1.2 }); if (c.swapped > 0 && Math.random() < dt * 14) fx.spark.add({ x: b.x + Math.cos(fx.time * 8) * 1.3, y: 2.1, z: b.z + Math.sin(fx.time * 8) * 1.3, drag: 1, life: .6, s0: .42, s1: .1, r: 1.7, gg: 1.5, b: .2 });
}
const ropeM = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1, 6), new THREE.MeshStandardMaterial({ color: '#2a2826', roughness: .6 })), ropePool = [];
function ropes() { let i = 0; for (const c of match.cars) if (c.hooked && mode !== 'menu') { const r = (ropePool[i] ??= scene.add(ropeM.clone()) && scene.children.at(-1)); i++; const a = views.get(c.id).vis, b = views.get(c.hooked).vis, A = new THREE.Vector3(a.x - Math.cos(a.h) * 2.95, 1.4, a.z - Math.sin(a.h) * 2.95), B = new THREE.Vector3(b.x, .8 + b.y, b.z); r.visible = true; r.position.copy(A).lerp(B, .5); r.scale.y = A.distanceTo(B); r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); } for (; i < ropePool.length; i++) ropePool[i].visible = false; }

const wallAt = (x, z) => { const ix = Math.round((x - W.x0) / CELL), iz = Math.round((z - W.z0) / CELL); if (ix < 0 || iz < 0 || ix >= W.w || iz >= W.h) return 3; return Math.min(W.solid[iz * W.w + ix], hyp(x - CLOCK.x, z - CLOCK.z) - 3); };
function menuCam(dt) { const t = (cam.mt = (cam.mt || 0) + dt), a = .5 + Math.sin(t * .13) * .5, S = { x: -3.3, z: 15 }; if (showcase) { showcase.update({ spec: CARS[pick], x: S.x, z: S.z, h: 2.5, y: 0, roll: 0, pitch: 0, vx: 0, vz: 0, w: 0, accelF: 0 }, dt, .4); } const d = pick === 'school' ? 7.4 : 11.5; camera.position.set(S.x + Math.sin(a) * d, 2.1, S.z + Math.cos(a) * d); camera.lookAt(S.x, pick === 'school' ? .15 : .1, S.z); if (camera.fov !== 52) { camera.fov = 52; camera.updateProjectionMatrix(); } light(S.x, S.z, -.3, -.8); gradePass.uniforms.blur.value = 0; gradePass.uniforms.sat.value = 1; }
function light(x, z, dx, dz) { const t = sun.userData.texel, k = quality === 2 ? 40 : 30; x = Math.round((x + dx * k) / t) * t; z = Math.round((z + dz * k) / t) * t; sun.target.position.set(x, 0, z); sun.position.set(x, 0, z).addScaledVector(SUN, 170); }
let focus = null;
function chase(dt) {
  if (!me.dead || !focus) focus = me; else if (mode === 'watch' && (focus.dead && match.t - (focus.deadT || 0) > 2.5)) focus = match.alive()[0] || me; const c = focus, v = views.get(c.id), b = v.vis || c.b, big = c.car !== 'school', sp = hyp(b.vx, b.vz), u = b.vx * Math.cos(b.h) + b.vz * Math.sin(b.h);
  let dir = b.h; if (sp > 5 && u > 0) dir = b.h + clamp(wrap(Math.atan2(b.vz, b.vx) - b.h), -.7, .7) * .45; if (c.dead) dir = cam.h + .25; const back = keys.has('KeyQ') || keys.has('KeyB'); cam.h += wrap(dir - cam.h) * (1 - Math.exp(-dt * (c.dead ? 1 : 5.2)));
  const L = [[big ? 9.6 : 6.8, big ? 5 : 2.9], [big ? 13 : 10, big ? 7.4 : 5], [-.3, big ? 2.35 : 1.35]][c.dead ? 1 : camMode], H = cam.h + (back ? Math.PI : 0), tx = b.x, tz = b.z; const tow = c.hooked && camMode !== 2 ? 1 : 0; cam.tow = lerp(cam.tow || 0, tow, 1 - Math.exp(-dt * 4)); let d = L[0] + sp * .045 + cam.tow * 4.5, ox = -Math.cos(H), oz = -Math.sin(H); if (L[0] > 0) { let t = 1; while (t < d + .4) { if (wallAt(tx + ox * t, tz + oz * t) < (t < 3 ? .5 : .95)) { d = Math.max(2.2, t - .5); break; } t += .35; } }
  cam.d = cam.d == null || cam.snap || d < cam.d ? d : lerp(cam.d, d, 1 - Math.exp(-dt * 4)); cam.snap = false; cam.x = tx + ox * cam.d; cam.z = tz + oz * cam.d; const up = L[1] + cam.tow * 5 + Math.max(0, L[0] - cam.d) * .32 + b.y * .6; cam.y = lerp(cam.y, hyp(tx - SHOP.x, tz - SHOP.z) < 9 ? Math.min(up, 3.5) : up, 1 - Math.exp(-dt * 7)); cam.shake *= Math.exp(-dt * 6.5); const s = cam.shake * .5, T = performance.now() * .001;
  camera.position.set(cam.x + Math.sin(T * 71) * s * .5, cam.y + Math.sin(T * 83) * s * .5, cam.z + Math.cos(T * 77) * s * .5); if (camMode === 2 && !c.dead) { v.root.visible = false; camera.position.set(b.x + Math.cos(b.h) * c.spec.hl * .55, L[1], b.z + Math.sin(b.h) * c.spec.hl * .55); camera.lookAt(b.x + Math.cos(b.h + (back ? Math.PI : 0)) * 30, L[1] - .8, b.z + Math.sin(b.h + (back ? Math.PI : 0)) * 30); } else { if (!c.gone) v.root.visible = true; cam.look.set(tx - ox * (4 + sp * .12), 1.35 + b.y * .7 + (big ? .75 : 0), tz - oz * (4 + sp * .12)); camera.lookAt(cam.look); } camera.rotateZ(Math.sin(T * 63) * s * .03);
  const f = 60 + clamp(sp / 33, 0, 1) * 17; cam.fov = lerp(cam.fov, f, 1 - Math.exp(-dt * 3)); if (Math.abs(camera.fov - cam.fov) > .02) { camera.fov = cam.fov; camera.updateProjectionMatrix(); } gradePass.uniforms.blur.value = quality ? clamp((sp - 14) / 20, 0, 1) * .3 : 0; gradePass.uniforms.sat.value = lerp(gradePass.uniforms.sat.value, me.dead && mode !== 'watch' ? .25 : 1, .05); light(b.x, b.z, -ox, -oz);
}

// ---------- display ----------
const hudCache = new Map(), put = (k, v, f) => { if (hudCache.get(k) !== v) { hudCache.set(k, v); f(v); } }, V = new THREE.Vector3(), hue = h => (h > 55 ? '#8fe0b4' : h > 25 ? '#ffc632' : '#ff6a4d');
function hud(dt) {
  if (callT > 0 && (callT -= dt) <= 0) $('call').classList.remove('on'); const c = me; put('v', Math.round(hyp(c.b.vx, c.b.vz) * 3.6), v => ($('speed').firstChild.textContent = v)); put('hp', Math.ceil(c.hp), v => { $('hp').style.width = v + '%'; $('hp').style.background = hue(v); }); put('tk', c.tokens, v => ($('tokens').textContent = v)); put('pr', match.price(c), v => ($('price').textContent = `Next repair: ${v}`));
  put('hint', c.dead ? '' : c.repairing ? 'Repairing, hold still' : c.swapped > 0 ? 'Controls are swapped!' : c.hookedBy ? 'Hooked! Pull away or hit them' : c.hp < 45 ? (c.tokens >= match.price(c) ? 'You can afford a repair: follow the green wrench' : 'Collect tokens for a repair') : '', v => ($('hint').textContent = v));
  const ch = c.active ? clamp((c.until - match.t) / c.spec.duration, 0, 1) : c.charge; put('ch', Math.round(ch * 100), v => ($('ring').style.strokeDasharray = `${v} 100`)); put('full', ch >= 1 && !c.active, v => { $('power').classList.toggle('full', v); if (v && match.t > 1) snd.ready(); }); put('bst', c.charge < 1 && !c.active && c.tokens >= RULES.boostPrice, v => $('boost').classList.toggle('on', v));
  const aim = c.charge >= 1 && !c.dead ? powerTarget(match, c) : null; for (const o of match.cars) { put('r' + o.id, Math.ceil(o.hp), v => { const e = $('r-' + o.id); if (!e) return; e.lastChild.style.setProperty('--h', v + '%'); e.lastChild.style.setProperty('--c', hue(v)); e.classList.toggle('out', v <= 0); }); if (o === c) continue; const e = $('t-' + o.id); if (!e) continue; const b = views.get(o.id).vis, d = b ? hyp(b.x - cam.x, b.z - cam.z) : 999; let s = 'none'; if (!o.dead && d < 75) { V.set(b.x, o.spec.ht + 1 + b.y + (o.car === 'icecream' ? 1.6 : 0), b.z).project(camera); if (V.z < 1 && Math.abs(V.x) < 1.1 && W.clear(cam.x, cam.z, b.x, b.z, .05) | d < 14) { s = 'block'; e.style.transform = `translate(${(V.x * .5 + .5) * innerWidth}px,${Math.max(112, (-V.y * .5 + .5) * innerHeight)}px) translate(-50%,-100%) scale(${clamp(1.15 - d / 110, .6, 1)})`; } } if (e.style.display !== s) e.style.display = s; put('t' + o.id, Math.ceil(o.hp), v => { e.lastChild.style.setProperty('--h', v + '%'); e.lastChild.style.setProperty('--c', hue(v)); }); e.classList.toggle('aim', o === aim); }
  minimap();
}
let mapC, mapT = 0; function drawMap() { const k = 2; mapC = document.createElement('canvas'); mapC.width = W.w; mapC.height = W.h; const g = mapC.getContext('2d'), I = g.createImageData(W.w, W.h); for (let i = 0; i < W.sdf.length; i++) { const d = W.sdf[i], q = i * 4, [r, gg, b, a] = d > 0 ? (d < 1.4 ? [214, 196, 160, 255] : [120, 110, 98, 255]) : W.solid[i] < 0 ? [74, 50, 36, 255] : [46, 36, 28, 255]; I.data[q] = r; I.data[q + 1] = gg; I.data[q + 2] = b; I.data[q + 3] = a; } g.putImageData(I, 0, 0); void k; }
function minimap() { if (fx.time - mapT < 1 / 31) return; mapT = fx.time; const g = $('map').getContext('2d', { willReadFrequently: true }), b = views.get(focus.id).vis || focus.b, k = 2.5, R = 220; g.setTransform(1, 0, 0, 1, 0, 0); g.save(); g.beginPath(); g.arc(R, R, R, 0, 7); g.clip(); g.fillStyle = '#2e241c'; g.fillRect(0, 0, 440, 440); g.translate(R, R * 1.18); g.rotate(-cam.h - Math.PI / 2); g.scale(k, k); g.drawImage(mapC, W.x0 - b.x, W.z0 - b.z, W.w * CELL, W.h * CELL);
  const dot = (x, z, r, col) => { let X = x - b.x, Z = z - b.z; g.fillStyle = col; g.beginPath(); g.arc(X, Z, r, 0, 7); g.fill(); }, edge = (x, z) => { const X = x - b.x, Z = z - b.z, l = hyp(X, Z), m = 72; return l > m ? [b.x + X * m / l, b.z + Z * m / l] : [x, z]; }; for (const c of match.coins) if (c.on) dot(c.x, c.z, 1.5, '#ffc632'); const s = edge(SHOP.x, SHOP.z); dot(...s, 5.4, match.shop.ready <= match.t ? '#2fae6a' : '#7d3a30'); g.save(); g.translate(s[0] - b.x, s[1] - b.z); g.rotate(cam.h + Math.PI / 2); g.fillStyle = '#fff'; g.fillRect(-.8, -3, 1.6, 6); g.fillRect(-3, -.8, 6, 1.6); g.restore(); for (const c of match.cars) if (!c.dead && c !== focus) { const e = edge(c.b.x, c.b.z); dot(...e, 4, '#211a14'); dot(...e, 3.1, '#ff5a3c'); } g.rotate(b.h + Math.PI / 2); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -6); g.lineTo(4, 4.5); g.lineTo(0, 2.4); g.lineTo(-4, 4.5); g.fill(); g.restore(); }
function sounds() { for (const c of match.cars) { if (c.dead) { snd.stopEngine(c.id); continue; } const sp = hyp(c.b.vx, c.b.vz), top = c.spec.top, gear = Math.min(3, Math.floor((sp / top) * 4)), rev = clamp((sp / top) * 4 - gear, 0, 1) * .65 + .18 + gear * .06, rx = c.b.x - cam.x, rz = c.b.z - cam.z, v = c === me ? .2 : near(c.b.x, c.b.z) * .13; snd.engine(c.id, c.car, sp < 1 ? .1 : rev, Math.abs(c.throttle || 0), v, c === me ? 0 : clamp((-rx * Math.sin(cam.h) + rz * Math.cos(cam.h)) / 25, -.8, .8)); } snd.skid(!me.dead && !me.b.air ? clamp((me.b.slip - 1.6) * .14, 0, .5) : 0); }
function render() { renderer.info.reset(); composer.render(); }

// Used by the automatic tests to drive the page without a person.
window.BW = { get match() { return match; }, get me() { return me; }, get mode() { return mode; }, get info() { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; }, auto(on = true) { auto = on; if (on && !me.brain) me.brain = makeBrain(0); }, manual() { manual = true; }, start(id, seed) { if (id) choose(id); start(); if (seed != null) newMatch(false, seed); }, run(s, dt = 1 / 30) { for (let t = 0; t < s; t += dt) advance(dt); }, render, camera: () => camera, keys, quality(q) { quality = q; setup(); resize(); }, choose, views, cam, set camMode(v) { camMode = v; }, scene: () => scene };
boot().catch(e => { console.error(e); $('failtext').textContent = 'Something broke while loading: ' + e.message; $('fail').hidden = false; });
