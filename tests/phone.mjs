// A phone in a browser with real fingers: PHONE=1 node tests/shot.mjs tests/phone.mjs (add W=400 H=870 to hold it upright with the rotation lock on).
export default async ({ page, shot }) => {
  let bad = 0; const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', n); if (!v) bad++; }, up = !!process.env.H && +process.env.H > +process.env.W, tag = up ? 'up_' : '';
  const cdp = await page.context().newCDPSession(page), W = await page.evaluate(() => innerWidth);
  const fingers = new Map(), send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers].map(([id, [x, y]]) => up ? { id, x: W - y, y: x } : { id, x, y }) }); // x, y as the driver sees them
  const put = async (id, x, y) => { const t = fingers.has(id) ? 'touchMove' : 'touchStart'; fingers.set(id, [x, y]); await send(t); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); }, lift = id => { fingers.delete(id); return send('touchEnd'); };
  const mid = s => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return innerHeight > innerWidth ? [y, innerWidth - x] : [x, y]; }, s);
  const th = () => page.evaluate(() => ({ ...BW.thumbs })), fits = s => page.evaluate(s => [...document.querySelectorAll(s)].every(e => { const r = e.getBoundingClientRect(); return r.width && r.x >= -1 && r.y >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }), s);
  ok('the menu fits', await fits('#start, #about, #how, #gear, #cars, [data-car=taxi]')); await shot(tag + 'phone_menu');
  await page.tap('[data-car=fancy]'); await page.tap('#how'); ok('the rules fit', await fits('#brief>div')); await page.tap('#gotit'); await page.tap('#gear'); ok('the settings fit', await fits('#setup>div')); await page.tap('#setok');
  { const [x, y] = [150, 260]; await put(9, x, y); for (let i = 1; i < 9; i++) await put(9, x, y - i * 22); await lift(9); await page.waitForTimeout(300); ok('the car list scrolls under a finger', await page.evaluate(() => document.getElementById('cars').scrollTop > 60)); } await page.tap('#start'); await page.evaluate(() => BW.run(3.2));
  ok('the controls fit', await fits('#pads button, #wheel, #map, #power, #purse, #rivals div'));
  const gas = await mid('[data-pedal=gas]'), brake = await mid('[data-pedal=brake]'), drift = await mid('[data-pedal=drift]'), ring = await mid('#power');
  await put(1, ...gas); ok('gas', (await th()).gas === 1); const a = await page.evaluate(() => { const c = BW.me, x = c.b.x, z = c.b.z; BW.run(1.2); return Math.hypot(c.b.x - x, c.b.z - z); }); ok(`the car drives (${a.toFixed(1)} m)`, a > 2);
  await put(2, 150, 300); await put(2, 205, 300); let t = await th(); ok('steers right while on the gas', t.steer > .8 && t.gas === 1); await shot(tag + 'phone_drive'); await put(2, 120, 300); ok('steers left', (await th()).steer < -.3);
  await put(1, ...brake); t = await th(); ok('thumb slides from gas to brake', t.brake === 1 && t.gas === 0 && t.steer < 0); await put(1, ...drift); t = await th(); ok('and to drift, which is then a handbrake', t.drift === 1 && t.brake === 0 && !t.keep); await lift(1);
  await lift(2); t = await th(); ok('everything lets go', !Object.values(t).some(v => v));
  await put(1, ...gas); await put(1, ...drift); ok('from gas to drift keeps the gas', (await th()).keep === 1); await lift(1); await page.waitForTimeout(500); await put(1, ...drift); ok('drift alone does not', !(await th()).keep); await lift(1); await put(1, ...gas); await lift(1); await put(1, ...drift); ok('a quick hop from gas keeps it', (await th()).keep === 1); await lift(1);
  await page.evaluate(() => { BW.me.charge = 1; }); await put(3, ...ring); ok('the ring answers', (await th()).power === 1); await lift(3); await page.evaluate(() => BW.run(.1)); ok('the superpower fires', await page.evaluate(() => !!BW.me.active));
  await page.evaluate(() => { BW.me.tokens = 5; BW.run(.2); }); const f = await mid('#boost'); await put(4, ...f); ok('fill now answers', (await th()).boost === 1); await lift(4);
  const P = await mid('[data-tap=pause]'); await put(5, ...P); await lift(5); ok('pause opens and fits', await fits('#pause>div')); await shot(tag + 'phone_pause');
  if (bad) process.exitCode = 1;
};
