// Driving with two thumbs: the left one steers wherever it lands, the right one works the pedals.
import { spot, VW } from './device.js';
export const thumbs = { steer: 0, gas: 0, brake: 0, drift: 0, power: 0, boost: 0, reset: 0, hack: 0, keep: 0 };
/** Taps too short to last until the next step of the game still count. */
export const taps = new Set();
const SPAN = 58, on = new Map(); let pad, knob, gasT = -1e9;

/** el: the element holding the controls; tap: what the small buttons do. */
export function setupTouch(el, tap) {
  pad = el.querySelector('#wheel'); knob = pad.firstElementChild; const btn = [...el.querySelectorAll('[data-pedal]')];
  const under = (x, y) => { let best = null, bd = 1e9; for (const b of btn) { if (!b.offsetParent && getComputedStyle(b).position !== 'fixed') continue; const r = b.box; if (!r) continue; const d = Math.hypot(x - r[0], y - r[1]) / r[2]; if (d < 1.35 && d < bd) { bd = d; best = b; } } return best; };
  const measure = () => { for (const b of btn) { let x = b.offsetWidth / 2, y = b.offsetHeight / 2; for (let e = b; e && e !== document.body; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } b.box = b.offsetWidth ? [x, y, Math.max(b.offsetWidth, b.offsetHeight) / 2] : null; } };
  const show = () => { for (const k of ['gas', 'brake', 'drift', 'power', 'boost', 'reset', 'hack', 'keep']) thumbs[k] = 0; for (const t of on.values()) if (t.b) { thumbs[t.b.dataset.pedal] = 1; if (t.keep) thumbs.keep = 1; } if (thumbs.gas) gasT = Infinity; else if (gasT === Infinity) gasT = performance.now(); for (const b of btn) b.classList.toggle('held', !!thumbs[b.dataset.pedal]); };
  const turn = (t, x) => { if (Math.abs(x - t.x) > SPAN * 1.25) t.x = x - Math.sign(x - t.x) * SPAN * 1.25; const d = Math.max(-1, Math.min(1, (x - t.x) / SPAN)), a = Math.abs(d); thumbs.steer = a < .07 ? 0 : Math.sign(d) * ((a - .07) / .93) ** 1.25; knob.style.transform = `translateX(${d * SPAN}px)`; };
  const rest = () => { thumbs.steer = 0; knob.style.transform = ''; pad.style.left = pad.style.top = pad.style.bottom = ''; pad.classList.remove('held'); };
  // One thumb cannot hold Gas and Drift: Drift keeps the gas when that thumb comes straight from it. Otherwise it is a handbrake, like Space.
  const kept = b => b.dataset.pedal === 'drift' && performance.now() - gasT < 400;
  el.addEventListener('pointerdown', e => { const act = e.target.closest('[data-tap]'); if (act) { tap[act.dataset.tap]?.(); e.preventDefault(); return; } e.preventDefault(); measure(); const [x, y] = spot(e), b = under(x, y); try { el.setPointerCapture(e.pointerId); } catch { /* a made-up finger in a test */ }
    if (b) { on.set(e.pointerId, { b, keep: kept(b) }); if (/power|boost|reset|hack/.test(b.dataset.pedal)) taps.add(b.dataset.pedal); show(); } else if (x < VW() * .5 && pad.offsetWidth && ![...on.values()].some(t => t.wheel)) { const t = { wheel: 1, x }; on.set(e.pointerId, t); pad.style.left = x + 'px'; pad.style.top = y + 'px'; pad.style.bottom = 'auto'; pad.classList.add('held'); turn(t, x); } });
  el.addEventListener('pointermove', e => { const t = on.get(e.pointerId); if (!t) return; const [x, y] = spot(e); if (t.wheel) turn(t, x); else { const b = under(x, y); if (b && b !== t.b && /gas|brake|drift/.test(b.dataset.pedal) && /gas|brake|drift/.test(t.b.dataset.pedal)) { t.keep = b.dataset.pedal === 'drift' && t.b.dataset.pedal === 'gas'; t.b = b; show(); } } }); // a thumb may slide from one pedal to the next
  const up = e => { const t = on.get(e.pointerId); if (!t) return; on.delete(e.pointerId); if (t.wheel) rest(); else show(); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(k, up);
  return () => { on.clear(); taps.clear(); rest(); show(); };
}
