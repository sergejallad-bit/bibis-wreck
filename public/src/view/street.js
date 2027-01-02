// The street itself, after photos of Gemmayzeh and Mar Mikhael: worn asphalt with repairs, holes and standing water,
// cracked cement tiles, wooden poles that lean, far too many cables, and everything people drop.
import { lean, LEAN } from './lean.js';
import * as THREE from 'three';
import { pool, GLOWS } from './sky.js';
import { CITY } from '../data/city.js';
import { WORLD as W, SHOPS, POTHOLE, LAYOUT, CELL, FX, field } from '../sim/world.js';
import { Pack } from './pack.js';
import { rng, hyp, clamp } from '../sim/util.js';
import { sticksOut } from './face.js';
import { TOUCH } from './device.js';
import { PORT_GLSL, PORT_LINES } from './port.js';
import { groundTextures, canvas, tex, soften } from './textures.js';

export const KERB = { d: 1.65, h: .15 };
/** Distance to the walls as the pavement sees it: where a low bridge or an open underpass takes over the ground there is no pavement. */
const WALK = W.house.slice(); for (const d of W.decks) for (let i = 0; i < d.count; i++) { if (d.under ? d.C[i] < -.35 && !d.open[i] : d.C[i] > 2.5) continue; for (const e of [0, .5]) for (let o = -d.w - 1.5; o <= d.w + 1.5; o += CELL / 2) { /* half metres too, or the steps skip grid points and strips of pavement stay in the air */ const q = d.side(i, o), x = q[0] + d.U[i][0] * e, z = q[1] + d.U[i][1] * e, a = Math.round((x - W.x0) / CELL), b = Math.round((z - W.z0) / CELL); if (a < 0 || b < 0 || a >= W.w || b >= W.h) continue; /* measured from the grid point itself, so that the kerb follows the bridge in a smooth line */ const lat = Math.abs((W.x0 + a * CELL - d.X[i]) * -d.U[i][1] + (W.z0 + b * CELL - d.Z[i]) * d.U[i][0]), k = b * W.w + a; WALK[k] = Math.max(WALK[k], Math.min(9, KERB.d + d.w + .45 - lat) * FX); } }
const walk1 = (x, z) => WALK[clamp(Math.round((z - W.z0) / CELL), 0, W.h - 1) * W.w + clamp(Math.round((x - W.x0) / CELL), 0, W.w - 1)] / FX;
/** How far the pavement lifts whatever stands or drives here. */
export const kerb = (x, z) => KERB.h * clamp((1.95 - Math.max(W.wall(x, z), walk1(x, z))) / .5, 0, 1);
/** The height that matters now: who stands on a bridge and who below it. Set it before asking for lift(). */
export const stage = { y: 0 };
/** Height of the road, pavement included, at a place. */
export const lift = (x, z, y = stage.y) => { const q = W.deckAt(x, z, .3, y); return q ? q.y : W.land(x, z) + kerb(x, z); };

const Q = rng(4711), streets = CITY.roads.filter(r => r.c !== 'highway');
/** Walks along every street in steps; f(x, z, along x, along z, half width). */
function walk(step, f) { for (const r of streets) for (let i = 0; i + 1 < r.p.length; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], l = hyp(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l; for (let s = Q() * step; s < l; s += step * (.6 + Q() * .8)) f(ax + ux * s, az + uz * s, ux, uz, r.w); } }
/** From the middle of the street sideways until the wall is `d` metres away. */
function edge(x, z, nx, nz, d) { let t = 0; while (t < 13 && W.distSolid(x + nx * t, z + nz * t) > d) t += .2; return t < 13 && t > .5 ? [x + nx * t, z + nz * t] : null; }
const dry = (x, z) => SHOPS.every(s => hyp(s.x - x, s.z - z) > 9);

/** Standing water: long ones in the gutters, round ones where the road sank. */
export const PUDDLES = [], HOLES = [], PATCHES = [], BROKEN = [];
walk(21, (x, z, ux, uz, w) => { const s = Q() < .5 ? 1 : -1, nx = -uz * s, nz = ux * s, a = Math.atan2(uz, ux); if (Q() < .7) { const p = edge(x, z, nx, nz, 2.15 + Q() * .4); if (p && dry(...p)) PUDDLES.push({ x: p[0], z: p[1], a, r: 1.2 + Q() * 2.6, k: .3 }); } else { const o = (Q() - .5) * w, X = x + nx * o, Z = z + nz * o; if (dry(X, Z) && W.distSolid(X, Z) > 2.5) PUDDLES.push({ x: X, z: Z, a: a + (Q() - .5), r: .9 + Q() * 1.5, k: .65 }); } });
walk(24, (x, z, ux, uz, w) => { const o = (Q() - .5) * w * 1.5, X = x - uz * o, Z = z + ux * o; if (W.distSolid(X, Z) > 2.1) HOLES.push({ x: X, z: Z, r: .25 + Q() * .5 }); });
walk(19, (x, z, ux, uz, w) => { const a = Math.atan2(uz, ux), across = Q() < .4, o = (Q() - .5) * w; PATCHES.push(across ? { x, z, a, l: .7 + Q() * .5, w: w * 2 + 1, k: .8 } : { x: x - uz * o, z: z + ux * o, a: a + (Q() - .5) * .06, l: 2 + Q() * 9, w: .8 + Q() * 1.8, k: .5 + Q() * .5 }); });
walk(9, (x, z, ux, uz) => { const s = Q() < .5 ? 1 : -1, p = edge(x, z, -uz * s, ux * s, .35 + Q() * 1.1); if (p) BROKEN.push({ x: p[0], z: p[1], r: .45 + Q() * 1.25, a: Q() * 6 }); });

