// Helpers that draw on one vertical face of a building.
import * as THREE from 'three';
import { hyp } from '../sim/util.js';

export const lin = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; }, mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
/** Height of the ground under whatever is being built right now. */
export const LIFT = { y: 0 };
export const S = .28; // wall texture scale

/** Where balconies and awnings stick out, so that poles are not planted through them. */
export const OUT = new Map(); const cell = (x, z) => Math.round(x / .7) + ',' + Math.round(z / .7);
export const sticksOut = (x, z) => [[0, 0], [.35, .35], [.35, -.35], [-.35, .35], [-.35, -.35]].some(([a, b]) => OUT.has(cell(x + a, z + b)));
export function jut(F, a, b, d) { for (let x = a; x <= b + .3; x += .35) for (let z = .1; z <= d; z += .3) { const p = F.p(x, 0, z); OUT.set(cell(p[0], p[2]), 1); } }

/** A wall seen from the street: x runs to the right, y up, z out towards the viewer. */
export class Face {
  constructor(a, r, n, B) { this.a = a; this.r = r; this.n = n; this.B = B; this.N = [n[0], 0, n[1]]; this.R = [r[0], 0, r[1]]; this.L = [-r[0], 0, -r[1]]; }
  p(x, y, z = 0) { return [this.a[0] + this.r[0] * x + this.n[0] * z, y, this.a[1] + this.r[1] * x + this.n[1] * z]; }
  front(b, x0, x1, y0, y1, z, col, uv) { this.B[b].quad(this.p(x0, y0, z), this.p(x1, y0, z), this.p(x1, y1, z), this.p(x0, y1, z), this.N, uv || [x0 * S, y0 * S, x1 * S, y1 * S], col); }
  top(b, x0, x1, y, z0, z1, col, down) { const a = this.p(x0, y, z1), c = this.p(x1, y, z1), d = this.p(x1, y, z0), e = this.p(x0, y, z0), uv = [x0 * S, z0 * S, x1 * S, z1 * S]; if (down) this.B[b].quad(e, d, c, a, [0, -1, 0], uv, col); else this.B[b].quad(a, c, d, e, [0, 1, 0], uv, col); }
  side(b, x, y0, y1, z0, z1, col, right, uv) { uv ||= [z0 * S, y0 * S, z1 * S, y1 * S]; if (right) this.B[b].quad(this.p(x, y0, z1), this.p(x, y0, z0), this.p(x, y1, z0), this.p(x, y1, z1), this.R, uv, col); else this.B[b].quad(this.p(x, y0, z0), this.p(x, y0, z1), this.p(x, y1, z1), this.p(x, y1, z0), this.L, uv, col); }
  box(b, x0, x1, y0, y1, z0, z1, col, back) { if (!back && (b === 'metal' || b === 'wall' || b === 'stone')) { /* faces nobody can see are left out */ const w = x1 - x0, h = y1 - y0; if (w < .12 && h > w * 3) { this.front(b, x0, x1, y0, y1, z1, col); if (z1 - z0 > .025) { this.side(b, x1, y0, y1, z0, z1, col, true); this.side(b, x0, y0, y1, z0, z1, col, false); } return; } if (h < .12 && w > h * 3) { this.front(b, x0, x1, y0, y1, z1, col); if (z1 - z0 > .025) { this.top(b, x0, x1, y1, z0, z1, col); this.top(b, x0, x1, y0, z0, z1, mul(col, .7), true); } return; } } this.front(b, x0, x1, y0, y1, z1, col); this.top(b, x0, x1, y1, z0, z1, col); this.top(b, x0, x1, y0, z0, z1, mul(col, .7), true); this.side(b, x1, y0, y1, z0, z1, col, true); this.side(b, x0, y0, y1, z0, z1, col, false); if (back) this.B[b].quad(this.p(x1, y0, z0), this.p(x0, y0, z0), this.p(x0, y1, z0), this.p(x1, y1, z0), [-this.n[0], 0, -this.n[1]], [0, 0, 1, 1], col); }
  /** Wall panel with a real hole, deep reveals, glass, frame, stone surround and shutters. */
  window(x0, x1, y0, y1, o) {
    const { w, h, base = .85, arch = 0, col, trim, shut, frame, depth = .34, lit, mat = 'wall' } = o, cx = (x0 + x1) / 2, a = cx - w / 2, b = cx + w / 2, s = y0 + base, t = s + h, rise = arch * w / 2, in1 = mul(col, .62);
    this.front(mat, x0, a, y0, y1, 0, col); this.front(mat, b, x1, y0, y1, 0, col); this.front(mat, a, b, y0, s, 0, col);
    const seg = arch ? 8 : 1, arc = i => { const q = Math.PI * (1 - i / seg); return [cx + Math.cos(q) * w / 2, t + Math.sin(q) * rise]; }, pts = arch ? Array.from({ length: seg + 1 }, (_, i) => arc(i)) : [[a, t], [b, t]];
    for (let i = 0; i < seg; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; this.B[mat].quad(this.p(ax, ay), this.p(bx, by), this.p(bx, y1), this.p(ax, y1), this.N, [ax * S, ay * S, bx * S, y1 * S], col);
      const l = hyp(bx - ax, by - ay), nx = (by - ay) / l, ny = -(bx - ax) / l; this.B.wall.quad(this.p(ax, ay, -depth), this.p(bx, by, -depth), this.p(bx, by, 0), this.p(ax, ay, 0), [this.r[0] * nx, ny, this.r[1] * nx], [0, 0, .3, .1], mul(in1, .75));
      const O = 1 + .15 / (w / 2), up = arch ? O : 1, ox = p => cx + (p - cx) * O, oy = p => (arch ? t + (p - t) * up * 1.06 : p + .16); this.B.wall.quad(this.p(ax, ay, .07), this.p(bx, by, .07), this.p(ox(bx), oy(by), .07), this.p(ox(ax), oy(ay), .07), this.N, [0, 0, .3, .1], trim); this.B.wall.quad(this.p(ox(ax), oy(ay), .07), this.p(ox(bx), oy(by), .07), this.p(ox(bx), oy(by), 0), this.p(ox(ax), oy(ay), 0), [0, 1, 0], [0, 0, .3, .1], trim);
      if (arch) this.B.glass.tri([this.p(ax, ay, -depth + .02), this.p(cx, t, -depth + .02), this.p(bx, by, -depth + .02)], this.N, [.09, .13, .17]); }
    this.side('wall', a, s, t, -depth, 0, in1, true); this.side('wall', b, s, t, -depth, 0, in1, false); this.top('wall', a, b, s, -depth, 0, trim);
    for (const e of [-1, 1]) { const q = e < 0 ? a - .15 : b; this.box('wall', q, q + .15, s, t, 0, .07, trim); }
    this.box('wall', a - .26, b + .26, s - .13, s, 0, .2, trim); if (o.hood && !arch) { this.box('wall', a - .22, b + .22, t + .2, t + .3, 0, .16, trim); this.box('wall', a - .32, b + .32, t + .3, t + .38, 0, .24, trim); }
    if (o.rose) { const y = t + rise * .42, q = w * .2; for (let i = 0; i < 8; i++) { const c = i * .785, d = c + .785, z = -depth + .06, k = .035; this.B.metal.quad(this.p(cx + Math.cos(c) * q, y + Math.sin(c) * q, z), this.p(cx + Math.cos(c) * (q + k), y + Math.sin(c) * (q + k), z), this.p(cx + Math.cos(d) * (q + k), y + Math.sin(d) * (q + k), z), this.p(cx + Math.cos(d) * q, y + Math.sin(d) * q, z), this.N, [0, 0, 1, 1], frame); } }
    const g = lit ? [1.5, .95, .45] : [.045 + Math.random() * .03, .06, .07]; this.front(lit ? 'glow' : 'glass', a, b, s, t, -depth + .02, g); if (!lit && o.curtain) for (const e of [0, 1]) { const cw = w * o.curtain; this.front('cloth', e ? b - cw : a, e ? b : a + cw, s, t, -depth + .05, [.75, .7, .6]); }
    const f = .055; this.box('metal', cx - f, cx + f, s, t + rise * .96, -depth, -depth + .09, frame); for (const y of [s + h * .62, t - f]) this.box('metal', a, b, y - f * .7, y + f * .7, -depth, -depth + .08, frame); for (const e of [a, b - f]) this.box('metal', e, e + f, s, t, -depth, -depth + .08, frame);
    if (o.grid) for (const q of [.25, .5, .75]) { this.box('metal', a, b, s + h * q - .018, s + h * q + .018, -depth, -depth + .06, frame); this.box('metal', a + w * q - .015, a + w * q + .015, s, t + rise * .7, -depth, -depth + .05, frame); }
    if (o.closed && o.shut !== undefined) { const C = shut || [.055, .034, .022]; for (const e of [0, 1]) this.front('shut', a + e * w / 2 + .01, a + (e + 1) * w / 2 - .01, s + .02, t, -.09, C, [0, 0, 1, 1]); return; }
    if (shut) { const sw = w / 2 - .02, tilt = o.tilt; for (const e of [-1, 1]) { if (tilt) { const z = Math.min(.55, sw * .75), c = Math.sqrt(sw * sw - z * z), q0 = e < 0 ? a : b, q1 = q0 + e * c, A = this.p(q0, s, .06), D = this.p(q1, s, z), up = [0, h, 0], add = (p, y) => [p[0], y, p[2]]; const nn = [this.n[0] * c / sw - this.r[0] * e * z / sw, 0, this.n[1] * c / sw - this.r[1] * e * z / sw]; void up; const l = e < 0 ? D : A, r = e < 0 ? A : D; this.B.shut.quad(l, r, add(r, t), add(l, t), nn, [0, 0, 1, 1], shut); this.B.shut.quad(r, l, add(l, t), add(r, t), mul(nn, -1), [0, 0, 1, 1], mul(shut, .7)); } else { const q = e < 0 ? a - .17 - sw : b + .17; this.front('shut', q, q + sw, s, t, .1, shut, [0, 0, 1, 1]); this.side('shut', q, s, t, 0, .1, mul(shut, .7), false); this.side('shut', q + sw, s, t, 0, .1, mul(shut, .7), true); this.top('shut', q, q + sw, t, 0, .1, shut); } } }
  }
  /** Wall with an opening, arched if rise > 0, with its soffit and an optional stone ring. */
  hole(mat, x0, x1, y0, y1, a, b, s, t, rise, depth, col, ring) {
    this.front(mat, x0, a, y0, y1, 0, col); this.front(mat, b, x1, y0, y1, 0, col); const seg = rise ? 10 : 1, cx = (a + b) / 2, hw = (b - a) / 2, arc = i => { const q = Math.PI * (1 - i / seg); return [cx + Math.cos(q) * hw, t + Math.sin(q) * rise]; }, pts = rise ? Array.from({ length: seg + 1 }, (_, i) => arc(i)) : [[a, t], [b, t]];
    for (let i = 0; i < seg; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = hyp(bx - ax, by - ay), nx = (by - ay) / l, ny = -(bx - ax) / l; this.B[mat].quad(this.p(ax, ay), this.p(bx, by), this.p(bx, y1), this.p(ax, y1), this.N, [ax * S, ay * S, bx * S, y1 * S], col); this.B[mat].quad(this.p(ax, ay, -depth), this.p(bx, by, -depth), this.p(bx, by, 0), this.p(ax, ay, 0), [this.r[0] * nx, ny, this.r[1] * nx], [0, 0, .3, .1], mul(col, .6)); if (ring) { const k = 1 + .26 / hw, kx = p => cx + (p - cx) * k, ky = p => t + (p - t) * (1 + .26 / rise), q = mul(ring, .88 + (i % 2) * .14); this.B[mat].quad(this.p(ax, ay, .05), this.p(bx, by, .05), this.p(kx(bx), ky(by), .05), this.p(kx(ax), ky(ay), .05), this.N, [ax * S, ay * S, bx * S, by * S + .07], q); } }
    this.side(mat, a, s, t, -depth, 0, mul(col, .65), true); this.side(mat, b, s, t, -depth, 0, mul(col, .65), false);
  }
  /** Curved stone bracket under a balcony. */
  bracket(mat, x, y, d, h, w, col) { const P = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [y - h * t, .05 + (d - .05) * (1 - t) ** 1.7]; }); for (let i = 0; i < 5; i++) { const [ya, za] = P[i], [yb, zb] = P[i + 1], l = hyp(ya - yb, za - zb), nz = (ya - yb) / l, ny = -(za - zb) / l; this.B[mat].quad(this.p(x - w / 2, yb, zb), this.p(x + w / 2, yb, zb), this.p(x + w / 2, ya, za), this.p(x - w / 2, ya, za), [this.n[0] * nz, ny, this.n[1] * nz], [0, 0, .1, .1], col); for (const e of [-1, 1]) { const X = x + e * w / 2, q = [this.p(X, yb, 0), this.p(X, yb, zb), this.p(X, ya, za), this.p(X, ya, 0)]; this.B[mat].quad(...(e < 0 ? q : [q[1], q[0], q[3], q[2]]), e < 0 ? this.L : this.R, [0, 0, .1, .1], mul(col, .85)); } } }
  /** Turned-in room: shop, bar, garage or entrance. */
  recess(a, b, y0, y1, d, inner) { this.side('wall', a, y0, y1, -d, 0, mul(inner, .7), true); this.side('wall', b, y0, y1, -d, 0, mul(inner, .7), false); this.top('wall', a, b, y0 + .02, -d, 0, mul(inner, .45)); this.top('wall', a, b, y1, -d, 0, mul(inner, .4), true); }
  rail(x0, x1, y, d, h = 1) { const u = (x1 - x0) / 1.6, k = this.iron || [.014, .012, .011]; this.front('rail', x0, x1, y, y + h, d, k, [0, 0, u, 1]); for (const e of [0, 1]) this.side('rail', e ? x1 : x0, y, y + h, 0, d, k, !!e, [0, 0, d / 1.6, 1]); this.box('metal', x0, x1, y + h - .03, y + h + .04, d - .04, d + .04, this.iron || [.03, .03, .03]); }
}
