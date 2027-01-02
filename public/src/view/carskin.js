// The bodywork of a car on the graphics card. All panels share a few meshes; one small picture per car (tCar) says where
// every node of the frame has gone and how each panel hangs, so that a crash costs nothing and can unfold over several frames.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const NODES = 275, LV = NODES, PARTS = 280, TW = 64, TH = 8;
const HEAD = `attribute float aPart; uniform highp sampler2D tCar; uniform vec4 uBox, uBd; uniform float uY[5]; varying vec3 vOff;
vec4 TX(int i) { return texelFetch(tCar, ivec2(i & 63, i >> 6), 0); }
vec4 lattice(vec3 p) { float fx = clamp((p.x - uBox.x) * uBox.y, 0., 9.999), fz = clamp((p.z - uBox.z) * uBox.w, 0., 3.999); int i = int(fx), k = int(fz), j = 0; for (int q = 1; q < 4; q++) if (p.y > uY[q]) j = q; float a = fx - float(i), c = fz - float(k), b = clamp((p.y - uY[j]) / (uY[j + 1] - uY[j]), 0., 1.); int n = (i * 5 + j) * 5 + k;
  return mix(mix(mix(TX(n), TX(n + 25), a), mix(TX(n + 5), TX(n + 30), a), b), mix(mix(TX(n + 1), TX(n + 26), a), mix(TX(n + 6), TX(n + 31), a), b), c); }
vec3 crumple(vec3 q, vec3 N, float lift) { vec4 L = TX(${LV}), M = TX(${LV + 1}); float a = q.x / uBd.x, h = q.y - uBd.y; vec3 o = q; o.y += (L.z + L.w) * .08 * a * a; o.z += (L.w - L.z) * .2 * a * a; if (h > 0.) { o.y -= M.x * h * .24; o.z += M.x * h * .14 * uBd.z + (L.z - L.w) * h * .1; o.x -= (L.x - L.y) * h * .12; }
  if (M.y > 0.) { vec4 d = lattice(q); o += d.xyz; o.y += d.w * sin(q.x * 13. + q.z * 2.3) * .13; o.z += d.w * sin(q.x * 10. + q.y * 9.) * .07; } if (lift > .25) o += N * min(.07, (abs(o.x - q.x) + abs(o.z - q.z)) * .2); o.y = max(.05, o.y); return o; }
vec4 R0, R1, R2; void hinge() { int k = ${PARTS} + int(aPart) * 3; R0 = TX(k); R1 = TX(k + 1); R2 = TX(k + 2); }
`;
const PLACE = `vec3 transformed = crumple(position, CN, fract(aPart)); vOff = transformed - position; transformed = vec3(dot(R0, vec4(transformed, 1.)), dot(R1, vec4(transformed, 1.)), dot(R2, vec4(transformed, 1.)));`;
/** Makes a material follow the frame. U: the uniforms of one car; decal: pictures that burn away. */
export function skinned(m, U, decal = false) {
  m.customProgramCacheKey = () => 'car' + decal; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.vertexShader = HEAD + s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nhinge(); vec3 CN = objectNormal; objectNormal = vec3(dot(R0.xyz, CN), dot(R1.xyz, CN), dot(R2.xyz, CN));').replace('#include <begin_vertex>', PLACE + (decal ? ` if (TX(${LV + 1}).w > .5) transformed = vec3(0.);` : ''))
      .replace('#include <color_vertex>', `#include <color_vertex>\n#ifdef USE_COLOR\n{ vec4 M = TX(${LV + 1}); float x = position.x / uBd.x; vColor.rgb *= 1. - M.z * clamp(x * .8 + .55 + sin(x * 9. + position.y * 5.) * .2, 0., .93); if (M.w > .5) vColor.rgb = vColor.rgb * (.05 + .1 * fract(sin(dot(floor(position * 9.), vec3(12.9, 78.2, 37.7))) * 4375.5)) + .01; }\n#endif`);
    s.fragmentShader = 'varying vec3 vOff;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      { vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); float k = clamp((length(dFdx(vOff)) + length(dFdy(vOff))) / max(length(px) + length(py), 1e-6) * 1.7 - .06, 0., .8); if (k > 0.) { normal = normalize(mix(normal, normalize(cross(px, py)), k)); nonPerturbedNormal = normal; } }`); };
  return m;
}
export function shadowSkin(U) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customProgramCacheKey = () => 'carshade'; m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', 'hinge(); vec3 CN = vec3(0.); ' + PLACE); }; return m; }

/** A rough copy for shadows and distance: corners within a hand's width become one, and triangles that vanish are dropped. */
function rough(g, size) {
  const A = g.attributes, p = A.position.array, n = p.length / 3, K = new Map(), rep = new Int32Array(n), sum = []; for (let i = 0; i < n; i++) { const k = (Math.round(p[i * 3] / size) + 200) * 1048576 + (Math.round(p[i * 3 + 1] / size) + 200) * 1024 + Math.round(p[i * 3 + 2] / size) + 200 + (A.aPart.array[i] | 0) * 4294967296; let r = K.get(k); if (r === undefined) { K.set(k, (r = sum.length)); sum.push([0, 0, 0, 0]); } const s = sum[r]; s[0] += p[i * 3]; s[1] += p[i * 3 + 1]; s[2] += p[i * 3 + 2]; s[3]++; rep[i] = r; }
  const keep = []; for (let i = 0; i < n; i += 3) if (rep[i] !== rep[i + 1] && rep[i + 1] !== rep[i + 2] && rep[i] !== rep[i + 2]) keep.push(i, i + 1, i + 2); const o = new THREE.BufferGeometry(); for (const k in A) { const z = A[k].itemSize, q = new Float32Array(keep.length * z); keep.forEach((v, i) => { for (let j = 0; j < z; j++) q[i * z + j] = k === 'position' ? sum[rep[v]][j] / sum[rep[v]][3] : A[k].array[v * z + j]; }); o.setAttribute(k, new THREE.BufferAttribute(q, z)); } return o;
}
/** Joins the panels: one mesh per material, each followed by its rough copy, and one rough mesh for the shadow. */
export function weld(geo) {
  const names = Object.keys(geo), by = {}, shade = []; if (names.length > 76) throw new Error('too many panels');
  names.forEach((p, i) => { for (const m in geo[p]) { const g = geo[p][m].clone(), lift = m !== 'paint' && m !== 'enamel' && !/core|radiator|battery|engine|driver|riders/.test(p); for (const k in g.attributes) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k); g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i + (lift ? .5 : 0)), 1)); (by[m] ??= []).push(g); } });
  const out = {}; for (const m in by) { const f = mergeGeometries(by[m]), l = rough(f, .085), g = mergeGeometries([f, l]); g.computeBoundingSphere(); g.boundingSphere.radius += .8; out[m] = { g, full: f.attributes.position.count, low: l.attributes.position.count }; if (m !== 'glass' && m !== 'glow') { const s = rough(f, .12); for (const k of ['normal', 'color', 'uv']) s.deleteAttribute(k); shade.push(s); } }
  const s = mergeGeometries(shade); s.computeBoundingSphere(); s.boundingSphere.radius += .8; return { names, mats: out, shade: s };
}
