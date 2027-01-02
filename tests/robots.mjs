// Robot matches without graphics: node tests/robots.mjs [matches] [cars], RAIN=1 for wet roads
import { createMatch, CAR_IDS } from '../public/src/sim/match.js';
import { WORLD as W } from '../public/src/sim/world.js';
import { speed } from '../public/src/sim/physics.js';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
const TOTAL = +process.argv[2] || 12, K = +process.argv[3] || 6, SEED = +process.argv[4] || 0, LIMIT = 900, J = 4;
const N = isMainThread ? 0 : workerData.n;
const S = { win: {}, entries: {}, len: [], dmg: {}, causes: {}, still: 0, ticks: 0, out: 0, nan: 0, resets: 0, repairs: 0, bolts: 0, powers: {}, hack: {}, roofs: 0, hits: [], timeouts: 0, vmax: 0, tick: 0, avg: {} };
for (let g = 0; g < N; g++) {
  const opts = { rain: !!process.env.RAIN, seed: 100 + SEED + g * J + workerData.j, players: Array.from({ length: K }, (_, i) => ({ car: CAR_IDS[(i + g * J + workerData.j) % CAR_IDS.length] })) }, m = createMatch(opts); const t0 = performance.now(); let n = 0;
  while (!m.over && m.t < LIMIT) {
    m.step(); n++;
    for (const e of m.events) { if (e.type === 'damage' && m.byId[e.id].car) { S.causes[e.cause] = (S.causes[e.cause] || 0) + e.amount; if (e.cause === 'ram' && e.amount > 1) S.hits.push(e.amount); } if (e.type === 'reset') S.resets++; if (e.type === 'coin') S.bolts++; if (e.type === 'repairDone') S.repairs++; if (/^phone|^hack/.test(e.type)) { S.hack[e.type] = (S.hack[e.type] || 0) + 1; if (e.type === 'hackBoom') { S.hack.blown = (S.hack.blown || 0) + e.shops.length; S.hack.caught = (S.hack.caught || 0) + m.hack.caught.length; S.hack.got = (S.hack.got || 0) + (m.byId[e.id].place === 1); } } if (e.type === 'power') S.powers[e.power] = (S.powers[e.power] || 0) + 1; }
    if (n % 6 === 0) for (const c of m.cars) { const b = c.b; if (!Number.isFinite(b.x + b.z + b.vx + b.h + b.roll)) S.nan++; if (W.distSolid(b.x, b.z, b.g + b.y + .3) < -.4) S.out++; if (!c.dead) { S.ticks++; const v = speed(b); S.vmax = Math.max(S.vmax, v); const A = (S.avg[c.car] ??= [0, 0]); A[0] += v; A[1]++; if (v < 1 && !c.repairing) S.still++; if (b.roof > 0) S.roofs++; } }
  }
  S.tick += (performance.now() - t0) / n; if (!m.over) { S.timeouts++; console.log('timeout seed', opts.seed, m.alive().map(c => [c.car, c.name, Math.round(c.hp), c.tokens, c.repairs, c.b.x.toFixed(0), c.b.z.toFixed(0), c.brain.mode, speed(c.b).toFixed(1), c.repairing].join(' '))); } else { S.win[m.byId[m.winner].car] = (S.win[m.byId[m.winner].car] || 0) + 1; S.len.push(Math.round(m.t)); }
  for (const c of m.cars) S.entries[c.car] = (S.entries[c.car] || 0) + 1; for (const c of m.cars) S.dmg[c.car] = (S.dmg[c.car] || 0) + c.dealt;
}
if (!isMainThread) parentPort.postMessage(S);
else {
  const add = (a, b) => { for (const k in b) { const v = b[k]; if (Array.isArray(v) && k !== 'hits' && k !== 'len') a[k] = a[k] ? a[k].map((x, i) => x + v[i]) : v; else if (Array.isArray(v)) a[k] = a[k].concat(v); else if (typeof v === 'object') add(a[k] ??= {}, v); else a[k] = k === 'vmax' ? Math.max(a[k] || 0, v) : (a[k] || 0) + v; } };
  await Promise.all(Array.from({ length: J }, (_, j) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { j, n: Math.ceil((TOTAL - j) / J) }, argv: process.argv.slice(2) }); w.on('message', r => add(S, r)); w.on('error', no); w.on('exit', ok); })));
  S.hits.sort((a, b) => a - b); S.len.sort((a, b) => a - b); const q = p => +S.hits[Math.floor(S.hits.length * p)]?.toFixed(1), l = p => S.len[Math.floor(S.len.length * p)];
  const per = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v / TOTAL)]));
  console.log({ wins: S.win, winPctPerCar: Object.fromEntries(CAR_IDS.map(k => [k, +(100 * (S.win[k] || 0) / S.entries[k]).toFixed(1)])), seconds: { p10: l(.1), p50: l(.5), p90: l(.9) }, timeouts: S.timeouts, dealtPerMatch: per(S.dmg), causes: per(S.causes), hit: { p50: q(.5), p90: q(.9), max: q(.999) }, hitsPerMatch: Math.round(S.hits.length / TOTAL), stillPct: +(100 * S.still / S.ticks).toFixed(1), roofPct: +(100 * S.roofs / S.ticks).toFixed(1), outside: S.out, nan: S.nan, resets: S.resets, repairs: S.repairs, bolts: S.bolts, hack: S.hack, powers: S.powers, vmax: +S.vmax.toFixed(1), avgSpeed: Object.fromEntries(Object.entries(S.avg).map(([k, v]) => [k, +(v[0] / v[1]).toFixed(1)])), msPerTick: +(S.tick / TOTAL).toFixed(2) });
  if (S.out || S.nan || S.timeouts) process.exitCode = 1;
}
