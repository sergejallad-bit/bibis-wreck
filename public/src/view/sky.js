// Time of day and weather: the sky itself, the light it throws, lamps and lit windows at night, power cuts and rain.
// Every lit material gets a few extra lines (see the patches below), so a whole street of lamps costs one texture lookup.
import * as THREE from 'three';
import { WORLD as W, CELL, LAYOUT, SHOPS } from '../sim/world.js';
import { clamp, lerp, hyp, rng } from '../sim/util.js';
import { TOUCH } from './device.js';
import { CITY } from '../data/city.js';
import { haze } from './port.js';
import { air, lean } from './lean.js';

const same = v => Object.assign(v, { clone: () => v }); // one value for all materials, never a copy
/** x: car lamps on, y: how wet, z: power in the city, w: number of headlights. */
export const live = same(new THREE.Vector4()), HEADS = TOUCH ? 4 : 8, headP = new Float32Array(HEADS * 4), headD = new Float32Array(HEADS * 4);
const LP = 2, LW = Math.ceil(W.w * CELL / LP), LH = Math.ceil(W.h * CELL / LP), LOW = 10, HIGH = 70;
const pools = same(new THREE.DataTexture(new Uint8Array(LW * LH * 4), LW, LH)), box = same(new THREE.Vector4(W.x0, W.z0, LW * LP, LH * LP)), splats = [];
pools.magFilter = pools.minFilter = THREE.LinearFilter;
/** A pool of lamp light on the street. */
export const GLOWS = [], SIGNS = [], pool = (x, z, r, c, i = 1) => splats.push([x, z, r, c, i]);

// ---------- what every lit surface learns ----------
for (const k of ['standard', 'physical']) Object.assign(THREE.ShaderLib[k].uniforms, { uSky: { value: live }, uArea: { value: box }, tCity: { value: pools }, uHeadP: { value: headP }, uHeadD: { value: headD } });
THREE.ShaderChunk.lights_physical_pars_fragment += `\nuniform vec4 uSky, uArea, uHeadP[${HEADS}], uHeadD[${HEADS}]; uniform sampler2D tCity;\n`;
THREE.ShaderChunk.emissivemap_fragment += `
  vec3 skP = cameraPosition - vViewPosition * mat3(viewMatrix), skN = normal * mat3(viewMatrix); float skUp = smoothstep(.55, .95, skN.y) * uSky.y;
  diffuseColor.rgb *= 1. - .42 * skUp; roughnessFactor = mix(roughnessFactor, max(.13, roughnessFactor * .36), skUp);
  #ifdef LAMP
  { vec3 k = vColor.rgb; float red = step(k.g, k.r * .3), amber = step(k.b, k.g * .5) * (1. - red); totalEmissiveRadiance += k * uSky.x * opacity * mix(mix(4.2, .5, amber), 2.2, red); }
  #endif
  #ifdef LAMPPOST
  totalEmissiveRadiance += vec3(1., .74, .42) * 5. * uSky.z * step(.8, vColor.r);
  #endif
  #ifdef WINDOWS
  { float k = floor(vColor.r * 255. + .5), a = step(abs(k - 10.), .1), b = step(abs(k - 12.), .1) + step(abs(k - 14.), .1) + step(abs(k - 18.), .1), c = step(abs(k - 16.), .1); totalEmissiveRadiance += (vec3(1., .66, .34) * (a * .3 * (.5 + .5 * sin(skP.x * .9) * sin(skP.z * 1.1)) + b * .8) + vec3(.8, .78, .66) * c * .6) * uSky.z; }
  #endif
  #ifdef FARWINDOWS
  { vec2 i = floor(vMapUv * vec2(6., 16.)); float r = fract(sin(dot(i, vec2(12.9, 78.2)) + floor(vColor.r * 40.)) * 43758.5); totalEmissiveRadiance += vec3(1., .68, .38) * (.35 + r) * step(sampledDiffuseColor.g, .35) * step(.72, r) * uSky.z; }
  #endif
`;
THREE.ShaderChunk.lights_fragment_end += `
  #ifndef USE_ALPHATEST
  reflectedLight.indirectSpecular *= 1. + 2.6 * skUp;
  #endif
  if (uSky.z > .01) { vec4 c = texture2D(tCity, (skP.xz - uArea.xy) / uArea.zw); float h = skP.y - (c.a * ${HIGH}. - ${LOW}.); reflectedLight.directDiffuse += material.diffuseColor * c.rgb * c.rgb * (3.4 * uSky.z * (1. - smoothstep(3., 11., h)) * (.42 + .58 * max(0., skN.y) + .2 * min(0., skN.y))); }
  if (uSky.x > .02) for (int i = 0; i < ${HEADS}; i++) { if (float(i) >= uSky.w) break; vec3 L = uHeadP[i].xyz - skP; float d2 = dot(L, L); if (d2 > 1600.) continue; vec3 l = L / sqrt(d2); float s = smoothstep(.72, .985, -dot(l, uHeadD[i].xyz)); if (s <= 0.) continue; float f = 1. - d2 / 1600.; f *= f * s * uHeadD[i].w * uSky.x * 3.2 / (1. + d2 * .012);
    reflectedLight.directDiffuse += material.diffuseColor * vec3(1., .9, .72) * f * max(dot(skN, l), .3 * step(.3, skN.y)); if (uSky.y > 0.) { vec3 H = normalize(l + normalize(cameraPosition - skP)); reflectedLight.directSpecular += vec3(1., .88, .68) * min(f, .8) * skUp * pow(max(dot(skN, H), 0.), 60.) * .4; } }
`;

