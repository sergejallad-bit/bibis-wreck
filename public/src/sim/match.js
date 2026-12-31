// The rules of a match. Pure state + step(inputs): no graphics, no clock, no Math.random,
// so the same code can later run on a server for online play.
import { clamp, hyp, rng } from './util.js';
import { WORLD as W, LAYOUT, PROP_TYPES, SHOPS, RAMPS } from './world.js';
import { CARS, CAR_IDS, PARKED } from './cars.js';
import { makeBody, drive, hitWalls, hitCars, fwd, speed } from './physics.js';
import { makeBrain, aiInput } from './ai.js';

export const DT = 1 / 60;
export const RULES = { dmg: .34, wall: .22, maxHit: 48, wreckStays: 22, lastLegs: 34, burnDown: 1.25, desperate: 1.35, resetWait: 4, tokensPerWreck: 5, coinCount: 26, coinBack: 14, repairTime: 4, repairHeal: 60, repairWait: 14, priceStart: 3, priceStep: 2, boostPrice: 3, creditTime: 7, aiVsHuman: .8 };

/** opts: {seed, players:[{car, human?, name?, color}]} */
export function createMatch(opts) {
  const R = rng(opts.seed ?? 1), L = LAYOUT, order = L.spawns.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const m = { t: 0, R, cars: [], parked: [], byId: {}, coins: [], events: [], slicks: [], over: false, winner: null, shops: SHOPS.map(s => ({ ...s, user: null, ready: 0, progress: 0 })), props: L.props.map(p => ({ ...p, alive: true })) };
  let bot = Math.floor(R() * 7);
  opts.players.forEach((p, i) => {
    const spec = CARS[p.car], s = L.spawns[order[i % order.length]], brain = p.human ? null : makeBrain(bot++);
    const c = { id: 'c' + i, car: p.car, spec, human: !!p.human, name: p.name || (brain ? brain.who.name : 'You'), color: p.color ?? i, b: makeBody(spec, s.x, s.z, s.h), hp: 100, tokens: 0, charge: .35, active: null, dead: false, brain,
      lastHitBy: null, lastHitT: -99, repairs: 0, repairing: false, swapped: 0, lured: null, hooked: null, wrecks: 0, dealt: 0, zones: { front: 0, rear: 0, left: 0, right: 0 }, boostHeld: false, powerHeld: false, place: 0, wallT: -9, crit: false, last: 0, wheels: [55, 55, 55, 55], lost: 0 };
    m.cars.push(c); m.byId[c.id] = c;
  });
  L.parked.forEach((p, i) => { const c = { id: 'p' + i, parked: true, spec: PARKED, v: p.v, b: makeBody(PARKED, p.x, p.z, p.h), hp: 60, dead: false, zones: { front: 0, rear: 0, left: 0, right: 0 } }; c.rest = true; m.parked.push(c); m.byId[c.id] = c; });
  L.coins.forEach(([x, z, y, ramp]) => m.coins.push({ x, z, y, ramp, air: ramp >= 0, on: ramp >= 0, at: 0, n: ramp >= 0 ? 2 : 1 }));
  for (let i = 0; i < RULES.coinCount; i++) lightCoin(m);
  m.price = c => RULES.priceStart + c.repairs * RULES.priceStep;
  m.alive = () => m.cars.filter(c => !c.dead);
  m.step = inputs => step(m, inputs || {});
  return m;
}
function lightCoin(m) { const off = m.coins.filter(c => !c.on && !c.drop && !c.air); if (off.length) m.R.pick(off).on = true; }
const emit = (m, type, d) => m.events.push({ type, t: m.t, ...d });

const zoneOf = (c, l) => { const a = l[0] / c.spec.hl, b = l[1] / c.spec.hw; return Math.abs(a) >= Math.abs(b) * .96 ? (a > 0 ? 'front' : 'rear') : b > 0 ? 'right' : 'left'; };
const ZONE = { front: .5, rear: 1, left: 1.3, right: 1.3 };