/** Soft cloudy noise that repeats without a seam, around .3. */
let noiseTex; export function noise() {
  if (noiseTex) return noiseTex; const S = 512, v = new Float32Array(S * S), q = rng(31); for (let c = 8, a = 1; c <= 256; c *= 2, a *= .62) { const g = Float32Array.from({ length: c * c }, () => q() - .5), k = c / S, f = t => t * t * (3 - 2 * t); for (let y = 0; y < S; y++) { const Y = y * k | 0, v1 = f(y * k - Y), Y1 = (Y + 1) % c; for (let x = 0; x < S; x++) { const X = x * k | 0, u = f(x * k - X), X1 = (X + 1) % c; v[y * S + x] += a * ((g[Y * c + X] * (1 - u) + g[Y * c + X1] * u) * (1 - v1) + (g[Y1 * c + X] * (1 - u) + g[Y1 * c + X1] * u) * v1); } } }
  noiseTex = new THREE.DataTexture(Uint8Array.from(v, n => clamp((.3 + n * .36) * 255, 0, 255)), S, S, THREE.RedFormat); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true; return noiseTex;
}

/** One picture of the whole district. Red: repairs, green: crazed surface, blue: broken through. */
let wearTex; function wear() {
  if (wearTex) return wearTex; const sx = W.w * CELL, sz = W.h * CELL, S = TOUCH ? 4096 : Math.min(8192, 8192), [c, g] = canvas(S, Math.round(S * sz / sx)), k = S / sx; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'lighter';
  const soft = (x, z, r, col, a = 1) => { const X = (x - W.x0) * k, Y = (z - W.z0) * k, q = g.createRadialGradient(X, Y, 0, X, Y, r * k); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(.55, `rgba(${col},${a * .6})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(X - r * k, Y - r * k, 2 * r * k, 2 * r * k); };
  for (const p of PATCHES) { g.save(); g.translate((p.x - W.x0) * k, (p.z - W.z0) * k); g.rotate(p.a); g.fillStyle = `rgba(255,0,0,${p.k})`; g.fillRect(-p.l * k / 2, -p.w * k / 2, p.l * k, p.w * k); g.restore(); }
  walk(11, (x, z, ux, uz, w) => { const o = (Q() - .5) * w * 1.8; soft(x - uz * o, z + ux * o, 1.5 + Q() * 3.5, '0,255,0', .5 + Q() * .5); });
  for (const h of HOLES) { soft(h.x, h.z, h.r * 1.5, '0,0,255'); soft(h.x, h.z, h.r * 4, '0,255,0', .9); } for (const b of BROKEN) { soft(b.x, b.z, b.r * 1.25, '0,0,255', .95); soft(b.x, b.z, b.r * 3.2, '0,255,0', .95); }
  wearTex = tex(c, false, false); wearTex.flipY = false; wearTex.needsUpdate = true; return wearTex;
}

/** Raised sidewalks: small cement tiles, cracked and missing here and there, following the distance field around every block. */
export function kerbs(scene, lod) {
  const UPN = [0, 1, 0], d = WALK, w = W.w, L = W.land, T = KERB.d, y = KERB.h, tiles = new Map(), hash = n => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };
  const get = (x, z) => { const a = Math.floor(x / 90), b = Math.floor(z / 90), k = a * 4096 + b; let t = tiles.get(k); if (!t) tiles.set(k, (t = new Pack(a * 90 + 45, b * 90 + 45))); return t; }, top = (t, pts, n) => { const u = Math.floor(pts[0][0] / 3), v = Math.floor(pts[0][1] / 3); for (const p of pts) t.vert(p[0], y + L(p[0], p[1]), p[1], n, ONE, p[0] / 3 - u, p[1] / 3 - v); }, ONE = [1, 1, 1];
  const up = (x, z) => { const [a, b] = W.slope(x, z), l = hyp(a, 1, b); return [-a / l, 1 / l, -b / l]; }, F = T * FX, IN = -.35 * FX;
  for (let iz = 0; iz < W.h - 1; iz++) for (let ix = 0; ix < w - 1; ix++) {
    const k = iz * w + ix, a = d[k], b = d[k + 1], c0 = d[k + w + 1], e0 = d[k + w]; if (Math.min(a, b, c0, e0) > F || Math.max(a, b, c0, e0) < IN) continue; const X = W.x0 + ix * CELL, Z = W.z0 + iz * CELL;
    if (a <= F && b <= F && c0 <= F && e0 <= F) { let m = 1; while (m < 4 && ix + m < w - 1 && d[k + m + 1] <= F && d[k + w + m + 1] <= F && Math.max(d[k + m], d[k + m + 1], d[k + w + m], d[k + w + m + 1]) >= IN) m++; const X1 = X + m * CELL; top(get(X, Z), [[X, Z + CELL], [X1, Z + CELL], [X1, Z], [X, Z]], up(X + .25, Z + .25)); ix += m - 1; continue; }
    const v = [a / FX, b / FX, c0 / FX, e0 / FX], c = [[X, Z], [X + CELL, Z], [X + CELL, Z + CELL], [X, Z + CELL]], poly = [], cut = [], t = get(X, Z), nn = up(X + .25, Z + .25);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (v[i] <= T) poly.push(c[i]); if ((v[i] <= T) !== (v[j] <= T)) { const u = (T - v[i]) / (v[j] - v[i]), p = [c[i][0] + (c[j][0] - c[i][0]) * u, c[i][1] + (c[j][1] - c[i][1]) * u]; poly.push(p); cut.push(p); } }
    for (let i = 2; i < poly.length; i++) top(t, [poly[0], poly[i], poly[i - 1], poly[i - 1]], nn);
    if (cut.length === 2) { let [p, q] = cut; const gx = v[1] + v[2] - v[0] - v[3], gz = v[2] + v[3] - v[0] - v[1], l = hyp(gx, gz) || 1, nx = gx / l, nz = gz / l; if ((q[0] - p[0]) * -nz + (q[1] - p[1]) * nx < 0) [p, q] = [q, p]; const s = Math.floor((X + Z * .7) / 1.4), painted = hash(Math.floor((X * .6 - Z * .8) / 24)) < .3, f = .72 + hash(s) * .35, st = painted ? (s % 2 === 0 ? [.09, .09, .09] : [.98 * f, .62 * f, .1]) : [1.05 * f, f, .93 * f], lp = L(p[0], p[1]), lq = L(q[0], q[1]), V = (o, h, r, n) => t.vert(o[0] - nx * r, h, o[1] - nz * r, n, st, .019, .981), A = [nx, 0, nz]; V(p, lp, 0, A); V(p, lp + y, 0, A); V(q, lq + y, 0, A); V(q, lq, 0, A); V(p, lp + y, 0, UPN); V(p, lp + y + .006, .2, UPN); V(q, lq + y + .006, .2, UPN); V(q, lq + y, 0, UPN); }
  }
  const G = groundTextures.cache ??= groundTextures(), mat = new THREE.MeshStandardMaterial({ map: G.slab, normalMap: G.slabN, vertexColors: true, roughness: .85, side: THREE.DoubleSide }), sx = w * CELL, sz = W.h * CELL;
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, { tW: { value: wear() }, tC: { value: G.crack }, tN: { value: noise() }, tA: { value: G.asphalt }, uO: { value: new THREE.Vector4(W.x0, W.z0, sx, sz) } }); s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = 'varying vec3 vW; uniform sampler2D tW,tC,tA,tN; uniform vec4 uO; float gB; float N(vec2 q) { return texture2D(tN, q * .5).r; }\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 wr = texture2D(tW, (vW.xz - uO.xy) / uO.zw).rgb; float n1 = N(vW.xz * .11), n2 = N(vW.xz * .023 + .3), fw = length(fwidth(vW.xz));
      #ifdef ${LEAN}
      float cr = 0., tl = .3;
      #else
      float cr = texture2D(tC, vW.xz / 2.3).r, tl = mix(N(floor(vW.xz / .3) * .173), .3, smoothstep(.06, .2, fw));
      #endif
      gB = smoothstep(.34, .4, wr.b + (tl - .3) * 1.6 + (n1 - .3) * .5); // whole tiles go missing, not circles
      float fj = length(fwidth(vW.xz)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * vColor.rgb * textureLod(map, vMapUv, 7.).rgb, .25 + .6 * smoothstep(.008, .05, fj)); /* joints soften with distance instead of flickering */ diffuseColor.rgb *= .5 + n1 * 1.7 + (n2 - .3) * 1.8; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .028, .025), min(1., cr * 1.6) * smoothstep(.04, .3, wr.g + (n2 - .3) * 1.6) * .8);
      vec3 earth = vec3(.27, .2, .125) * (.35 + n1 * 2.1); 
      #ifndef ${LEAN}
      earth = mix(earth, vec3(.42, .39, .34), step(.62, texture2D(tC, vW.xz * 1.7).g) * .5);
      #endif
      diffuseColor.rgb = mix(diffuseColor.rgb, earth, gB); diffuseColor.rgb *= 1. - .4 * smoothstep(.3, .42, wr.b) * (1. - gB);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(mix(normal, nonPerturbedNormal, smoothstep(.02, .12, fw)), nonPerturbedNormal + (n1 - .3) * .9, gB * .8));'); };
  for (const t of tiles.values()) { const m = t.mesh(mat); m.name = 'pavement'; scene.add(m); lod?.(m, 330); }
}

/** Outline of every open piece of an underpass. */
function runs(d) { const out = []; let a = -1; for (let i = 0; i <= d.count; i++) { if (d.open[i] && a < 0) a = i; if (!d.open[i] && a >= 0) { const L = [], R = []; for (let k = a; k < i; k++) { L.push(d.side(k, d.w + .15)); R.push(d.side(k, -d.w - .15)); } out.push([...L, ...R.reverse()]); a = -1; } } return out; }
export function ground2(scene, lod) {
  const T = groundTextures.cache ??= groundTextures(), sx = W.w * CELL, sz = W.h * CELL, px = new Uint8Array(W.w * W.h * 2); for (let i = 0; i < W.house.length; i++) px[i * 2] = clamp((WALK[i] / FX + 1) / 6 * 255, 0, 255); { const cut = field(W.decks.flatMap(d => d.under ? runs(d) : []), W.x0, W.z0, W.w, W.h, CELL, 1); for (let i = 0; i < cut.length; i++) px[i * 2 + 1] = clamp((cut[i] / FX + 1) * 127.5, 0, 255); } /* second channel: where the street is open above an underpass */ const sdf = new THREE.DataTexture(px, W.w, W.h, THREE.RGFormat); sdf.unpackAlignment = 1; sdf.magFilter = sdf.minFilter = THREE.LinearFilter; sdf.needsUpdate = true;
  const S = TOUCH ? 2048 : 4096, [c, g] = canvas(S, Math.round((S * sz) / sx)), k = S / sx, X = p => (p[0] - W.x0) * k, Y = p => (p[1] - W.z0) * k; g.fillStyle = '#f00000'; /* asphalt everywhere, cobbles only in Gouraud Street */ g.fillRect(0, 0, c.width, c.height); g.lineJoin = 'round'; const off = (p, o) => p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / l * o, q[1] + (b[0] - a[0]) / l * o]; });
  const line = (p, wd, col, dash) => { g.strokeStyle = col; g.lineWidth = wd * k; g.setLineDash(dash ? dash.map(d => d * k) : []); g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(X(q), Y(q)) : g.moveTo(X(q), Y(q)))); g.stroke(); }, order = ['lane', 'side', 'main', 'ramp', 'highway'];
  for (const o of order) for (const r of CITY.roads) if (r.c === o) line(r.p, r.w * 2 + 1.5, /^Gouraud/.test(r.n) ? '#000' : o === 'highway' ? '#f80000' : '#f00000');
  g.setLineDash([]); g.globalCompositeOperation = 'source-over'; for (const s of SHOPS) { g.fillStyle = '#f00000'; g.beginPath(); g.arc(X([s.x]), Y([0, s.z]), 14 * k, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'lighter'; for (const p of PUDDLES) for (let i = 0; i < 4; i++) { g.save(); g.translate(X([p.x + Math.cos(p.a) * (i - 1.5) * p.r * .45]), Y([0, p.z + Math.sin(p.a) * (i - 1.5) * p.r * .45])); g.rotate(p.a); g.scale(1, p.k * (.7 + ((i * 37) % 10) * .06)); const r = p.r * .75 * k, q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, 'rgba(0,0,255,.75)'); q.addColorStop(.6, 'rgba(0,0,255,.4)'); q.addColorStop(1, 'rgba(0,0,255,0)'); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); }
  g.globalCompositeOperation = 'source-over'; const mask = tex(c, false, false); mask.flipY = false; mask.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ roughness: .95 }); mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tA: { value: T.asphalt }, nA: { value: T.asphaltN }, tS: { value: T.sett }, nS: { value: T.settN }, tC: { value: T.crack }, tN: { value: noise() }, tW: { value: wear() }, uSdf: { value: sdf }, uMask: { value: mask }, uO: { value: new THREE.Vector4(W.x0, W.z0, sx, sz) }, uHole: { value: new THREE.Vector3(POTHOLE.x, POTHOLE.z, POTHOLE.r) } }); s.vertexShader = 'varying vec3 vW, vUp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vUp = normal;');
    s.fragmentShader = 'varying vec3 vW, vUp; uniform sampler2D tN,tA,nA,tS,nS,tC,tW,uSdf,uMask; uniform vec4 uO; uniform vec3 uHole; vec3 gN; float gR, gM; float N(vec2 q) { return texture2D(tN, q * .5).r; }\n' + s.fragmentShader.replace('#include <map_fragment>', `
        vec2 g = (vW.xz - uO.xy) / uO.zw, p = vW.xz; float inb = step(0., g.x) * step(g.x, 1.) * step(0., g.y) * step(g.y, 1.); vec2 sd = texture2D(uSdf, g).rg; if (inb > .5 && sd.g < .5) discard; float d = mix(-1., sd.r * 6. - 1., inb); vec3 m = texture2D(uMask, g).rgb * inb, wr = texture2D(tW, g).rgb * inb;
        ${PORT_GLSL}
        vec3 a = texture2D(tA, p / 6.).rgb, q = texture2D(tS, p / 3.4).rgb; float a0 = a.r, n1 = N(p * .13), n2 = N(p * .031 + .4);
        #ifdef ${LEAN}
        float macro = n2 * 1.1, cr = 0., n3 = n2, n4 = n1; vec3 an = vec3(.5, .5, 1.), qn = an;
        #else
        float macro = texture2D(tA, p * .021).r * 1.5 + texture2D(tS, p * .0071).r * .5, cr = texture2D(tC, p / 3.1).r, n3 = N(p * .057 + .17), n4 = N(vec2(p.x * .4 + p.y * .11, p.y * .09)); vec3 an = texture2D(nA, p / 6.).rgb, qn = texture2D(nS, p / 3.4).rgb;
        #endif
        float road = smoothstep(.35, .5, m.r + step(.3, wr.r) * .6); cr *= road; q *= vec3(.25, .265, .285) * (.75 + n1); q *= mix(1., .7, smoothstep(.3, .42, n2));
        a = a * 1.45 + .03; a *= 1. - .42 * smoothstep(.31, .4, n3) - .25 * smoothstep(.3, .36, n4); a *= mix(vec3(1.), vec3(.5, .5, .53), smoothstep(.2, .3, wr.r)); float seam = smoothstep(.12, .3, wr.r) * (1. - smoothstep(.3, .5, wr.r)); a *= 1. - seam * .5; // repairs on repairs
        a = mix(a, vec3(.035, .033, .03), cr * smoothstep(.08, .45, wr.g + (n2 - .3) * 1.6) * .92); a = mix(a, vec3(.93, .88, .74) * (.5 + n1), min(1., m.g * 1.7) * smoothstep(.02, .12, a.r) * smoothstep(.16, .3, n1 * .6 + n2 * .5) * .8);
        vec3 col = mix(q, a, road), nn = mix(qn, an, road); float dirt = 1. - smoothstep(-.25, 0., d); yard *= dirt; if (pe > 0.) nn = mix(nn, an, yard); col = mix(col, mix(mix(vec3(.33, .285, .2), vec3(.2, .215, .105), smoothstep(.31, .46, n2 + (n1 - .3) * .5)) * (.5 + a.r * 2.), mix(vec3(.15, .147, .14), a * vec3(1.22, 1.2, 1.15), .6), yard), dirt);
        float open = smoothstep(.4, .52, wr.b + (n1 - .3)); col = mix(col, vec3(.105, .08, .056) * (.3 + a.r * 6.), open); col *= 1. - .45 * smoothstep(.22, .4, wr.b) * (1. - open); // potholes show the gravel underneath
        float hd = length(p - uHole.xy) + (a0 - .3) * 1.6; float hole = 1. - smoothstep(uHole.z - .25, uHole.z, hd); col = mix(col, vec3(.045, .038, .03), hole); col *= 1. - .5 * (smoothstep(uHole.z + .5, uHole.z, hd) - hole);
        if (yard > 0.) ${PORT_LINES}
        float gut = 1. - smoothstep(0., .9, abs(d - 1.75)); col *= (.72 + macro * .62) * (1. - .3 * gut); float dust = (1. - smoothstep(1.7, 3.6, d + (n1 - .3) * 5.)) * (1. - dirt); col = mix(col, vec3(.31, .25, .17) * (.6 + n1 * 1.2), dust * .34);
        float wet = smoothstep(.1, .34, m.b + (n1 - .3) * .7), pud = smoothstep(.4, .47, m.b + (n1 - .3) * .8 + (n2 - .3) * .5); col *= 1. - .5 * wet; col = mix(col, vec3(.1, .098, .09), pud);
        diffuseColor.rgb *= col; gN = mix(nn, vec3(.5, .5, 1.), max(pud * .985, smoothstep(.03, .25, length(fwidth(p))))); gR = mix(mix(mix(.5, .92, road), .42, wet), .035, pud); gM = pud * .42;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR, .03, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;').replace('#include <normal_fragment_maps>', 'vec3 wn = normalize(vec3((gN.x - .5) * 2., (gN.z - .5) * 2. + .2, (gN.y - .5) * 2.)); { vec3 u = normalize(vUp); wn = normalize(u * wn.y + vec3(wn.x, -(u.x * wn.x + u.z * wn.z) / u.y, wn.z)); } normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);'); };
  // The ground is cut in tiles: fine where cars drive, coarse under the houses, very coarse far away.
  const piece = (X0, Z0, X1, Z1, st, drop = 0) => { const nx = Math.round((X1 - X0) / st), nz = Math.round((Z1 - Z0) / st), P = [], N = [], I = []; for (let j = -1; j <= nz + 1; j++) for (let i = -1; i <= nx + 1; i++) { const sk = i < 0 || j < 0 || i > nx || j > nz, x = X0 + clamp(i, 0, nx) * st, z = Z0 + clamp(j, 0, nz) * st, e = 1, a = (W.land(x + e, z) - W.land(x - e, z)) / 2, b = (W.land(x, z + e) - W.land(x, z - e)) / 2, l = hyp(a, 1, b); P.push(x, W.land(x, z) - drop - (sk ? 1.2 : 0), z); N.push(-a / l, 1 / l, -b / l); } // the rim hangs down a little, so that tiles of different detail never show a crack
    const q = nx + 3; for (let j = 0; j < nz + 2; j++) for (let i = 0; i < nx + 2; i++) { const k = j * q + i; I.push(k, k + q, k + 1, k + 1, k + q, k + q + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); const m = new THREE.Mesh(g, mat); m.name = 'ground'; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
    if (st === 2) { const E = [0]; for (let i = 1; i < q - 1; i += 4) E.push(i); E.push(q - 1); const J = []; for (let b = 0; b + 1 < E.length; b++) for (let a = 0; a + 1 < E.length; a++) { const k = E[b] * q + E[a], r = E[b] * q + E[a + 1], d = E[b + 1] * q + E[a], e = E[b + 1] * q + E[a + 1]; J.push(k, d, r, r, d, e); } const f = new THREE.BufferGeometry(); for (const n in g.attributes) f.setAttribute(n, g.attributes[n]); f.setIndex(J); f.boundingSphere = (g.computeBoundingSphere(), g.boundingSphere); lod(m, (X0 + X1) / 2, (Z0 + Z1) / 2, f); } }; // far away every fourth corner is enough
  const Q0 = 96, nx = Math.ceil(sx / Q0), nz = Math.ceil(sz / Q0), x1 = W.x0 + nx * Q0, z1 = W.z0 + nz * Q0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const X = W.x0 + i * Q0, Z = W.z0 + j * Q0; let road = false; for (let a = 0; a <= Q0 && !road; a += 3) for (let b = 0; b <= Q0 && !road; b += 3) road = X + a < W.x0 + sx && Z + b < W.z0 + sz && W.wall(X + a, Z + b) > -2; piece(X, Z, X + Q0, Z + Q0, road ? 2 : 8); }
  const E = 640; piece(W.x0 - E, W.z0 - E, x1 + E, W.z0, 64); piece(W.x0 - E, z1, x1 + E, z1 + E, 32); piece(W.x0 - E, W.z0, W.x0, z1, 32); piece(x1, W.z0, x1 + E, z1, 32);
}

/** Cables: ribbons that always face the camera, never thinner than a pixel (they fade instead), and that
 *  politely disappear when they would hang between the driver and the road. */
export const wire = { uPx: { value: .001 }, uNear: { value: new THREE.Vector2(10, 24) } };
class Cables {
  constructor() { this.t = new Map(); }
  run(a, b, sag, r, n = 8) {
    for (const u of [0, .25, .5, .75, 1]) { const q = W.deckAt(a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u, 4); if (q && a[1] + (b[1] - a[1]) * u < q.y + 9) return; } // nothing hangs across a bridge
    const k = Math.floor(a[0] / 90) + ',' + Math.floor(a[2] / 90); let t = this.t.get(k); if (!t) this.t.set(k, (t = { p: [], n: [], r: [], i: [] })); const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], k0 = t.p.length / 3;
    for (let j = 0; j <= n; j++) { const u = j / n, x = a[0] + dx * u, y = a[1] + dy * u - sag * 4 * u * (1 - u), z = a[2] + dz * u, ty = dy - sag * 4 * (1 - 2 * u); for (const e of [-1, 1]) { t.p.push(x, y, z); t.n.push(dx, ty, dz); t.r.push(r * e); } if (j) { const A = k0 + j * 2; t.i.push(A - 2, A - 1, A, A - 1, A + 1, A); } }
  }
  build(scene, lod) {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...wire },
      vertexShader: `attribute float aR; uniform float uPx; uniform vec2 uNear; varying float vA, vS;\n#include <fog_pars_vertex>\nvoid main() { vec4 mvPosition = viewMatrix * vec4(position, 1.); vec3 t = mat3(viewMatrix) * normal; float d = length(mvPosition.xyz), w = abs(aR), r = max(w, -mvPosition.z * uPx * .75); vA = min(1., w / r) * smoothstep(uNear.x, uNear.y, d); vS = sign(aR); mvPosition.xyz += normalize(cross(t, mvPosition.xyz)) * vS * r; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
      fragmentShader: `varying float vA, vS;\n#include <fog_pars_fragment>\nvoid main() { float e = 1. - abs(vS); gl_FragColor = vec4(vec3(.012, .011, .01), vA * smoothstep(0., max(fwidth(vS), .001) * 1.2, e)); if (gl_FragColor.a < .01) discard;\n#include <fog_fragment>\n}` });
    for (const t of this.t.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.n, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(t.r, 1)); g.setIndex(t.i); const q = new THREE.Mesh(g, m); q.name = 'cables'; q.matrixAutoUpdate = false; scene.add(q); lod?.(q, 210); } }
}