// ---------- colours through the day ----------
// hour, top of the sky, middle, horizon, glow round the sun, [sunlight, strength], [from above, from the ground, strength], exposure, tint, lamps
const DAY = [
  [0, [.008, .013, .038], [.018, .03, .075], [.075, .065, .085], 0, ['#a9c0ff', 1.15], ['#8fa6d8', '#54506a', .62], 1.12, [.97, 1, 1.05], 1],
  [5.6, [.012, .02, .06], [.05, .06, .14], [.24, .14, .16], .2, ['#a9c0ff', .5], ['#8fa6d8', '#54506a', .62], 1.12, [.98, 1, 1.03], 1],
  [6.15, [.04, .08, .24], [.3, .24, .4], [.95, .42, .3], .8, ['#ff9a72', .02], ['#b4b4d8', '#84707a', 1.15], 1.1, [1.02, .99, .98], 1],
  [6.7, [.06, .15, .42], [.42, .4, .6], [1.25, .7, .44], 1, ['#ffb486', 3.1], ['#c4c8e4', '#a89084', 1.5], 1.06, [1.04, 1, .94], .35],
  [7.8, [.07, .22, .6], [.3, .5, .88], [1.05, .86, .66], .7, ['#ffdcae', 4.6], ['#cbdcee', '#c0a582', 1.5], .98, [1.04, 1, .92], 0],
  [12.5, [.06, .24, .7], [.22, .52, 1], [.84, .88, .86], .35, ['#fff0d8', 5.3], ['#cfdded', '#c4ac84', 1.6], .96, [1.02, 1, .94], 0],
  [15, [.07, .24, .66], [.24, .52, .98], [.92, .86, .74], .4, ['#ffe2b4', 5.2], ['#cbdcee', '#c9a878', 1.4], .96, [1.05, 1, .9], 0],
  [16.6, [.07, .2, .52], [.36, .46, .74], [1.2, .78, .42], .9, ['#ffc07c', 4.5], ['#c4cfe6', '#c09a70', 1.45], 1.02, [1.06, 1, .9], 0],
  [17.3, [.07, .12, .36], [.45, .37, .43], [1.35, .6, .26], 1.1, ['#ff9450', 3], ['#c0b8d8', '#a0806c', 1.5], 1.08, [1.06, .99, .92], .5],
  [17.9, [.035, .06, .2], [.19, .17, .29], [.85, .36, .22], .8, ['#ff7a4a', .02], ['#a8a8d4', '#786878', 1.05], 1.1, [1.02, .99, .97], 1],
  [18.6, [.012, .02, .065], [.045, .05, .13], [.2, .12, .15], .15, ['#a9c0ff', .6], ['#8fa6d8', '#54506a', .64], 1.12, [.98, 1, 1.03], 1],
  [24, [.008, .013, .038], [.018, .03, .075], [.075, .065, .085], 0, ['#a9c0ff', 1.15], ['#8fa6d8', '#54506a', .62], 1.12, [.97, 1, 1.05], 1],
].map(k => [...k.slice(0, 5), [new THREE.Color(k[5][0]), k[5][1]], [new THREE.Color(k[6][0]), new THREE.Color(k[6][1]), k[6][2]], ...k.slice(7)]);
/** from: hour at the start of the match, clouds 0 to 1, rain 0 or 1. */
export const MOODS = { sunrise: { from: 6.12, clouds: .42 }, day: { from: 12.6, clouds: .3 }, golden: { from: 15, clouds: .3, still: 1 }, sunset: { from: 16.7, clouds: .45 }, night: { from: 21, clouds: .25 }, cloudy: { from: 13.6, clouds: .86 }, rain: { from: 14.6, clouds: 1, rain: 1 }, rainynight: { from: 19.6, clouds: .9, rain: 1 } };
const TURN = ['sunset', 'rain', 'night', 'sunrise', 'cloudy', 'rainynight', 'day'], SPEED = 1.35 / 300; // about an hour and a quarter of daylight passes in one match
/** The next sky in line, so that two matches in a row never look the same. */
export const nextMood = (pick, n) => (MOODS[pick] ? pick : TURN[n % TURN.length]);

