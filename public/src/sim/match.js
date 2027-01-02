// The rules of a match. Pure state + step(inputs): no graphics, no clock, no Math.random,
// so the same code can later run on a server for online play.
import { clamp, hyp, rng, wrap } from './util.js';
import { WORLD as W, LAYOUT, PROP_TYPES, SHOPS } from './world.js';
import { CARS, CAR_IDS, PARKED, BARRIER } from './cars.js';
import { makeBody, drive, hitWalls, hitCars, fwd, speed } from './physics.js';
import { makeBrain, DRIVERS, aiInput } from './ai.js';

export const DT = 1 / 60;
export const RULES = { rain: .87, // grip on a wet road
  dmg: .34, wall: .22, maxHit: 48, wreckStays: 22, lastLegs: 34, burnDown: 1.25, desperate: 1.35, resetWait: 4, closing: 420, tokensPerWreck: 5, coinGap: 62, coinBack: 20, repairTime: 4, repairHeal: 60, repairWait: 14, priceStart: 3, priceStep: 2, boostPrice: 3, order: 6, nosee: 8, spin: 10, hackFrom: 45, hackTo: 85, hackWarn: 2, hackReach: 11, creditTime: 7, aiVsHuman: .8 };

/** opts: {seed, players:[{car, human?, name?, color}]} */
export function createMatch(opts) {
  const R = rng(opts.seed ?? 1), L = LAYOUT, order = L.spawns.map((_, i) => i);
  // Everybody starts in the same part of town: one place at random, then the places around it.
  const mid = L.spawns[Math.floor(R() * order.length)], far = i => hyp(L.spawns[i].x - mid.x, (L.spawns[i].z - mid.z) * 1.6); order.sort((a, b) => far(a) - far(b)); order.length = Math.min(order.length, opts.players.length + 4);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const m = { t: 0, R, grip: opts.rain ? RULES.rain : 1, cars: [], parked: [], byId: {}, coins: [], coinT: 1, events: [], clouds: [], melons: [], orders: [], over: false, winner: null, shops: SHOPS.map(s => ({ ...s, user: null, ready: 0, progress: 0 })), props: L.props.map(p => ({ ...p, g: W.at(p.x, p.z), alive: true })) };
  let bot = Math.floor(R() * DRIVERS.length);
  opts.players.forEach((p, i) => {
    const spec = CARS[p.car], s = L.spawns[order[i % order.length]], brain = p.human ? null : makeBrain(bot++);
    const c = { id: 'c' + i, car: p.car, spec, human: !!p.human, name: p.name || (brain ? brain.who.name : 'You'), color: p.color ?? i, b: makeBody(spec, s.x, s.z, s.h, W.at(s.x, s.z)), hp: 100, tokens: 0, charge: .35, active: null, dead: false, brain,
      lastHitBy: null, lastHitT: -99, repairs: 0, repairing: false, blind: 0, nextDrop: 0, hooked: null, wrecks: 0, dealt: 0, zones: { front: 0, rear: 0, left: 0, right: 0 }, boostHeld: false, powerHeld: false, place: 0, wallT: -9, crit: false, last: 0, wheels: [55, 55, 55, 55], lost: 0, broken: {} };
    m.cars.push(c); m.byId[c.id] = c;
  });
  L.parked.forEach((p, i) => { const c = { id: 'p' + i, parked: true, spec: PARKED, v: p.v, b: makeBody(PARKED, p.x, p.z, p.h, W.at(p.x, p.z)), hp: 60, dead: false, zones: { front: 0, rear: 0, left: 0, right: 0 } }; c.rest = true; m.parked.push(c); m.byId[c.id] = c; });
  L.coins.forEach(([x, z, y, ramp, g]) => m.coins.push({ x, z, y, g: g ?? W.at(x, z), up: g != null ? 1 + (W.deckAt(x, z, .3, g + .5)?.d.id ?? 0) : 0 /* which bridge: a bolt on the bridge next door is a long way round */, ramp, air: ramp >= 0, on: ramp >= 0, at: 0, n: ramp >= 0 ? 2 : 1 }));
  lightCoins(m, true);
  m.hack = { state: 'wait', at: RULES.hackFrom + R() * (RULES.hackTo - RULES.hackFrom), x: 0, z: 0, g: 0, mx: 0, mz: 0, by: null, until: 0, caught: [] };
  m.price = c => RULES.priceStart + c.repairs * RULES.priceStep;
  m.alive = () => m.cars.filter(c => !c.dead);
  m.step = inputs => step(m, inputs || {});
  return m;
}
/** Bolts light up all over the map, never two close together: any hiding place may be next that has no lit or freshly emptied one nearby. A new one never appears in front of a car. */
function lightCoins(m, start) {
  const on = m.coins.filter(c => (c.on || c.at) && !c.drop), A = m.cars.filter(c => !c.dead), off = m.coins.filter(c => !c.on && !c.drop && !c.at && !c.air && (start || A.every(q => hyp(c.x - q.b.x, c.z - q.b.z) > 25)));
  for (let i = off.length - 1; i > 0; i--) { const j = Math.floor(m.R() * (i + 1)); [off[i], off[j]] = [off[j], off[i]]; }
  for (const k of off) if (on.every(c => hyp(c.x - k.x, c.z - k.z) > RULES.coinGap || c.up !== k.up || Math.abs(c.g - k.g) > 2.5)) { k.on = true; on.push(k); }
}
/** g: how high the road is where it happened. */
const emit = (m, type, d) => m.events.push({ type, t: m.t, g: (d.a || d.id) && m.byId[d.a || d.id] ? m.byId[d.a || d.id].b.g : 0, ...d });
const level = (a, b, k = 2.5) => Math.abs(a.g - b.g) < k; // on the same road, not above or below it

const zoneOf = (c, l) => { const a = l[0] / c.spec.hl, b = l[1] / c.spec.hw; return Math.abs(a) >= Math.abs(b) * .96 ? (a > 0 ? 'front' : 'rear') : b > 0 ? 'right' : 'left'; };
const ZONE = { front: .5, rear: 1, left: 1.3, right: 1.3 };