/** Wooden poles on both sides, none quite straight, and every neighbour's private cable to the generator. */
export function poles(scene, inst, R, lod) {
  const list = [], bulbs = [], C = new Cables(), top = p => [p[0] + p.tx * p.h, p.h - .35 + W.land(p[0], p[2]), p[2] + p.tz * p.h];
  for (const r of streets) {
    const last = {}; for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], l = hyp(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
      for (let s = 5; s < l; s += 19) {
        const pair = []; for (const e of [1, -1]) { const s0 = s + (e < 0 ? 7 : 0); let s1 = s0, p0 = null; for (const o of [0, 1, -1, 2, -2, 3, -3, 4.2, -4.2, 5.5, -5.5, 7, -7]) { const S = s0 + o; if (S < 1 || S > l + 3) continue; const q = edge(ax + (bx - ax) * S / l, az + (bz - az) * S / l, nx * e, nz * e, .5); if (q && !sticksOut(...q)) { p0 = q; s1 = S; break; } } if (!p0 || s1 > l + 3 || !dry(...p0) || W.deckAt(...p0, 3) || (e < 0 && R() < .3)) { last[e] = null; continue; }
          const p = [p0[0], 0, p0[1], Math.atan2(-nz * e, nx * e)]; p.h = 9.3 + R() * 1.1; p.tx = (R() - .5) * .11 - nx * e * .02; p.tz = (R() - .5) * .11 - nz * e * .02; list.push(p); pair.push(p);
          if (last[e] && hyp(last[e][0] - p[0], last[e][2] - p[2]) < 40) { const a = top(last[e]), b = top(p); for (let k = 0; k < 6; k++) { const o = (k - 2.5) * .16, dy = R() * .9; C.run([a[0] + nx * o, a[1] - dy, a[2] + nz * o], [b[0] + nx * o, b[1] - dy, b[2] + nz * o], .35 + R() * .8, k ? .014 + R() * .012 : .045); } } last[e] = p; }
        const wall = (p, e) => { const j = (R() - .5) * 16, w = edge(p[0] + (bx - ax) / l * j + nx * e * 1.5, p[2] + (bz - az) / l * j + nz * e * 1.5, nx * e, nz * e, .12); return w && [w[0], 6.9 + R() * 2.4 + W.land(w[0], w[1]), w[1]]; };
        for (const p of pair) { const e = p === pair[0] && pair.length > 1 || pair.length === 1 ? 1 : -1, a = top(p), o = pair.find(q => q !== p); if (o && e > 0) { const b = top(o); for (let k = 0; k < 4; k++) C.run([a[0], a[1] - R() * .9, a[2]], [b[0], b[1] - R() * .9, b[2]], .3 + R() * .7, k ? .014 + R() * .014 : .04, 9); }
          const side = hyp(p[0] - ax - (p[0] - ax), 0) + 1 && ((p[0] - ax) * nx + (p[2] - az) * nz > 0 ? -1 : 1); for (let k = 0, m = 3 + R() * 4; k < m; k++) { const w = wall(p, side); if (!w) continue; const q = [a[0], a[1] - R() * 1.4, a[2]], sag = .2 + R() * .6; C.run(q, w, sag, k ? .011 + R() * .014 : .035, 9); if (!k && R() < .25) for (let j = 1; j < 12; j++) { const u = j / 12; { const X = q[0] + (w[0] - q[0]) * u, Z = q[2] + (w[2] - q[2]) * u; if (!W.deckAt(X, Z, 4)) bulbs.push([X, q[1] + (w[1] - q[1]) * u - sag * 4 * u * (1 - u) - .1 - W.land(X, Z), Z]); } } }
          for (let k = 0; k < 3; k++) { const j = (R() - .5) * 1.6; C.run([a[0], a[1] - .3 - R(), a[2]], [a[0] + (bx - ax) / l * j, a[1] - 1.4 - R() * 2, a[2] + (bz - az) / l * j], -.15 + R() * .5, .013, 5); } }
      } } }
  C.build(scene, lod); const wood = (d, p) => { d.rotation.order = 'YXZ'; d.scale.y = p.h / 8; d.rotation.set(0, p[3], 0); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(p.tx, 1, p.tz).normalize()); d.quaternion.premultiply(q); };
  const pg = new THREE.CylinderGeometry(.105, .165, 8, 9); pg.translate(0, 4, 0); inst(pg, soften(new THREE.MeshStandardMaterial({ roughness: 1 }), { near: [2, 6] }), list, (d, p, i) => { wood(d, p); return ['#6f5138', '#5d4735', '#7c5f43', '#64513f'][i % 4]; });
  const at = (geo, col, L, rough = .7) => inst(geo, new THREE.MeshStandardMaterial({ color: col, roughness: rough }), L, wood); for (const y of [7.25, 6.75]) { const cr = new THREE.BoxGeometry(1.7, .1, .1); cr.translate(0, y, 0); at(cr, '#4d3a28', list, 1); }
  for (const x of [-.75, -.4, .4, .75]) { const g = new THREE.CylinderGeometry(.04, .06, .16, 6); g.translate(x, 7.38, 0); at(g, '#d9d4c4', list, .3); } const bx = new THREE.BoxGeometry(.5, .75, .4); bx.translate(.05, 5.9, .24); at(bx, '#8d9291', list.filter((_, i) => i % 3 === 0)); const mb = new THREE.BoxGeometry(.34, .44, .2); mb.translate(0, 1.7, .2); at(mb, '#a7a294', list.filter((_, i) => i % 2 === 1)); const tr = new THREE.CylinderGeometry(.4, .4, 1.05, 12); tr.translate(0, 5.9, -.55); at(tr, '#7d8583', list.filter((_, i) => i % 9 === 4));
  const nest = new THREE.TorusKnotGeometry(.32, .03, 70, 4, 3, 7); nest.scale(1, .75, .7); nest.translate(0, 6.5, .1); inst(nest, new THREE.MeshStandardMaterial({ color: '#15130f', roughness: .8 }), list.filter((_, i) => i % 5 < 3), null, false); const paper = new THREE.PlaneGeometry(.26, .36); paper.translate(0, 1.5, .175); inst(paper, new THREE.MeshStandardMaterial({ roughness: 1 }), list, (d, p, i) => ['#e9e2cf', '#d8cfb4', '#c9d4d8', '#e2b7a0'][i % 4], false);
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.2, .9) }); GLOWS.push([bulb, .6, 1.5]); inst(new THREE.SphereGeometry(.1, 7, 5), bulb, bulbs, null, false); bulbs.forEach((b, i) => i % 3 || pool(b[0], b[2], 5, [1, .68, .34], .22));
}

