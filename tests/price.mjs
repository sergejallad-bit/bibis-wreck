// The bolts you have and the price of the next repair are always on the screen: node tests/shot.mjs tests/price.mjs (and with PHONE=1)
export default async ({ page, shot }) => {
  let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : x); if (!v) bad++; }, tag = process.env.PHONE ? 'phone_' : '';
  const run = s => page.evaluate(s => BW.run(s), s), box = () => page.evaluate(() => ({ n: document.getElementById('tokens').textContent + document.getElementById('need').textContent, t: document.getElementById('price').firstChild.textContent, h: document.getElementById('hint').textContent, c: document.getElementById('call').textContent }));
  const has = async (n, tokens, set = {}) => { await page.evaluate(([t, s]) => { Object.assign(BW.me, { tokens: t }, s); }, [tokens, set]); await run(.05); const b = await box(); return [n, b]; };
  await page.evaluate(() => document.getElementById('start').click()); await run(3.3);
  await page.evaluate(() => { for (const c of BW.match.cars.slice(1)) { c.brain.think = 1e9; Object.assign(c.b, { x: 900 + c.b.x % 90, z: -240 }); } });
  let b = await box(); ok('a round starts with the price', b.n === '0/3' && b.t === '3 more for a repair', JSON.stringify(b));
  ok('the words can be read', await page.evaluate(() => { const e = document.getElementById('price').firstChild, r = e.getBoundingClientRect(); return parseFloat(getComputedStyle(e).fontSize) >= 11 && r.width > 40 && r.height > 10; }));
  [, b] = await has('', 2, { hp: 40 }); ok('counts down what is missing', b.n === '2/3' && b.t.startsWith('1 more') && b.h === 'Collect 1 more for a repair', JSON.stringify(b)); await shot(tag + 'price_missing');
  [, b] = await has('', 4); ok('says when it is enough', b.n === '4/3' && b.t === 'Enough for a repair', JSON.stringify(b)); await shot(tag + 'price_enough');
  await page.evaluate(() => { const me = BW.me, q = BW.match.shops[0]; Object.assign(me.b, { x: q.x, z: q.z, g: q.y, y: 0, vy: 0, roll: 0, pitch: 0, h: -1.53, vx: 0, vz: 0, w: 0 }); BW.views.get(me.id).prev = { ...me.b }; });
  await run(.2); b = await box(); ok('paying moves on to the next price', b.n === '1/5' && b.t.startsWith('4 more'), JSON.stringify(b));
  await run(4.2); b = await box(); ok('and the repair says so', b.c.includes('next repair costs 5'), JSON.stringify(b)); await shot(tag + 'price_next');
  [, b] = await has('', 12, { repairs: 6 }); ok('long numbers', b.n === '12/15', JSON.stringify(b));
  ok('nothing overlaps', await page.evaluate(() => { const R = s => document.querySelector(s).getBoundingClientRect(), p = R('#purse'); return [...document.querySelectorAll('#rivals div, #call, #me, #wheel')].every(e => { const r = e.getBoundingClientRect(); return !r.width || r.left >= p.right || r.right <= p.left || r.top >= p.bottom || r.bottom <= p.top; }); })); await shot(tag + 'price_long');
  await page.evaluate(() => { BW.match.closed = true; }); await run(.05); b = await box(); ok('closed shops have no price', b.n === '12' && b.t === 'Repair shops are closed', JSON.stringify(b));
  if (bad) process.exitCode = 1;
};