/** Throws a car through the air, away from something. Light cars go furthest. */
function fling(m, o, dx, dz, k, up) {
  if (o.gone || o.block || m.t - (o.flungT ?? -9) < .45) return false; o.flungT = m.t; const l = hyp(dx, dz) || 1, q = clamp(1700 / o.spec.mass, .6, 1.15), b = o.b; if (o.hooked || o.hookedBy) release(m, o);
  o.rest = false; b.vx += dx / l * k * q; b.vz += dz / l * k * q; b.vy = up * (.7 + q * .3); b.y += .05; b.w += (m.R() - .5) * 8; b.vr += (m.R() < .5 ? -1 : 1) * up * (.35 + m.R() * .5) * q; b.vp += (m.R() - .5) * 2; b.stun = Math.max(b.stun, .7); return true;
}
/** Everything loose around a point flies away. */
function blow(m, c, x, z, r, v) { m.props.forEach((p, i) => { if (!p.alive || p.t === 'tree' || !level(p, c.b)) return; const dx = p.x - x, dz = p.z - z, d = hyp(dx, dz); if (d > r) return; p.alive = false; emit(m, 'prop', { id: c.id, i, kind: p.t, g: p.g, x: p.x, z: p.z, vx: dx / (d || 1) * v, vz: dz / (d || 1) * v, tokens: 0, blown: 1 }); }); }

/** look: how hard the crash was for the eyes, when that is more than what it costs. */
export function damage(m, c, amount, by, zone, l, dir, cause, look = 0) {
  if (c.dead || c.block || amount <= 0) return;
  if (c.active === 'stop' && by && by !== c && cause === 'ram' && zone !== 'front') { if (!by.parked) { emit(m, 'bounce', { id: c.id, by: by.id, x: c.b.x, z: c.b.z, stop: 1 }); fling(m, by, by.b.x - c.b.x, by.b.z - c.b.z, 9, 8); damage(m, by, amount * 1.25, c, 'front', [by.spec.hl, 0], [-Math.cos(by.b.h), -Math.sin(by.b.h)], 'stop'); } return; }
  if (c.active === 'hook') amount *= 1.5; if (c.active === 'nosee') return; if (c.active === 'spin' && cause === 'ram') amount *= .45;
  if (c.active === 'shield' && cause !== 'father') { if (by && by !== c && !by.parked) { emit(m, 'bounce', { id: c.id, by: by.id, x: c.b.x, z: c.b.z }); fling(m, by, by.b.x - c.b.x, by.b.z - c.b.z, 15, 8); damage(m, by, amount * .9, c, 'front', [by.spec.hl, 0], [-Math.cos(by.b.h), -Math.sin(by.b.h)], 'father'); } return; }
  if (by && by.active === 'assist') { amount *= 1.4; if (cause === 'ram' && amount > 7 && fling(m, c, c.b.x - by.b.x, c.b.z - by.b.z, 7, 6)) emit(m, 'smash', { id: c.id, by: by.id, x: c.b.x, z: c.b.z }); } if (m.closed) amount *= 1.5;
  if (by && !c.parked && !by.parked) { c.lastHitBy = by.id; c.lastHitT = m.t; }
  if (by && by.brain && c.human) amount *= RULES.aiVsHuman;
  amount = Math.min(amount, RULES.maxHit); const taken = Math.min(c.crit ? c.last : c.hp, amount); if (c.crit) c.last -= taken; else c.hp -= taken;
  if (zone) c.zones[zone] += amount;
  if (l && c.wheels && !c.spec.bike && amount > 1.5) { // wheels near the hit bend, then leave. Two always stay, so the car can limp on.
    [[1, -1], [1, 1], [-1, -1], [-1, 1]].forEach(([a, b], i) => { const d = hyp(l[0] - a * c.spec.hl * .62, l[1] - b * c.spec.hw); if (d > 1.5 || c.wheels[i] <= 0) return; c.wheels[i] -= amount * (1.5 - d) * 1.1; if (c.wheels[i] <= 0) { if (c.lost >= 2) c.wheels[i] = 6; else { c.wheels[i] = 0; c.lost++; emit(m, 'wheel', { id: c.id, i, dir }); } } });
  }
  if (c.broken) { // hard hits break what sits behind the panel, and that changes how the car drives
    const Z = c.zones, snap = k => { if (!c.broken[k]) { c.broken[k] = 1; emit(m, 'broke', { id: c.id, part: k }); } };
    if (zone === 'front' && Z.front > 34) snap('radiator'); if (zone === 'rear' && Z.rear > 16) snap('exhaust'); if (zone === 'rear' && Z.rear > 36) snap('gearbox');
    if (!c.broken.steering && zone && Math.min(c.wheels[0], c.wheels[1]) < 24) { snap('steering'); c.broken.steering = c.wheels[0] < c.wheels[1] ? -1 : 1; }
  }
  if (by && by !== c && !by.parked && !c.parked) by.dealt += taken;
  emit(m, 'damage', { id: c.id, by: by ? by.id : null, amount, zone, l, dir, cause, look: Math.max(amount, look) });
  if (c.parked) { if (c.hp <= 0) wreck(m, c, by); return; }
  if (c.crit) { if (c.last <= 0) wreck(m, c, by); }
  else if (c.hp <= 0) { c.crit = true; c.hp = 0; c.last = RULES.lastLegs; emit(m, 'lastLegs', { id: c.id, by: by ? by.id : null }); }
}
function wreck(m, c, by) {
  c.dead = true; c.deadT = m.t; c.hp = 0; release(m, c); for (const s of m.shops) if (s.user === c.id) s.user = null; c.repairing = false;
  c.b.vy = 6.5; c.b.vr = (m.R() - .5) * 7; c.b.vp = (m.R() - .5) * 3; c.b.y = .05;
  if (c.parked) { emit(m, 'wreckParked', { id: c.id }); return; }
  let k = by && by !== c && !by.parked ? by : m.t - c.lastHitT < RULES.creditTime ? m.byId[c.lastHitBy] : null; if (k === c) k = null;
  c.place = m.alive().length + 1;
  if (k) { k.wrecks++; k.tokens += RULES.tokensPerWreck; }
  for (let i = 0; i < Math.min(6, c.tokens); i++) { const a = i * 1.05 + m.R(), x = c.b.x + Math.cos(a) * 3, z = c.b.z + Math.sin(a) * 3; if (W.dist(x, z, c.b.g + .5) > .6) m.coins.push({ x, z, y: 1, g: W.at(x, z, c.b.g + .5), on: true, n: 1, drop: true }); }
  if (m.hack.by === c.id && m.hack.state === 'held') dropPhone(m, c.b.x, c.b.z, c.b.g);
  c.tokens = 0; emit(m, 'wreck', { id: c.id, by: k ? k.id : null });
  const left = m.alive(); if (left.length <= 1 && !m.over) { m.over = true; m.winner = left[0] ? left[0].id : c.id; if (left[0]) left[0].place = 1; emit(m, 'over', { winner: m.winner }); }
}
function release(m, c) { if (c.hooked) { const o = m.byId[c.hooked]; if (o) o.hookedBy = null; c.hooked = null; } if (c.hookedBy) { const o = m.byId[c.hookedBy]; if (o) { o.hooked = null; o.active = null; } c.hookedBy = null; } c.active = null; }