const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
const SKY_V = 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const SKY_F = `varying vec3 d; uniform vec3 sun,moon,zen,mid,hor,glow,cl,cd; uniform float cover,stars,t,disc;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<OCT;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.; a*=.5; } return s; }
void main(){ vec3 v=normalize(d); float y=max(v.y,0.),s=max(dot(v,sun),0.); vec3 c=mix(hor,mid,pow(smoothstep(0.,.42,y),.55)); c=mix(c,zen,smoothstep(.22,1.,y));
  float side=.5+.5*dot(normalize(v.xz+1e-4),normalize(sun.xz)); c=mix(c,c*mix(vec3(.55,.62,.85),vec3(1.12,1.,.92),side),min(1.,dot(glow,vec3(.5)))*(1.-smoothstep(.1,.75,y)));
  c+=glow*(pow(s,6.)*.34+pow(s,90.)*.8);
  if(stars>.01){ vec3 g=v*170.; vec3 i=floor(g); float r=h(i.xy+i.z*17.3); vec3 f=fract(g)-.5; c+=vec3(.8,.88,1.)*step(.9965,r)*smoothstep(.3,.02,length(f))*stars*smoothstep(.03,.3,y)*(.35+fract(r*911.)*.9); float m=max(dot(v,moon),0.); vec2 q=(v.xz-moon.xz)*90.; c+=vec3(.95,.97,1.)*stars*(smoothstep(.99962,.99972,m)*(1.1-.5*n(q*1.3+4.))+pow(m,260.)*.1+pow(m,18.)*.03); }
  c+=vec3(1.,.86,.62)*smoothstep(.9994,.9998,s)*disc;
  vec2 q=v.xz/(y+.12); q+=vec2(t*.006,t*.002); float a=fb(q*.9+3.),b=fb(q*.9+3.+sun.xz*.16),lo=mix(.56,.12,cover),k=smoothstep(lo,lo+mix(.3,.42,cover),a)*smoothstep(.015,.16-cover*.1,y);
  float lit=clamp(.55+(a-b)*3.2+pow(s,5.)*.5,0.,1.3); vec3 w=mix(cd,cl,clamp(lit*(1.25-.75*cover*smoothstep(lo,lo+.5,a)),0.,1.2)); w*=.86+.3*fb(q*2.6+t*.01); c=mix(c,w,k*mix(.85,.97,cover)); gl_FragColor=vec4(c,1.); }`;

