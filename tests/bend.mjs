// Real crashes of robot matches on the frame of every car, without graphics: does the metal ever run away from the car?  node tests/bend.mjs [matches]
import { createMatch, CAR_IDS } from '../public/src/sim/match.js';
import { WORLD as W } from '../public/src/sim/world.js';
import { Frame, obstacle } from '../public/src/view/frame.js';
const TOTAL = +process.argv[2] || 12, all = [], per = {}; let worst = { out: 0 }, hits = 0, bad = 0;
for (let g = 0; g < TOTAL; g++) {
  const m = createMatch({ seed: 500 + g, players: Array.from({ length: 10 }, (_, i) => ({ car: CAR_IDS[(i + g) % CAR_IDS.length] })) }), F = {}; for (const c of m.cars) F[c.id] = new Frame(c.spec.hl, c.spec.hw, .95, Math.max(1.3, c.spec.ht));
  while (!m.over && m.t < 900) {
    m.step(); for (const e of m.events) {
      if (e.type === 'repairDone') F[e.id]?.reset(); if (e.type !== 'damage' || !F[e.id] || e.look <= 1.5 || !e.l) continue; const c = m.byId[e.id], f = F[e.id], co = Math.cos(c.b.h), si = Math.sin(c.b.h), d = [e.dir[0] * co + e.dir[1] * si, -e.dir[0] * si + e.dir[1] * co], x = e.l[0], z = e.l[1];
      const ball = (px, py, pz, s) => { const R = .5, X = px - (x + d[0] * (s - R)), Z = pz - (z + d[1] * (s - R)), a = X * d[0] + Z * d[1], b = X * d[1] - Z * d[0], k = R * R - b * b; return k > 0 && a > -R && py < 1.2 ? Math.sqrt(k) - a : 0; };
      f.hit(obstacle(c, e, d, m, W) || ball, d[0], d[1], Math.min(.9, .06 + e.look * .03) * (c.spec.bike ? .3 : 1), x, z); hits++;
      let out = 0, move = 0; for (let i = 0; i < f.p.length; i += 3) { const X = f.p[i], Y = f.p[i + 1], Z = f.p[i + 2]; out = Math.max(out, Math.abs(X) - f.L, Math.abs(Z) - f.W, Y - f.Y[4]); move = Math.max(move, Math.hypot(X - f.q[i], Y - f.q[i + 1], Z - f.q[i + 2])); if (!Number.isFinite(X + Y + Z)) out = 99; }
      all.push([out, move]); if (out > .33) bad++; per[c.car] = Math.max(per[c.car] || 0, +out.toFixed(2)); if (out > worst.out) worst = { out, move, car: c.car, cause: e.cause, look: e.look, seed: 500 + g, t: m.t };
    }
  }
}
const q = (k, p) => +all.map(a => a[k]).sort((a, b) => a - b)[Math.floor(all.length * p)].toFixed(2);
console.log({ hits, beyondTheCar: { p50: q(0, .5), p90: q(0, .9), p99: q(0, .99), max: q(0, .99999) }, moved: { p50: q(1, .5), p90: q(1, .9), p99: q(1, .99), max: q(1, .99999) }, per, worst, bad }); if (bad) process.exitCode = 1;
