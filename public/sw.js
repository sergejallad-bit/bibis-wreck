// Keeps the game's files on the device, so that it starts quickly and also without internet. Never plays an old version: every start first asks the
// server for the list of files with their fingerprints (/files.json, one small answer) and takes from the device only what still has the same one.
const BOX = 'bw-files', FONTS = 'bw-fonts', LIST = '/files.json', NOW = '/list-now', WHOLE = '/list-whole'; // WHOLE: the last version that is here completely
let now = null;
self.addEventListener('install', () => self.skipWaiting());
const read = async k => { const r = await (await caches.open(BOX)).match(k); return r ? r.json() : null; }, write = async (k, m) => { try { await (await caches.open(BOX)).put(k, new Response(JSON.stringify(m))); } catch { /* no room left: then without */ } };
const key = (u, m) => u + '?f=' + encodeURIComponent(m.files[u]), print = r => (r.headers.get('etag') || '').replace(/^W\/|"/g, '');

/** One file, from the device when it is the right one. kept says whether it is on the device now. */
async function get(u, m) {
  const box = await caches.open(BOX), k = key(u, m), old = await box.match(k, { ignoreVary: true }); if (old) return { r: old, kept: true };
  const r = await fetch(u, { cache: 'no-cache' }); let kept = false; if (r.ok && print(r) === m.files[u]) try { await box.put(k, r.clone()); kept = true; } catch { /* no room left */ } return { r, kept };
}
async function page(q) {
  let m = null; try { const r = await fetch(LIST, { cache: 'no-store', signal: AbortSignal.timeout(7000) }); if (r.ok) m = await r.json(); else if (r.status < 500) return fetch(q); } catch { /* no internet */ }
  if (m) try { const { r } = await get('/', m); if (r.ok) { now = m; await write(NOW, m); return r; } } catch { /* gone in this very moment */ }
  m = await read(WHOLE); if (!m) return fetch(q); now = m; await write(NOW, m); return (await get('/', m)).r;
}
async function file(q, u) { now ??= await read(NOW); return now?.files[u] ? (await get(u, now)).r : fetch(q); }
async function font(q) { const box = await caches.open(FONTS), old = await box.match(q.url, { ignoreVary: true }); if (old) return old; const r = await fetch(q.url, { mode: 'cors', credentials: 'omit' }); if (r.ok) box.put(q.url, r.clone()).catch(() => {}); return r; }
/** Fetches what is still missing, then throws the older versions away. */
async function fill() {
  let m; try { const r = await fetch(LIST, { cache: 'no-store' }); if (!r.ok) return; m = await r.json(); } catch { return; }
  const todo = Object.keys(m.files); let all = true; await Promise.all([0, 1, 2, 3].map(async () => { for (let u; (u = todo.pop());) try { if (!(await get(u, m)).kept) all = false; } catch { all = false; } })); if (!all) return;
  await write(WHOLE, m); const box = await caches.open(BOX), cur = (await read(NOW)) || m, keep = new Set([NOW, WHOLE]); for (const l of [m, cur]) for (const u in l.files) keep.add(key(u, l)); for (const q of await box.keys()) { const u = new URL(q.url); if (!keep.has(u.pathname + u.search)) await box.delete(q, { ignoreVary: true }); }
}
self.addEventListener('message', e => { if (e.data === 'fill') e.waitUntil(fill()); });
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET') return; const u = new URL(q.url); if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.host)) { e.respondWith(font(q)); return; }
  if (u.origin !== location.origin || u.pathname === LIST || u.pathname === '/health') return; if (q.mode === 'navigate') { if (u.pathname === '/' || u.pathname === '/index.html') e.respondWith(page(q)); return; } e.respondWith(file(q, u.pathname));
});
