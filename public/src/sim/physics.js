// Arcade car physics on a flat street: grip-limited steering, oriented-box crashes, hops and rolls.
import { clamp, hyp, wrap } from './util.js';

const G = 22; // heavier than real gravity: hops stay short and snappy

export function makeBody(spec, x, z, h) {
  return { climb: 0, block: 0, jump: false, spec, x, z, h, vx: 0, vz: 0, w: 0, y: 0, vy: 0, pitch: 0, roll: 0, vp: 0, vr: 0, steer: 0, slip: 0, stun: 0, roof: 0, slick: 0, tractionMul: 1, air: false, accelF: 0,
    invI: 12 / (spec.mass * 1.25 * (4 * spec.hl * spec.hl + 4 * spec.hw * spec.hw)), invM: 1 / spec.mass };
}
export const fwd = b => [Math.cos(b.h), Math.sin(b.h)];
export const speed = b => hyp(b.vx, b.vz);

/** input: throttle -1..1 (negative brakes, then reverses), steer -1..1 (positive = right), hand 0/1 */
export function drive(b, input, dt, powerMul = 1, topMul = 1, W = null) {
  const s = b.spec, c = Math.cos(b.h), n = Math.sin(b.h);
  let u = b.vx * c + b.vz * n, v = -b.vx * n + b.vz * c; // forward and sideways speed
  b.stun = Math.max(0, b.stun - dt); b.slick = Math.max(0, b.slick - dt);
  const onRoof = b.roof > 0;
  const g0 = W ? W.height(b.x, b.z) : 0; b.air = b.y > g0 + 0.02 || b.vy > 0.05; b.block = 0;
  if (!b.air && !onRoof) {
    const ctl = b.stun > 0 ? 0.35 : 1, slick = b.slick > 0 ? 0.16 : 1;
    b.steer += clamp(input.steer - b.steer, -dt * 7.5, dt * 7.5);
    const th = clamp(input.throttle, -1, 1), top = s.top * topMul; let a = 0;
    if (th > 0) a = u < -0.5 ? s.brake : s.accel * powerMul * Math.max(0, 1 - Math.pow(Math.max(0, u) / top, 2.2)) * (u < 7 ? 1.25 : 1);
    else if (th < 0) a = u > 0.8 ? s.brake : u > -9.5 ? s.accel * .75 * powerMul : 0;
    a *= th; if (slick < 1) a *= .5; b.accelF = a;
    u += a * ctl * dt;
    u -= u * dt * (Math.abs(th) < .05 ? 0.55 : 0.02) + (input.hand ? clamp(u, -1, 1) * 7 * dt : 0) + (u > top ? (u - top) * dt * 1.2 : 0);
    if (Math.abs(u) < .06 && Math.abs(th) < .05) u = 0;
    // Steering asks for a turn rate; tyres only deliver what their grip allows.
    const grip = s.grip * slick * (input.hand ? .42 : 1) * b.tractionMul, au = Math.abs(u);
    const lock = s.steer / (1 + au * .021), want = (u * Math.tan(lock * b.steer)) / s.base;
    const cap = au > 1 ? (s.grip * (input.hand ? 1.75 : 1.12) * Math.max(.45, slick)) / au : 9;
    const target = clamp(want * (input.hand ? 1.45 : 1), -cap, cap);
    b.w += (target - b.w) * Math.min(1, dt * (b.stun > 0 ? 1.8 : slick < 1 ? 2.2 : 9));
    const dv = clamp(-v * Math.min(1, dt * (input.hand ? 3 : 12)), -grip * dt, grip * dt);
    b.slip = Math.abs(v) + (input.hand && au > 4 ? 2 : 0) + (th > .8 && u < 4 && u > -1 ? 1.4 : 0);
    v += dv * (b.stun > 0 ? .5 : 1);
  } else if (onRoof) { const f = Math.exp(-dt * 1.6); u *= f; v *= f; b.w *= Math.exp(-dt * 1.4); b.slip = 0; b.accelF = 0; }
  else { b.slip = 0; b.accelF = 0; }
  // The heading turns by the average yaw this step; velocity is rebuilt in the frame it was measured in.
  b.vx = u * c - v * n; b.vz = u * n + v * c;
  b.h = wrap(b.h + b.w * dt); b.x += b.vx * dt; b.z += b.vz * dt;
  let g = W ? W.height(b.x, b.z) : 0;
  if (g > b.y + .45) { b.block = speed(b); b.x -= b.vx * dt * 1.5; b.z -= b.vz * dt * 1.5; b.vx *= -.25; b.vz *= -.25; g = W.height(b.x, b.z); } // the high end of a ramp is a wall
  let tilt = 0;
  if (!b.air && !onRoof) {
    if (g > b.y) { b.climb = (g - b.y) / dt; b.y = g; tilt = Math.atan2(b.climb, Math.max(3, speed(b))) * Math.sign(u || 1); }
    else if (b.y - g > .02) { if (b.climb > .5) { b.vy = Math.min(8.5, b.climb * 1.6); b.y = Math.max(b.y, g + .03); b.vp = -.35; b.air = true; b.jump = true; } else if (b.y - g < .3) { tilt = -Math.atan2((b.y - g) / dt, Math.max(3, speed(b))); b.y = g; } else b.air = true; b.climb = 0; }
    else b.climb = 0;
  }
  // Hops, rolls and landings. Returns the landing speed when the car comes down hard.
  let land = 0;
  if (b.air) {
    b.vy -= G * dt; b.y += b.vy * dt; b.pitch += b.vp * dt; b.roll += b.vr * dt;
    if (b.y <= g) {
      land = -b.vy; b.y = g; b.climb = 0; b.vy = land > 5 ? land * .24 : 0; b.vp *= .3; b.pitch = wrap(b.pitch); b.roll = wrap(b.roll);
      if (Math.abs(b.roll) > 1.75) { b.roof = Math.max(b.roof, 1.25); b.vr = 0; } else b.vr *= .25;
    }
  } else if (onRoof) {
    b.roll += wrap(Math.PI - b.roll) * Math.min(1, dt * 10); b.pitch *= Math.exp(-dt * 8); b.roof -= dt;
    if (b.roof <= 0) { b.roof = 0; b.vy = 7.6; b.vr = Math.PI / .69; b.y = g + .03; } // the neighbours flip you back
  } else {
    b.vp += ((tilt - b.pitch) * 150 - b.vp * 13) * dt; b.vr += (-b.roll * 150 - b.vr * 13) * dt; b.pitch += b.vp * dt; b.roll += b.vr * dt;
  }
  return land;
}