function nearest(m, c, r, los) {
  let best = null, bd = r;
  for (const o of m.cars) { if (o === c || o.dead || !level(o.b, c.b, 4)) continue; const d = hyp(o.b.x - c.b.x, o.b.z - c.b.z); if (d < bd && (!los || W.clear(c.b.x, c.b.z, o.b.x, o.b.z, .2, c.b.g, o.b.g))) { bd = d; best = o; } }
  return best;
}
export const RANGE = { hook: 17, horn: 16, order: 34, spin: 5.2 };
/** Who would get a delivery now: the nearest first, also round the corner. */
export const hungry = (m, c) => m.cars.filter(o => o !== c && !o.dead && level(o.b, c.b, 7) && hyp(o.b.x - c.b.x, o.b.z - c.b.z) < RANGE.order).sort((p, q) => hyp(p.b.x - c.b.x, p.b.z - c.b.z) - hyp(q.b.x - c.b.x, q.b.z - c.b.z));
/** Who the power would hit right now; the screen uses it to mark the target. */
export function powerTarget(m, c) { return c.spec.power === 'hook' ? nearest(m, c, RANGE.hook, true) : null; }

function usePower(m, c) {
  if (c.charge < 1 || c.active || c.repairing) return;
  const p = c.spec.power, t = powerTarget(m, c);
  if (p === 'hook' && !t || p === 'horn' && !nearest(m, c, RANGE.horn, false) || p === 'order' && !hungry(m, c).length) { emit(m, 'noTarget', { id: c.id }); return; }
  c.charge = 0; c.active = p; c.until = m.t + c.spec.duration;
  if (p === 'hook') { release(m, t); c.active = p; c.hooked = t.id; t.hookedBy = c.id; t.b.vy = 4.5; t.b.y += .05; c.rope = Math.max(5, hyp(t.b.x - c.b.x, t.b.z - c.b.z)); }
  if (p === 'horn') for (const o of [...m.cars, ...m.parked]) { // everybody nearby takes off, light cars furthest
    if (o === c || o.gone || !level(o.b, c.b, 4)) continue; const dx = o.b.x - c.b.x, dz = o.b.z - c.b.z, d = hyp(dx, dz) || 1; if (d > RANGE.horn) continue;
    fling(m, o, dx, dz, 29 - d * .9, 9 - d * .25); if (!o.dead && !o.parked) { o.lastHitBy = c.id; o.lastHitT = m.t; damage(m, o, 7, c, null, null, [dx / d, dz / d], 'horn'); }
  }
  if (p === 'horn') blow(m, c, c.b.x, c.b.z, 11, 15);
  if (p === 'spin') { c.dir = speed(c.b) > 4 && c.b.vx * Math.cos(c.b.h) + c.b.vz * Math.sin(c.b.h) > 0 ? Math.atan2(c.b.vz, c.b.vx) : c.b.h; c.turn = m.R() < .5 ? -1 : 1; c.swept = {}; }
  if (p === 'stop') { blow(m, c, c.b.x, c.b.z, 6, 9); for (const o of m.cars) { const d = hyp(o.b.x - c.b.x, o.b.z - c.b.z); if (o !== c && !o.dead && level(o.b, c.b) && d < 7 && d > c.spec.hl + o.spec.hw + .6) fling(m, o, o.b.x - c.b.x, o.b.z - c.b.z, 7, 5); } }
  if (p === 'checkpoint') { // four blocks side by side across the road, where there is room for them
    const [fx, fz] = fwd(c.b), d = c.spec.hl + 2.4, all = [...m.cars, ...m.parked]; m.blockN ??= 0;
    for (const s of [-3.6, -1.2, 1.2, 3.6]) { const x = c.b.x - fx * d - fz * s, z = c.b.z - fz * d + fx * s; if (W.dist(x, z, c.b.g + .5) < .5 || all.some(o => o !== c && !o.gone && level(o.b, c.b) && hyp(o.b.x - x, o.b.z - z) < o.spec.hw + 1)) continue; const k = { id: 'b' + m.blockN++, parked: true, block: true, owner: c.id, rest: true, end: m.t + 7, spec: BARRIER, b: makeBody(BARRIER, x, z, c.b.h + Math.PI / 2 + (m.R() - .5) * .16, W.at(x, z, c.b.g + .5)), hp: 1, dead: false, zones: {} }; m.parked.push(k); m.byId[k.id] = k; emit(m, 'block', { id: k.id }); }
    for (const o of m.cars) { const x = o.b.x - (c.b.x - fx * d), z = o.b.z - (c.b.z - fz * d); if (o !== c && !o.dead && level(o.b, c.b) && hyp(x, z) < 8) { fling(m, o, -fx, -fz, 9, 6.5); o.lastHitBy = c.id; o.lastHitT = m.t; } }
  }
  emit(m, 'power', { id: c.id, power: p, target: t ? t.id : null });
}

