// Computer drivers. They only read the match state and return the same inputs a person would give.
import { clamp, hyp, wrap } from './util.js';
import { WORLD as W } from './world.js';
import { fwd, speed } from './physics.js';

export const DRIVERS = [
  { name: 'Abou el Mashekel', trait: 'hunter', skill: .97, greed: .25, fear: .22, says: { hit: ['Ba3ref takhrime. Btemro2 fik.', 'Yalla, zi7!'], hurt: ['Hayda el beb el mni7!'], kill: ['Khelset el 3aj2a.'] } },
  { name: 'Tante Loulou', trait: 'grudge', skill: .9, greed: .45, fear: .3, says: { hit: ['Ra7 2oul la emmak!', 'Koul shi, shou d3if!'], hurt: ['Ma ra7 ensa. Ana ma bensa shi.'], kill: ['Sa7tein, 7abibi.'] } },
  { name: 'El Mhandes Fadi', trait: 'planner', skill: .94, greed: .7, fear: .5, says: { hit: ['Hayde 7asebta.', 'Ana mhandes, 3a fekra.'], hurt: ['Hendesiyyan, ma fi shi.'], kill: ['Metel ma rasamta.'] } },
  { name: 'Ziad el Wasta', trait: 'coward', skill: .92, greed: .9, fear: .62, says: { hit: ['Ba3ref wa7ad bisalle7a.', 'Ebn khalte ken 3am ysou2.'], hurt: ['Bta3rif ana min ba3ref?!'], kill: ['Ba3ref wa7ad. Ken ya3erfak.'] } },
  { name: 'Toufic Ebn 3amme', trait: 'hunter', skill: .86, greed: .35, fear: .12, says: { hit: ['Rou2, ma ma3e daftar.', 'Zammoure m3attal, sorry!'], hurt: ['Hayde ajar!'], kill: ['Kenet 7amra?'] } },
  { name: 'Madame Colette', trait: 'grudge', skill: .95, greed: .3, fear: .35, says: { hit: ['Pardon, chéri.', '3ende maw3ed coiffeur!'], hurt: ['Dafiré!'], kill: ['Bonjour, ça va, bye.'] } },
  { name: 'Georges el Moteur', trait: 'planner', skill: .9, greed: .8, fear: .4, says: { hit: ['Khamse ampère waja3!', 'Khelis eshterakak.'], hurt: ['Ra7et el kahraba!'], kill: ['Taffayna el daw.'] } },
  { name: 'Jeddo Mitri', trait: 'grudge', skill: .88, greed: .4, fear: .2, says: { hit: ['Ana bsou2 men abel ma tekhla2!', 'Ya 3ayb el shoum!'], hurt: ['Hayde sayyara aslan ma btenkeser.'], kill: ['Yalla, 3al bet.'] } },
  { name: 'Karim el Influencer', trait: 'coward', skill: .93, greed: .6, fear: .5, says: { hit: ['Sawwartouwa?', 'Hayde 3al story!'], hurt: ['Ma tsawwrouni hek!'], kill: ['Ma tensa el like.'] } },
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
  const H = m.hack; if (br.mode === 'flee') { if (H.state === 'armed') return; br.mode = 'hunt'; }
  if (c.repairing && c.hp < 97) { br.mode = 'repair'; return; }
  if ((c.crit || c.hp < w.fear * 100) && c.tokens >= price && shopFree) { br.mode = 'repair'; br.goal = [shops[0].x, shops[0].z, null]; }
  else if (H.state === 'out' && c.hp > 30 && hyp(H.x - b.x, H.z - b.z) < 130 + w.greed * 130 && !(t && hyp(t.b.x - b.x, t.b.z - b.z) < 13)) { br.mode = 'coin'; br.goal = [H.x, H.z, H.g]; }
  else {
    let coin = null, cd = 1e9;
    for (const k of m.coins) if (k.on && !k.air && !(k === br.skip && m.t < br.skipT)) { const d = hyp(k.x - b.x, k.z - b.z) + (Math.abs(k.g - b.g) > 2.5 ? 70 : 0); /* on the other level: a long way round */ if (d < cd) { cd = d; coin = k; } }
    const hungry = c.hp < 60 && c.tokens < price, td = t ? hyp(t.b.x - b.x, t.b.z - b.z) : 1e9;
    if (coin && !m.closed /* bolts buy nothing any more: find each other */ && cd < (hungry ? (c.crit ? 45 : 90) : 10 + w.greed * 24) && td > (hungry ? 0 : 16)) { if (br.coin !== coin || br.mode !== 'coin') { br.coin = coin; br.coinT = m.t; } else if (m.t - br.coinT > 12) { br.skip = coin; br.skipT = m.t + 30; } /* some places are too narrow for some cars: give up, hunt */ br.mode = 'coin'; br.goal = [coin.x, coin.z, coin.g]; }
    else if (t) { br.mode = 'hunt'; const lead = clamp(td / 32, 0, 1.1); br.goal = [t.b.x + t.b.vx * lead, t.b.z + t.b.vz * lead, t.b.g]; if (W.dist(br.goal[0], br.goal[1], t.b.g + .5) < 1) br.goal = [t.b.x, t.b.z, t.b.g]; }
  }
  if (br.goal) { br.path = W.path(b.x, b.z, br.goal[0], br.goal[1], m.blockers, b.g + .5, br.goal[2] == null ? null : br.goal[2] + .5); br.pi = 0; }
}

