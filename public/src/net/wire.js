// What travels between the server and the browsers of a private room. Used by both sides, so there is one truth about it.
// Every 3 steps the server sends where all cars are (small numbers, packed) and, when something changed, a list of changes and events.
import { clamp, wrap } from '../sim/util.js';

/** Steps a second: the match runs 5% faster than the clock on the wall, as it does alone. */
export const TPS = 63, EVERY = 3, HOLD = 1, PAUSE = 2 * TPS, HISTORY = 128;
export const MSG = { input: 1, cars: 2 };
/** Lists of loose things in a match that the screen draws. Every thing needs n and by, or k, to be told apart. */
export const LISTS = ['melons', 'orders'];

const A = v => wrap(v), BODY = [['g', 100], ['y', 200], ['h', 10000, A], ['vx', 400], ['vz', 400], ['w', 1500], ['vy', 500], ['pitch', 10000, A], ['roll', 10000, A], ['vp', 800], ['vr', 800], ['rise', 800], ['steer', 30000], ['stun', 8000], ['roof', 8000], ['slick', 8000]];
const SIZE = 8 + BODY.length * 2, CAR = SIZE + 9;
function putBody(d, o, b) { d.setFloat32(o, b.x); d.setFloat32(o + 4, b.z); o += 8; for (const [k, s, f] of BODY) { d.setInt16(o, clamp(Math.round((f ? f(b[k]) : b[k]) * s), -32767, 32767)); o += 2; } return o; }
function getBody(d, o, b) { b.x = d.getFloat32(o); b.z = d.getFloat32(o + 4); o += 8; for (const [k, s] of BODY) { b[k] = d.getInt16(o) / s; o += 2; } b.air = b.y > .02 || b.vy > .05; return o; }

/** margin: how many steps too early (or, below 1, too late) this player's steering arrives. It is filled in per player. */
export function packCars(m, tick, moved) {
  const d = new DataView(new ArrayBuffer(10 + m.cars.length * CAR + moved.length * (2 + SIZE))); d.setUint8(0, MSG.cars); d.setInt32(1, tick); let mask = 0; m.cars.forEach((c, i) => { if (!c.gone) mask |= 1 << i; }); d.setUint16(6, mask); d.setUint16(8, moved.length); let o = 10;
  for (const c of m.cars) { if (c.gone) continue; o = putBody(d, o, c.b); d.setInt8(o, Math.round((c.throttle || 0) * 100)); d.setInt8(o + 1, Math.round((c.steerIn || 0) * 100)); d.setUint8(o + 2, c.hand ? 1 : 0); d.setUint16(o + 3, Math.round(Math.max(0, c.hp) * 600)); d.setUint16(o + 5, Math.round(Math.max(0, c.last) * 600)); d.setUint8(o + 7, c.charge >= 1 ? 255 : Math.floor(c.charge * 254)); d.setUint8(o + 8, Math.round(c.blind * 200)); o += 9; }
  for (const c of moved) { d.setUint16(o, (c.block ? 0x8000 : 0) | +c.id.slice(1)); o = putBody(d, o + 2, c.b); }
  return new Uint8Array(d.buffer, 0, o);
}
export const setMargin = (bytes, n) => { const c = bytes.slice(); c[5] = clamp(Math.round(n), -100, 100) & 255; return c; };
export function readCars(buf) {
  const d = new DataView(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength), S = { tick: d.getInt32(1), margin: d.getInt8(5), cars: [], moved: [] }, mask = d.getUint16(6), n = d.getUint16(8); let o = 10;
  for (let i = 0; i < 16; i++) { if (!(mask >> i & 1)) continue; const b = {}; o = getBody(d, o, b); S.cars.push({ i, b, inp: { throttle: d.getInt8(o) / 100, steer: d.getInt8(o + 1) / 100, hand: d.getUint8(o + 2) }, hp: d.getUint16(o + 3) / 600, last: d.getUint16(o + 5) / 600, charge: d.getUint8(o + 7) / 255, blind: d.getUint8(o + 8) / 200 }); o += 9; }
  for (let i = 0; i < n; i++) { const k = d.getUint16(o), b = {}; o = getBody(d, o + 2, b); S.moved.push({ id: (k & 0x8000 ? 'b' : 'p') + (k & 0x7fff), b }); } return S;
}

const BTN = ['hand', 'power', 'boost', 'hack', 'reset'];
/** The server hears the same rounded steering that the browser used for itself. */
export const round = i => { const o = { throttle: Math.round(clamp(+i.throttle || 0, -1, 1) * 100) / 100, steer: Math.round(clamp(+i.steer || 0, -1, 1) * 100) / 100 }; for (const k of BTN) o[k] = i[k] ? 1 : 0; return o; };
export function packInputs(from, list) { const d = new DataView(new ArrayBuffer(6 + list.length * 3)); d.setUint8(0, MSG.input); d.setInt32(1, from); d.setUint8(5, list.length); list.forEach((i, k) => { const o = 6 + k * 3; d.setInt8(o, Math.round(i.throttle * 100)); d.setInt8(o + 1, Math.round(i.steer * 100)); d.setUint8(o + 2, BTN.reduce((s, b, j) => s | (i[b] ? 1 << j : 0), 0)); }); return new Uint8Array(d.buffer); }
/** Null when the message makes no sense. */
export function readInputs(buf) { if (buf.byteLength < 6) return null; const d = new DataView(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength), n = d.getUint8(5); if (d.getUint8(0) !== MSG.input || buf.byteLength !== 6 + n * 3) return null; const L = []; for (let k = 0; k < n; k++) { const o = 6 + k * 3, i = { throttle: clamp(d.getInt8(o) / 100, -1, 1), steer: clamp(d.getInt8(o + 1) / 100, -1, 1) }, b = d.getUint8(o + 2); BTN.forEach((q, j) => { i[q] = b >> j & 1; }); L.push(i); } return { from: d.getInt32(1), list: L }; }