export function damage(m, c, amount, by, zone, l, dir, cause) {
  if (c.dead || amount <= 0) return;
  if (c.active === 'hook') amount *= 1.5;
  if (by && !c.parked && !by.parked) { c.lastHitBy = by.id; c.lastHitT = m.t; }
  if (by && by.brain && c.human) amount *= RULES.aiVsHuman;
  amount = Math.min(amount, RULES.maxHit); const taken = Math.min(c.crit ? c.last : c.hp, amount); if (c.crit) c.last -= taken; else c.hp -= taken;
  if (zone) c.zones[zone] += amount;
  if (l && c.wheels && amount > 1.5) { // wheels near the hit bend, then leave. Two always stay, so the car can limp on.
    [[1, -1], [1, 1], [-1, -1], [-1, 1]].forEach(([a, b], i) => { const d = hyp(l[0] - a * c.spec.hl * .62, l[1] - b * c.spec.hw); if (d > 1.5 || c.wheels[i] <= 0) return; c.wheels[i] -= amount * (1.5 - d) * 1.1; if (c.wheels[i] <= 0) { if (c.lost >= 2) c.wheels[i] = 6; else { c.wheels[i] = 0; c.lost++; emit(m, 'wheel', { id: c.id, i, dir }); } } });
  }
  if (by && by !== c && !by.parked && !c.parked) by.dealt += taken;
  emit(m, 'damage', { id: c.id, by: by ? by.id : null, amount, zone, l, dir, cause });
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
  for (let i = 0; i < Math.min(6, c.tokens); i++) { const a = i * 1.05 + m.R(), x = c.b.x + Math.cos(a) * 3, z = c.b.z + Math.sin(a) * 3; if (W.dist(x, z) > .6) m.coins.push({ x, z, y: 1, on: true, n: 1, drop: true }); }
  c.tokens = 0; emit(m, 'wreck', { id: c.id, by: k ? k.id : null });
  const left = m.alive(); if (left.length <= 1 && !m.over) { m.over = true; m.winner = left[0] ? left[0].id : c.id; if (left[0]) left[0].place = 1; emit(m, 'over', { winner: m.winner }); }
}
function release(m, c) { if (c.hooked) { const o = m.byId[c.hooked]; if (o) o.hookedBy = null; c.hooked = null; } if (c.hookedBy) { const o = m.byId[c.hookedBy]; if (o) { o.hooked = null; o.active = null; } c.hookedBy = null; } c.active = null; }

function nearest(m, c, r, los) {
  let best = null, bd = r;
  for (const o of m.cars) { if (o === c || o.dead) continue; const d = hyp(o.b.x - c.b.x, o.b.z - c.b.z); if (d < bd && (!los || W.clear(c.b.x, c.b.z, o.b.x, o.b.z, .2))) { bd = d; best = o; } }
  return best;
}
export const RANGE = { hook: 15, swap: 26, jingle: 42 };
/** Who the power would hit right now; the screen uses it to mark the target. */
export function powerTarget(m, c) { return c.spec.power === 'hook' ? nearest(m, c, RANGE.hook, true) : c.spec.power === 'swap' ? nearest(m, c, RANGE.swap, false) : null; }

function usePower(m, c) {
  if (c.charge < 1 || c.active || c.repairing) return;
  const p = c.spec.power, t = powerTarget(m, c);
  if (p !== 'jingle' && !t) { emit(m, 'noTarget', { id: c.id }); return; }
  c.charge = 0; c.active = p; c.until = m.t + c.spec.duration;
  if (p === 'hook') { release(m, t); c.active = p; c.hooked = t.id; t.hookedBy = c.id; c.rope = Math.max(5, hyp(t.b.x - c.b.x, t.b.z - c.b.z)); }
  if (p === 'swap') { t.swapped = c.spec.duration; t.lastHitBy = c.id; t.lastHitT = m.t; }
  emit(m, 'power', { id: c.id, power: p, target: t ? t.id : null });
}

/** Puts a jammed car back on its wheels at the nearest open spot. */
function reset(m, c) {
  c.resetT = m.t; const b = c.b; let spot = null;
  for (let r = 3; r < 26 && !spot; r += 3) for (let i = 0; i < 8 && !spot; i++) { const a = i * .785 + b.h, [x, z] = W.open(b.x + Math.cos(a) * r, b.z + Math.sin(a) * r); if (W.dist(x, z) > 1.75 && [...m.cars, ...m.parked].every(o => o === c || o.gone || hyp(o.b.x - x, o.b.z - z) > 6)) spot = [x, z]; }
  if (!spot) return; [b.x, b.z] = spot; b.vx = b.vz = b.w = b.roll = b.pitch = b.vr = b.vp = b.roof = 0; b.y = 1.1; b.vy = 0;
  let bd = 0; for (let i = 0; i < 16; i++) { const h = i * .3927; let t = 0; while (t < 50 && W.dist(b.x + Math.cos(h) * t, b.z + Math.sin(h) * t) > 1.6) t++; if (t > bd) { bd = t; b.h = h; } }
  emit(m, 'reset', { id: c.id });
}