export function aiInput(m, c, dt) {
  const br = c.brain, b = c.b, inp = { throttle: 0, steer: 0, hand: 0, power: 0 }, v = speed(b), [fx, fz] = fwd(b);
  if (m.hack.state === 'armed' && m.hack.caught.some(q => q[0] === c.id)) { // the shop is about to blow up: some notice sooner than others
    if (br.alarm == null) br.alarm = m.t + .12 + m.R() * .5 + (1 - br.who.skill) * 1.2;
    if (m.t > br.alarm && br.mode !== 'flee') { let bs = -1e9; br.mode = 'flee'; for (let i = 0; i < 24; i++) { const h = i * .2618, x = b.x + Math.cos(h) * 18, z = b.z + Math.sin(h) * 18; if (!W.clear(b.x, b.z, x, z, 1.1, b.g, b.g)) continue; const s = Math.cos(h - b.h); if (s > bs) { bs = s; br.goal = [x, z, b.g]; } } br.path = br.goal ? [br.goal] : null; br.pi = 0; br.think = 9; }
  } else if (br.alarm != null) { br.alarm = null; br.think = 0; }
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
  if (m.hack.by === c.id && m.hack.state === 'held' && !c.repairing) { const L = m.shops.filter(s => s.user && s.user !== c.id), fresh = L.some(s => s.progress < .4); if (L.length && (L.length > 1 ? m.R() < .08 : fresh && m.R() < (c.brain.who.trait === 'planner' ? .008 : .02))) inp.hack = 1; }
  if (c.charge >= 1 && !c.active && t && !c.repairing) {
    const d = hyp(t.b.x - c.b.x, t.b.z - c.b.z) + (Math.abs(t.b.g - c.b.g) > 3 ? 99 : 0), p = c.spec.power;
    const [fx, fz] = fwd(c.b), dx = t.b.x - c.b.x, dz = t.b.z - c.b.z, behind = m.cars.some(o => { if (o === c || o.dead || Math.abs(o.b.g - c.b.g) > 3) return false; const x = o.b.x - c.b.x, z = o.b.z - c.b.z, l = hyp(x, z); return l < 17 && (x * fx + z * fz) / l < -.6; }), close = -((t.b.vx - c.b.vx) * dx + (t.b.vz - c.b.vz) * dz) / (d || 1);
    if ((p === 'horn' && d < 8) || (p === 'order' && d < 26) || (p === 'spin' && d < 8) || (p === 'nosee' && (d < 9 || d < 20 && (dx * fx + dz * fz) / d > .8)) || (p === 'hook' && d < 13 && W.clear(c.b.x, c.b.z, t.b.x, t.b.z, .3, c.b.g, t.b.g)) || ((p === 'smoke' || p === 'melons' || p === 'checkpoint') && behind && speed(c.b) > 5) || ((p === 'shield' || p === 'assist') && d < 13 && close > 6)) if (m.R() < .08) inp.power = 1;
    if (p === 'stop' && m.cars.some(o => { if (o === c || o.dead || Math.abs(o.b.g - c.b.g) > 3) return false; const x = o.b.x - c.b.x, z = o.b.z - c.b.z, l = hyp(x, z) || 1; return l < 9 && (x * fx + z * fz) / l < .45 && -((o.b.vx - c.b.vx * .2) * x + (o.b.vz - c.b.vz * .2) * z) / l > 8; }) && m.R() < .2) inp.power = 1;
  }
  return inp;
}
