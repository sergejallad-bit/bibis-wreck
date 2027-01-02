// A tiny modelling kit: coloured primitives merged into few meshes. Forward is +x, up is +y, right is +z.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';

const C = new THREE.Color();
export function paint(geo, color) {
  const n = geo.attributes.position.count, a = new Float32Array(n * 3), f = typeof color === 'function' ? color : null; if (!f) C.set(color);
  for (let i = 0; i < n; i++) { if (f) C.set(f(geo.attributes.position.getX(i), geo.attributes.position.getY(i), geo.attributes.position.getZ(i))); a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}
/** Cuts triangles along x or y planes so that two-tone paint gets a crisp edge. */
function slice(g, axis, at) {
  const p = g.attributes.position.array, o = []; for (let i = 0; i < p.length; i += 9) {
    const T = [0, 3, 6].map(k => [p[i + k], p[i + k + 1], p[i + k + 2]]), out = [[], []]; T.forEach((a, k) => { const b = T[(k + 1) % 3], da = a[axis] - at, db = b[axis] - at; if (da >= 0) out[0].push(a); if (da <= 0) out[1].push(a); if (da * db < 0) { const t = da / (da - db), m = a.map((v, j) => v + (b[j] - v) * t); out[0].push(m); out[1].push(m); } });
    for (const q of out) for (let k = 2; k < q.length; k++) o.push(...q[0], ...q[k - 1], ...q[k]);
  }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(o, 3)); return r;
}
export class Kit {
  constructor() { this.groups = {}; this.warp = null; }
  /** part: name of the (detachable) part, mat: paint | trim | glass | glow */
  put(geo, mat, color, { at, rot, part = 'body', warp = false } = {}) {
    if (geo.index) geo = geo.toNonIndexed(); if (rot) { geo.rotateX(rot[0]); geo.rotateY(rot[1]); geo.rotateZ(rot[2]); } if (at) geo.translate(...at); if (this.local) { const { s, o } = this.local; geo.translate(-o[0], -o[1], -o[2]); geo.scale(s, s, s); geo.translate(...o); }
    paint(geo, color); if (warp && this.warp) { const p = geo.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); this.warp(v); p.setXYZ(i, v.x, v.y, v.z); } geo.computeVertexNormals(); }
    for (const k in geo.attributes) if (!['position', 'normal', 'color', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.morphAttributes = {}; ((this.groups[part] ??= {})[mat] ??= []).push(geo); return this;
  }
  box(w, h, d, mat, color, at, o = {}) { const s = o.seg || 1; return this.put(new THREE.BoxGeometry(w, h, d, ...(this.coarse ? [1, 1, 1] : [Math.ceil(w / .3) * s, Math.ceil(h / .3) * s, Math.ceil(d / .3) * s])), mat, color, { at, ...o }); }
  cyl(r0, r1, h, mat, color, at, o = {}) { return this.put(new THREE.CylinderGeometry(r0, r1, h, o.sides || (this.coarse ? 10 : 16)), mat, color, { at, ...o }); }
  ball(r, mat, color, at, o = {}) { const g = new THREE.SphereGeometry(r, this.coarse ? 8 : 20, this.coarse ? 6 : 14); if (o.scale) g.scale(...o.scale); return this.put(g, mat, color, { at, ...o }); }
  /** Side outline [x, y] pushed across the car's width, with rounded edges and wheel arches cut out. */
  body(points, hw, color, { bevel = .07, wheels = [], edge = .3, part = 'body', mat = 'paint', crease = .7, cuts = [] } = {}) {
    const s = new THREE.Shape(); s.moveTo(...points[0]); for (const w of wheels) { s.lineTo(w[0] - w[2], points[0][1]); const dy = points[0][1] - w[1], a = Math.asin(Math.max(-1, Math.min(1, dy / w[2]))); void a; s.absarc(w[0], w[1] > points[0][1] ? points[0][1] : w[1], w[2], Math.PI, 0, true); } for (const p of points.slice(1)) s.lineTo(...p); s.closePath();
    let g = new THREE.ExtrudeGeometry(s, { depth: (hw - bevel) * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 12 }); g.translate(0, 0, -(hw - bevel)); g.deleteAttribute('uv'); if (g.index) g = g.toNonIndexed(); for (const [ax, at] of cuts) g = slice(g, ax, at); g = new TessellateModifier(edge, 7).modify(g);
    const p = g.attributes.position, v = new THREE.Vector3(); paint(g, color); if (typeof color === 'function') { const a = g.attributes.color; for (let i = 0; i < p.count; i += 3) { C.set(color((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3)); for (let k = 0; k < 3; k++) a.setXYZ(i + k, C.r, C.g, C.b); } } if (this.warp) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); this.warp(v); p.setXYZ(i, v.x, v.y, v.z); }
    g = toCreasedNormals(g, crease); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); ((this.groups[part] ??= {})[mat] ??= []).push(g); return this;
  }
  /** Flat panel given as a side outline at depth z (both sides unless one is asked for). */
  side(points, z, mat, color, { part = 'body', only = 0 } = {}) {
    for (const s of only ? [only] : [1, -1]) { let g = new THREE.ShapeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(...p)))).toNonIndexed(); g = new TessellateModifier(.35, 4).modify(g); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, s * z); if (s < 0) for (let i = 0; i < p.count; i += 3) { const a = [p.getX(i), p.getY(i)], b = [p.getX(i + 1), p.getY(i + 1)]; p.setXY(i, ...b); p.setXY(i + 1, ...a); } g.computeVertexNormals(); this.put(g, mat, color, { part: typeof part === 'function' ? part(s) : part, warp: true }); }
    return this;
  }
  /** Panel across the car between two outline points, lifted slightly off the surface. */
  pane(a, b, hw, mat, color, { lift = .012, part = 'body' } = {}) {
    const g = new THREE.PlaneGeometry(1, 1, 4, 6).toNonIndexed(), p = g.attributes.position, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l, s = ny < 0 || (Math.abs(ny) < .02 && nx < 0 && a[0] > 0) ? -1 : 1;
    for (let i = 0; i < p.count; i++) { const t = p.getX(i) + .5, z = p.getY(i) * 2 * hw; p.setXYZ(i, a[0] + dx * t + nx * lift * s, a[1] + dy * t + ny * lift * s, z * s); } g.computeVertexNormals();
    const q = g.attributes.normal; if (q.getX(0) * nx * s + q.getY(0) * ny * s < 0) for (let i = 0; i < p.count; i += 3) { const A = [p.getX(i), p.getY(i), p.getZ(i)]; p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)); p.setXYZ(i + 1, ...A); } g.computeVertexNormals(); return this.put(g, mat, color, { part, warp: true });
  }
  finish() { const out = {}; for (const p in this.groups) { out[p] = {}; for (const m in this.groups[p]) out[p][m] = mergeGeometries(this.groups[p][m].map(g => g.index ? g.toNonIndexed() : g)); } return out; }
}
export const MATS = {
  enamel: () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .5, metalness: .08, clearcoat: .7, clearcoatRoughness: .2, envMapIntensity: 1 }),
  trim: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .25 }),
  chrome: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .18, metalness: .95 }),
  glass: () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .05, metalness: 0, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.6, transparent: true, opacity: .5, side: THREE.DoubleSide }),
  glow: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, emissive: '#fff', emissiveIntensity: 0 }),
};
