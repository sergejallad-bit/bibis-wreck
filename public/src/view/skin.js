// Walls dressed with the baked facade pictures (tools/bake): one quad carries a whole column of windows or a whole tower front,
// and the shader picks for every window whether its shutters are open, whether laundry hangs there and whether somebody is at home.
import * as THREE from 'three';
import { AT, COLS, COUNT } from './modules.js';
import { lin } from './face.js';
import { noise } from './street.js';
import { TOUCH } from './device.js';
import { reserve } from './pack.js';
import { LEAN } from './lean.js';
const Q = 64, PLAIN = 255, TILES = 254, b8 = v => (v <= 0 ? 0 : v >= 1 ? 255 : v * 255 + .5) | 0;
/** Colours of shutters and awnings; the first six belong to restored houses. */
export const PAINT = ['#e9e7df', '#4c9a97', '#2f5f4c', '#2a4560', '#7c4d2b', '#8fb3c4', '#4a3324', '#3c2b21', '#5a4332', '#4b5a4c', '#6b756d', '#8c3029', '#b9a06a', '#55636c', '#cfc3a6', '#3a3c40'].map(h => lin(h));

export class Skin {
  constructor(opt = {}) { this.opt = opt; this.tiles = new Map(); }
  at(x, z) { const q = this.opt.tile || 80, a = Math.floor(x / q), b = Math.floor(z / q), k = a * 4096 + b; let t = this.tiles.get(k); if (!t) this.tiles.set(k, (t = { x: (a + .5) * q, z: (b + .5) * q, P: [], N: [], C: [], U: [], K: [] })); return t; }
  /** a, b, c, d: corners from the lower left, seen from outside. u, v: how many windows across and up. name: a module, or a number. */
  quad(a, b, c, d, n, u, v, name, o) {
    const m = AT[name], first = m ? (o.pick != null ? m[0] + (o.pick % m[1]) : m[0]) : name, many = m && o.pick == null ? m[1] : 1, t = this.at(a[0], a[2]), E = [[0, 0], [u, 0], [u, v], [0, v]];
    [a, b, c, d].forEach((p, i) => { t.P.push(Math.round((p[0] - t.x) * Q), Math.round(p[1] * Q), Math.round((p[2] - t.z) * Q), 0); t.N.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127), 0); t.C.push(b8(o.col[0]), b8(o.col[1]), b8(o.col[2]), b8(o.wear || 0)); t.U.push(Math.round(E[i][0] * 256), Math.round(E[i][1] * 256)); t.K.push(first, many, o.shut || 0, o.seed & 255); });
  }
  tri(p, col, seed = 0, wear = .5) { this.quad(p[0], p[1], p[2], p[2], [0, 1, 0], 0, 0, PLAIN, { col, seed, wear }); }
  meshes(mat) {
    const out = []; for (const t of this.tiles.values()) { const g = new THREE.BufferGeometry(), n = t.P.length / 4;
      g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(t.P), 4)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(t.N), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(t.C), 4, true)); g.setAttribute('cells', new THREE.BufferAttribute(new Uint16Array(t.U), 2)); g.setAttribute('kind', new THREE.BufferAttribute(new Uint8Array(t.K), 4)); g.setIndex(reserve(n / 4)); g.setDrawRange(0, n / 4 * 6); g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, mat); m.position.set(t.x, 0, t.z); m.scale.setScalar(1 / Q); m.updateMatrix(); m.matrixAutoUpdate = false; m.receiveShadow = true; const s = g.boundingSphere; m.userData.c = { x: t.x + s.center.x / Q, z: t.z + s.center.z / Q, r: s.radius / Q }; out.push(m); } this.tiles = null; return out;
  }
}
export { PLAIN, TILES };

