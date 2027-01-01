// Every sky starts, the light moves on, rain makes the road slippery, and the electricity leaves and comes back: node tests/shot.mjs tests/sky.mjs
export default async ({ page }) => {
  const bad = await page.evaluate(() => { const bad = [], ok = (v, t) => v || bad.push(t); for (const m of ['sunrise', 'day', 'cloudy', 'sunset', 'night', 'rain', 'rainynight']) { BW.mood(m); BW.start('taxi', 3); BW.auto(); BW.run(4); const S = BW.sky, h = S.hour, e = S.sun.intensity; ok(S.name === m, m + ' not chosen'); ok((BW.match.grip < 1) === /rain/.test(m), m + ' grip'); ok(S.rain.m.visible === /rain/.test(m), m + ' drops'); BW.run(3); ok(S.hour > h, m + ' stands still'); ok(Number.isFinite(e) && Number.isFinite(S.exposure), m + ' light'); BW.render(); }
    BW.mood('night'); BW.start('taxi', 3); BW.auto(); BW.run(4); BW.sky.next = 0; BW.run(1.5); ok(BW.sky.power === 0, 'power did not go'); ok(/kahraba/.test(document.getElementById('call').textContent), 'nobody noticed'); BW.run(9); ok(BW.sky.power === 1, 'power did not come back');
    BW.mood(''); const seen = []; for (let i = 0; i < 7; i++) { BW.start('taxi', 3); seen.push(BW.sky.name); } ok(new Set(seen).size === 7, 'skies repeat: ' + seen); return bad; });
  console.log(bad.length ? 'FAILED ' + bad.join(', ') : 'all skies work'); if (bad.length) throw new Error('sky');
};
