// Measures how each car drives on an endless empty square, without graphics.
import { CARS } from '../public/src/sim/cars.js'; import { makeBody, drive, speed } from '../public/src/sim/physics.js';
const dt = 1 / 60, out = {};
for (const id in CARS) { const s = CARS[id], go = (b, i, t) => { for (let k = 0; k < t; k += dt) drive(b, { throttle: 0, steer: 0, hand: 0, ...i }, dt); return b; };
  let b = makeBody(s, 0, 0, 0), t60 = 0; while (speed(b) < 16.67 && t60 < 20) { go(b, { throttle: 1 }, dt / 2); t60 += dt; } go(b, { throttle: 1 }, 8); const top = speed(b), x = b.x; while (speed(b) > .5) go(b, { throttle: -1 }, dt / 2); const stop = b.x - x;
  const turn = (v, hand) => { const c = makeBody(s, 0, 0, 0); c.vx = v; go(c, { throttle: .6, steer: 1, hand }, 1.1); return { deg: Math.round(c.h * 57.3), left: +(speed(c) * 3.6).toFixed(0), slide: Math.round(Math.abs(Math.atan2(-c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h), c.vx * Math.cos(c.h) + c.vz * Math.sin(c.h))) * 57.3) }; };
  out[id] = { 'sec to 60 km/h': +t60.toFixed(1), 'top km/h': Math.round(top * 3.6), 'stops in m': Math.round(stop), 'turn 1.1 s at 36 km/h': JSON.stringify(turn(10, 0)), 'at 72': JSON.stringify(turn(20, 0)), 'handbrake at 72': JSON.stringify(turn(20, 1)) }; }
for (const k in out) console.log(k, out[k]);