export class Sky {
  constructor(scene, renderer, grade) {
    this.scene = scene; this.renderer = renderer; this.grade = grade; const V = () => ({ value: new THREE.Vector3() }), F = v => ({ value: v }); this.dir = new THREE.Vector3(-.66, .74, .2).normalize(); // where the light comes from: the sun, or the moon
    this.u = { sun: V(), moon: { value: new THREE.Vector3(.32, .66, -.68).normalize() }, zen: V(), mid: V(), hor: V(), glow: V(), cl: V(), cd: V(), cover: F(.3), stars: F(0), t: F(0), disc: F(18) };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(3800, 48, 24), new THREE.ShaderMaterial({ defines: { OCT: 5 }, side: THREE.BackSide, depthWrite: false, uniforms: this.u, vertexShader: SKY_V, fragmentShader: SKY_F })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; /* after the city, so that hidden sky is never painted */ this.mesh.onBeforeRender = (r, s, c) => { if (c.isPerspectiveCamera && s === scene) { this.mesh.position.set(c.position.x, 0, c.position.z); this.mesh.updateMatrixWorld(); } /* without the second line the sky comes one picture late, and a far jump shows a black hole where it ends */ };
    this.pm = new THREE.PMREMGenerator(renderer); this.es = new THREE.Scene(); this.low = new THREE.Mesh(new THREE.SphereGeometry(900, 16, 8, 0, 6.3, 1.62, 1.6), new THREE.MeshBasicMaterial({ side: THREE.BackSide })); this.es.add(this.low);
    scene.fog = new THREE.FogExp2('#d3cdbd', .0011); this.sun = new THREE.DirectionalLight('#ffe2b4', 5.2); this.sun.castShadow = true; this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .05; this.hemi = new THREE.HemisphereLight('#c9dcf0', '#c9a878', 1.15); scene.add(this.sun, this.sun.target, this.hemi, this.mesh);
    this.basics = []; this.signs = []; this.power = 1; this.cut = 0; this.next = 40; this.step = -1; this.rain = new Rain(scene); this.ambient = new THREE.Color(1, 1, 1); this.set('golden');
  }
  set(name) { this.name = name; this.m = MOODS[name]; this.at = 0; this.step = -1; this.power = 1; this.cut = 0; this.next = 35 + Math.random() * 40; this.apply(this.m.from); this.bake(); }
  get wet() { return this.m.rain ? 1 : 0; }
  get hour() { return this.m.from + (this.m.still ? 0 : this.at * SPEED); }
  /** Reflections are painted once per match; after that only their strength follows the light. */
  bake() { const o = this.mesh, d = this.u.disc.value; o.position.set(0, 0, 0); o.scale.setScalar(1); /* or it lies beyond what the picture reaches, and every shade turns black */ this.u.disc.value = Math.min(d, 18); this.es.add(o); this.low.material.color.setRGB(.28, .22, .14).multiplyScalar(clamp(this.bright * 1.5, .05, 1.1)); const t = this.pm.fromScene(this.es, 0, 1, 5000); this.scene.add(o); o.scale.setScalar(2.2); this.scene.environment = t.texture; this.env?.dispose(); this.env = t; this.baked = this.bright; this.u.disc.value = d; this.scene.environmentIntensity = this.envI; this.breathe(); }
  /** The same sky as three plain colours, for the lightest graphics. */
  breathe() { const U = this.u, c = U.cover.value * .6, mix = (o, a, b, d, k) => o.copy(U.zen.value).multiplyScalar(a).addScaledVector(U.mid.value, b).addScaledVector(U.hor.value, d).multiplyScalar(1 - c * k).addScaledVector(U.cl.value, c * k * .7), g = this.low.material.color; mix(air.up, .28, .37, .27, 1).addScaledVector(U.glow.value, .04); mix(air.side, .05, .3, .65, .4).addScaledVector(U.glow.value, .03).multiplyScalar(.56); air.down.set(g.r, g.g, g.b); air.side.addScaledVector(air.down, .38); }
  /** Fewer layers in the clouds and fewer headlights on old phones. */
  light() { const n = lean.on ? 3 : 5, D = this.mesh.material.defines; if (D.OCT !== n) { D.OCT = n; this.mesh.material.needsUpdate = true; } }
  apply(h) {
    let i = 0; while (DAY[i + 1][0] < h) i++; const A = DAY[i], B = DAY[i + 1], t = (h - A[0]) / (B[0] - A[0]), c = this.m.clouds, over = clamp((c - .5) * 2, 0, 1), U = this.u, sm = t * t * (3 - 2 * t); let zen = mix3(A[1], B[1], t), mid = mix3(A[2], B[2], t), hor = mix3(A[3], B[3], t); const grey = lum(mid) * .72 + lum(hor) * .2, G = [grey * .93, grey * .98, grey * 1.06];
    zen = mix3(zen, G.map(v => v * .7), over * .9); mid = mix3(mid, G, over * .88); hor = mix3(hor, G.map(v => v * 1.18), over * .8); U.zen.value.fromArray(zen); U.mid.value.fromArray(mid); U.hor.value.fromArray(hor); const g = lerp(A[4], B[4], t) * (1 - over * .9); U.glow.value.set(1 * g, .55 * g, .26 * g); U.cover.value = c; this.bright = lum(mid) * .6 + lum(hor) * .4;
    const a = Math.PI * (h - 6) / 12, e = Math.sin(a) * .92; U.sun.value.set(Math.cos(a) * Math.cos(e), Math.sin(e), .3).normalize(); const night = h < 6.1 || h > 17.95; U.stars.value = clamp(h < 12 ? (6 - h) * 2 : (h - 17.9) * 1.6, 0, 1) * (1 - over * .95); U.disc.value = 18 * (1 - over); this.dir.copy(night ? U.moon.value : U.sun.value); if (this.dir.y < .17) { this.dir.y = .17; this.dir.normalize(); } haze.sun.value.copy(this.dir);
    const I = lerp(A[5][1], B[5][1], sm), S = this.sun.color.copy(A[5][0]).lerp(B[5][0], t), lit = lerp(1, .2, over); this.sun.intensity = I * lit; S.lerp(WHITE, over * .6);
    const day = clamp((this.bright - .03) * 2.2, 0, 1); { const s = [S.r, S.g, S.b], k = .12 + .2 * I; U.cl.value.fromArray(mix3(mix3(s.map((v, j) => v * k * .75 + mid[j] * .35), hor, .15), G.map(v => v * 1.25), over * .85)); U.cd.value.fromArray(mix3(mix3(zen, mid, .6).map((v, j) => v * .62 + hor[j] * .14), G.map(v => v * .55), over * .85)); }
    this.hemi.color.copy(A[6][0]).lerp(B[6][0], t); this.hemi.groundColor.copy(A[6][1]).lerp(B[6][1], t); this.hemi.intensity = lerp(A[6][2], B[6][2], t) * lerp(1, 1.5, over * day); this.hemi.color.lerp(COOL, over * .5 * day); this.expo = lerp(A[7], B[7], t) * lerp(1, 1.12, over * day); const tint = mix3(A[8], B[8], t), T = mix3(tint, [.99, 1, 1.02], over * .8); this.grade.tint.value.set(...T); this.dark = lerp(A[9], B[9], sm); this.lampsOn = Math.max(this.dark, this.m.rain ? .55 : 0);
    const f = this.scene.fog; f.color.setRGB(...mix3(hor, mid, .35)).multiplyScalar(.86); f.density = lerp(.0011, .0019, over) + (this.m.rain ? .0012 : 0); haze.air.value.setRGB(...mix3(hor, mid, .6)).multiplyScalar(.72); haze.light.value.copy(S).multiplyScalar(I / 5.2 * lit); haze.shade.value.setRGB(...mid).multiplyScalar(.75); this.envI = .95 * clamp(this.bright / (this.baked || this.bright), .12, 1.6); this.scene.environmentIntensity = this.envI;
    const q = .2 + .8 * clamp(this.bright * 1.7, 0, 1); this.ambient.setRGB(q * (.96 + .04 * day), q * .98, q * (1.08 - .08 * day)); this.sun.shadow.intensity = lerp(1, .55, over);
  }
  /** All lamps of the city go out for a few seconds. Returns 'off' or 'on' when that happens. */
  tick(dt, t, cam, cars, under) {
    this.at = t; let ev = null; const u = this.u; u.t.value += dt; const s = Math.floor(t / .8); if (s !== this.step) { this.step = s; this.apply(this.hour); }
    if (this.dark > .8 && !this.m.still) { if (this.cut > 0) { this.cut -= dt; if (this.cut <= 0) { ev = 'on'; this.next = 55 + Math.random() * 50; } } else if ((this.next -= dt) <= 0) { this.cut = 6 + Math.random() * 3; ev = 'off'; this.c0 = this.cut; } }
    const gone = this.c0 - this.cut, on = this.cut <= 0 ? 1 : gone < .5 ? [.25, .9, .1, .7, .05][(gone * 10) | 0] : this.cut < .35 ? [.6, .1, .8, .3][(this.cut * 11) | 0] ?? .5 : 0; this.power = on; const z = Math.max(this.dark, this.m.rain ? .3 : 0) * on; live.set(this.lampsOn, this.wet, z, 0);
    for (const [m, c, a, b] of this.basics) m.color.copy(c).multiplyScalar(on < 1 ? lerp(.03, lerp(a, b, this.dark), on) : lerp(a, b, this.dark)); for (const [m, a, b] of this.signs) m.emissiveIntensity = a + b * z; this.heads(cars, cam); this.rain.update(dt, cam, this.wet && !under ? 1 : 0, this.ambient); return ev;
  }
  /** The nearest cars light the street, the player's own first. */
  heads(cars, cam) { if (live.x < .02) return; const L = cars.map(c => [hyp(c.x - cam.position.x, c.z - cam.position.z), c]).filter(q => q[0] < 95).sort((a, b) => a[0] - b[0]).slice(0, lean.on ? 2 : HEADS); L.forEach(([, c], i) => { const co = Math.cos(c.h), si = Math.sin(c.h), j = i * 4; headP[j] = c.x + co * c.hl * .9; headP[j + 1] = c.Y + c.ht * .42; headP[j + 2] = c.z + si * c.hl * .9; headD[j] = co * .992; headD[j + 1] = -.12; headD[j + 2] = si * .992; headD[j + 3] = c.power; }); live.w = L.length; }
  glow(m, a = 1, b = 1) { this.basics.push([m, m.color.clone(), a, b]); return m; }
  sign(m, b = .8, map = true) { if (map && !m.emissiveMap) { m.emissiveMap = m.map; m.emissive.set('#fff'); } this.signs.push([m, m.emissiveIntensity === 1 ? 0 : m.emissiveIntensity, b]); return m; }
  get exposure() { return this.expo * (1 + .65 * (1 - this.power)); } // eyes get used to the dark
}
const WHITE = new THREE.Color('#eef2f6'), COOL = new THREE.Color('#d3dae2');

