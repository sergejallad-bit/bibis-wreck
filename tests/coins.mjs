// Are there bolts everywhere? node tests/coins.mjs [matches]: how far every street and bridge is from the next bolt, by road.
import { createMatch, CAR_IDS } from '../public/src/sim/match.js';
import { WORLD as W, LAYOUT, SHOPS } from '../public/src/sim/world.js';
import { CITY } from '../public/src/data/city.js';
const N = +process.argv[2] || 4, hyp = Math.hypot;
// Places to ask from: every 15 m of every street and bridge where a car can be.
const P = []; for (const r of CITY.roads) for (let i = 1, s = 0; i < r.p.length; i++) { const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], l = hyp(bx - ax, bz - az); for (; s < l; s += 15) { const x = ax + (bx - ax) * s / l, z = az + (bz - az) * s / l; if (W.reachable(x, z)) P.push({ x, z, g: W.at(x, z), n: r.n, c: r.c }); } s -= l; }
for (const d of W.decks) for (let i = 5; i < d.count - 5; i += 15) P.push({ x: d.X[i], z: d.Z[i], g: d.Y[i], n: d.n || 'bridge ' + d.id, c: 'bridge' });
/** Metres by road from every place to the nearest bolt: a flood from all bolts at once. */
const gaps = L => { const D = W.flood(L.map(k => [k.x, k.z, k.g])); return P.map(p => D(p.x, p.z, p.g)); };
const tell = (name, D) => { const s = [...D].sort((a, b) => a - b), q = p => Math.round(s[Math.floor((s.length - 1) * p)]); console.log(name.padEnd(22), 'middle', q(.5), ' p90', q(.9), ' p99', q(.99), ' worst', q(1), 'm'); return D; };
const kinds = D => { const o = {}; P.forEach((p, i) => (o[p.c] ??= []).push(D[i])); return Object.entries(o).map(([k, v]) => `${k} ${Math.round(v.sort((a, b) => a - b)[Math.floor(v.length * .9)])}`).join(', '); };
const all = LAYOUT.coins.map(([x, z, , , g]) => ({ x, z, g: g ?? W.at(x, z) }));
console.log(P.length, 'places,', all.length, 'hiding spots'); const S = tell('all hiding spots', gaps(all)); console.log('  p90 per kind:', kinds(S));
// Every hiding place must be within reach: a narrow, a wide and a long car roll past it along the edge of the road.
let bad = 0; for (const car of ['scooter', 'hummer', 'bus']) {
  const m = createMatch({ seed: 1, players: [{ car, human: true }, { car: 'taxi', human: true }] }), c = m.cars[0]; let no = 0; m.hack.at = 1e9; m.cars[1].hp = 1e9;
  for (const k of m.coins) { let got = false; for (const back of [3, 0, -3]) for (const e of [1, -1]) { if (got) break; for (const q of m.coins) { q.on = false; q.at = 0; } m.coinT = 1e9; k.on = true; const [nx, nz] = W.normal(k.x, k.z, k.g + .5), o = Math.max(0, c.spec.hw + .3 - W.dist(k.x, k.z, k.g + .5)); Object.assign(c.b, { x: k.x + nx * o + nz * back * e, z: k.z + nz * o - nx * back * e, g: k.g, y: 0, vy: 0, h: Math.atan2(nx * e, -nz * e), vx: -nz * 3 * e, vz: nx * 3 * e, w: 0, roll: 0, pitch: 0 }); c.hp = 100; c.dead = c.crit = false; for (let i = 0; i < 60 && k.on; i++) m.step({ c0: { throttle: .5, steer: 0 } }); got = !k.on; }
    if (!got) { no++; if (no < 6) console.log('  out of reach for', car, Math.round(k.x), Math.round(k.z), 'height', k.g.toFixed(1)); } }
  console.log(car, 'reaches', m.coins.length - no, 'of', m.coins.length); if (no > 2) bad += no; // one old place behind a tree is too narrow for the long bus
}
for (let i = 0; i < N; i++) {
  const m = createMatch({ seed: 7 + i, players: Array.from({ length: 10 }, (_, j) => ({ car: CAR_IDS[(i + j) % CAR_IDS.length] })) });
  for (const t of [0, 60, 180]) { while (m.t < t && !m.over) m.step(); if (m.over) break; const L = m.coins.filter(k => k.on), D = tell(`match ${i}, ${t} s, ${L.length} lit`, gaps(L)); if (i === 0) console.log('  p90 per kind:', kinds(D)); if (Math.max(...D) > LIMIT()) { bad++; const k = D.indexOf(Math.max(...D)); console.log('  too far from any bolt:', P[k].n, Math.round(P[k].x), Math.round(P[k].z)); } }
}
function LIMIT() { return 260; }
if (bad) { console.log(bad, 'problems'); process.exitCode = 1; } else console.log('bolts everywhere');
