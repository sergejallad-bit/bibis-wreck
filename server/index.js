// The online server: hands out the game and runs the rooms. Start it with: npm start
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { createHash } from 'node:crypto'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room, MOST } from './room.js';
import { readInputs } from '../public/src/net/wire.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const HEAD = '<meta name="bibis-online" content="VERSION">\n<link rel="manifest" href="/app.webmanifest"><link rel="icon" type="image/png" href="/icons/icon-192.png"><link rel="apple-touch-icon" href="/icons/apple-180.png"><meta name="theme-color" content="#211a14"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Beirut Wreck"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<script>addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.bwInstall=e;dispatchEvent(new Event("bw-install"))})</script>\n<meta property="og:title" content="Beirut Wreck"><meta property="og:description" content="Somebody wants to wreck your car in Gemmayzeh. Open the link, pick a car and drive."><meta name="robots" content="noindex">\n</head>';

/** opts: port, host, maxRooms, proxy (true when another program in front passes on who is calling). */
export async function serve({ root = ROOT, port = 8080, host = '0.0.0.0', maxRooms = 12, proxy = false, quiet = false } = {}) {
  const files = new Map(), rooms = new Map(), calls = new Map(), opened = new Map(), log = (...a) => { if (!quiet) console.log(new Date().toISOString(), ...a); };
  for (const f of fs.readdirSync(root, { recursive: true })) { const p = path.join(root, f); if (fs.statSync(p).isFile() && TYPES[path.extname(p)]) files.set('/' + f.split(path.sep).join('/'), p); } files.set('/', files.get('/index.html'));
  const ready = new Map(), load = url => { let q = ready.get(url); if (q) return q; let body = fs.readFileSync(files.get(url)); const ext = path.extname(files.get(url)); if (ext === '.html') body = Buffer.from(body.toString().replace('<link rel="icon" href="data:,">\n', '').replace('</head>', HEAD.replace('VERSION', version))); const text = /js|html|css|txt|webmanifest/.test(ext); q = { body, type: TYPES[ext], tag: '"' + createHash('sha1').update(body).digest('base64url').slice(0, 16) + '"', br: text ? zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }) : null, gz: text ? zlib.gzipSync(body) : null }; ready.set(url, q); return q; };
  let version = ''; for (const u of files.keys()) if (!/^\/(index\.html)?$/.test(u)) load(u); // squeezed once, before anybody plays
  const print = u => load(u).tag.slice(1, -1); version = createHash('sha1').update(HEAD + fs.readFileSync(files.get('/')) + [...ready.keys()].sort().map(u => u + print(u)).join()).digest('base64url').slice(0, 12); load('/'); load('/index.html');
  const list = JSON.stringify({ v: version, files: Object.fromEntries([...files.keys()].filter(u => !/^\/(index\.html|sw\.js|app\.webmanifest|icons\/.*)$/.test(u)).map(u => [u, print(u)])) }); // for public/sw.js: what belongs to this version
  const srv = http.createServer((q, r) => {
    let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400).end(); return; } r.setHeader('x-content-type-options', 'nosniff'); r.setHeader('referrer-policy', 'no-referrer');
    if (u === '/health') { const P = [...rooms.values()].reduce((s, o) => s + o.online.length, 0); r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ ok: true, rooms: rooms.size, players: P })); return; }
    if (u === '/files.json') { r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(list); return; }
    if (!files.has(u) || !/^(GET|HEAD)$/.test(q.method)) { r.writeHead(404, { 'content-type': 'text/plain' }).end('Nothing here'); return; }
    const f = load(u), e = q.headers['accept-encoding'] || '', z = f.br && /\bbr\b/.test(e) ? 'br' : f.gz && /\bgzip\b/.test(e) ? 'gz' : 'body', h = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', vary: 'accept-encoding' }; if (q.headers['if-none-match'] === f.tag) { r.writeHead(304, h).end(); return; }
    if (z !== 'body') h['content-encoding'] = z === 'br' ? 'br' : 'gzip'; h['content-length'] = f[z].length; r.writeHead(200, h); r.end(q.method === 'HEAD' ? undefined : f[z]);
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });
  const who = q => (proxy && String(q.headers['x-forwarded-for'] || '').split(',').pop().trim()) || q.socket.remoteAddress;
  srv.on('upgrade', (q, s, head) => {
    const ip = who(q), from = q.headers.origin; let same = true; if (from) try { same = new URL(from).host === q.headers.host; } catch { same = false; } s.on('error', () => {});
    if (q.url.split('?')[0] !== '/play' || !same || (calls.get(ip) || 0) >= 30) { s.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; } s.setNoDelay(true);
    wss.handleUpgrade(q, s, head, w => { calls.set(ip, (calls.get(ip) || 0) + 1); w.on('close', () => { const n = calls.get(ip) - 1; if (n > 0) calls.set(ip, n); else calls.delete(ip); }); talk(w, ip); });
  });
  const no = (w, why) => w.send(JSON.stringify({ k: 'error', why }));
  function talk(w, ip) {
    let p = null, left = 400, t0 = Date.now(); w.room = null; w.alive = true; w.born = t0; w.on('error', () => {}); w.on('pong', () => { w.alive = true; });
    w.on('message', (data, bin) => {
      const t = Date.now(); left = Math.min(400, left + (t - t0) * .25); t0 = t; if (--left < 0) { w.terminate(); return; } const room = w.room;
      if (bin) { const q = readInputs(data); if (q && room && p) room.steer(p, q.from, q.list); return; }
      let q; try { q = JSON.parse(data); } catch { return; } if (!q || typeof q !== 'object') return; if (q.k === 'ping') { w.send(JSON.stringify({ k: 'pong', t: +q.t || 0 })); return; }
      if (!room && typeof q.v === 'string' && q.v !== version) { no(w, 'old'); return; } // a page that was left open since the last version
      if (q.k === 'join' && !room) {
        let o = rooms.get(String(q.code || '')); if (q.code && !o) { no(w, 'closed'); return; }
        if (!o) { const n = (opened.get(ip) || 0) + 1; if (rooms.size >= maxRooms || n > 12) { no(w, 'busy'); return; } opened.set(ip, n); o = new Room(q.sky, { name: q.room, open: q.open }); rooms.set(o.code, o); log('room opened', rooms.size); }
        const text = s => (typeof s === 'string' && s.length <= 40 ? s : ''), by = text(q.who); if (by && o.blocked.has(by)) { no(w, 'kicked'); return; }
        p = o.join(w, { name: q.name, car: q.car, token: text(q.token), who: by, again: q.again === true }); if (!p) { no(w, 'full'); return; } w.room = o; return;
      }
      if (q.k === 'rooms' && !room) { w.send(JSON.stringify({ k: 'rooms', list: [...rooms.values()].filter(o => o.open && o.online.length).map(o => o.card) })); return; }
      if (q.k === 'look' && !room) { const o = rooms.get(String(q.code || '')); if (!o) no(w, 'closed'); else w.send(JSON.stringify({ ...o.info(null), k: 'look' })); return; }
      if (!room || !p) return; if (q.k === 'leave') { w.room = null; room.leave(p); p = null; return; } room.hear(p, q);
    });
    w.on('close', () => { if (w.room && p && p.ws === w) w.room.drop(p); });
  }
  const tick = setInterval(() => { const t = performance.now(); for (const o of rooms.values()) try { o.run(t); } catch (e) { console.error('room stopped', e); for (const p of o.online) { no(p.ws, 'broken'); p.ws.room = null; } rooms.delete(o.code); } }, 4);
  const slow = setInterval(() => { opened.clear(); for (const [k, o] of rooms) { o.sweep(); if (o.dead) { rooms.delete(k); log('room closed', rooms.size); } } }, 60e3);
  const beat = setInterval(() => { for (const w of wss.clients) { if (!w.alive || (!w.room && Date.now() - w.born > 20 * 60e3)) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 12e3);
  await new Promise((ok, no) => srv.once('error', no).listen(port, host, ok)); log('Beirut Wreck is open on port', srv.address().port);
  return { port: srv.address().port, rooms, version, close: () => { clearInterval(tick); clearInterval(slow); clearInterval(beat); for (const w of wss.clients) w.terminate(); return new Promise(r => { srv.close(r); srv.closeAllConnections(); }); } };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const s = await serve({ port: +process.env.PORT || 8080, host: process.env.HOST || '0.0.0.0', maxRooms: +process.env.MAX_ROOMS || 12, proxy: process.env.BEHIND_PROXY === '1' }); for (const k of ['SIGTERM', 'SIGINT']) process.on(k, () => s.close().then(() => process.exit(0)));
}
export { MOST };
