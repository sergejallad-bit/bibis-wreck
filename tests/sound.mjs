// The sound must survive losing, pausing and changing the car. node tests/shot.mjs tests/sound.mjs
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) process.exitCode = 1; };
export default async ({ page }) => {
  // listen to what really reaches the speakers
  await page.evaluate(() => { const C = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...a) { if (d instanceof AudioDestinationNode) { const A = window.EAR = d.context.createAnalyser(); A.fftSize = 2048; C.call(this, A); } return C.call(this, d, ...a); }; });
  const run = s => page.evaluate(s => BW.run(s), s), vis = q => page.isVisible(q);
  const level = () => page.evaluate(async () => { let top = 0; const b = new Float32Array(2048); for (let i = 0; i < 12; i++) { BW.run(.05, .05); await new Promise(r => setTimeout(r, 50)); EAR.getFloatTimeDomainData(b); for (const v of b) { if (!Number.isFinite(v)) return 'broken: ' + v; top = Math.max(top, Math.abs(v)); } } return EAR.context.state === 'running' ? top : EAR.context.state; });
  const hear = async m => { await page.waitForTimeout(400); const l = await level(); ok(l > .003, `${m} (${typeof l === 'number' ? l.toFixed(4) : l})`); };
  const hush = async m => { await page.waitForTimeout(600); const l = await level(); ok(l < .003, `${m} (${typeof l === 'number' ? l.toFixed(4) : l})`); };
  const lose = async () => { await run(4); await page.evaluate(() => { const c = BW.me; c.hp = .01; c.crit = true; c.last = .01; }); await run(1); await page.waitForTimeout(3500); await run(.2); ok(await vis('#end'), 'lost the round'); };
  await page.click('#start'); await run(4); await hear('first round');
  for (let i = 1; i < 4; i++) { await lose(); await page.click('#again'); await run(4); await hear(`lost ${i}, Again`); }
  await lose(); await page.click('#other'); await page.click('[data-car=bus]'); await page.click('#start'); await run(4); await hear('lost, Change car');
  await lose(); await page.click('#watch'); await hear('watching the rest'); await page.keyboard.press('p'); await hush('paused is silent'); await page.click('#quit'); await page.click('#leaveit'); await page.click('#start'); await run(4); await hear('paused while watching, Change car');
  await page.keyboard.press('p'); await page.click('#quit'); await page.click('#leaveit'); await page.click('[data-car=taxi]'); await page.click('#start'); await run(4); await hear('paused, Change car');
  await page.keyboard.press('p'); await page.click('#resume'); await hear('paused, back to it');
  await page.keyboard.press('p'); await page.click('#quit'); await page.click('#leaveit'); await page.click('#about'); await run(3); await hear('paused, superpower demo');
  await page.keyboard.press('Escape'); await page.click('#start'); await run(4); await page.evaluate(() => EAR.context.suspend()); await page.keyboard.press('c'); await hear('put to sleep by the phone, next key'); await page.keyboard.press('m'); await hush('M is silent'); await lose(); await page.click('#again'); await run(4); await hush('M stays silent in the next round'); await page.keyboard.press('m'); await hear('M brings it back');
};
