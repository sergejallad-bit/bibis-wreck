// Computer drivers. They only read the match state and return the same inputs a person would give.
import { clamp, hyp, wrap } from './util.js';
import { WORLD as W } from './world.js';
import { fwd, speed } from './physics.js';

export const DRIVERS = [
  { name: 'Abu Shortcut', trait: 'hunter', skill: .97, greed: .25, fear: .22, says: { hit: ['I know a shortcut. Through you.', 'Yalla, move!'], hurt: ['That was the good door!'], kill: ['Traffic solved.'] } },
  { name: 'Tante Loulou', trait: 'grudge', skill: .9, greed: .45, fear: .3, says: { hit: ['I am telling your mother.', 'Eat something, you look thin!'], hurt: ['I will remember this. I remember everything.'], kill: ['Sahtein, habibi.'] } },
  { name: 'Engineer Fadi', trait: 'planner', skill: .94, greed: .7, fear: .5, says: { hit: ['I calculated that.', 'I am an engineer, by the way.'], hurt: ['Structurally, this is fine.'], kill: ['As per my design.'] } },
  { name: 'Ziad Knows-a-Guy', trait: 'coward', skill: .92, greed: .9, fear: .62, says: { hit: ['I know a guy who can fix that.', 'It was my cousin driving.'], hurt: ['Do you know who I know?!'], kill: ['I know a guy. He knew you.'] } },
  { name: 'Cousin Toufic', trait: 'hunter', skill: .86, greed: .35, fear: .12, says: { hit: ['Relax, I have no licence.', 'My horn is broken, sorry!'], hurt: ['It is a rental!'], kill: ['Was that a red light?'] } },
  { name: 'Madame Colette', trait: 'grudge', skill: .95, greed: .3, fear: .35, says: { hit: ['Pardon, chéri.', 'I have a hair appointment!'], hurt: ['My nails!'], kill: ['Bonjour, ça va, bye.'] } },
  { name: 'Generator Georges', trait: 'planner', skill: .9, greed: .8, fear: .4, says: { hit: ['Five amps of pain!', 'Your subscription has expired.'], hurt: ['Power cut!'], kill: ['Lights out.'] } },
];

export function makeBrain(i) { return { who: DRIVERS[i % DRIVERS.length], goal: null, target: null, path: null, pi: 0, think: 0, stuck: 0, back: 0, backSteer: 0, mode: 'hunt', loop: 0 }; }

function chooseTarget(m, c) {
  let best = null, bs = -1e9; const { who } = c.brain;
  for (const o of m.cars) {
    if (o === c || o.dead) continue;
    const d = hyp(o.b.x - c.b.x, o.b.z - c.b.z) + (Math.abs(o.b.g - c.b.g) > 4 ? 25 : 0), chasers = m.cars.filter(q => q !== c && !q.dead && q.brain && q.brain.target === o.id).length;
    let s = -d * .55 - chasers * 34 + (1 - o.hp / 100) * 26;
    if (c.lastHitBy === o.id && m.t - c.lastHitT < 14) s += who.trait === 'grudge' ? 70 : 22;
    if (who.trait === 'planner') s += (1 - o.hp / 100) * 40; if (who.trait === 'coward') s += (c.hp - o.hp) * .5;
    if (c.brain.target === o.id) s += 14; if (o.repairing) s += 25; if (s > bs) { bs = s; best = o; }
  }
  return best;
}

function think(m, c) {
  const br = c.brain, w = br.who, b = c.b; br.think = .42 + m.R() * .25;
  const t = chooseTarget(m, c); br.target = t ? t.id : null;
  const price = m.price(c), shops = m.shops.filter(s => s.ready <= m.t + 3 && (!s.user || s.user === c.id)).sort((p, q) => hyp(p.x - b.x, p.z - b.z) - hyp(q.x - b.x, q.z - b.z)), shopFree = shops.length > 0;
  if (c.repairing && c.hp < 97) { br.mode = 'repair'; return; }
  if ((c.crit || c.hp < w.fear * 100) && c.tokens >= price && shopFree) { br.mode = 'repair'; br.goal = [shops[0].x, shops[0].z, null]; }
  else {
    let coin = null, cd = 1e9;
    for (const k of m.coins) if (k.on && !k.air) { const d = hyp(k.x - b.x, k.z - b.z) + (Math.abs(k.g - b.g) > 2.5 ? 70 : 0); /* on the other level: a long way round */ if (d < cd) { cd = d; coin = k; } }
    const hungry = c.hp < 60 && c.tokens < price, td = t ? hyp(t.b.x - b.x, t.b.z - b.z) : 1e9;
    if (coin && cd < (hungry ? (c.crit ? 45 : 90) : 10 + w.greed * 24) && td > (hungry ? 0 : 16)) { br.mode = 'coin'; br.goal = [coin.x, coin.z, coin.g]; }
    else if (t) { br.mode = 'hunt'; const lead = clamp(td / 32, 0, 1.1); br.goal = [t.b.x + t.b.vx * lead, t.b.z + t.b.vz * lead, t.b.g]; if (W.dist(br.goal[0], br.goal[1], t.b.g + .5) < 1) br.goal = [t.b.x, t.b.z, t.b.g]; }
  }
  if (br.goal) { br.path = W.path(b.x, b.z, br.goal[0], br.goal[1], m.blockers, b.g + .5, br.goal[2] == null ? null : br.goal[2] + .5); br.pi = 0; }
}