/** Puts a jammed car back on its wheels at the nearest open spot. */
function reset(m, c) {
  c.resetT = m.t; const b = c.b; let spot = null;
  for (let r = 4.5; r < 27 && !spot; r += 3) for (let i = 0; i < 8 && !spot; i++) { const a = i * .785 + b.h, [x, z, y] = W.openAt(b.x + Math.cos(a) * r, b.z + Math.sin(a) * r, b.g + .5); if (W.dist(x, z, y + .5) > 1.75 && [...m.cars, ...m.parked].every(o => o === c || o.gone || Math.abs(o.b.g - y) > 3 || hyp(o.b.x - x, o.b.z - z) > 6)) spot = [x, z, y]; }
  if (!spot) return; [b.x, b.z, b.g] = spot; b.rise = 0; b.vx = b.vz = b.w = b.roll = b.pitch = b.vr = b.vp = b.roof = 0; b.y = 1.1; b.vy = 0;
  let bd = 0; for (let i = 0; i < 16; i++) { const h = i * .3927; let t = 0; while (t < 50 && W.dist(b.x + Math.cos(h) * t, b.z + Math.sin(h) * t, b.g + .5) > 1.6) t++; if (t > bd) { bd = t; b.h = h; } }
  emit(m, 'reset', { id: c.id });
}

/** How a car answers to its driver, with everything that is broken on it. Online, every browser runs this too, to guess ahead. */
export function handle(m, c, inp) {
  if (c.dead) c.b.tractionMul = .45; if (c.active === 'stop') inp = { ...inp, throttle: 0, hand: 1 };
  const top = c.active === 'spin' && !c.dead; if (top) { // a spinning top: the stick says where it travels, the car just turns
    const t = c.brain && m.byId[c.brain.target], robot = c.brain || c.far, turn = t && !t.dead ? clamp(wrap(Math.atan2(t.b.z - c.b.z, t.b.x - c.b.x) - c.dir) * 3, -1, 1) : robot ? 0 : inp.steer, go = robot ? 1 : inp.throttle; c.dir = wrap(c.dir + turn * 2.6 * DT);
    if (!c.b.air && !c.b.roof) { const v = go > .1 ? 15 : go < -.1 ? 3 : 9, k = Math.min(1, DT * 5); c.b.vx += (Math.cos(c.dir) * v - c.b.vx) * k; c.b.vz += (Math.sin(c.dir) * v - c.b.vz) * k; c.b.w = c.turn * 11; c.b.stun = Math.max(c.b.stun, .05); } inp = { throttle: 0, steer: 0, hand: 1, power: inp.power }; }
  c.throttle = inp.throttle; c.hand = inp.hand; c.steerIn = inp.steer;
  // A battered car is slower and pulls towards its missing wheel, but it always drives.
  const hurt = (1 - Math.min(.16, c.zones.front * .0016)) * (1 - c.lost * .07) * (c.crit ? .9 : 1) * (c.broken.radiator ? .9 : 1), pull = (c.broken.steering || 0) * .05 + ((c.wheels[1] <= 0) - (c.wheels[0] <= 0)) * .07 + ((c.wheels[3] <= 0) - (c.wheels[2] <= 0)) * .03; if (!c.dead) c.b.tractionMul = (1 - c.lost * .1) * m.grip;
  if (pull && speed(c.b) > 2) inp = { ...inp, steer: clamp(inp.steer + pull, -1, 1) };
  const land = drive(c.b, inp, DT, (c.hookedBy ? .3 : c.blind > 0 ? .55 : 1) * (c.broken.gearbox ? .8 : 1) * hurt * (c.active === 'smoke' || c.active === 'nosee' ? 1.5 : c.active === 'hook' ? 1.3 : 1), hurt * (c.active === 'smoke' ? 1.2 : c.active === 'nosee' ? 1.12 : 1), W); if (top && !c.b.air) c.b.slip = 7; return land;
}
/** What a crash does to the two cars besides the push: a moment without control, and a flight for the lighter or the surprised one. */
export function knock(a, b, h) {
  const pa = Math.max(0, h.va), pb = Math.max(0, h.vb), sh = pa + pb > .5 ? pa / (pa + pb) : .5, tm = a.spec.mass + b.spec.mass;
  if (h.v > 5) { a.b.stun = Math.max(a.b.stun, a.dead ? 0 : .08 + h.v * .010 * (1 - sh) * 2); b.b.stun = Math.max(b.b.stun, .08 + h.v * .010 * sh * 2); }
  // Big hits throw the lighter or the surprised car into the air.
  for (const [me, ot, l, mine, sg] of [[a, b, h.la, sh, -1], [b, a, h.lb, 1 - sh, 1]]) {
    const kick = (h.v - 13) * (ot.spec.mass / tm) * (1.5 - mine); if (kick <= 0 || me.b.y > .4) continue;
    const [fx, fz] = fwd(me.b), side = (-fz * h.nx + fx * h.nz) * sg, along = (fx * h.nx + fz * h.nz) * sg;
    me.b.vy += Math.min(8.5, kick * .62); me.b.y = Math.max(me.b.y, .03); me.b.vr += side * Math.min(9, kick * .72) * (1.6 / (me.spec.ht * .5 + .6)); me.b.vp += along * Math.min(2.2, kick * .16);
  }
}
/** One moment of the tow truck's chain. */
export function tug(c, o) {
  const [fx, fz] = fwd(c.b);
  const ax = c.b.x - fx * c.spec.hl, az = c.b.z - fz * c.spec.hl; let dx = o.b.x - ax, dz = o.b.z - az; const d = hyp(dx, dz) || 1; dx /= d; dz /= d;
  c.rope = Math.max(4, c.rope - DT * 7);
  if (d > c.rope) { // a stiff rope: pull both ends, mostly the victim
    const rel = (o.b.vx - c.b.vx) * dx + (o.b.vz - c.b.vz) * dz, pull = Math.min(26, (d - c.rope) * 9 + Math.max(0, rel)) , tm = o.b.invM + c.b.invM, a = o.b.invM / tm, k = c.b.invM / tm;
    o.b.vx -= dx * pull * a * .5; o.b.vz -= dz * pull * a * .5; c.b.vx += dx * pull * k * .18; c.b.vz += dz * pull * k * .18; o.b.stun = Math.max(o.b.stun, .12); const v = speed(o.b); if (v > 26) { o.b.vx *= 26 / v; o.b.vz *= 26 / v; }
  }
}

