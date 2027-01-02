// A phone in a browser with real fingers: PHONE=1 node tests/shot.mjs tests/phone.mjs (add W=400 H=870 to hold it upright with the rotation lock on).
export default async ({ page, shot }) => {
  let bad = 0; const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', n); if (!v) bad++; }, up = !!process.env.H && +process.env.H > +process.env.W, tag = up ? 'up_' : '';
  const cdp = await page.context().newCDPSession(page), W = await page.evaluate(() => innerWidth), VH = await page.evaluate(() => Math.min(innerWidth, innerHeight));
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
  // The one-finger circle, chosen in the pause.
  { const P = await mid('[data-tap=pause]'); await put(6, ...P); await lift(6); await page.selectOption('#pause .steering select', 'circle'); await shot(tag + 'phone_pause_circle'); await page.click('#resume');
    ok('the circle is on, in the settings too', await page.evaluate(() => document.querySelector('#setup .steering select').value === 'circle' && localStorage.getItem('bw-steering') === 'circle' && !document.querySelector('[data-pedal=gas]').offsetWidth && !document.querySelector('[data-pedal=brake]').offsetWidth));
    ok('the circle and its buttons fit', await fits('#wheel, [data-pedal=drift], #power'));
    const go = () => page.evaluate(() => { const c = BW.me, x = c.b.x, z = c.b.z, h = c.b.h; BW.run(.8); return { f: (c.b.x - x) * Math.cos(h) + (c.b.z - z) * Math.sin(h), turn: Math.atan2(Math.sin(c.b.h - h), Math.cos(c.b.h - h)) }; });
    const fresh = () => page.evaluate(() => { BW.start('fancy', 7); BW.run(3.2); for (const c of BW.match.cars) if (c !== BW.me) c.b.stun = 99; }); await fresh();
    await put(7, 130, 300); t = await th(); ok('a resting thumb does nothing', !t.go && !t.steer); await put(7, 130, 250); t = await th(); ok('up is gas, straight on', t.go === 1 && !t.steer); let m = await go(); ok(`drives forward (${m.f.toFixed(1)} m)`, m.f > 2 && Math.abs(m.turn) < .05);
    await put(7, 148, 245); t = await th(); ok(`a small move is a small turn (${t.steer.toFixed(2)})`, t.go === 1 && t.steer > .02 && t.steer < .15); await shot(tag + 'phone_circle'); await put(7, 192, 300); t = await th(); ok('straight right turns fully and keeps the gas', t.go === 1 && t.steer === 1); m = await go(); ok('turns right', m.turn > .1);
    await put(7, 220, 200); await put(7, 130, 250); t = await th(); ok('back from too far, still on the gas', t.go > .9);
    await lift(7); t = await th(); ok('letting go stops all', !t.go && !t.steer); await fresh();
    let blip = 0; await put(7, 130, 300); for (let y = 304; y < 360; y += 4) { await put(7, 130, y); blip = Math.max(blip, (await th()).go); } t = await th(); ok('straight down is reverse, without a push of gas on the way', t.go === -1 && !t.steer && !blip); m = await go(); ok(`drives backward (${m.f.toFixed(1)} m)`, m.f < -1);
    await put(7, 100, 352); t = await th(); ok('reverse turns too', t.go < -.9 && t.steer < -.1); const D = await mid('[data-pedal=drift]'); await put(8, ...D); t = await th(); ok('drift with the other thumb', t.drift === 1 && t.go < 0); await shot(tag + 'phone_circle_back'); await lift(8); await lift(7);
    await put(7, 130, VH - 40); await put(7, 130, VH - 8); ok('reverse also fits near the bottom edge', (await th()).go < -.9); await lift(7); }
  const P = await mid('[data-tap=pause]'); await put(5, ...P); await lift(5); ok('pause opens and fits', await fits('#pause>div')); await shot(tag + 'phone_pause');
  if (bad) process.exitCode = 1;
};