// ---------- the slow part: everything that only changes now and then ----------
const r = (v, k = 100) => Math.round(v * k) / k, CARF = {
  tokens: c => c.tokens, active: c => c.active, until: c => r(c.until || 0), repairs: c => c.repairs, repairing: c => c.repairing, dead: c => c.dead, deadT: c => r(c.deadT || 0), gone: c => !!c.gone, place: c => c.place, wrecks: c => c.wrecks, dealt: c => Math.round(c.dealt), crit: c => c.crit, lost: c => c.lost, hooked: c => c.hooked, hookedBy: c => c.hookedBy || null, broken: c => c.broken, name: c => c.name, human: c => c.human,
  zones: c => ({ front: r(c.zones.front, 2), rear: r(c.zones.rear, 2), left: r(c.zones.left, 2), right: r(c.zones.right, 2) }), wheels: c => c.wheels.map(v => r(v, 1) || (v > 0 ? 1 : 0)), firm: c => r(c.b.invM * c.spec.mass), dir0: c => (c.active === 'spin' ? r(c.dir, 1000) : 0), turn: c => c.turn || 0,
}, MATCHF = {
  closed: m => !!m.closed, over: m => m.over, winner: m => m.winner, shops: m => m.shops.map(s => [s.user, r(Math.min(s.ready, 1e6), 10)]), coins: m => m.coins.flatMap((k, i) => (k.on && !k.drop ? [i] : [])), drops: m => m.coins.filter(k => k.drop).map(k => [r(k.x), r(k.z), k.y, r(k.g), k.n]),
  hack: m => ({ state: m.hack.state, x: r(m.hack.x), z: r(m.hack.z), g: r(m.hack.g), mx: r(m.hack.mx), mz: r(m.hack.mz), by: m.hack.by, until: r(m.hack.until), caught: m.hack.caught.map(q => [q[0], m.shops.indexOf(q[1])]) }),
  blocks: m => m.parked.filter(k => k.block && !k.gone).map(k => [k.id, k.owner, r(k.end), r(k.b.x), r(k.b.z), r(k.b.h, 1000), r(k.b.g)]), wrecks: m => m.parked.filter(k => k.dead).map(k => [k.id, !!k.gone]),
};
/** Every slow fact as text, to see what is new. */
export function facts(m) { const F = new Map(); for (const k in MATCHF) F.set(k, JSON.stringify(MATCHF[k](m))); for (const k of LISTS) F.set(k, JSON.stringify(m[k].map(plain))); for (const c of m.cars) for (const k in CARF) F.set(c.id + '.' + k, JSON.stringify(CARF[k](c)) ?? 'null'); return F; }
const plain = o => { const q = {}; for (const k in o) { const v = o[k]; if (typeof v === 'number') q[k] = r(v); else if (typeof v === 'string' || typeof v === 'boolean') q[k] = v; } return q; };
/** [[name, value], ...] as JSON text: what changed between two lists of facts. */
export function changes(was, now) { const L = []; for (const [k, v] of now) if (was.get(k) !== v) L.push(`["${k}",${v}]`); return '[' + L.join() + ']'; }
/** Writes one fact into a match. Returns what the screen may want to know about: nothing, mostly. */
export function apply(m, k, v) {
  const d = k.indexOf('.'); if (d > 0) { const c = m.byId[k.slice(0, d)], f = k.slice(d + 1); if (!c) return; if (f === 'firm') { c.b.invM = v / c.spec.mass; c.b.invI = v * 12 / (c.spec.mass * 1.25 * 4 * (c.spec.hl ** 2 + c.spec.hw ** 2)); c.firm = v; } else if (f === 'dir0') c.dir = c.dir0 = v; else if (f !== 'name' || c.id !== m.mine) c[f] = v; if (f === 'hooked' && v) { const o = m.byId[v]; c.rope = Math.max(5, Math.hypot(o.b.x - c.b.x, o.b.z - c.b.z)); } return; }
  if (k === 'shops') v.forEach(([u, t], i) => { m.shops[i].user = u; m.shops[i].ready = t; });
  else if (k === 'coins') { const on = new Set(v); m.coins.forEach((q, i) => { if (!q.drop) q.on = on.has(i); }); }
  else if (k === 'drops') m.coins = m.coins.filter(q => !q.drop).concat(v.map(([x, z, y, g, n]) => ({ x, z, y, g, n, on: true, drop: true })));
  else if (k === 'hack') Object.assign(m.hack, v, { caught: v.caught.map(q => [q[0], m.shops[q[1]]]) });
  else if (k === 'wrecks') for (const [id, gone] of v) { const c = m.byId[id]; if (c) { c.dead = true; c.gone = gone; c.hp = 0; } }
  else m[k] = v;
}
export const tidy = (k, v) => (typeof v === 'number' ? (Math.abs(v) > 1e9 ? 1e9 : Math.round(v * 1000) / 1000) : v);