function powers(m, c) {
  if (c.active === 'jingle') {
    m.slickT = m.slickT || {}; const [fx, fz] = fwd(c.b);
    if (m.t - (m.slickT[c.id] || 0) > .12 && speed(c.b) > 2) { m.slickT[c.id] = m.t; m.slicks.push({ x: c.b.x - fx * 3.3, z: c.b.z - fz * 3.3, r: 1.5, end: m.t + 11, by: c.id }); emit(m, 'slick', { x: c.b.x - fx * 3.3, z: c.b.z - fz * 3.3 }); }
    for (const o of m.cars) if (o !== c && !o.dead && o.brain) o.lured = hyp(o.b.x - c.b.x, o.b.z - c.b.z) < RANGE.jingle ? c : o.lured === c ? null : o.lured;
  }
  if (c.active === 'hook') {
    const o = m.byId[c.hooked];
    if (!o || o.dead) release(m, c);
    else {
      const [fx, fz] = fwd(c.b), ax = c.b.x - fx * c.spec.hl, az = c.b.z - fz * c.spec.hl; let dx = o.b.x - ax, dz = o.b.z - az; const d = hyp(dx, dz) || 1; dx /= d; dz /= d;
      c.rope = Math.max(4, c.rope - DT * 7);
      if (d > c.rope) { // a stiff rope: pull both ends, mostly the victim
        const rel = (o.b.vx - c.b.vx) * dx + (o.b.vz - c.b.vz) * dz, pull = Math.min(26, (d - c.rope) * 9 + Math.max(0, rel)) , tm = o.b.invM + c.b.invM, a = o.b.invM / tm, k = c.b.invM / tm;
        o.b.vx -= dx * pull * a * .5; o.b.vz -= dz * pull * a * .5; c.b.vx += dx * pull * k * .18; c.b.vz += dz * pull * k * .18; o.b.stun = Math.max(o.b.stun, .12); const v = speed(o.b); if (v > 26) { o.b.vx *= 26 / v; o.b.vz *= 26 / v; }
      }
    }
  }
  if (c.active && m.t > c.until) { const was = c.active; release(m, c); if (was === 'jingle') for (const o of m.cars) if (o.lured === c) o.lured = null; emit(m, 'powerEnd', { id: c.id, power: was }); }
}