export function aiInput(m, c, dt) {
  const br = c.brain, b = c.b, inp = { throttle: 0, steer: 0, hand: 0, power: 0 }, v = speed(b), [fx, fz] = fwd(b);
  br.think -= dt; if (br.think <= 0) think(m, c);
  let gx = b.x + fx * 10, gz = b.z + fz * 10; const t = br.target && m.byId[br.target];
  const direct = br.mode === 'hunt' && t && hyp(t.b.x - b.x, t.b.z - b.z) < 34 ? t : null;
  let ram = false;
  if (direct && W.clear(b.x, b.z, direct.b.x, direct.b.z, 1.15, b.g, direct.b.g)) {
    const d = hyp(direct.b.x - b.x, direct.b.z - b.z), lead = clamp(d / Math.max(14, v + 6), 0, .9);
    gx = direct.b.x + direct.b.vx * lead; gz = direct.b.z + direct.b.vz * lead; ram = true;
    if (W.dist(gx, gz, direct.b.g + .5) < .8) { gx = direct.b.x; gz = direct.b.z; }
  } else if (br.path && br.path.length) {
    let far = Math.min(br.pi, br.path.length - 1);
    for (let i = far; i < Math.min(br.path.length, br.pi + 16); i++) { if (W.clear(b.x, b.z, br.path[i][0], br.path[i][1], 1.25, b.g, br.path[i][2])) far = i; else if (i > far + 3) break; }
    br.pi = far; [gx, gz] = br.path[far];
    if (far === br.path.length - 1 && br.goal && br.mode !== 'hunt') [gx, gz] = br.goal;
  }
  // Two cars can chase each other's tail forever. Whoever notices first backs off for a new run-up.
  if (ram && Math.abs(b.w) > .7 && v > 4) { br.circle = (br.circle || 0) + dt; if (br.circle > 4) { br.circle = 0; br.back = 1.6; br.backSteer = 0; } } else br.circle = Math.max(0, (br.circle || 0) - dt * .7);
  const dist = hyp(gx - b.x, gz - b.z), err = wrap(Math.atan2(gz - b.z, gx - b.x) - b.h);
  // After a crash, take a run-up instead of pushing noses.
  if (br.back > 0) {
    br.back -= dt; inp.throttle = -1; inp.steer = br.backSteer;
    if (W.dist(b.x - fx * (b.spec.hl + .5), b.z - fz * (b.spec.hl + .5), b.g + .5) < .15) br.back = 0;
    return finish(m, c, inp, t);
  }
  if (br.mode === 'repair' && br.goal) {
    const sd = hyp(br.goal[0] - b.x, br.goal[1] - b.z);
    if (sd < 3) { inp.throttle = v > 1 ? -Math.sign(b.vx * fx + b.vz * fz) : 0; return finish(m, c, inp, t); }
    if (sd < 17 && v > 7) { inp.steer = clamp(err * 2.4, -1, 1); inp.throttle = -.8; return finish(m, c, inp, t); }
  }
  inp.steer = clamp(err * 2.3 - b.w * .12, -1, 1);
  const ae = Math.abs(err), corner = clamp(ram ? 40 : 7 + dist * .95, 8, 40) * (ae > .5 ? .55 : 1);
  inp.throttle = v > corner && !ram ? -.7 : br.who.skill;
  if (ae > 1.1 && v > 9) { inp.hand = ae > 1.5 ? 1 : 0; inp.throttle = ae > 1.7 ? -.4 : .5; }
  if (ae > 2.2 && v < 7 && dist < 16) { br.back = .75; br.backSteer = -Math.sign(err); }
  if (hyp(b.x - (br.ax ?? 1e9), b.z - (br.az ?? 1e9)) > 3 || c.repairing) { br.ax = b.x; br.az = b.z; br.at = m.t; } else if (m.t - br.at > 5) { inp.reset = 1; br.at = m.t; }
  // Stuck against something?
  br.stuck = v < 1.6 && !c.repairing && b.roof <= 0 ? br.stuck + dt : Math.max(0, br.stuck - dt * 2);
  if (br.stuck > .55) { br.stuck = 0; br.back = .7 + m.R() * .8; br.backSteer = ram ? (m.R() - .5) : -Math.sign(err || 1); }
  return finish(m, c, inp, t);
}

function finish(m, c, inp, t) {
  if (c.charge >= 1 && !c.active && t && !c.repairing) {
    const d = hyp(t.b.x - c.b.x, t.b.z - c.b.z) + (Math.abs(t.b.g - c.b.g) > 3 ? 99 : 0), p = c.spec.power;
    const [fx, fz] = fwd(c.b), dx = t.b.x - c.b.x, dz = t.b.z - c.b.z, behind = m.cars.some(o => { if (o === c || o.dead || Math.abs(o.b.g - c.b.g) > 3) return false; const x = o.b.x - c.b.x, z = o.b.z - c.b.z, l = hyp(x, z); return l < 17 && (x * fx + z * fz) / l < -.6; }), close = -((t.b.vx - c.b.vx) * dx + (t.b.vz - c.b.vz) * dz) / (d || 1);
    if ((p === 'horn' && d < 8) || (p === 'hook' && d < 13 && W.clear(c.b.x, c.b.z, t.b.x, t.b.z, .3, c.b.g, t.b.g)) || ((p === 'smoke' || p === 'melons' || p === 'checkpoint') && behind && speed(c.b) > 5) || ((p === 'shield' || p === 'assist') && d < 13 && close > 6)) if (m.R() < .08) inp.power = 1;
    if (p === 'stop' && m.cars.some(o => { if (o === c || o.dead || Math.abs(o.b.g - c.b.g) > 3) return false; const x = o.b.x - c.b.x, z = o.b.z - c.b.z, l = hyp(x, z) || 1; return l < 9 && (x * fx + z * fz) / l < .45 && -((o.b.vx - c.b.vx * .2) * x + (o.b.vz - c.b.vz * .2) * z) / l > 8; }) && m.R() < .2) inp.power = 1;
  }
  return inp;
}
