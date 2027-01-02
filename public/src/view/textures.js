// Every texture in the game is painted here at load time. Nothing is downloaded and nothing is a photo.
import * as THREE from 'three';
import { rng } from '../sim/util.js';
import { lean } from './lean.js';

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }
export function tex(c, srgb = true, repeat = true, aniso = 8) {
  if (lean.built && (srgb || repeat) && Math.max(c.width, c.height) >= 1024) { const h = document.createElement('canvas'); h.width = c.width >> 1; h.height = c.height >> 1; const g = h.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, h.width, h.height); c = h; aniso = 2; } // a quarter of the memory
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
}
/** Cut-out pictures and things close to the camera, without jagged edges: how much of a pixel is covered goes to the graphics card.
 *  px: picture size, for thin lines far away; near: [gone, back] distance in metres at which it stops hiding the car. */
export function soften(m, { px = 0, cut = .5, gain = 1, near = null, uv = 'vMapUv' } = {}) {
  const was = m.onBeforeCompile, key = [px, cut, gain, near, uv, was && was.toString().length].join(); m.alphaToCoverage = true; m.customProgramCacheKey = () => 'soft' + key; m.onBeforeCompile = (s, r) => {
    was?.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `${px ? `{ vec2 tx = fwidth(${uv}) * ${px.toFixed(1)}; float a = diffuseColor.a, sh = clamp((a - ${cut.toFixed(3)}) / max(fwidth(a), .0001) + .5, 0., 1.); diffuseColor.a = mix(sh, min(1., a * ${gain.toFixed(2)}), smoothstep(1., 3., max(tx.x, tx.y))); }` : ''}
      ${near ? `diffuseColor.a *= smoothstep(${near[0].toFixed(2)}, ${near[1].toFixed(2)}, length(vViewPosition));` : ''} if (diffuseColor.a < .03) discard;`); };
  return m;
}
/** Turns a height picture (grey) into a normal map. */
export function normalFrom(src, strength, wrap = true) {
  const w = src.width, h = src.height, s = src.getContext('2d').getImageData(0, 0, w, h).data, [c, g] = canvas(w, h), o = g.createImageData(w, h), d = o.data;
  const H = new Float32Array(w * h); for (let i = 0; i < H.length; i++) H[i] = s[i * 4] / 255;
  for (let y = 0; y < h; y++) { const yu = (wrap ? (y + h - 1) % h : Math.max(0, y - 1)) * w, yd = (wrap ? (y + 1) % h : Math.min(h - 1, y + 1)) * w; for (let x = 0; x < w; x++) {
    const xl = wrap ? (x + w - 1) % w : Math.max(0, x - 1), xr = wrap ? (x + 1) % w : Math.min(w - 1, x + 1), r = y * w;
    const nx = (H[r + xl] - H[r + xr]) * strength, ny = (H[yd + x] - H[yu + x]) * strength, l = 1 / Math.sqrt(nx * nx + ny * ny + 1), i = (r + x) * 4;
    d[i] = (nx * l * .5 + .5) * 255; d[i + 1] = (ny * l * .5 + .5) * 255; d[i + 2] = (l * .5 + .5) * 255; d[i + 3] = 255;
  } }
  g.putImageData(o, 0, 0); return c;
}
const R = rng(77);
export function speckle(g, w, h, n, a, sizes = [1, 3], cols = ['0,0,0', '255,255,255']) {
  for (let i = 0; i < n; i++) { const s = sizes[0] + R() * (sizes[1] - sizes[0]); g.fillStyle = `rgba(${cols[(R() * cols.length) | 0]},${R() * a})`; g.fillRect(R() * w, R() * h, s, s); }
}
/** Soft tileable stains. */
export function stains(g, w, h, n, a, rad, col = '0,0,0') {
  for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = rad * (.4 + R()); for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) { if (x + dx + r < 0 || x + dx - r > w || y + dy + r < 0 || y + dy - r > h) continue; const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); } }
}

