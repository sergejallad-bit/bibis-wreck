// A match that is really played on the server, seen from one browser. It looks like any other match to the screen: same
// fields, same step(), same events. Your own steering is answered at once: this copy drives every car a little ahead of
// what the server has said so far, with the same physics, and whenever the server speaks it starts again from there.
// The difference is not shown as a jump, but fades out.
import { createMatch, handle, knock, tug, DT } from '../sim/match.js';
import { makeBody, drive, hitWalls, hitCars, speed } from '../sim/physics.js';
import { WORLD as W, PROP_TYPES } from '../sim/world.js';
import { BARRIER } from '../sim/cars.js';
import { clamp, hyp, wrap } from '../sim/util.js';
import { HISTORY, HOLD, LISTS, apply, round } from './wire.js';

const IDLE = { throttle: 0, steer: 0, hand: 1 }, NONE = round({}), FAR = 9, LONGEST = 45, STALL = 50;
const pose = b => ({ x: b.x, z: b.z, Y: b.g + b.y, h: b.h, roll: b.roll, pitch: b.pitch });

/** start: {seed, rain, cast, you, tick}. send(from, inputs) passes steering to the server. */
export function createMirror(start, send) {
  const m = createMatch({ seed: start.seed, rain: start.rain, players: start.cast.map((p, i) => ({ ...p, name: 'c' + i === start.you ? 'You' : p.name })) }), me = m.byId[start.you], past = new Array(HISTORY).fill(null);
  m.mine = start.you; m.online = true; m.tick = start.tick + 8; m.known = null; m.rate = 1; m.frozen = false; m.ended = false; m.hit = new Map();
  m.stats = { fixes: 0, off: [], mine: [], late: 0, lead: 0, jumps: 0 };
  let queue = [], fresh = null, out = [], outFrom = 0, lead = 0, margins = [], lists = {};
  for (const c of m.cars) { c.s = { ...c.b }; c.o = null; c.inp = IDLE; c.firm = 1; c.far = c !== me; }
  for (const c of m.parked) { c.s = { ...c.b }; c.home = { ...c.b }; c.restHome = true; c.o = null; }

  /** What the server sends, in order. */
  m.take = q => { if (queue.length > 900) queue = []; queue.push(q); };
  Object.defineProperty(m, 'waiting', { get: () => queue.length });

  // ---------- one step of driving, for everybody. quiet: has been shown before ----------
  function advance(tick, quiet, age) {
    const P = m.near || [], all = [...m.cars, ...P].filter(c => !c.gone), key = tick & (HISTORY - 1);
    for (const c of m.cars) {
      if (c.gone) continue; const b = c.b; c.b = c.s; let i = c.dead ? IDLE : c === me ? past[key]?.i || NONE : c.inp; if (c !== me && !c.dead && age > 14) i = { ...i, steer: i.steer * .5 };
      if (!c.dead && c.hooked && m.byId[c.hooked] && !m.byId[c.hooked].dead) { const o = m.byId[c.hooked], q = o.b; o.b = o.s; tug(c, o); o.b = q; }
      const land = handle(m, c, i); c.s.jump = false; if (c === me && !quiet && !c.dead) { if (land > 5) say('land', { id: c.id, v: land }); if (c.s.block > 5) say('wall', { id: c.id, v: c.s.block * .7, x: c.s.x + Math.cos(c.s.h) * c.spec.hl, z: c.s.z + Math.sin(c.s.h) * c.spec.hl, nx: 0, nz: 0 }); } c.b = b;
    }
    for (const c of P) if (!c.rest) { drive(c.s, IDLE, DT, 1, 1, W); c.moved = true; }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j], dx = a.s.x - b.s.x, dz = a.s.z - b.s.z; if (dx * dx + dz * dz > 90 || (a.rest && b.rest)) continue; const h = hitCars(a.s, b.s); if (!h) continue; a.rest = b.rest = false; if (h.v < 1.2) continue;
      const qa = a.b, qb = b.b; a.b = a.s; b.b = b.s; if ((a.active === 'nosee') === (b.active === 'nosee')) knock(a, b, h); a.b = qa; b.b = qb;
      if (!quiet && (a === me || b === me) && !me.dead) say('crash', { a: a.id, b: b.id, v: h.v, x: h.x, z: h.z, nx: h.nx, nz: h.nz });
    }
    for (const c of all) { if (c.rest) continue; const h = hitWalls(c.s, W); if (h && h.v >= 2 && c === me && !quiet && !me.dead) say('wall', { id: c.id, v: h.v, x: h.x, z: h.z, nx: h.nx, nz: h.nz }); }
    if (me && !me.dead) { if (quiet) { const k = past[key]?.slow; if (k) { me.s.vx *= k; me.s.vz *= k; } } else furniture(key); }
  }
  /** Chairs and lamp posts fly when you touch them, not when the server has heard about it. */
  function furniture(key) {
    const c = me, b = c.s, v = speed(b); if (v < .8 || b.y > 1) return; if (!m.around || hyp(b.x - m.around.x, b.z - m.around.z) > 15) m.around = { x: b.x, z: b.z, L: m.props.map((p, i) => [p, i]).filter(([p]) => p.alive && Math.abs(p.x - b.x) < 22 && Math.abs(p.z - b.z) < 22) };
    const co = Math.cos(b.h), si = Math.sin(b.h); for (const [p, i] of m.around.L) { if (!p.alive || Math.abs(p.g - b.g) > 1.7) continue; const dx = p.x - b.x, dz = p.z - b.z, T = PROP_TYPES[p.t]; if (Math.abs(dx * co + dz * si) > c.spec.hl + T.r * .8 || Math.abs(-dx * si + dz * co) > c.spec.hw + T.r * .8) continue;
      p.alive = false; const f = 1 - Math.min(.3, T.m / c.spec.mass); b.vx *= f; b.vz *= f; if (past[key]) past[key].slow = (past[key].slow || 1) * f; m.events.push({ type: 'prop', t: m.t, id: c.id, i, kind: p.t, g: p.g, x: p.x, z: p.z, vx: b.vx, vz: b.vz, tokens: 0, guess: 1 }); } }
  /** Something happened to you that the server will also report: show it now, and not a second time. */
  const keyOf = e => e.type + (e.type === 'crash' ? (e.a === m.mine ? e.b : e.a) : '');
  function say(type, d) { const e = { type, t: m.t, g: me.s.g, guess: 1, ...d }, k = keyOf(e); m.hit.set(k, m.tick); m.events.push(e); }
  function told(e) { const k = keyOf(e), at = m.hit.get(k); return (e.type === 'crash' ? e.a === m.mine || e.b === m.mine : (e.type === 'wall' || e.type === 'land') && e.id === m.mine) && at != null && m.tick - at < 45; }

  // ---------- starting again from what the server says ----------
  function rebase(S) {
    const was = new Map(); for (const c of [...m.cars, ...(m.near || [])]) was.set(c, pose(c.s)); const jump = m.jumped; m.jumped = null;
    for (const q of S.cars) { const c = m.cars[q.i]; Object.assign(c.s, q.b); c.inp = q.inp; c.hp = q.hp; c.last = q.last; c.charge = q.charge; c.blind = q.blind; if (c.active === 'spin') c.dir = c.dir0; c.b.invM = c.s.invM = c.firm / c.spec.mass; c.b.invI = c.s.invI = c.firm * 12 / (c.spec.mass * 1.25 * 4 * (c.spec.hl ** 2 + c.spec.hw ** 2)); }
    for (const q of S.moved) { const c = m.byId[q.id]; if (c) { Object.assign(c.home, q.b); c.restHome = speed(q.b) < .01 && !q.b.y && !q.b.roof; c.moved = true; } }
    m.near = m.parked.filter(c => !c.gone && (c.moved || m.cars.some(k => !k.gone && Math.abs(k.s.x - c.home.x) < 45 && Math.abs(k.s.z - c.home.z) < 45)));
    for (const c of m.near) { if (!was.has(c)) was.set(c, pose(c.s)); if (c.moved) { Object.assign(c.s, c.home); c.moved = false; } c.rest = c.restHome; }
    m.known = S.tick; for (let t = S.tick + 1; t <= m.tick; t++) advance(t, true, t - S.tick);
    for (const [c, p] of was) { const s = c.s, O = c.o || { x: 0, z: 0, Y: 0, h: 0, roll: 0, pitch: 0 }; if (jump?.has(c.id)) { c.o = null; continue; } const ex = p.x - s.x, ez = p.z - s.z, e = hyp(ex, ez); if (!c.parked && !c.dead) { const L = c === me ? m.stats.mine : m.stats.off; if (L.length < 20000) L.push(e); } O.x += ex; O.z += ez; O.Y += p.Y - s.g - s.y; O.h = wrap(O.h + p.h - s.h); O.roll = wrap(O.roll + p.roll - s.roll); O.pitch = wrap(O.pitch + p.pitch - s.pitch); c.o = hyp(O.x, O.z) > FAR || Math.abs(O.Y) > 5 ? null : O; }
    m.stats.fixes++; m.stats.lead = m.tick - S.tick; pace(S.margin);
  }
  /** Keeps this copy just far enough ahead that steering reaches the server in time, whatever the connection does. */
  function pace(margin) {
    if (m.ended) { m.rate = 1; return; } margins.push(margin - lead); if (margins.length > 26) margins.shift(); const L = [...margins].sort((a, b) => a - b), low = L[Math.min(L.length - 1, L.length > 12 ? 2 : 0)] + lead, want = HOLD + 1 - low; if (margin < 1) m.stats.late++;
    const ahead = m.tick - m.known, room = LONGEST - ahead; if (want > 7 || want < -24 || (m.tick < 0 && Math.abs(want) > 2)) { const n = clamp(Math.round(want), -ahead, Math.max(0, room)); if (n) { for (let i = 1; i <= n; i++) keep(m.tick + i, past[m.tick & (HISTORY - 1)]?.i || NONE); m.tick += n; lead += n; m.stats.jumps++; } m.rate = 1; }
    else m.rate = 1 + (want > 0 && room <= 0 ? 0 : clamp(want * .012, -.03, .06));
  }
  function keep(tick, i) { past[tick & (HISTORY - 1)] = { i, slow: 0 }; if (!out.length) outFrom = tick; else if (tick !== outFrom + out.length) { flush(); outFrom = tick; } out.push(i); }
  const flush = m.flush = () => { if (out.length && !m.ended && me) for (let k = 0; k < out.length; k += 40) send(outFrom + k, out.slice(k, k + 40)); out = []; };

  /** Melons and flying boxes: where they will be by now, judging by the last two messages. */
  function loose() { for (const k of LISTS) { const L = lists[k]; if (!L) continue; const d = (m.tick - L.tick) * DT; for (const q of L.v) { const o = q.off; q.o.x = q.x + q.ux * d + o[0]; q.o.z = q.z + q.uz * d + o[1]; if (q.y != null) q.o.y = q.y + q.uy * d + o[2]; for (let i = 0; i < 3; i++) o[i] *= .86; } m[k] = L.v.map(q => q.o); } }
  function setList(k, v, tick) { const old = new Map((lists[k]?.v || []).map(q => [q.key, q])), dt = (tick - (lists[k]?.tick ?? tick)) * DT, ahead = (m.tick - tick) * DT; lists[k] = { tick, v: v.map(o => { const key = o.by + '|' + o.n, p = old.get(key), ux = p && dt > 0 ? (o.x - p.x) / dt : o.vx || 0, uz = p && dt > 0 ? (o.z - p.z) / dt : o.vz || 0, uy = p && dt > 0 && o.y != null ? (o.y - p.y) / dt : 0, off = p ? [p.o.x - o.x - ux * ahead, p.o.z - o.z - uz * ahead, o.y != null ? p.o.y - o.y - uy * ahead : 0] : [0, 0, 0]; return { key, x: o.x, y: o.y, z: o.z, ux, uy, uz, off, o: { ...o } }; }) }; }

  function setBlocks(v) { const ids = new Set(v.map(q => q[0])); for (const [id, owner, end, x, z, h, g] of v) if (!m.byId[id]) { const b = makeBody(BARRIER, x, z, h, g), k = { id, parked: true, block: true, owner, end, spec: BARRIER, b, s: { ...b }, home: { ...b }, restHome: true, rest: true, hp: 1, dead: false, zones: {}, o: null }; m.parked.push(k); m.byId[id] = k; } for (const k of m.parked) if (k.block && !ids.has(k.id)) k.gone = true; m.parked = m.parked.filter(k => !k.block || !k.gone); m.near = (m.near || []).filter(k => !k.gone); }
  function change(q, silent) {
    for (const [k, v] of q.c || []) { if (k === 'blocks') setBlocks(v); else if (LISTS.includes(k)) setList(k, v, q.t); else apply(m, k, v); }
    for (const e of q.e || []) { if (e.type === 'prop') { const p = m.props[e.i]; if (!p.alive) { if (e.tokens && e.id === m.mine) m.events.push({ ...e, again: 1 }); continue; } p.alive = false; } else if (e.type === 'reset') (m.jumped ||= new Set()).add(e.id); if (!silent && !told(e)) m.events.push(e); }
    if (q.props) for (const i of q.props) m.props[i].alive = false;
  }

  function show() {
    const k = Math.exp(-DT * 11); for (const c of [...m.cars, ...(m.near || [])]) { if (c.gone) continue; const b = c.b, s = c.s, O = c.o; Object.assign(b, s); if (!O) continue; b.x += O.x; b.z += O.z; b.h = wrap(s.h + O.h); b.roll = s.roll + O.roll; b.pitch = s.pitch + O.pitch; const g = W.at(b.x, b.z, s.g + .6); if (s.y < .02 && Math.abs(O.Y) < .5) { b.g = g; b.y = 0; } else { b.g = g; b.y = Math.max(0, s.g + s.y + O.Y - g); }
      O.x *= k; O.z *= k; O.Y *= k; O.h *= k; O.roll *= k; O.pitch *= k; if (Math.abs(O.x) + Math.abs(O.z) + Math.abs(O.Y) + Math.abs(O.h) + Math.abs(O.roll) + Math.abs(O.pitch) < .002) c.o = null; }
  }

  m.step = inputs => {
    m.events.length = 0; for (const q of queue) if (q.cars) fresh = q; else change(q); queue = [];
    if (fresh && fresh.tick > m.tick) m.tick = fresh.tick; // far behind: a page that slept
    m.frozen = !m.ended && m.known != null && !fresh && m.tick - m.known > STALL; if (m.frozen) { show(); return m.events; }
    m.tick++; lead += m.rate - 1; m.t = Math.max(0, m.tick * DT); keep(m.tick, me && !me.dead ? round(inputs?.[m.mine] || NONE) : NONE);
    if (m.tick > 0) advance(m.tick, false, 99); if (fresh) { const S = fresh; fresh = null; rebase(S); } loose(); show(); return m.events;
  };
  /** Joining a match that is already running: everything that happened so far. */
  if (start.now) { change(start.now, true); if (start.now.cars) { fresh = start.now.cars; for (const q of fresh.cars) { const c = m.cars[q.i]; Object.assign(c.s, q.b); Object.assign(c.b, q.b); } for (const q of fresh.moved) { const c = m.byId[q.id]; if (c) for (const k of ['s', 'b', 'home']) Object.assign(c[k], q.b); } } }
  return m;
}