const PTS = []; for (let i = 0; i <= 6; i++) { const t = i / 3 - 1; PTS.push([t, 1], [t, -1]); } for (let i = 1; i <= 2; i++) { const t = (i / 3) * 2 - 1; PTS.push([1, t], [-1, t]); }

/** Keeps a car out of the buildings. Returns {v, x, z, nx, nz} for the hit, or null. */
export function hitWalls(b, W) {
  const s = b.spec; if (W.dist(b.x, b.z) > hyp(s.hl, s.hw) + .1) return null;
  const c = Math.cos(b.h), n = Math.sin(b.h); let deep = 0, sx = 0, sz = 0, sw = 0;
  for (const [a, e] of PTS) {
    const x = b.x + a * s.hl * c - e * s.hw * n, z = b.z + a * s.hl * n + e * s.hw * c, d = b.y > .9 ? W.distSolid(x, z) : W.dist(x, z);
    if (d < 0) { sx += x * -d; sz += z * -d; sw -= d; if (d < deep) deep = d; }
  }
  if (!sw) return null;
  const px = sx / sw, pz = sz / sw; let [nx, nz] = W.normal(px, pz);
  // A barrier is thin: whoever lands across it always leaves on the side where most of the car is. Otherwise one end is pushed left and the other right, for ever.
  if (W.distSolid(px, pz) > .6) { const o = (b.x - px) * nx + (b.z - pz) * nz; if (o < 0) { nx = -nx; nz = -nz; } deep = Math.max(-.3, Math.min(deep, -.06)); }
  b.x += nx * -deep; b.z += nz * -deep;
  const rx = px - b.x, rz = pz - b.z, vx = b.vx - b.w * rz, vz = b.vz + b.w * rx, vn = vx * nx + vz * nz;
  if (vn >= 0) return null;
  const rn = rx * nz - rz * nx, e = -vn > 4 ? .22 : 0, j = (-(1 + e) * vn) / (b.invM + rn * rn * b.invI);
  const tx = -nz, tz = nx, vt = vx * tx + vz * tz, rt = rx * tz - rz * tx, jt = clamp(-vt / (b.invM + rt * rt * b.invI), -j * .16, j * .16);
  const ix = nx * j + tx * jt, iz = nz * j + tz * jt;
  b.vx += ix * b.invM; b.vz += iz * b.invM; b.w += (rx * iz - rz * ix) * b.invI * .8;
  return { v: -vn, x: px, z: pz, nx, nz };
}

