// Small vertices for a big city: 20 bytes instead of 52. Places are stored in 1/256 m around the middle of a tile (up to 128 m away; opt.q 64 reaches 512 m),
// and what has not been near the camera for a while leaves the graphics card again.
import * as THREE from 'three';
const Q = 256, HF = THREE.DataUtils.toHalfFloat, hc = new Map(), half = v => { const k = Math.round(v * 2048); let h = hc.get(k); if (h === undefined) { h = HF(k / 2048); if (hc.size < 2e5) hc.set(k, h); } return h; };
const b8 = v => (v <= 0 ? 0 : v >= 1 ? 255 : v * 255 + .5) | 0, s8 = v => Math.round(v * 127);

/** Everything is made of quads, so all meshes share one list of corners. */
let quads = null; const index = n => { if (!quads || quads.count < n * 6) { const m = Math.max(n, 1 << 15) * 2, a = new Uint32Array(m * 6); for (let i = 0, k = 0; i < m; i++, k += 4) { const j = i * 6; a[j] = k; a[j + 1] = k + 1; a[j + 2] = k + 2; a[j + 3] = k; a[j + 4] = k + 2; a[j + 5] = k + 3; } quads = new THREE.BufferAttribute(a, 1); } return quads; };
export const reserve = n => index(n);

/** How worn the building is that is being built right now: 0 just restored, 100 falling apart. */
export const WEAR = { v: 60 };

export class Pack {
  /** x, z: middle of the tile. tall: also store the height of the ground in the alpha of the colour. */
  constructor(x, z, opt = {}) { this.x = x; this.y = null; this.z = z; this.n = 0; this.q = opt.q || Q; this.cap = 256; this.opt = opt; this.P = new Int16Array(256 * 4); this.N = new Int8Array(256 * 4); this.C = opt.bright ? new Float32Array(256 * 3) : new Uint8Array(256 * 4); this.U = opt.uv === 0 ? null : opt.uv === 1 ? new Float32Array(256 * 2) : new Uint16Array(256 * 2); }
  grow() { this.cap *= 2; for (const k of ['P', 'N', 'C', 'U']) if (this[k]) { const a = new this[k].constructor(this[k].length * 2); a.set(this[k]); this[k] = a; } }
  vert(x, y, z, n, c, u, v, base) { if (this.n === this.cap) this.grow(); if (this.y === null) this.y = Math.round(y); const i = this.n++, j = i * 4, far = Math.max(Math.abs(x - this.x), Math.abs(y - this.y), Math.abs(z - this.z)); while (far * this.q > 32767) { this.q /= 2; (globalThis.FOLD ??= []).push([x | 0, z | 0, this.q]); for (let k = 0; k < j; k++) if (k % 4 < 3) this.P[k] = Math.round(this.P[k] / 2); } /* a long wall: this tile gets coarser instead of folding over */ this.P[j] = Math.round((x - this.x) * this.q); this.P[j + 1] = Math.round((y - this.y) * this.q); this.P[j + 2] = Math.round((z - this.z) * this.q); this.P[j + 3] = WEAR.v; this.N[j] = s8(n[0]); this.N[j + 1] = s8(n[1]); this.N[j + 2] = s8(n[2]);
    if (this.opt.bright) this.C.set(c, i * 3); else { this.C[j] = b8(c[0]); this.C[j + 1] = b8(c[1]); this.C[j + 2] = b8(c[2]); this.C[j + 3] = base == null ? 255 : Math.max(0, Math.min(255, (base + 4) * 4)); } if (this.U) { const f = this.opt.uv === 1 ? Number : half; this.U[i * 2] = f(u); this.U[i * 2 + 1] = f(v); } }
  mesh(mat) {
    const g = new THREE.BufferGeometry(), n = this.n; const ib = new THREE.InterleavedBuffer(this.P.slice(0, n * 4), 4); g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); if (this.opt.base) g.setAttribute('wear', new THREE.InterleavedBufferAttribute(ib, 1, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, n * 4), 4, true)); g.setAttribute('color', this.opt.bright ? new THREE.BufferAttribute(this.C.slice(0, n * 3), 3) : new THREE.BufferAttribute(this.C.slice(0, n * 4), 4, true)); if (this.U) g.setAttribute('uv', this.opt.uv === 1 ? new THREE.BufferAttribute(this.U.slice(0, n * 2), 2) : new THREE.Float16BufferAttribute(this.U.slice(0, n * 2), 2));
    g.setIndex(index(n / 4)); g.setDrawRange(0, n / 4 * 6); const P = this.P, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = P[i * 4 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } g.boundingBox = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    this.P = this.N = this.C = this.U = null; const m = new THREE.Mesh(g, mat); m.position.set(this.x, this.y || 0, this.z); m.scale.setScalar(1 / this.q); m.updateMatrix(); m.matrixAutoUpdate = false; m.receiveShadow = true; const s = g.boundingSphere; m.userData.c = { x: this.x + s.center.x / this.q, z: this.z + s.center.z / this.q, r: s.radius / this.q }; return m;
  }
}
/** Material option: where the shader used to read the place of a vertex from `position`, it has to go through the tile. */
export const WORLDPOS = '(modelMatrix * vec4(position, 1.)).xyz';