function powers(m, c) {
  const [fx, fz] = fwd(c.b), tail = c.spec.hl + 1.2, firm = c.active === 'stop' && m.t < c.until ? .06 : c.active === 'nosee' ? .1 : 1; if (c.spec.power === 'stop' || c.spec.power === 'nosee') { c.b.invM = firm / c.spec.mass; c.b.invI = firm * 12 / (c.spec.mass * 1.25 * 4 * (c.spec.hl ** 2 + c.spec.hw ** 2)); if (firm < .1 && !c.b.air) { c.b.vx *= .7; c.b.vz *= .7; c.b.w *= .7; } }
  if (c.active === 'smoke' && m.t > c.nextDrop) { c.nextDrop = m.t + .16; const k = { x: c.b.x - fx * tail, z: c.b.z - fz * tail, g: c.b.g, r: 4, end: m.t + 6, by: c.id }; m.clouds.push(k); emit(m, 'cloud', { x: k.x, z: k.z, g: k.g }); }
  if (c.active === 'melons' && m.t > c.nextDrop) { c.nextDrop = m.t + .22; const v = m.R.range(-5, 5); m.melonN = (m.melonN || 0) + 1; const r = m.melonN % 4 === 2 ? 1.2 : .6; m.melons.push({ n: m.melonN, r, g: c.b.g, x: c.b.x - fx * (tail + r), z: c.b.z - fz * (tail + r), vx: c.b.vx * .35 - fx * 3 - fz * v, vz: c.b.vz * .35 - fz * 3 + fx * v, end: m.t + 13, by: c.id }); emit(m, 'melon', { id: c.id }); }
  if (c.active === 'spin') { // everybody within reach of the tail gets it once in a while
    for (const o of m.cars) { if (o === c || o.dead || !level(o.b, c.b) || m.t < (c.swept[o.id] || 0)) continue; const dx = o.b.x - c.b.x, dz = o.b.z - c.b.z, d = hyp(dx, dz) || 1; if (d > RANGE.spin + o.spec.hl * .35) continue; c.swept[o.id] = m.t + .8; if (fling(m, o, dx - dz * c.turn * .7, dz + dx * c.turn * .7, 15, 7.5)) { emit(m, 'whip', { id: o.id, by: c.id, x: o.b.x, z: o.b.z }); damage(m, o, RULES.spin, c, null, null, [dx / d, dz / d], 'spin'); } }
    for (const o of m.parked) if (!o.gone && !o.block && level(o.b, c.b) && hyp(o.b.x - c.b.x, o.b.z - c.b.z) < RANGE.spin) fling(m, o, o.b.x - c.b.x, o.b.z - c.b.z, 9, 5);
    if (m.t > c.nextDrop) { c.nextDrop = m.t + .15; blow(m, c, c.b.x, c.b.z, 3.8, 12); } }
  if (c.active === 'order' && m.t > c.nextDrop) { // a box for each of the nearest three, then again. It lands where they are going to be.
    c.nextDrop = m.t + .3; const L = hungry(m, c).slice(0, 3); if (L.length) { c.orderN = (c.orderN || 0) + 1; const o = L[c.orderN % L.length], d = hyp(o.b.x - c.b.x, o.b.z - c.b.z), T = .45 + d * .016, x = o.b.x + o.b.vx * T * .9, z = o.b.z + o.b.vz * T * .9; m.orders.push({ n: c.orderN, by: c.id, to: o.id, x0: c.b.x - fx * c.spec.hl * .7, z0: c.b.z - fz * c.spec.hl * .7, y0: c.b.g + c.b.y + 1.7, x1: x, z1: z, t0: m.t, T, x: c.b.x, y: 0, z: c.b.z }); emit(m, 'toss', { id: c.id }); } }
  if (c.active === 'assist' && m.t > (c.nextDodge || 0) && !c.b.air && !c.hookedBy) for (const o of m.cars) {
    if (o === c || o.gone || !level(o.b, c.b)) continue; const rx = o.b.x - c.b.x, rz = o.b.z - c.b.z, ux = o.b.vx - c.b.vx, uz = o.b.vz - c.b.vz, vv = ux * ux + uz * uz; if (vv < 36 || speed(o.b) < speed(c.b) * .6) continue; // your own ram is not an emergency
    const t = -(rx * ux + rz * uz) / vv, qx = rx + ux * t, qz = rz + uz * t; if (t < 0 || t > .5 || hyp(qx, qz) > 3) continue;
    const room = s => W.dist(c.b.x - fz * s * 5, c.b.z + fx * s * 5, c.b.g + .5); let s = qx * -fz + qz * fx > 0 ? -1 : 1; if (hyp(qx, qz) < 1.3) s = room(1) > room(-1) ? 1 : -1; else if (W.dist(c.b.x - fz * s * 4, c.b.z + fx * s * 4, c.b.g + .5) < 1.2) s = -s; c.b.vx += -fz * s * 11; c.b.vz += fx * s * 11; c.b.vy = 7; c.b.y += .04; c.b.vr = s * 9.9; /* one full roll in the air */ c.nextDodge = m.t + .7; emit(m, 'dodge', { id: c.id, by: o.id, s }); break;
  }
  if (c.active === 'hook') {
    const o = m.byId[c.hooked];
    if (!o || o.dead) release(m, c);
    else tug(c, o);
  }
  if (c.active === 'spin' && m.t > c.until && m.t < c.until + .9 && Math.abs(wrap(c.b.h - c.dir)) > .25) return; // one more turn, until the nose points where it is going
  if (c.active && m.t > c.until) { if (c.active === 'spin') { const v = Math.max(speed(c.b), 15); c.b.h = c.dir; c.b.w = 0; c.b.stun = 0; if (!c.b.air) { c.b.vx = Math.cos(c.dir) * v; c.b.vz = Math.sin(c.dir) * v; } } const was = c.active, o = was === 'hook' && m.byId[c.hooked]; release(m, c); if (o && !o.dead) { const v = speed(o.b); o.flungT = -9; fling(m, o, v > 3 ? o.b.vx : -fx, v > 3 ? o.b.vz : -fz, 17, 8); emit(m, 'sling', { id: o.id, by: c.id }); damage(m, o, 6, c, null, null, [0, 0], 'sling'); } emit(m, 'powerEnd', { id: c.id, power: was }); }
}

/** The street furniture a car could touch soon. Looked up again after every 15 metres, because there are more than a thousand pieces. */
function around(m, c) { const b = c.b, n = c.near; if (n && n.props === m.props && hyp(b.x - n.x, b.z - n.z) < 15) return n.list; c.near = { x: b.x, z: b.z, props: m.props, list: m.props.filter(p => p.alive && Math.abs(p.x - b.x) < 21 && Math.abs(p.z - b.z) < 21) }; return c.near.list; }

