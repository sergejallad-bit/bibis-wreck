// Does a slow phone get lighter graphics by itself? Plays pretended frame times: PHONE=1 node tests/shot.mjs tests/slow.mjs
export default async ({ page }) => {
  let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, x); if (!v) bad++; };
  const fresh = q => page.evaluate(async q => { localStorage.clear(); if (q != null) localStorage.setItem('bw-q2', q); }, q).then(() => page.reload()).then(() => page.waitForFunction(() => window.BW && !document.getElementById('start').disabled, null, { timeout: 110000 })).then(() => page.evaluate(() => BW.manual()));
  const frames = (fps, s) => page.evaluate(([fps, s]) => { for (let t = 0; t < s; t += 1 / fps) BW.adapt(1 / fps); return [BW.setting, BW.level]; }, [fps, s]);
  await page.evaluate(() => BW.quality(1)); let r = await frames(60, 12); ok('a fast phone keeps Balanced in the menu', r[0] === 1, r);
  await page.evaluate(() => { BW.start('taxi', 7); BW.run(3.4); }); r = await frames(60, 20); ok('and in the round', r[0] === 1 && r[1] === 0, r);
  r = await frames(30, 20); ok('a phone that saves power at an even 30 keeps its setting in this round', r[0] === 1, r);
  await page.evaluate(() => { BW.quality(1); }); r = await frames(18, 6); ok('18 a second: Light within 6 s of the round', r[0] === 0, r); r = await frames(18, 7); ok('still 18: Fastest', r[0] === -1, r);
  await page.evaluate(() => { BW.quality(1); }); r = await frames(7, 8); ok('7 a second is noticed too', r[0] < 1, r);
  await page.evaluate(() => { BW.quality(-1); }); r = await frames(36, 12); ok('Fastest at 36 a second stays Fastest', r[0] === -1, r); ok('the picture is still drawn', await page.evaluate(() => { BW.run(.1); BW.render(); return BW.info.tris > 1e5; }));
  await fresh(null); await page.evaluate(() => BW.quality(1)); r = await frames(22, 8); ok('22 a second in the menu: Light before the first round', r[0] <= 0, r);
  await fresh(-1); r = await page.evaluate(() => [BW.setting, document.getElementById('quality').value]); ok('the choice is remembered', r[0] === -1 && r[1] === '-1', r); await page.evaluate(() => { BW.start('bus', 3); BW.run(5); BW.render(); }); ok('a city made for an old phone', await page.evaluate(() => BW.info.tris > 1e5));
  await page.evaluate(() => BW.quality(2)); await page.evaluate(() => BW.render()); ok('back up to Rich', await page.evaluate(() => BW.setting === 2));
  if (bad) process.exitCode = 1;
};