// ---------- ground ----------
export function groundTextures() {
  const S = 1024, out = {};
  { // asphalt, 6 m tile
    const [c, g] = canvas(S, S), [b, k] = canvas(S, S); g.fillStyle = '#4b4a4a'; g.fillRect(0, 0, S, S); k.fillStyle = '#808080'; k.fillRect(0, 0, S, S);
    stains(g, S, S, 26, .1, 200); stains(g, S, S, 14, .07, 160, '200,190,170'); speckle(g, S, S, 60000, .3, [1, 2.4]); speckle(k, S, S, 70000, .5, [1, 2.6]);
    for (let i = 0; i < 9; i++) { let x = R() * S, y = R() * S, a = R() * 6.28; for (const [q, w, col] of [[g, 1.6, 'rgba(12,12,12,.7)'], [k, 3, 'rgba(0,0,0,.9)']]) { q.strokeStyle = col; q.lineWidth = w; } g.beginPath(); k.beginPath(); g.moveTo(x, y); k.moveTo(x, y); for (let j = 0; j < 34; j++) { a += (R() - .5) * 1.1; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); k.lineTo(x, y); } g.stroke(); k.stroke(); }
    out.asphalt = tex(c); out.asphaltN = tex(normalFrom(b, 1.5), false);
  }
  { // basalt setts laid in fans of straight courses, 3 m tile
    const [c, g] = canvas(S, S), [b, k] = canvas(S, S); g.fillStyle = '#4d463d'; g.fillRect(0, 0, S, S); k.fillStyle = '#000'; k.fillRect(0, 0, S, S);
    const n = 16, s = S / n; for (let y = 0; y < n; y++) { const off = (y % 2) * s * .5; for (let x = 0; x < n; x++) { const px = x * s + off, l = 40 + R() * 17, warm = R() * 8, j = () => (R() - .5) * 3; for (const dx of [0, -S]) {
      g.fillStyle = `hsl(${32 + warm},${9 + R() * 7}%,${l}%)`; k.fillStyle = `rgb(${175 + R() * 70 | 0},0,0)`; k.fillStyle = `hsl(0,0%,${62 + R() * 30}%)`; for (const q of [g, k]) { q.beginPath(); q.roundRect(px + dx + 3 + j() * .5, y * s + 3, s - 6, s - 6, 9); q.fill(); } } } }
    stains(g, S, S, 30, .12, 170); speckle(g, S, S, 40000, .16); speckle(k, S, S, 30000, .16); out.sett = tex(c); const t = k.getImageData(0, 0, 1, 1); void t; out.settN = tex(normalFrom(b, 2.6), false);
  }
  { // the grey 30 cm cement tiles of every Beirut sidewalk, each with nine little squares; 3 m tile
    const [c, g] = canvas(S, S), [b, k] = canvas(S, S); g.fillStyle = '#57524a'; g.fillRect(0, 0, S, S); k.fillStyle = '#000'; k.fillRect(0, 0, S, S);
    const n = 10, s = S / n, q = (s - 3) / 3; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const h = 34 + R() * 10, l = 47 + R() * 13, sat = 5 + R() * 9; for (let i = 0; i < 9; i++) { const X = x * s + 1.5 + (i % 3) * q + 2, Y = y * s + 1.5 + ((i / 3) | 0) * q + 2; g.fillStyle = `hsl(${h},${sat}%,${l + R() * 4}%)`; k.fillStyle = `hsl(0,0%,${70 + R() * 16}%)`; for (const z of [g, k]) { z.beginPath(); z.roundRect(X, Y, q - 4, q - 4, 4); z.fill(); } } }
    stains(g, S, S, 34, .13, 150); speckle(g, S, S, 50000, .2); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(28,26,24,.5)'; g.beginPath(); g.arc(R() * S, R() * S, 2 + R() * 5, 0, 7); g.fill(); } // chewing gum
    out.slab = tex(c); out.slabN = tex(normalFrom(b, 2.4), false);
  }
  { // crazed cracks, white on black; 4 m tile
    const [c, g] = canvas(S, S); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); const n = 11, s = S / n, P = Array.from({ length: n * n }, (_, i) => [((i % n) + .5 + (R() - .5) * .95) * s, (((i / n) | 0) + .5 + (R() - .5) * .95) * s]), at = (x, y) => { const p = P[((y + n) % n) * n + ((x + n) % n)]; return [p[0] + Math.floor(x / n) * S, p[1] + Math.floor(y / n) * S]; };
    const seg = (a, b, w) => { const m = [[...a]]; for (let i = 1; i < 6; i++) m.push([a[0] + (b[0] - a[0]) * i / 6 + (R() - .5) * 13, a[1] + (b[1] - a[1]) * i / 6 + (R() - .5) * 13]); m.push(b); g.lineWidth = w; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); m.forEach((q, i) => (i ? g.lineTo(q[0] + ox, q[1] + oy) : g.moveTo(q[0] + ox, q[1] + oy))); g.stroke(); } };
    g.strokeStyle = '#fff'; g.lineJoin = 'round'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (R() < .82) seg(at(x, y), at(x + 1, y), 1.5 + R() * 5); if (R() < .82) seg(at(x, y), at(x, y + 1), 1.5 + R() * 5); if (R() < .3) seg(at(x, y), at(x + 1, y + 1), 1 + R() * 2); } out.crack = tex(c, false);
  }
  return out;
}