function step(m, inputs) {
  m.events.length = 0; m.t += DT; const bodies = [...m.cars, ...m.parked].filter(c => !c.gone);
  if (!m.blockT || m.t > m.blockT) { m.blockT = m.t + .4; m.blockers = bodies.filter(c => c.dead || c.parked).map(c => [c.b.x, c.b.z, c.b.g]); }
  for (const k of m.parked) if (k.block && m.t > k.end) { k.gone = true; emit(m, 'unblock', { id: k.id, x: k.b.x, z: k.b.z }); } if (m.parked.some(k => k.block && k.gone)) m.parked = m.parked.filter(k => !k.block || !k.gone);
  for (const c of bodies) if (c.dead && m.t - c.deadT > RULES.wreckStays) { c.gone = true; emit(m, 'towed', { id: c.id }); }
  for (const c of m.cars) {
    if (c.gone) continue; const idle = { throttle: 0, steer: 0, hand: 1 };
    let inp = c.dead ? idle : c.brain ? aiInput(m, c, DT) : { ...idle, hand: 0, ...inputs[c.id] };
    if (!c.dead) {
      if (c.crit && !c.repairing) { c.last -= RULES.burnDown * DT; if (c.last <= 0) { wreck(m, c, null); continue; } }
      c.charge = Math.min(1, c.charge + (c.active ? 0 : DT / c.spec.cooldown));
      if (inp.power && !c.powerHeld) usePower(m, c); c.powerHeld = !!inp.power;
      if (inp.boost && !c.boostHeld && c.charge < 1 && !c.active && c.tokens >= RULES.boostPrice) { c.tokens -= RULES.boostPrice; c.charge = 1; emit(m, 'boost', { id: c.id }); } c.boostHeld = !!inp.boost; if (inp.hack) useHack(m, c);
      powers(m, c);
      // Whatever the reason, nobody stays stuck: four seconds of pedal without getting anywhere, and the neighbours lift you out.
      if (Math.abs(inp.throttle) < .2 || c.repairing || c.hookedBy || c.active === 'stop' || c.b.roof || hyp(c.b.x - (c.sx ?? 1e9), c.b.z - (c.sz ?? 1e9)) > 3.4) { c.sx = c.b.x; c.sz = c.b.z; c.stuckT = 0; } else if ((c.stuckT += DT) > 4) { c.stuckT = 0; c.sx = 1e9; inp = { ...inp, reset: 1 }; }
      if (inp.reset && m.t - (c.resetT ?? -9) > RULES.resetWait && !c.hookedBy) reset(m, c);
c.blind = Math.max(0, c.blind - DT); for (const k of m.clouds) if (k.by !== c.id && level(k, c.b) && hyp(k.x - c.b.x, k.z - c.b.z) < k.r + 1) { if (c.blind <= 0) emit(m, 'blind', { id: c.id, by: k.by }); c.blind = .9; }
      if (c.blind > 0 && c.brain) inp = { throttle: .55, steer: Math.sin(m.t * 2.3 + c.color * 2) * .8, hand: 0, power: 0 };
      for (const k of m.melons) if ((k.by !== c.id || m.t > k.end - 11.5) && c.b.y < 1 && !k.hit && level(k, c.b, 1.6)) { const dx = k.x - c.b.x, dz = k.z - c.b.z, co = Math.cos(c.b.h), si = Math.sin(c.b.h), lx = dx * co + dz * si, lz = -dx * si + dz * co; if (Math.abs(lx) > c.spec.hl + k.r * .8 || Math.abs(lz) > c.spec.hw + k.r * .8) continue; k.hit = true; const big = k.r > 1; c.b.slick = 1.1; if (k.by !== c.id) fling(m, c, -dx, -dz, big ? 7 : 2, big ? 8 : 4.2); c.b.w += (m.R() < .5 ? -1 : 1) * (big ? 7 : 5); emit(m, 'splat', { id: c.id, g: k.g, x: k.x, z: k.z, by: k.by, big }); if (k.by !== c.id) damage(m, c, big ? 11 : 6, m.byId[k.by], Math.abs(lx) > c.spec.hl * .7 ? (lx > 0 ? 'front' : 'rear') : lz > 0 ? 'right' : 'left', [clamp(lx, -c.spec.hl, c.spec.hl), clamp(lz, -c.spec.hw, c.spec.hw)], [0, 0], 'melon'); }
    }
    const land = handle(m, c, inp); if (c.b.jump) { c.b.jump = false; emit(m, 'jump', { id: c.id }); } if (c.b.block > 5) emit(m, 'wall', { id: c.id, v: c.b.block * .7, x: c.b.x + Math.cos(c.b.h) * c.spec.hl, z: c.b.z + Math.sin(c.b.h) * c.spec.hl, nx: 0, nz: 0 });
    if (land > 5) emit(m, 'land', { id: c.id, v: land });
  }
  for (const c of m.parked) if (!c.rest && !c.gone) { drive(c.b, { throttle: 0, steer: 0, hand: 1 }, DT, 1, 1, W); if (speed(c.b) < .15 && Math.abs(c.b.w) < .05 && c.b.y === 0 && !c.b.roof) { c.rest = true; c.b.vx = c.b.vz = c.b.w = 0; } }
  m.clouds = m.clouds.filter(k => k.end > m.t);
  for (const k of m.melons) { const f = Math.exp(-DT * .9); k.vx *= f; k.vz *= f; { const [a, b] = W.slope(k.x, k.z, k.g + .5); k.vx -= clamp(a, -.4, .4) * 9 * DT; k.vz -= clamp(b, -.4, .4) * 9 * DT; } /* melons roll downhill, as melons do */ const x = k.x + k.vx * DT, z = k.z + k.vz * DT; if (W.dist(x, z, k.g + .5) < .4) { const n = W.normal(x, z, k.g + .5), v = k.vx * n[0] + k.vz * n[1]; if (v < 0) { k.vx -= 1.6 * v * n[0]; k.vz -= 1.6 * v * n[1]; } } else { k.x = x; k.z = z; k.g = W.at(x, z, k.g + .5); } }
  m.melons = m.melons.filter(k => !k.hit && k.end > m.t);
  for (const k of m.orders) {
    const q = clamp((m.t - k.t0) / k.T, 0, 1), o = m.byId[k.to], g = o.b.g + o.b.y; if (!o.dead) { const a = DT * 5; k.x1 += clamp(o.b.x - k.x1, -a, a); k.z1 += clamp(o.b.z - k.z1, -a, a); } // hot food finds its way, a little
    k.x = k.x0 + (k.x1 - k.x0) * q; k.z = k.z0 + (k.z1 - k.z0) * q; k.y = k.y0 + (g + .8 - k.y0) * q + Math.sin(q * 3.1416) * (2.5 + k.T * 3); if (q < 1) continue;
    k.done = true; const by = m.byId[k.by]; emit(m, 'burst', { id: k.to, by: k.by, x: k.x, z: k.z, g: o.b.g });
    for (const c of m.cars) { if (c === by || c.dead || Math.abs(c.b.g - o.b.g) > 3) continue; const dx = c.b.x - k.x, dz = c.b.z - k.z, d = hyp(dx, dz); if (d > c.spec.hl + 1.6) continue; fling(m, c, dx + (k.x1 - k.x0) * .1, dz + (k.z1 - k.z0) * .1, 7, 6.5); c.b.slick = Math.max(c.b.slick, .7); damage(m, c, RULES.order, by, null, null, [dx / (d || 1), dz / (d || 1)], 'order'); }
  }
  m.orders = m.orders.filter(k => !k.done);

  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
    const a = bodies[i], b = bodies[j]; if (a.rest && b.rest) continue;
    const h = hitCars(a.b, b.b); if (!h) continue; a.rest = b.rest = false; if (h.v < 1.2) continue;
    const blindOne = a.active === 'nosee' ? a : b.active === 'nosee' ? b : null, seen = blindOne === a ? b : a; if (blindOne && blindOne.active !== seen.active) { // "sorry, did not see you"
      if (fling(m, seen, seen.b.x - blindOne.b.x + blindOne.b.vx * .12, seen.b.z - blindOne.b.z + blindOne.b.vz * .12, 15, 7.5)) { const l = seen === a ? h.la : h.lb, s = seen === a ? -1 : 1; emit(m, 'sorry', { id: seen.id, by: blindOne.id, x: h.x, z: h.z }); emit(m, 'crash', { a: a.id, b: b.id, v: Math.max(8, h.v), x: h.x, z: h.z, nx: h.nx, nz: h.nz }); damage(m, seen, RULES.nosee, blindOne, zoneOf(seen, l), l, [h.nx * s, h.nz * s], 'nosee'); } continue; }
    const za = zoneOf(a, h.la), zb = zoneOf(b, h.lb), e = Math.pow(Math.max(0, h.v - 3), 1.28) * RULES.dmg, tm = a.spec.mass + b.spec.mass;
    // Whoever brings the speed gets the better of the crash. That is what makes a clean ram worth lining up.
    const pa = Math.max(0, h.va), pb = Math.max(0, h.vb), sh = pa + pb > .5 ? pa / (pa + pb) : .5;
    const push = (me, ot, zone, oz, mine) => e * (1.36 - .72 * mine) * (.55 + .9 * (ot.spec.mass / tm)) * ZONE[zone] * (oz === 'front' ? ot.spec.nose : .7) * (ot.crit ? RULES.desperate : 1) / me.spec.armor;
    const da = push(a, b, za, zb, sh), db = push(b, a, zb, za, 1 - sh);
    emit(m, 'crash', { a: a.id, b: b.id, v: h.v, x: h.x, z: h.z, nx: h.nx, nz: h.nz });
    knock(a, b, h);
    const da2 = h.v > 3 ? da : 0, db2 = h.v > 3 ? db : 0;
    const who = (o, me) => o.block && o.owner !== me.id ? m.byId[o.owner] : o; damage(m, a, da2, who(b, a), za, h.la, [h.nx * -1, h.nz * -1], 'ram'); damage(m, b, db2, who(a, b), zb, h.lb, [h.nx, h.nz], 'ram');
  }
  for (const c of bodies) {
    if (c.rest) continue; const h = hitWalls(c.b, W); if (!h || h.v < 2) continue;
    const co = Math.cos(c.b.h), si = Math.sin(c.b.h), dx = h.x - c.b.x, dz = h.z - c.b.z, l = [dx * co + dz * si, -dx * si + dz * co];
    emit(m, 'wall', { id: c.id, v: h.v, x: h.x, z: h.z, nx: h.nx, nz: h.nz });
    // Your own clumsiness is cheap. Being thrown into a wall by somebody else is not.
    const by = c.hookedBy ? m.byId[c.hookedBy] : m.t - c.lastHitT < 1.6 ? m.byId[c.lastHitBy] : null, k = c.hookedBy ? 1.7 : by ? .8 : RULES.wall;
    if (h.v > 5 && m.t - (c.wallT ?? -9) > .25) { c.wallT = m.t; const e = Math.pow(h.v - 4, 1.28) * RULES.dmg; damage(m, c, e * k / c.spec.armor, by, zoneOf(c, l), l, [h.nx, h.nz], 'wall', e * .85); }
  }
  for (const c of m.cars) {
    if (c.gone) continue; const co = Math.cos(c.b.h), si = Math.sin(c.b.h), v = speed(c.b);
    for (const p of around(m, c)) {
      if (!p.alive || Math.abs(p.g - c.b.g) > 1.7) continue; const dx = p.x - c.b.x, dz = p.z - c.b.z; if (dx > 5 || dx < -5 || dz > 5 || dz < -5) continue;
      const T = PROP_TYPES[p.t], lx = dx * co + dz * si, lz = -dx * si + dz * co;
      if (c.b.y < 1 && Math.abs(lx) < c.spec.hl + T.r * .8 && Math.abs(lz) < c.spec.hw + T.r * .8 && v > .8) {
        p.alive = false; const f = 1 - Math.min(.3, T.m / c.spec.mass); c.b.vx *= f; c.b.vz *= f; if (T.tokens && !c.dead) c.tokens += T.tokens;
        emit(m, 'prop', { id: c.id, i: m.props.indexOf(p), kind: p.t, g: p.g, x: p.x, z: p.z, vx: c.b.vx, vz: c.b.vz, tokens: c.dead ? 0 : T.tokens || 0 });
        if ((p.t === 'lamp' || p.t === 'tree') && v > 12) { const s = lx > 0 ? 1 : -1; damage(m, c, (v - 10) * .16 / c.spec.armor, null, lx > 0 ? 'front' : 'rear', [s * c.spec.hl, clamp(lz, -c.spec.hw * .8, c.spec.hw * .8)], [-s * co, -s * si], 'pole', (v - 8) * 1.1); }
      }
    }
    if (c.dead) continue;
    for (const k of m.coins) {
      if (!k.on || Math.abs(k.g - c.b.g) > 3.5) continue; const dx = k.x - c.b.x, dz = k.z - c.b.z; if (dx * dx + dz * dz > 16 || Math.abs(c.b.g + c.b.y + 1 - k.y - k.g) > (k.air ? 1.5 : 1.3) || Math.abs(dx * co + dz * si) > c.spec.hl + .5 || Math.abs(-dx * si + dz * co) > c.spec.hw + (k.air ? 1 : .55)) continue;
      k.on = false; c.tokens += k.n; emit(m, 'coin', { id: c.id, g: k.g, x: k.x, z: k.z, y: k.y, n: k.n, air: k.air }); if (!k.drop) k.at = m.t + (k.air ? 20 : RULES.coinBack);
    }
  }
  for (const k of m.coins) if (k.at && k.at < m.t) { k.at = 0; if (k.air) k.on = true; }
  if (m.t > m.coinT) { m.coinT = m.t + 1; lightCoins(m); }
  m.coins = m.coins.filter(k => k.on || !k.drop);
  for (const s of m.shops) shop(m, s);
  hack(m);
  return m.events;
}