function step(m, inputs) {
  m.events.length = 0; m.t += DT; const bodies = [...m.cars, ...m.parked].filter(c => !c.gone);
  if (!m.blockT || m.t > m.blockT) { m.blockT = m.t + .4; m.blockers = bodies.filter(c => c.dead || c.parked).map(c => [c.b.x, c.b.z]).concat(RAMPS.map(r => [r.x, r.z])); }
  for (const c of bodies) if (c.dead && m.t - c.deadT > RULES.wreckStays) { c.gone = true; emit(m, 'towed', { id: c.id }); }
  for (const c of m.cars) {
    if (c.gone) continue; const idle = { throttle: 0, steer: 0, hand: 1 };
    let inp = c.dead ? idle : c.brain ? aiInput(m, c, DT) : { ...idle, hand: 0, ...inputs[c.id] };
    if (!c.dead) {
      if (c.crit && !c.repairing) { c.last -= RULES.burnDown * DT; if (c.last <= 0) { wreck(m, c, null); continue; } }
      c.charge = Math.min(1, c.charge + (c.active ? 0 : DT / c.spec.cooldown));
      if (inp.power && !c.powerHeld) usePower(m, c); c.powerHeld = !!inp.power;
      if (inp.boost && !c.boostHeld && c.charge < 1 && !c.active && c.tokens >= RULES.boostPrice) { c.tokens -= RULES.boostPrice; c.charge = 1; emit(m, 'boost', { id: c.id }); } c.boostHeld = !!inp.boost;
      powers(m, c);
      if (inp.reset && m.t - (c.resetT ?? -9) > RULES.resetWait && !c.hookedBy) reset(m, c);
      if (c.swapped > 0) { c.swapped -= DT; inp = { ...inp, steer: -inp.steer, throttle: -inp.throttle }; }
      if (c.active !== 'jingle') for (const s of m.slicks) if (s.by !== c.id && hyp(s.x - c.b.x, s.z - c.b.z) < s.r + 1) c.b.slick = Math.max(c.b.slick, .45);
    } else c.b.tractionMul = .45;
    c.throttle = inp.throttle; c.hand = inp.hand; c.steerIn = inp.steer;
    // A battered car is slower and pulls towards its missing wheel, but it always drives.
    const hurt = (1 - Math.min(.16, c.zones.front * .0016)) * (1 - c.lost * .07) * (c.crit ? .9 : 1), pull = ((c.wheels[1] <= 0) - (c.wheels[0] <= 0)) * .16 + ((c.wheels[3] <= 0) - (c.wheels[2] <= 0)) * .07; if (!c.dead) c.b.tractionMul = 1 - c.lost * .1;
    if (pull && speed(c.b) > 2) inp = { ...inp, steer: clamp(inp.steer + pull, -1, 1) };
    const land = drive(c.b, inp, DT, (c.hookedBy ? .3 : 1) * hurt, hurt, W); if (c.b.jump) { c.b.jump = false; emit(m, 'jump', { id: c.id }); } if (c.b.block > 5) emit(m, 'wall', { id: c.id, v: c.b.block * .7, x: c.b.x + Math.cos(c.b.h) * c.spec.hl, z: c.b.z + Math.sin(c.b.h) * c.spec.hl, nx: 0, nz: 0 });
    if (land > 5) emit(m, 'land', { id: c.id, v: land });
  }
  for (const c of m.parked) if (!c.rest && !c.gone) { drive(c.b, { throttle: 0, steer: 0, hand: 1 }, DT, 1, 1, W); if (speed(c.b) < .15 && Math.abs(c.b.w) < .05 && c.b.y === 0 && !c.b.roof) { c.rest = true; c.b.vx = c.b.vz = c.b.w = 0; } }
  if (m.slicks.length && m.slicks[0].end < m.t) m.slicks.shift();

  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
    const a = bodies[i], b = bodies[j]; if (a.rest && b.rest) continue;
    const h = hitCars(a.b, b.b); if (!h) continue; a.rest = b.rest = false; if (h.v < 1.2) continue;
    const za = zoneOf(a, h.la), zb = zoneOf(b, h.lb), e = Math.pow(Math.max(0, h.v - 3), 1.28) * RULES.dmg, tm = a.spec.mass + b.spec.mass;
    // Whoever brings the speed gets the better of the crash. That is what makes a clean ram worth lining up.
    const pa = Math.max(0, h.va), pb = Math.max(0, h.vb), sh = pa + pb > .5 ? pa / (pa + pb) : .5;
    const push = (me, ot, zone, oz, mine) => e * (1.36 - .72 * mine) * (.55 + .9 * (ot.spec.mass / tm)) * ZONE[zone] * (oz === 'front' ? ot.spec.nose : .7) * (ot.crit ? RULES.desperate : 1) / me.spec.armor;
    const da = push(a, b, za, zb, sh), db = push(b, a, zb, za, 1 - sh);
    emit(m, 'crash', { a: a.id, b: b.id, v: h.v, x: h.x, z: h.z, nx: h.nx, nz: h.nz });
    if (h.v > 5) { a.b.stun = Math.max(a.b.stun, a.dead ? 0 : .08 + h.v * .010 * (1 - sh) * 2); b.b.stun = Math.max(b.b.stun, .08 + h.v * .010 * sh * 2); }
    // Big hits throw the lighter or the surprised car into the air.
    for (const [me, ot, l, mine, sg] of [[a, b, h.la, sh, -1], [b, a, h.lb, 1 - sh, 1]]) {
      const kick = (h.v - 13) * (ot.spec.mass / tm) * (1.5 - mine); if (kick <= 0 || me.b.y > .4) continue;
      const [fx, fz] = fwd(me.b), side = (-fz * h.nx + fx * h.nz) * sg, along = (fx * h.nx + fz * h.nz) * sg;
      me.b.vy += Math.min(8.5, kick * .62); me.b.y = Math.max(me.b.y, .03); me.b.vr += side * Math.min(9, kick * .72) * (1.6 / (me.spec.ht * .5 + .6)); me.b.vp += along * Math.min(2.2, kick * .16);
    }
    const da2 = h.v > 3 ? da : 0, db2 = h.v > 3 ? db : 0;
    damage(m, a, da2, b, za, h.la, [h.nx * -1, h.nz * -1], 'ram'); damage(m, b, db2, a, zb, h.lb, [h.nx, h.nz], 'ram');
  }
  for (const c of bodies) {
    if (c.rest) continue; const h = hitWalls(c.b, W); if (!h || h.v < 2) continue;
    const co = Math.cos(c.b.h), si = Math.sin(c.b.h), dx = h.x - c.b.x, dz = h.z - c.b.z, l = [dx * co + dz * si, -dx * si + dz * co];
    emit(m, 'wall', { id: c.id, v: h.v, x: h.x, z: h.z, nx: h.nx, nz: h.nz });
    // Your own clumsiness is cheap. Being thrown into a wall by somebody else is not.
    const by = c.hookedBy ? m.byId[c.hookedBy] : m.t - c.lastHitT < 1.6 ? m.byId[c.lastHitBy] : null, k = c.hookedBy ? 1.7 : by ? .8 : RULES.wall;
    if (h.v > 5 && m.t - (c.wallT ?? -9) > .25) { c.wallT = m.t; damage(m, c, Math.pow(h.v - 4, 1.28) * RULES.dmg * k / c.spec.armor, by, zoneOf(c, l), l, [h.nx, h.nz], 'wall'); }
  }
  for (const c of m.cars) {
    if (c.gone) continue; const co = Math.cos(c.b.h), si = Math.sin(c.b.h), v = speed(c.b);
    for (const p of m.props) {
      if (!p.alive) continue; const dx = p.x - c.b.x, dz = p.z - c.b.z; if (dx > 5 || dx < -5 || dz > 5 || dz < -5) continue;
      const T = PROP_TYPES[p.t], lx = dx * co + dz * si, lz = -dx * si + dz * co;
      if (c.b.y < 1 && Math.abs(lx) < c.spec.hl + T.r * .8 && Math.abs(lz) < c.spec.hw + T.r * .8 && v > .8) {
        p.alive = false; const f = 1 - Math.min(.3, T.m / c.spec.mass); c.b.vx *= f; c.b.vz *= f; if (T.tokens && !c.dead) c.tokens += T.tokens;
        emit(m, 'prop', { id: c.id, i: m.props.indexOf(p), kind: p.t, x: p.x, z: p.z, vx: c.b.vx, vz: c.b.vz, tokens: c.dead ? 0 : T.tokens || 0 });
      }
    }
    if (c.dead) continue;
    for (const k of m.coins) {
      if (!k.on) continue; const dx = k.x - c.b.x, dz = k.z - c.b.z; if (dx * dx + dz * dz > 16 || Math.abs(c.b.y + 1 - k.y) > (k.air ? 1.5 : 1.3) || Math.abs(dx * co + dz * si) > c.spec.hl + .5 || Math.abs(-dx * si + dz * co) > c.spec.hw + (k.air ? 1 : .55)) continue;
      k.on = false; c.tokens += k.n; emit(m, 'coin', { id: c.id, x: k.x, z: k.z, y: k.y, n: k.n, air: k.air }); if (!k.drop) k.at = m.t + (k.air ? 20 : RULES.coinBack);
    }
  }
  for (const k of m.coins) if (k.at && k.at < m.t) { k.at = 0; if (k.air) k.on = true; else lightCoin(m); }
  m.coins = m.coins.filter(k => k.on || !k.drop);
  for (const s of m.shops) shop(m, s);
  return m.events;
}

