// Small maths helpers shared by the rules and the graphics. No browser or three.js code in sim/.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const hyp = Math.hypot;
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
/** Seeded random numbers, so that a match can be replayed exactly from its seed and inputs. */
export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
}