/** mx, mz: the middle of the circle on the map. It tells you the corner, not the spot. */
function dropPhone(m, x, z, g) { const a = m.R() * 6.28; Object.assign(m.hack, { state: 'out', by: null, x, z, g, mx: x + Math.cos(a) * 11, mz: z + Math.sin(a) * 11 }); emit(m, 'phoneOut', { x, z, g }); }
/** One hacked phone per match. Whoever has it can blow up every car that is in a repair shop, after a short warning. */
function hack(m) {
  const H = m.hack, A = m.alive();
  if (m.closed && H.state !== 'armed' && H.state !== 'done') { H.state = 'done'; return; }
  if (H.state === 'wait' && m.t > H.at && A.length > 2) {
    const mid = m.R.pick(A).b, L = m.coins.filter(k => !k.drop && !k.air && hyp(k.x - mid.x, k.z - mid.z) < 240 && A.every(c => hyp(k.x - c.b.x, k.z - c.b.z) > 45)), k = L.length ? m.R.pick(L) : m.R.pick(m.coins.filter(q => !q.drop && !q.air)); dropPhone(m, k.x, k.z, k.g);
  } else if (H.state === 'out') {
    for (const c of A) if (Math.abs(c.b.g - H.g) < 2.5 && hyp(c.b.x - H.x, c.b.z - H.z) < c.spec.hl + .7) { H.state = 'held'; H.by = c.id; emit(m, 'phoneGot', { id: c.id }); break; }
  } else if (H.state === 'armed') {
    for (const s of m.shops) if (s.user && !H.caught.some(q => q[0] === s.user)) H.caught.push([s.user, s]);
    if (m.t < H.until) return; const by = m.byId[H.by]; let n = 0; H.state = 'done'; const gone = [];
    for (const [id, s] of H.caught) { const c = m.byId[id]; if (!c.dead && Math.abs(c.b.g - s.y) < 3 && hyp(c.b.x - s.x, c.b.z - s.z) < RULES.hackReach) gone.push([c, s]); }
    for (const [c, s] of gone) { if (m.over) break; if (c !== by) n++; c.lastHitBy = by.id; c.lastHitT = m.t; s.user = null; c.repairing = false; wreck(m, c, by); c.b.vy = 13; }
    for (const s of m.shops) { s.user = null; s.ready = Math.max(s.ready, m.t + 12); } for (const c of m.cars) c.repairing = false;
    emit(m, 'hackBoom', { id: by.id, n, shops: gone.map(q => m.shops.indexOf(q[1])) });
  }
}
/** Rivals standing in a repair shop right now. */
export const inRepair = (m, c) => m.shops.filter(s => s.user && s.user !== c.id).length;
function useHack(m, c) { const H = m.hack; if (H.state !== 'held' || H.by !== c.id || c.dead) return; H.state = 'armed'; H.until = m.t + RULES.hackWarn; H.caught = []; emit(m, 'hackArm', { id: c.id }); }