function shop(m, s) {
  const on = c => !c.dead && hyp(s.x - c.b.x, s.z - c.b.z) < 3.4 && speed(c.b) < 2.2 && !c.b.roof;
  if (s.user) {
    const c = m.byId[s.user];
    if (!on(c)) { c.repairing = false; s.user = null; s.ready = m.t + 4; emit(m, 'repairStop', { id: c.id }); return; }
    const d = RULES.repairHeal / RULES.repairTime * DT; c.hp = Math.min(100, c.hp + d); if (c.crit && c.hp > 12) c.crit = false; s.progress += DT / RULES.repairTime; for (const z in c.zones) c.zones[z] *= 1 - DT * .5;
    if (s.progress >= 1 || c.hp >= 100) { c.repairing = false; s.user = null; s.ready = m.t + RULES.repairWait; c.wheels.fill(55); c.lost = 0; for (const z in c.zones) c.zones[z] = 0; emit(m, 'repairDone', { id: c.id }); }
    return;
  }
  if (s.ready > m.t) return;
  for (const c of m.cars) if (on(c) && c.hp < 95) {
    if (c.tokens < m.price(c)) { if (m.t - (c.poorT ?? -9) > 3) { c.poorT = m.t; emit(m, 'repairPoor', { id: c.id, price: m.price(c) }); } continue; }
    c.tokens -= m.price(c); c.repairs++; c.repairing = true; s.user = c.id; s.progress = 0; emit(m, 'repairStart', { id: c.id }); return;
  }
}
export { CARS, CAR_IDS };