/** Paints all pools of light into one small picture of the city, with the height of the street in the fourth channel. */
export function paintPools() {
  const R = rng(61), A = new Float32Array(LW * LH * 3), SOD = [1, .66, .32]; for (const p of LAYOUT.props) if (p.t === 'lamp') pool(p.x + Math.cos(p.a || 0) * 1.7, p.z + Math.sin(p.a || 0) * 1.7, 12, SOD, .8 + R() * .3); for (const r of CITY.roads) if (r.c === 'highway') for (let i = 0; i + 1 < r.p.length; i++) { const [a, b] = r.p[i], [c, d] = r.p[i + 1], n = Math.ceil(hyp(c - a, d - b) / 14); for (let k = 0; k < n; k++) pool(a + (c - a) * k / n, b + (d - b) * k / n, 17, [1, .72, .42], .2); } for (const s of SHOPS) pool(s.x, s.z, 13, [.95, 1, .8], 1.25);
  for (const [x, z, r, c, i] of splats) { const X = (x - W.x0) / LP, Z = (z - W.z0) / LP, q = r / LP; for (let b = Math.max(0, Math.floor(Z - q)); b <= Math.min(LH - 1, Z + q); b++) for (let a = Math.max(0, Math.floor(X - q)); a <= Math.min(LW - 1, X + q); a++) { const d = hyp(a + .5 - X, b + .5 - Z) / q; if (d >= 1) continue; const f = (1 - d * d) ** 2 * i, k = (b * LW + a) * 3; A[k] += c[0] * f; A[k + 1] += c[1] * f; A[k + 2] += c[2] * f; } }
  const P = pools.image.data; for (let b = 0; b < LH; b++) for (let a = 0; a < LW; a++) { const k = b * LW + a, rim = a < 1 || b < 1 || a > LW - 2 || b > LH - 2 ? 0 : 1; for (let j = 0; j < 3; j++) P[k * 4 + j] = Math.sqrt(Math.min(1, A[k * 3 + j] * .62)) * 255 * rim; P[k * 4 + 3] = clamp((W.land(W.x0 + (a + .5) * LP, W.z0 + (b + .5) * LP) + LOW) / HIGH, 0, 1) * 255; } pools.needsUpdate = true; splats.length = 0;
}

