// Can a car always drive away? Drops every kind of car all over the map, even inside barriers, and holds the pedal.
import { createMatch, CAR_IDS, DT } from '../public/src/sim/match.js';
import { WORLD as W, CELL } from '../public/src/sim/world.js';
import { rng, hyp } from '../public/src/sim/util.js';
const R = rng(+process.argv[3] || 5), N = +process.argv[2] || 400; let bad = 0, slow = 0, rescued = 0; const where = [];
for (let i = 0; i < N; i++) {
  const m = createMatch({ seed: i, players: [{ car: CAR_IDS[i % CAR_IDS.length], human: true }, { car: 'taxi', human: true }] }), c = m.cars[0]; let x, z, g = 0;
  const near = i % 2 && i % 3; do { x = W.x0 + R() * W.w * CELL; z = W.z0 + R() * W.h * CELL; } while (g++ < 1e5 && !(near ? Math.abs(W.dist(x, z)) < .6 && W.distSolid(x, z) > 2.5 : W.dist(x, z) > .8 && W.reachable(x, z)));
  c.b.x = x; c.b.z = z; c.b.h = R() * 6.283; c.b.g = W.at(x, z, i % 3 ? undefined : 99); c.b.y = R() * 2; c.b.vx = (R() - .5) * 30; c.b.vz = (R() - .5) * 30; let free = 0, hops = 0;
  const steps = Math.round(12 / DT); let ax = x, az = z;
  // like a person: forwards, then backwards, then forwards again with the wheel turned
  for (let k = 0; k < steps && !free; k++) { const t = k * DT; if (k === 60) { ax = c.b.x; az = c.b.z; } const ev = m.step({ c0: { throttle: t % 3 < 1.5 ? 1 : -1, steer: t > 3 ? .6 : 0, hand: 0 } }); if (ev.some(e => e.type === 'reset' && e.id === 'c0')) hops++; if (k > 60 && hyp(c.b.x - ax, c.b.z - az) > 3) free = t; }
  if (!free) { bad++; where.push([x | 0, z | 0, +c.b.h.toFixed(1), c.car]); } else if (free > 4) slow++; if (hops) rescued++;
}
console.log(JSON.stringify({ N, stuck: bad, slow, rescued, where: where.slice(0, 12) })); if (bad) process.exitCode = 1;