/** The sheets, cut into layers. Until they have arrived the walls are plain. */
function layers(n, format, channels) { const a = new THREE.DataArrayTexture(new Uint8Array(n * n * COUNT * channels).fill(channels === 4 ? 200 : 0), n, n, COUNT); a.format = format; a.generateMipmaps = true; a.minFilter = THREE.LinearMipmapLinearFilter; a.magFilter = THREE.LinearFilter; a.wrapS = a.wrapT = THREE.ClampToEdgeWrapping; a.anisotropy = TOUCH ? 2 : 8; a.unpackAlignment = 1; if (channels === 4) a.colorSpace = THREE.SRGBColorSpace; a.needsUpdate = true; return a; }
const load = async u => { const i = new Image(); i.src = u; await i.decode(); return i; };
export async function sheets(tA, tB, n) {
  const [a, b] = await Promise.all(['facades/colour.webp', 'facades/mask.webp'].map(load)), px = (img, i, c, g) => { const s = img.width / COLS; g.clearRect(0, 0, n, n); g.drawImage(img, (i % COLS) * s, ((i / COLS) | 0) * s, s, s, 0, 0, n, n); return g.getImageData(0, 0, n, n).data; }, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < COUNT; i++) { const A = px(a, i, c, g).slice(), B = px(b, i, c, g), A0 = i * n * n * 4, B0 = i * n * n * 2, D = tA.image.data, E = tB.image.data; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const s = ((n - 1 - y) * n + x) * 4, d = y * n + x; D[A0 + d * 4] = A[s]; D[A0 + d * 4 + 1] = A[s + 1]; D[A0 + d * 4 + 2] = A[s + 2]; D[A0 + d * 4 + 3] = B[s]; E[B0 + d * 2] = B[s + 1]; E[B0 + d * 2 + 1] = B[s + 2]; } } tA.needsUpdate = tB.needsUpdate = true;
}
export function skinMaterial() {
  const n = TOUCH ? 128 : 256, tA = layers(n, THREE.RGBAFormat, 4), tB = layers(n, THREE.RGFormat, 2), m = new THREE.MeshStandardMaterial({ roughness: .93, metalness: 0, envMapIntensity: 1 }); m.userData.ready = sheets(tA, tB, n);
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { tA: { value: tA }, tB: { value: tB }, tN: { value: noise() }, uPaint: { value: PAINT.map(c => new THREE.Vector3(...c)) } });
    s.vertexShader = 'attribute vec2 cells; attribute vec4 kind, color; varying vec2 vS; varying vec3 vP; varying vec4 vT; flat varying vec4 vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = cells / 256.; vK = kind; vT = color; vP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray tA, tB; uniform sampler2D tN; uniform vec3 uPaint[${PAINT.length}]; varying vec2 vS; varying vec3 vP; varying vec4 vT; flat varying vec4 vK;
      float hs(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }\n` + s.fragmentShader.replace('#include <map_fragment>', `
      vec3 wall = vT.rgb; float glass = 0., home = 0.; { vec2 dx = dFdx(vS), dy = dFdy(vS), cell = floor(vS + 1e-4); vec3 tint = wall;
        float h = vP.x * .83 + vP.z * .61, n1 = texture2D(tN, vec2(h, vP.y) * .034).r, n2 = texture2D(tN, vec2(h, vP.y) * .21 + .3).r, W = vT.a;
        #ifdef ${LEAN}
        float st = n1;
        #else
        float st = texture2D(tN, vec2(h * .33, vP.y * .016)).r;
        #endif
       
        tint *= 1. + (n1 - .42) * (.25 + .75 * W) + (n2 - .3) * (.12 + .3 * W); tint *= mix(vec3(1.), vec3(.66, .6, .53), smoothstep(.3, .48, st + (n2 - .3) * .25) * W * .8);
        if (vK.x < 250.) { float r = hs(vec3(cell + 3., vK.w + 7.)), L = vK.x + floor(r * vK.y * .9999); home = hs(vec3(cell + 9., vK.w + 1.)); vec3 q = vec3(clamp(vS - cell, .001, .999), L); vec4 A = textureGrad(tA, q, dx, dy); vec2 B = textureGrad(tB, q, dx, dy).rg; glass = B.g; vec3 k = A.rgb * 1.11; vec3 paint = uPaint[int(vK.z + .5)]; paint *= .9 + .25 * hs(vec3(cell, 5.)) ;
          vec3 c = mix(mix(A.rgb * (1. - .25 * W * (1. - smoothstep(.1, .5, n2))), k * tint, A.a), k * paint, B.r); diffuseColor.rgb = mix(c, c * (.8 + home * 1.3) + vec3(.02, .032, .044) * (.3 + home), glass); }
        else if (vK.x < 254.5) { vec2 t = vS * vec2(4., 3.); float w = fwidth(t.x) + fwidth(t.y), f = 1. - smoothstep(.3, 1.2, w); tint *= 1. + f * .22 * sin(t.x * 6.28) - f * .35 * smoothstep(.75, 1., fract(t.y)); tint *= .85 + .4 * hs(vec3(floor(t * .5), 1.)) * f + .2 * (1. - f); diffuseColor.rgb = tint; } else diffuseColor.rgb = tint * (.8 + n2 * .5); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .1, glass * .9);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = glass * .35;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(vec3(1., .62, .3), vec3(.85, .85, .75), step(.9, home)) * glass * step(.56, home) * (.25 + .75 * home) * uSky.z;'); };
  return m;
}