/** Rain that only exists around the camera: every drop is a thin card that wraps round when it leaves the box. */
class Rain {
  constructor(scene) {
    const n = TOUCH ? 1300 : 3200, S = new Float32Array(n * 12), C = new Float32Array(n * 8), I = []; for (let i = 0; i < n; i++) { const s = [Math.random(), Math.random(), Math.random()]; for (let k = 0; k < 4; k++) { S.set(s, i * 12 + k * 3); C[i * 8 + k * 2] = k & 1 ? 1 : -1; C[i * 8 + k * 2 + 1] = k >> 1; } const j = i * 4; I.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(S, 3)); g.setAttribute('k', new THREE.BufferAttribute(C, 2)); g.setIndex(I); this.v = new THREE.Vector3(); this.p = new THREE.Vector3(); this.off = new THREE.Vector3(); this.u = { off: { value: this.off }, go: { value: new THREE.Vector3(0, -1, 0) }, col: { value: new THREE.Color() }, a: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'attribute vec2 k; uniform vec3 off,go; varying float vA; void main(){ vec3 B=vec3(30.,18.,30.); vec3 p=(fract(position+off)-.5)*B; float r=length(p); p+=go*k.y; vec3 s=normalize(cross(go,p)); p+=s*k.x*max(.005,r*.0009); vA=smoothstep(1.5,4.,r)*(1.-smoothstep(9.,15.,r))*(1.-k.y*.7); gl_Position=projectionMatrix*viewMatrix*vec4(p+cameraPosition,1.); }', fragmentShader: 'uniform vec3 col; uniform float a; varying float vA; void main(){ gl_FragColor=vec4(col,a*vA); }' })); this.m.frustumCulled = false; this.m.renderOrder = 6; this.m.visible = false; scene.add(this.m);
  }
  update(dt, cam, on, amb) { const a = this.u.a; a.value += (on * .34 - a.value) * Math.min(1, dt * 6); this.m.visible = a.value > .01; if (!this.m.visible) { this.p.copy(cam.position); return; } const P = cam.position, v = this.v; if (dt > 0) { v.subVectors(P, this.p); if (v.length() > 6) v.set(0, 0, 0); } this.p.copy(P); this.off.x = (this.off.x + (2.2 * dt - v.x) / 30 + 100) % 1; this.off.y = (this.off.y + (-15 * dt - v.y) / 18 + 100) % 1; this.off.z = (this.off.z + (.8 * dt - v.z) / 30 + 100) % 1; const k = dt > 0 ? 1 / dt : 0; this.u.go.value.set(2.2 - v.x * k * .7, -15, .8 - v.z * k * .7).multiplyScalar(-.036); this.u.col.value.copy(amb).multiplyScalar(.85); }
}
