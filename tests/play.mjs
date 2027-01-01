// Uses the page like a person would: real keys, real frames, every menu. node tests/shot.mjs tests/play.mjs
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) process.exitCode = 1; };
export default async ({ page, shot }) => {
  const st = () => page.evaluate(() => ({ mode: BW.mode, x: BW.me.b.x, z: BW.me.b.z, h: BW.me.b.h, tokens: BW.me.tokens, hp: BW.me.hp, charge: BW.me.charge, active: BW.me.active, t: BW.match.t })), run = s => page.evaluate(s => BW.run(s), s);
  for (const id of ['van', 'bus', 'hummer', 'taxi', 'fancy', 'suv', 'truck', 'tow']) { await page.click(`[data-car=${id}]`); ok((await page.textContent('#about')).length > 40, id + ' can be picked and explains its power'); } await page.click('#start'); ok(await page.isVisible('#brief'), 'first start explains the rules'); await shot('brief'); await page.click('#gotit'); ok((await st()).mode === 'count', 'start button starts the countdown'); await run(3.3); ok((await st()).mode === 'play', 'match begins');
  await page.evaluate(() => { for (const c of BW.match.cars) if (c.brain) c.brain.think = 1e9; });
  let a = await st(); await page.keyboard.down('w'); await run(1.2); let b = await st(); ok(Math.hypot(b.x - a.x, b.z - a.z) > 5, 'W drives forward'); await page.keyboard.down('d'); await run(.5); let c = await st(); ok(Math.sin(c.h - b.h) > .1, 'D turns right'); await page.keyboard.up('d'); await page.keyboard.up('w');
  await page.keyboard.press('p'); ok(await page.isVisible('#pause'), 'P pauses'); a = await st(); await run(.5); ok((await st()).t === a.t, 'nothing moves while paused'); await page.click('#resume'); ok((await st()).mode === 'play', 'resume works');
  // hook the nearest car
  await page.evaluate(() => { const m = BW.match, me = BW.me, o = m.cars[1]; const S = (c, x, z, h) => { Object.assign(c.b, { x, z, h, vx: 0, vz: 0, w: 0, y: 0, roll: 0, pitch: 0, roof: 0 }); BW.views.get(c.id).prev = { ...c.b }; }; S(me, -300, 164, 0); S(o, -309, 164, .4); BW.cam.h = 0; me.charge = 1; m.cars.slice(2).forEach((c, i) => S(c, 120 + i * 9, -146 - i * 5, 0)); });
  await run(.05); await page.keyboard.down('Shift'); await run(.1); await page.keyboard.up('Shift'); ok((await st()).active === 'hook', 'Shift fires the superpower'); await page.keyboard.down('w'); await run(.9); await shot('hook'); await page.keyboard.up('w'); ok(await page.evaluate(() => BW.me.hooked === 'c1'), 'the rope holds');
  // repair
  await page.evaluate(() => { const me = BW.me; me.hp = 40; me.tokens = 7; me.active = null; Object.assign(me.b, { x: -228, z: 50, h: -1.53, vx: 0, vz: 0, w: 0 }); BW.views.get('c0').prev = { ...me.b }; BW.cam.h = -1.53; BW.match.cars.slice(1).forEach((c, i) => Object.assign(c.b, { x: 120 + i * 9, z: -146 - i * 5, vx: 0, vz: 0 })); }); await run(1.5); await shot('repair'); await run(3); b = await st(); ok(b.hp > 90 && b.tokens === 4, `repair heals (${Math.round(b.hp)}) and costs 3 tokens (${b.tokens} left)`);
  // buy a refill
  await page.evaluate(() => { BW.me.charge = .1; }); await page.keyboard.down('e'); await run(.05); await page.keyboard.up('e'); b = await st(); ok(b.charge === 1 && b.tokens === 1, 'E buys a power refill');
  // win
  await page.evaluate(() => { BW.match.cars.slice(1).forEach(c => { c.hp = .01; c.lastHitBy = 'c0'; c.lastHitT = BW.match.t; c.crit = true; c.last = .01; }); }); await run(4); await page.waitForTimeout(2300); await shot('win'); ok(await page.isVisible('#end') && /Last car/.test(await page.textContent('#etitle')), 'win screen shows'); await page.click('#again'); ok((await st()).mode === 'count', 'play again works');
  for (const q of [0, 2]) { await page.evaluate(q => { BW.quality(q); BW.run(3.4); }, q); await shot('quality' + q); }
  await page.keyboard.press('p'); await page.click('#quit'); ok(await page.isVisible('#menu'), 'back to the menu');
};