function corners(b) {
  const s = b.spec, c = Math.cos(b.h), n = Math.sin(b.h), o = [];
  for (const [a, e] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) o.push([b.x + a * s.hl * c - e * s.hw * n, b.z + a * s.hl * n + e * s.hw * c]);
  return o;
}
const local = (b, x, z) => { const c = Math.cos(b.h), n = Math.sin(b.h), dx = x - b.x, dz = z - b.z; return [dx * c + dz * n, -dx * n + dz * c]; };

/** Car against car. Returns {v, x, z, nx, nz} with the normal pointing from a to b, or null. */
export function hitCars(a, b) {
  const R = hyp(a.spec.hl, a.spec.hw) + hyp(b.spec.hl, b.spec.hw), dx = b.x - a.x, dz = b.z - a.z;
  if (dx * dx + dz * dz > R * R || Math.abs(a.y - b.y) > 1.5) return null;
  const A = corners(a), B = corners(b); let best = 1e9, nx = 0, nz = 0;
  for (const h of [a.h, a.h + Math.PI / 2, b.h, b.h + Math.PI / 2]) {
    let ax = Math.cos(h), az = Math.sin(h); if (ax * dx + az * dz < 0) { ax = -ax; az = -az; }
    let am = -1e9, bm = 1e9; for (const p of A) am = Math.max(am, p[0] * ax + p[1] * az); for (const p of B) bm = Math.min(bm, p[0] * ax + p[1] * az);
    const o = am - bm; if (o <= 0) return null; if (o < best) { best = o; nx = ax; nz = az; }
  }
  let px = 0, pz = 0, k = 0;
  for (const p of A) { const l = local(b, p[0], p[1]); if (Math.abs(l[0]) <= b.spec.hl + .02 && Math.abs(l[1]) <= b.spec.hw + .02) { px += p[0]; pz += p[1]; k++; } }
  for (const p of B) { const l = local(a, p[0], p[1]); if (Math.abs(l[0]) <= a.spec.hl + .02 && Math.abs(l[1]) <= a.spec.hw + .02) { px += p[0]; pz += p[1]; k++; } }
  if (k) { px /= k; pz /= k; } else { px = (a.x + b.x) / 2; pz = (a.z + b.z) / 2; }
  const tm = a.invM + b.invM; a.x -= nx * best * (a.invM / tm); a.z -= nz * best * (a.invM / tm); b.x += nx * best * (b.invM / tm); b.z += nz * best * (b.invM / tm);
  const ax = px - a.x, az = pz - a.z, bx = px - b.x, bz = pz - b.z;
  const vax = a.vx - a.w * az, vaz = a.vz + a.w * ax, vbx = b.vx - b.w * bz, vbz = b.vz + b.w * bx;
  const vn = (vbx - vax) * nx + (vbz - vaz) * nz; if (vn >= 0) return null;
  const ca = ax * nz - az * nx, cb = bx * nz - bz * nx, e = -vn > 5 ? .28 : .05;
  const j = (-(1 + e) * vn) / (tm + ca * ca * a.invI + cb * cb * b.invI);
  const tx = -nz, tz = nx, vt = (vbx - vax) * tx + (vbz - vaz) * tz, ta = ax * tz - az * tx, tb = bx * tz - bz * tx;
  const jt = clamp(-vt / (tm + ta * ta * a.invI + tb * tb * b.invI), -j * .3, j * .3), ix = nx * j + tx * jt, iz = nz * j + tz * jt;
  a.vx -= ix * a.invM; a.vz -= iz * a.invM; a.w -= (ax * iz - az * ix) * a.invI; b.vx += ix * b.invM; b.vz += iz * b.invM; b.w += (bx * iz - bz * ix) * b.invI;
  a.w = clamp(a.w, -7, 7); b.w = clamp(b.w, -7, 7);
  return { v: -vn, x: px, z: pz, nx, nz, la: local(a, px, pz), lb: local(b, px, pz), va: vax * nx + vaz * nz, vb: -(vbx * nx + vbz * nz) };
}