function shop(m, s) {
  if (m.t > RULES.closing && !s.user) { if (!m.closed) { m.closed = true; emit(m, 'closing', {}); } s.ready = 1e9; return; } // late in the match nobody gets saved any more
  const on = c => !c.dead && Math.abs(c.b.g - s.y) < 2.5 && hyp(s.x - c.b.x, s.z - c.b.z) < 3.4 && speed(c.b) < 2.2 && !c.b.roof;
  if (s.user) {
    const c = m.byId[s.user];
    if (!on(c)) { c.repairing = false; s.user = null; s.ready = m.t + 4; emit(m, 'repairStop', { id: c.id }); return; }
    const d = RULES.repairHeal / RULES.repairTime * DT; c.hp = Math.min(100, c.hp + d); if (c.crit && c.hp > 12) c.crit = false; s.progress += DT / RULES.repairTime; for (const z in c.zones) c.zones[z] *= 1 - DT * .5;
    if (s.progress >= 1 || c.hp >= 100) { c.repairing = false; s.user = null; s.ready = m.t + RULES.repairWait; c.wheels.fill(55); c.lost = 0; c.broken = {}; for (const z in c.zones) c.zones[z] = 0; emit(m, 'repairDone', { id: c.id }); }
    return;
  }
  if (s.ready > m.t) return;
  for (const c of m.cars) if (on(c) && c.hp < 95) {
    if (c.tokens < m.price(c)) { if (m.t - (c.poorT ?? -9) > 3) { c.poorT = m.t; emit(m, 'repairPoor', { id: c.id, price: m.price(c) }); } continue; }
    c.tokens -= m.price(c); c.repairs++; c.repairing = true; s.user = c.id; s.progress = 0; emit(m, 'repairStart', { id: c.id }); return;
  }
}
export { CARS, CAR_IDS };