// ---------- facades: a 4x4 atlas; every cell is one bay (3.6 m) by one floor (3.7 m) ----------
export const CELLS = { arch: [0, 1], archShut: [2, 3], rect: [4, 5], rectShut: [6], triple: [7], wall: [8], modern: [9, 10], shopGlass: [11, 12], shutter: [13], door: [14], arcadeDark: [15] };
export function facadeAtlas() {
  const N = 4, S = 512, W = S * N, [c, g] = canvas(W, W), [b, k] = canvas(W, W), [o, q] = canvas(W, W); // colour, height, (occlusion, roughness, metal)
  const each = f => { for (let i = 0; i < 16; i++) { const x = (i % 4) * S, y = ((i / 4) | 0) * S; for (const t of [g, k, q]) { t.save(); t.beginPath(); t.rect(x, y, S, S); t.clip(); t.translate(x, y); } f(i); for (const t of [g, k, q]) t.restore(); } };
  each(i => { // limestone blocks
    q.fillStyle = 'rgb(255,222,0)'; q.fillRect(0, 0, S, S); k.fillStyle = '#6e6e6e'; k.fillRect(0, 0, S, S); g.fillStyle = '#b8ab95'; g.fillRect(0, 0, S, S);
    const rows = 12, rh = S / rows; for (let r = 0; r < rows; r++) { let x = (r % 2) * -34; while (x < S) { const w = 68; g.fillStyle = `hsl(${36 + R() * 5},${19 + R() * 9}%,${77 + R() * 8}%)`; g.fillRect(x + 1.2, r * rh + 1.2, w - 2.4, rh - 2.4); k.fillStyle = `hsl(0,0%,${49 + R() * 5}%)`; k.fillRect(x + 1.5, r * rh + 1.5, w - 3, rh - 3); x += w; } }
    stains(g, S, S, 6, .06, 120, '90,60,20'); speckle(g, S, S, 9000, .1, [1, 3]); speckle(k, S, S, 9000, .1, [1, 3]);
    const top = g.createLinearGradient(0, 0, 0, 60); top.addColorStop(0, 'rgba(50,38,20,.22)'); top.addColorStop(1, 'rgba(50,38,20,0)'); if (i < 11) { g.fillStyle = top; g.fillRect(0, 0, S, 60); }
  });
  const path = (t, x, y, w, h, arch) => { t.beginPath(); if (arch) { t.moveTo(x, y + h); t.lineTo(x, y + w / 2 * arch); t.ellipse(x + w / 2, y + w / 2 * arch, w / 2, w / 2 * arch, 0, Math.PI, 0); t.lineTo(x + w, y + h); t.closePath(); } else t.rect(x, y, w, h); };
  const opening = (x, y, w, h, arch, kind, col) => {
    // stone surround
    g.fillStyle = '#e3d8c2'; k.fillStyle = '#b4b4b4'; path(g, x - 22, y - 22, w + 44, h + 26, arch); g.fill(); path(k, x - 22, y - 22, w + 44, h + 26, arch); k.fill(); g.strokeStyle = 'rgba(80,62,38,.45)'; g.lineWidth = 2; path(g, x - 22, y - 22, w + 44, h + 26, arch); g.stroke();
    // reveal, then glass
    g.fillStyle = '#6d6250'; path(g, x, y, w, h, arch); g.fill(); k.fillStyle = '#181818'; path(k, x, y, w, h, arch); k.fill(); q.fillStyle = 'rgb(130,200,0)'; path(q, x, y, w, h, arch); q.fill();
    const m = 9, gl = g.createLinearGradient(x, y, x + w * .5, y + h); if (R() < .5) { gl.addColorStop(0, '#5c6c78'); gl.addColorStop(.45, '#27313a'); gl.addColorStop(1, '#151a1f'); } else { gl.addColorStop(0, '#46535c'); gl.addColorStop(.5, '#1c2329'); gl.addColorStop(1, '#2b2a27'); }
    g.save(); path(g, x + m, y + m, w - m * 2, h - m, arch); g.fillStyle = gl; g.fill(); g.clip(); if (R() < .75) { g.fillStyle = `rgba(232,222,200,${.25 + R() * .4})`; const cw = w * (.18 + R() * .2); g.fillRect(x, y, cw, h); g.fillRect(x + w - cw, y, cw, h); g.fillStyle = 'rgba(60,50,40,.16)'; for (let z = 0; z < cw; z += 9) { g.fillRect(x + z, y, 4, h); g.fillRect(x + w - z, y, 4, h); } } g.restore();
    q.fillStyle = 'rgb(200,28,0)'; path(q, x + m, y + m, w - m * 2, h - m, arch); q.fill();
    // frame bars
    g.strokeStyle = col; k.strokeStyle = '#3c3c3c'; q.strokeStyle = 'rgb(230,130,0)'; for (const t of [g, k, q]) { t.lineWidth = 9; path(t, x + m, y + m, w - m * 2, h - m, arch); t.stroke(); t.lineWidth = 8; t.beginPath(); t.moveTo(x + w / 2, y + m); t.lineTo(x + w / 2, y + h); const ty = arch ? y + w / 2 * arch + 4 : y + h * .26; t.moveTo(x + m, ty); t.lineTo(x + w - m, ty); if (kind !== 'wide') { t.moveTo(x + m, y + h * .66); t.lineTo(x + w - m, y + h * .66); } t.stroke(); }
    // contact shade under the lintel
    g.save(); path(g, x, y, w, h, arch); g.clip(); const sh = g.createLinearGradient(0, y, 0, y + 70); sh.addColorStop(0, 'rgba(0,0,0,.6)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(x, y, w, h); const sl = g.createLinearGradient(x, 0, x + 26, 0); sl.addColorStop(0, 'rgba(0,0,0,.5)'); sl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sl; g.fillRect(x, y, 26, h); g.restore();
    if (!kind || kind === 'sill') { g.fillStyle = '#e9dfca'; k.fillStyle = '#e0e0e0'; g.fillRect(x - 30, y + h, w + 60, 17); k.fillRect(x - 30, y + h, w + 60, 17); g.fillStyle = 'rgba(50,38,20,.38)'; g.fillRect(x - 28, y + h + 17, w + 56, 11); }
  };
  const shutters = (x, y, w, h, hue) => { for (const s of [0, 1]) { const px = s ? x + w + 2 : x - w * .52 - 2, pw = w * .52; g.fillStyle = hue; g.fillRect(px, y, pw, h); k.fillStyle = '#c6c6c6'; k.fillRect(px, y, pw, h); q.fillStyle = 'rgb(255,150,0)'; q.fillRect(px, y, pw, h); for (let z = y + 12; z < y + h - 12; z += 11) { g.fillStyle = 'rgba(0,0,0,.33)'; g.fillRect(px + 9, z, pw - 18, 4); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(px + 9, z + 5, pw - 18, 3); k.fillStyle = '#8c8c8c'; k.fillRect(px + 9, z, pw - 18, 5); } g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(px, y + h, pw, 7); g.fillRect(px + pw, y + 6, 6, h); } };
  const cell = (i, f) => { const x = (i % 4) * S, y = ((i / 4) | 0) * S; for (const t of [g, k, q]) { t.save(); t.beginPath(); t.rect(x, y, S, S); t.clip(); t.translate(x, y); } f(); for (const t of [g, k, q]) t.restore(); };
  const GREEN = '#4f6a58', BLUE = '#55707c', BROWN = '#5a3f2a', WHITE = '#dfd9cc';
  cell(0, () => opening(166, 92, 180, 360, 1, '', BROWN)); cell(1, () => opening(166, 92, 180, 360, 1, '', WHITE));
  cell(2, () => { shutters(176, 150, 160, 300, GREEN); opening(176, 100, 160, 350, .5, '', WHITE); }); cell(3, () => { shutters(176, 150, 160, 300, BLUE); opening(176, 100, 160, 350, .5, '', WHITE); });
  cell(4, () => opening(161, 96, 190, 356, 0, '', BROWN)); cell(5, () => { opening(161, 96, 190, 356, 0, '', WHITE); }); cell(6, () => { shutters(176, 100, 160, 350, '#76604a'); opening(176, 100, 160, 350, 0, '', WHITE); });
  cell(7, () => { for (const x of [52, 196, 340]) opening(x + 4, 112, 112, 342, 1, 'sill', BROWN); g.fillStyle = '#efe6d3'; k.fillStyle = '#efefef'; for (const x of [178, 322]) { g.fillRect(x, 170, 12, 284); k.fillRect(x, 170, 12, 284); } });
  cell(9, () => opening(56, 80, 400, 350, 0, 'wide', '#3a3a3a')); cell(10, () => { opening(40, 80, 200, 350, 0, 'wide', '#3a3a3a'); opening(272, 80, 200, 350, 0, 'wide', '#3a3a3a'); });
  const shop = (i, warm) => cell(i, () => { opening(46, 104, 420, 408, 0, 'wide', '#2c2a27'); const l = g.createRadialGradient(256, 260, 20, 256, 300, 270); l.addColorStop(0, warm ? 'rgba(255,196,110,.62)' : 'rgba(190,215,225,.42)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(58, 116, 396, 396); for (let s = 0; s < 3; s++) { const y = 262 + s * 84; g.fillStyle = 'rgba(40,28,18,.85)'; g.fillRect(70, y, 160, 7); g.fillRect(282, y, 160, 7); for (let j = 0; j < 14; j++) { g.fillStyle = `hsla(${R() * 360},${30 + R() * 40}%,${42 + R() * 25}%,.85)`; const h = 18 + R() * 38; g.fillRect((j < 7 ? 76 : 288) + (j % 7) * 21, y - h, 15, h); } } });
  shop(11, true); shop(12, false);
  cell(13, () => { opening(46, 104, 420, 408, 0, 'wide', '#444'); g.fillStyle = '#8b8f8c'; g.fillRect(54, 112, 404, 400); k.fillStyle = '#404040'; k.fillRect(54, 112, 404, 400); q.fillStyle = 'rgb(230,120,120)'; q.fillRect(54, 112, 404, 400); for (let y = 112; y < 512; y += 16) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(54, y, 404, 5); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(54, y + 6, 404, 4); k.fillStyle = '#202020'; k.fillRect(54, y, 404, 6); } stains(g, S, S, 6, .2, 90, '110,60,20');
    g.save(); g.translate(256, 330); g.rotate(-.07); g.textAlign = 'center'; g.font = 'bold 50px Lalezar, Tahoma, Arial, sans-serif'; g.fillStyle = 'rgba(150,34,30,.8)'; g.fillText('راجع بعد خمس دقايق', 0, 0); g.font = 'bold 27px Arial'; g.fillText('BACK IN 5 MINUTES (2009)', 0, 44); g.restore(); });
  cell(14, () => { opening(150, 100, 212, 412, .8, 'wide', '#3b2a1b'); path(g, 160, 112, 192, 400, .8); g.fillStyle = '#5d3f25'; g.fill(); q.fillStyle = 'rgb(255,130,0)'; path(q, 160, 112, 192, 400, .8); q.fill(); g.strokeStyle = 'rgba(20,10,4,.6)'; g.lineWidth = 4; g.strokeRect(174, 210, 72, 130); g.strokeRect(266, 210, 72, 130); g.strokeRect(174, 360, 72, 140); g.strokeRect(266, 360, 72, 140); g.beginPath(); g.moveTo(256, 112); g.lineTo(256, 512); g.stroke(); g.fillStyle = '#c9a24a'; g.fillRect(244, 340, 7, 22); g.fillRect(262, 340, 7, 22); });
  cell(15, () => opening(110, 100, 292, 412, .9, 'wide', '#4b3a28'));
  return { map: tex(c, true, false), normalMap: tex(normalFrom(b, 5, false), false, false), orm: tex(o, false, false) };
}

// ---------- shop signs ----------
const SIGNS = [
  ['GRAND OPENING', 'since 1994', 'افتتاح كبير', '#a3221c', '#fff3d9'], ['EVERYTHING MUST GO', 'closing down, 17th year', 'تصفية نهائية', '#f2c12e', '#26201a'],
  ['FIVE MINUTES BAKERY', 'ready in an hour', 'فرن خمس دقايق', '#6b3a1c', '#ffe6b8'], ['GENERATOR CLUB', '5 amps, 10 excuses', 'اشتراك مولّد', '#1d3c56', '#ffd34d'],
  ['DENTIST & TYRES', 'we pull both', 'أسنان ودواليب', '#e9efe9', '#1b5a57'], ['FADI', 'engineer, doctor, pilot, DJ', 'المهندس فادي', '#efe7d6', '#30261c'],
  ['SEA VIEW FLATS', 'if you lean', 'شقق بتطلّ عالبحر', '#17647d', '#f5fbff'], ['PHONE REPAIR', 'and life advice', 'تصليح تلفونات', '#4d2360', '#f4e5ff'],
  ['BARBER TONY', 'one haircut, since 1982', 'حلاق طوني', '#f5f1e8', '#9d1f2d'], ['NO WIFI CAFÉ', 'talk to your cousin', 'قهوة بلا واي فاي', '#2d4231', '#f3e9cf'],
  ['LOST & FOUND', 'mostly lost', 'مفقودات', '#c65b1e', '#fff6e6'], ['MINI MARKET MEGA', 'maxi prices', 'ميني ماركت', '#177245', '#fdfdf5'],
  ['ANTIQUES', 'made on Tuesday', 'أنتيكا', '#3a2a1b', '#d9b36a'], ['TRAVEL AGENCY', 'the owner has left', 'مكتب سفريات', '#23418e', '#ffffff'],
  ['PARKING SCHOOL', 'closed: no parking', 'تعليم صفّ سيارات', '#e4d13c', '#1c1c1c'], ['WEDDING HALL', 'and couples therapy', 'صالة أفراح', '#f4dfe4', '#8c2749'],
];
export const SIGN_COUNT = SIGNS.length;
export function signAtlas() {
  const [c, g] = canvas(2048, 2048), w = 1024, h = 256; g.textAlign = 'center';
  SIGNS.forEach(([a, b, ar, bg, fg], i) => { const x = (i % 2) * w, y = ((i / 2) | 0) * h; g.save(); g.translate(x, y); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.globalAlpha = .7; g.lineWidth = 6; g.strokeRect(16, 16, w - 32, h - 32); g.globalAlpha = 1; g.fillStyle = fg;
    const fit = (t, f, s, max) => { do { g.font = f.replace('$', s); s -= 3; } while (g.measureText(t).width > max); };
    fit(a, '900 $px Lalezar, "Arial Narrow", Impact, Arial, sans-serif', 84, 560); g.fillText(a, 325, 128); fit(b, 'italic 600 $px Georgia, serif', 44, 540); g.fillText(b, 325, 194); fit(ar, 'bold $px Lalezar, "Geeza Pro", Tahoma, "Noto Naskh Arabic", Arial, sans-serif', 84, 330); g.fillText(ar, 815, 155);
    g.restore(); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); stains(g, w, h, 6, .2, 110, '60,40,20'); g.fillStyle = 'rgba(128,118,100,.26)'; g.fillRect(0, 0, w, h); speckle(g, w, h, 900, .2, [1, 4]); g.restore(); });
  return tex(c, true, false);
}
export function text(lines, w, h, bg, fg, font = '900 $px Lalezar, Arial') {
  const [c, g] = canvas(w, h); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg;
  lines.forEach((l, i) => { let s = (h / lines.length) * .78; do { g.font = font.replace('$', s); s -= 2; } while (g.measureText(l).width > w * .92 && s > 6); g.fillText(l, w / 2, (h * (i + .5)) / lines.length); }); return tex(c, true, false);
}
export function softDot() { const [c, g] = canvas(128, 128), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.35, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return tex(c, true, false); }
export function smokePuff() { const [c, g] = canvas(256, 256); for (let i = 0; i < 46; i++) { const a = R() * 6.28, r = R() * 62, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, s = 26 + R() * 40, q = g.createRadialGradient(x, y, 0, x, y, s), l = 190 + R() * 65 | 0; q.addColorStop(0, `rgba(${l},${l},${l},.2)`); q.addColorStop(1, `rgba(${l},${l},${l},0)`); g.fillStyle = q; g.fillRect(0, 0, 256, 256); } return tex(c, true, false); }
export function blob() { const [c, g] = canvas(128, 128); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 26; i++) { const a = R() * 6.28, r = R() * 34, q = 9 + R() * 14; g.fillStyle = '#fff'; g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, q, 0, 7); g.fill(); } return tex(c, false, false); }
/** Hand-trowelled plaster: soft blotches, cracks and a bump map. */
export function plaster() { const S = 512, [c, g] = canvas(S, S), [b, k] = canvas(S, S); g.fillStyle = '#f2efe8'; g.fillRect(0, 0, S, S); k.fillStyle = '#808080'; k.fillRect(0, 0, S, S); stains(g, S, S, 26, .09, 110, '120,90,50'); stains(k, S, S, 40, .16, 60); stains(k, S, S, 40, .14, 50, '255,255,255'); speckle(g, S, S, 9000, .08, [1, 3]); speckle(k, S, S, 12000, .2, [1, 3]); for (let i = 0; i < 5; i++) { let x = R() * S, y = R() * S, a = R() * 6; g.strokeStyle = 'rgba(70,50,30,.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 14; j++) { a += (R() - .5) * 1.4; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); } return { map: tex(c), normalMap: tex(normalFrom(b, 2.2), false) }; }
export function louvre() { const [c, g] = canvas(64, 256), [b, k] = canvas(64, 256); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 256); k.fillStyle = '#fff'; k.fillRect(0, 0, 64, 256); for (let y = 14; y < 242; y += 13) { if (y > 118 && y < 136) continue; g.fillStyle = '#5a5a5a'; g.fillRect(9, y, 46, 4); g.fillStyle = '#c9c9c9'; g.fillRect(9, y + 4, 46, 3); const q = k.createLinearGradient(0, y, 0, y + 13); q.addColorStop(0, '#111'); q.addColorStop(1, '#ddd'); k.fillStyle = q; k.fillRect(9, y, 46, 13); } return { map: tex(c), normalMap: tex(normalFrom(b, 2), false) }; }
/** Ramleh, the local sandstone: uneven courses, worn edges, 3.57 m tile. */
export function stoneBlocks() { const S = 1024, [c, g] = canvas(S, S), [b, k] = canvas(S, S); g.fillStyle = '#a89b84'; g.fillRect(0, 0, S, S); k.fillStyle = '#222'; k.fillRect(0, 0, S, S); const n = 11, h = S / n; for (let y = 0; y < n; y++) { let x = -(y % 2) * 60; const X0 = x; while (x < S + X0 - 1) { let w = 110 + R() * 80; if (S + X0 - x - w < 90) w = S + X0 - x; const l = 76 + R() * 15, q = `hsl(${34 + R() * 8},${16 + R() * 14}%,${l}%)`, e = 52 + R() * 30; for (const o of [0, S]) { g.fillStyle = q; g.beginPath(); g.roundRect(x + o + 2, y * h + 2, w - 4, h - 4, 7); g.fill(); k.fillStyle = `hsl(0,0%,${e}%)`; k.beginPath(); k.roundRect(x + o + 3, y * h + 3, w - 6, h - 6, 9); k.fill(); } x += w; } } stains(g, S, S, 50, .1, 90, '110,80,45'); stains(k, S, S, 70, .2, 40); speckle(g, S, S, 30000, .16, [1, 4]); speckle(k, S, S, 30000, .3, [1, 5]); return { map: tex(c), normalMap: tex(normalFrom(b, 2.6), false) }; }
/** Corrugated roller shutter, 2 m tile. */
export function rollShutter() { const S = 512, [c, g] = canvas(S, S), [b, k] = canvas(S, S); for (let y = 0; y < 20; y++) { const h = S / 20, q = g.createLinearGradient(0, y * h, 0, y * h + h), z = k.createLinearGradient(0, y * h, 0, y * h + h); q.addColorStop(0, '#8a8a8a'); q.addColorStop(.35, '#f4f4f4'); q.addColorStop(.8, '#d0d0d0'); q.addColorStop(1, '#6a6a6a'); z.addColorStop(0, '#000'); z.addColorStop(.5, '#fff'); z.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, y * h, S, h); k.fillStyle = z; k.fillRect(0, y * h, S, h); } stains(g, S, S, 20, .16, 110, '90,60,35'); speckle(g, S, S, 9000, .2, [1, 3]); return { map: tex(c), normalMap: tex(normalFrom(b, 2), false) }; }
/** Faded posters (top half) and spray-can tags (bottom half). All invented. */
export function paperAtlas() {
  const S = 2048, [c, g] = canvas(S, S); g.textAlign = 'center'; g.textBaseline = 'middle'; const fit = (t, x, y, w, s, f = '900 $px Lalezar, Arial') => { do { g.font = f.replace('$', s); s -= 2; } while (g.measureText(t).width > w && s > 8); g.fillText(t, x, y); };
  const A = [['LOST', 'my patience'], ['ROOM', 'sea view (photo)'], ['DJ UNCLE', 'weddings only'], ['للإيجار', 'lal ajar, yemkin'], ['مطلوب', 'maw2af siyyara'], ['OPEN MIC', 'power permitting'], ['5 AMPS', 'like new'], ['ابن عمي', 'la kell mishkle'], ['YOGA', 'bring generator'], ['حفلة', 'el jem3a, inshallah'], ['CAT FOUND', 'cat disagrees'], ['LEARN ENGLISH', 'in french'], ['تصليح', 'kell shi'], ['SALE', 'of previous sale'], ['CONCERT', 'sold out (12)'], ['VISA?', 'us too']], BG = ['#d9cfb8', '#b9a06a', '#8d4f43', '#cfd2cc', '#5e7376', '#ddd6c6', '#a88a55', '#6b5f74'];
  A.forEach(([a, b], i) => { const x = (i % 8) * 256, y = (i >> 3) * 512, bg = BG[(i * 3) % 8], dk = /8d4|5e7|6b5/.test(bg); g.save(); g.translate(x + 128, y + 256); g.rotate((R() - .5) * .07); g.fillStyle = bg; g.fillRect(-108, -228, 216, 456); g.fillStyle = dk ? '#e6dcc6' : '#3a2f27'; fit(a, 0, -150, 190, 74); fit(b, 0, 170, 190, 30, '600 $px Georgia'); g.globalAlpha = .6; for (let j = 0; j < 5; j++) { g.fillStyle = BG[(i + j * 2 + 1) % 8]; g.beginPath(); g.arc((R() - .5) * 120, (R() - .5) * 150, 20 + R() * 45, 0, 7); g.fill(); } g.globalAlpha = 1; g.restore(); stains(g, 1, 1, 0, 0, 1); g.globalCompositeOperation = 'destination-out'; for (let j = 0; j < 4; j++) { g.beginPath(); const px = x + 20 + R() * 216, py = y + (R() < .5 ? 25 : 480); g.moveTo(px - 50, py); g.lineTo(px + 45, py - 20); g.lineTo(px + 10, py + (py > y + 250 ? -60 : 60)); g.fill(); } g.globalCompositeOperation = 'source-over'; });
  const T = ['بيروت', 'YALLA', 'صباحو', 'KHALAS', 'حبيبي', 'NO PARKING (ironic)', 'شو هالحكي', 'HI MOM'], K = ['#1d1d1f', '#7c2f2a', '#2e4f5c', '#e6e0d2', '#4a3d5c', '#1d1d1f', '#8a6a2c', '#35503b']; T.forEach((t, i) => { const x = (i % 4) * 512 + 256, y = 1024 + (i >> 2) * 512 + 256; g.save(); g.translate(x, y); g.rotate(-.06 + R() * .1); g.globalAlpha = .85; g.lineJoin = 'round'; let s = 230; do { g.font = `900 ${s}px Lalezar, Arial`; s -= 4; } while (g.measureText(t).width > 440); g.strokeStyle = K[(i + 3) % 8]; g.lineWidth = 20; if (i % 2) g.strokeText(t, 0, 0); g.fillStyle = K[i]; g.fillText(t, 0, 0); for (let j = 0; j < 7; j++) g.fillRect((R() - .5) * 360, 20, 4, 40 + R() * 110); g.restore(); }); return tex(c, true, false);
}
export function roofTile() { const [c, g] = canvas(256, 256), [b, k] = canvas(256, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = `hsl(${13 + R() * 9},${42 + R() * 14}%,${38 + R() * 15}%)`; g.fillRect(x * 32, y * 32, 32, 32); const q = k.createLinearGradient(x * 32, 0, x * 32 + 32, 0); q.addColorStop(0, '#000'); q.addColorStop(.5, '#fff'); q.addColorStop(1, '#000'); k.fillStyle = q; k.fillRect(x * 32, y * 32, 32, 32); g.fillStyle = 'rgba(30,8,4,.5)'; g.fillRect(x * 32, y * 32 + 27, 32, 5); g.fillRect(x * 32, y * 32, 3, 32); k.fillStyle = 'rgba(0,0,0,.6)'; k.fillRect(x * 32, y * 32 + 27, 32, 5); } return { map: tex(c), normalMap: tex(normalFrom(b, 3), false) }; }
/** Wrought iron: thin bars with scrolls between them and a belly of curls. */
export function railTexture() { const [c, g] = canvas(512, 320); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 320); g.strokeStyle = '#fff'; g.lineCap = 'round'; const sp = (x, y, r, d) => { g.beginPath(); for (let i = 0; i <= 22; i++) { const t = i / 22 * 8, q = r * (1 - i / 26); g.lineTo(x + Math.cos(t * d + 1.57) * q, y + Math.sin(t * d + 1.57) * q); } g.stroke(); }; for (let k = 0; k < 4; k++) { const x = k * 128; g.lineWidth = 8; for (const o of [0, 64]) { g.beginPath(); g.moveTo(x + o + 1, 4); g.lineTo(x + o + 1, 316); g.stroke(); } g.lineWidth = 6; for (const o of [32, 96]) { const s = o < 64 ? 1 : -1; sp(x + o - 2 * s, 92, 24, s); sp(x + o + 2 * s, 222, 24, -s); g.beginPath(); g.moveTo(x + o + 14 * s, 76); g.bezierCurveTo(x + o + 20 * s, 150, x + o - 20 * s, 160, x + o - 14 * s, 238); g.stroke(); } } g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 16); g.fillRect(0, 34, 512, 7); g.fillRect(0, 272, 512, 7); g.fillRect(0, 302, 512, 14); return tex(c, false); }
