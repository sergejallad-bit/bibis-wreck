// Driving with two thumbs. Slider: the left one steers wherever it lands, the right one works the pedals.
// Circle: the left one does it all, like a remote control: up is gas, down is brake and then reverse, sideways steers.
import { spot, VW, VH } from './device.js';
export const thumbs = { steer: 0, gas: 0, brake: 0, drift: 0, power: 0, boost: 0, reset: 0, hack: 0, go: 0, keep: 0 };
/** Taps too short to last until the next step of the game still count. */
export const taps = new Set();
const SPAN = 58, on = new Map(); let pad, knob, gasT = -1e9, circle = false, letAllGo = null;
const clip = (v, a, b) => Math.max(a, Math.min(b, v)), FULL = 62, EDGE = 1.2;
/** Slider with pedals, or everything with one finger in a circle. */
export function setStick(v) { circle = v; letAllGo?.(); document.documentElement.classList.toggle('stick', v); }
/**
 * Where a thumb stands in the circle, as right and down from -1 to 1, to driving. Steering looks at the sideways way only, never at
 * the angle, and starts softly: at full speed a small move is a small turn. Gas stays full in every turn, also with the thumb straight
 * left or right, until the thumb is clearly pulled down, and a thumb on its way straight down rolls without gas; back: whether it was pulled down a moment ago, so that the border does not flicker.
 */
export function stick(x, y, back = false) {
  const a = Math.abs(x), r = Math.hypot(x, y), down = y > (back ? .22 : .42);
  return { steer: a < .1 ? 0 : Math.sign(x) * Math.min(1, (a - .1) / .85) ** 1.6, go: down ? -clip((y - .1) / .5, .3, 1) : r < .2 || (y > .12 && a < y * 1.5) ? 0 : clip((r - .1) / .3, .3, 1), back: down };
}

/** el: the element holding the controls; tap: what the small buttons do. */
export function setupTouch(el, tap) {
  pad = el.querySelector('#wheel'); knob = pad.firstElementChild; const btn = [...el.querySelectorAll('[data-pedal]')];
  const under = (x, y) => { let best = null, bd = 1e9; for (const b of btn) { if (!b.offsetParent && getComputedStyle(b).position !== 'fixed') continue; const r = b.box; if (!r) continue; const d = Math.hypot(x - r[0], y - r[1]) / r[2]; if (d < 1.35 && d < bd) { bd = d; best = b; } } return best; };
  const measure = () => { for (const b of btn) { let x = b.offsetWidth / 2, y = b.offsetHeight / 2; for (let e = b; e && e !== document.body; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } b.box = b.offsetWidth ? [x, y, Math.max(b.offsetWidth, b.offsetHeight) / 2] : null; } };
  const show = () => { for (const k of ['gas', 'brake', 'drift', 'power', 'boost', 'reset', 'hack', 'keep']) thumbs[k] = 0; for (const t of on.values()) if (t.b) { thumbs[t.b.dataset.pedal] = 1; if (t.keep) thumbs.keep = 1; } if (thumbs.gas) gasT = Infinity; else if (gasT === Infinity) gasT = performance.now(); for (const b of btn) b.classList.toggle('held', !!thumbs[b.dataset.pedal]); };
  const turn = (t, x) => { if (Math.abs(x - t.x) > SPAN * 1.25) t.x = x - Math.sign(x - t.x) * SPAN * 1.25; const d = Math.max(-1, Math.min(1, (x - t.x) / SPAN)), a = Math.abs(d); thumbs.steer = a < .07 ? 0 : Math.sign(d) * ((a - .07) / .93) ** 1.25; knob.style.transform = `translateX(${d * SPAN}px)`; };
  const place = t => { pad.style.left = t.x + 'px'; pad.style.top = t.y + 'px'; pad.style.bottom = 'auto'; };
  // The middle is where the thumb landed. It follows a thumb that goes too far, each way on its own, so that going round the rim never moves "straight ahead".
  const roll = (t, x, y) => { t.x = clip(t.x, x - t.w * EDGE, x + t.e * EDGE); t.y = clip(t.y, y - t.s * EDGE, y + FULL * EDGE); const dx = x - t.x, dy = y - t.y, d = stick(clip(dx / (dx < 0 ? t.e : t.w), -1, 1), clip(dy / (dy < 0 ? FULL : t.s), -1, 1), t.back), k = Math.min(1, FULL / (Math.hypot(dx, dy) || 1)); t.back = d.back; thumbs.steer = d.steer; thumbs.go = d.go; place(t); pad.classList.toggle('back', d.go < 0); knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; };
  const rest = () => { thumbs.steer = thumbs.go = 0; pad.classList.remove('back'); knob.style.transform = ''; pad.style.left = pad.style.top = pad.style.bottom = ''; pad.classList.remove('held'); };
  // One thumb cannot hold Gas and Drift: Drift keeps the gas when that thumb comes straight from it. Otherwise it is a handbrake, like Space.
  const kept = b => b.dataset.pedal === 'drift' && performance.now() - gasT < 400;
  const move = (t, x, y) => (circle ? roll(t, x, y) : turn(t, x));
  el.addEventListener('pointerdown', e => { const act = e.target.closest('[data-tap]'); if (act) { tap[act.dataset.tap]?.(); e.preventDefault(); return; } e.preventDefault(); measure(); const [x, y] = spot(e), b = under(x, y); try { el.setPointerCapture(e.pointerId); } catch { /* a made-up finger in a test */ }
    if (b) { on.set(e.pointerId, { b, keep: kept(b) }); if (/power|boost|reset|hack/.test(b.dataset.pedal)) taps.add(b.dataset.pedal); show(); } else if (x < VW() * .5 && pad.offsetWidth && ![...on.values()].some(t => t.wheel)) { const t = { wheel: 1, x, y, e: clip(x - 8, 30, FULL), w: FULL, s: clip(VH() - y - 10, 30, FULL) }; on.set(e.pointerId, t); place(t); pad.classList.add('held'); move(t, x, y); } // near the edge of the glass there is less room, so less is enough
  });
  el.addEventListener('pointermove', e => { const t = on.get(e.pointerId); if (!t) return; const [x, y] = spot(e); if (t.wheel) move(t, x, y); else { const b = under(x, y); if (b && b !== t.b && /gas|brake|drift/.test(b.dataset.pedal) && /gas|brake|drift/.test(t.b.dataset.pedal)) { t.keep = b.dataset.pedal === 'drift' && t.b.dataset.pedal === 'gas'; t.b = b; show(); } } }); // a thumb may slide from one pedal to the next
  const up = e => { const t = on.get(e.pointerId); if (!t) return; on.delete(e.pointerId); if (t.wheel) rest(); else show(); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(k, up);
  return letAllGo = () => { on.clear(); taps.clear(); rest(); show(); };
}