/** Loose tiles, rubble, litter, weeds and manholes. Nothing here stops a car. */
export function streetLife(inst) {
  const R = rng(99), std = o => new THREE.MeshStandardMaterial({ roughness: .95, ...o }), slabs = [], rubble = [], scraps = [], cans = [], weeds = [], lids = [], y = (x, z) => kerb(x, z) + .012;
  for (const b of BROKEN) { for (let i = 0; i < 1 + b.r * 1.6; i++) { const a = R() * 6.3, q = b.r * (.4 + R() * .9), x = b.x + Math.cos(a) * q, z = b.z + Math.sin(a) * q; (i % 2 ? rubble : slabs).push([x, y(x, z), z, R() * 6]); } if (R() < .45) weeds.push([b.x, y(b.x, b.z), b.z, R() * 6]); }
  for (const h of HOLES) for (let i = 0; i < 2; i++) { const a = R() * 6.3, x = h.x + Math.cos(a) * h.r * 1.5, z = h.z + Math.sin(a) * h.r * 1.5; rubble.push([x, y(x, z), z, R() * 6]); }
  const drop = (x, z, n, r) => { for (let i = 0; i < n; i++) { const a = R() * 6.3, q = r * Math.sqrt(R()), X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; if (W.distSolid(X, Z) > .15) (R() < .2 ? cans : scraps).push([X, y(X, Z), Z, R() * 6]); } };
  for (const p of LAYOUT.props) if (p.t === 'dump') drop(p.x, p.z, 3, 2); else if (p.t === 'bags' || p.t === 'sofa') drop(p.x, p.z, 1, 1);
  walk(16, (x, z, ux, uz) => { for (const s of [1, -1]) if (R() < .4) { const p = edge(x, z, -uz * s, ux * s, 1.72 + R() * .5); if (p) drop(p[0], p[1], 1 + R() * 1.5, .5); } }); walk(9, (x, z, ux, uz) => { const s = R() < .5 ? 1 : -1, p = edge(x, z, -uz * s, ux * s, R() < .6 ? .08 : 1.7); if (p) weeds.push([p[0], y(...p), p[1], R() * 6]); }); walk(31, (x, z, ux, uz, w) => { const o = (R() - .5) * w; lids.push([x - uz * o, .012, z + ux * o, R() * 6]); });
  inst(new THREE.BoxGeometry(.29, .045, .29), std({}), slabs, d => { d.rotation.set((R() - .5) * .9, R() * 6, (R() - .5) * .9); d.position.y += .05; d.scale.set(R() < .4 ? .5 : 1, 1, 1); return ['#8d877b', '#9c9484', '#7b766c'][(R() * 3) | 0]; }, true, 70);
  inst(new THREE.DodecahedronGeometry(.07), std({}), rubble, d => { d.scale.set(.5 + R() * 1.2, .5 + R() * .6, .5 + R() * 1.2); return ['#8a8275', '#6d665c', '#a1947f'][(R() * 3) | 0]; }, false, 60);
  const sg = new THREE.PlaneGeometry(.2, .15, 2, 1); sg.rotateX(-Math.PI / 2); sg.attributes.position.setY(1, .05); sg.attributes.position.setY(4, .04); sg.computeVertexNormals(); inst(sg, std({ side: THREE.DoubleSide }), scraps, d => { d.scale.setScalar(.35 + R() * .8); d.position.y += .005; return ['#efe9dc', '#d8cfb8', '#c8a15a', '#8b6b34', '#7c8a3c', '#b4452f', '#4f86b5', '#f4f1ea', '#9a7a3e'][(R() * 9) | 0]; }, false, 60);
  const cg = new THREE.CylinderGeometry(.035, .035, .15, 7); cg.rotateZ(Math.PI / 2); cg.translate(0, .035, 0); inst(cg, std({ roughness: .4 }), cans, d => { d.scale.setScalar(.9 + R() * .6); return ['#c8342a', '#2f6fc0', '#dfe6ea', '#3f8f4f', '#e8b71d'][(R() * 5) | 0]; }, false, 60);
  const wg = new THREE.BufferGeometry(); { const v = []; for (let i = 0; i < 11; i++) { const a = i * 2.4, l = .1 + (i % 4) * .05, c = Math.cos(a), q = Math.sin(a); v.push(c * .03 - q * .014, 0, q * .03 + c * .014, c * .03 + q * .014, 0, q * .03 - c * .014, c * l, .13 + (i % 3) * .07, q * l); } wg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); wg.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); } inst(wg, std({ side: THREE.DoubleSide }), weeds, d => { d.scale.set(.6 + R(), .5 + R() * 1.1, .6 + R()); return ['#6d8c3a', '#86963f', '#557a35'][(R() * 3) | 0]; }, false, 70);
  const lid = new THREE.CylinderGeometry(.34, .36, .02, 18); inst(lid, std({ color: '#3a3733', roughness: .6, metalness: .5 }), lids.filter(p => W.distSolid(p[0], p[2]) > 2), null, false, 90);
}
