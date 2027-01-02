// The line to the server: one WebSocket, which comes back by itself when a phone loses its signal.
import { readCars, packInputs } from './wire.js';

/** on: {room, in, start, done, state, error, bye}. Everything about a running match goes to link.match, when there is one. */
export function connect(url, on, Socket = globalThis.WebSocket) {
  const L = { match: null, room: null, ping: null, token: null, code: null, state: 'off', hello: null }; let ws = null, tries = 0, timer = 0, beat = 0, closed = false, inside = false, late = [], heard = 0;
  const state = s => { if (L.state !== s) { L.state = s; on.state?.(s); } }, say = o => { if (ws?.readyState === 1) ws.send(typeof o === 'string' ? o : JSON.stringify(o)); };
  function open() {
    clearTimeout(timer); state(tries ? 'again' : 'opening'); const w = (ws = new Socket(url)); w.binaryType = 'arraybuffer';
    w.onopen = () => { heard = performance.now(); state('on'); if (L.hello) say({ ...L.hello, code: L.code || L.hello.code, token: L.token || L.hello.token, again: inside }); };
    w.onmessage = e => { if (w !== ws) return; heard = performance.now(); if (typeof e.data !== 'string') { const S = readCars(e.data), q = { ...S, cars: S.cars }; if (late) late.push(q); L.match?.take(q); return; }
      const q = JSON.parse(e.data); if (q.k === 's') { L.match?.take(q); return; } if (q.k === 'pong') { const d = performance.now() - q.t; L.ping = L.ping == null ? d : L.ping * .7 + d * .3; return; }
      if (q.k === 'in') { L.token = q.token; L.code = q.code; tries = 0; inside = true; } if (q.k === 'room') L.room = q; if (q.k === 'done' && L.match) L.match.ended = true; if (q.k === 'start' && L.match) L.match.ended = true; if (q.k === 'error' || q.k === 'bye') { closed = true; w.close(); state('off'); } on[q.k]?.(q); };
    w.onclose = () => { if (w !== ws) return; ws = null; if (closed) { state('off'); return; } if (++tries > 9) { state('off'); on.error?.({ why: 'lost' }); return; } state('again'); timer = setTimeout(open, Math.min(5000, 250 * 1.7 ** tries)); }; w.onerror = () => {};
  }
  L.enter = hello => { L.hello = hello; L.code = hello.code || null; L.token = hello.token || null; closed = inside = false; tries = 0; if (ws?.readyState === 1) say(hello); else if (ws?.readyState !== 0) open(); };
  L.say = say; L.steer = (from, list) => { if (ws?.readyState === 1) ws.send(packInputs(from, list)); };
  L.leave = () => { closed = true; say({ k: 'leave' }); clearInterval(beat); clearTimeout(timer); ws?.close(); ws = null; L.match = null; L.room = null; state('off'); };
  /** The page came back from sleep: do not wait for the next try. */
  L.wake = () => { if (!closed && !ws && L.state === 'again') { tries = Math.min(tries, 3); open(); } };
  beat = setInterval(() => { if (ws?.readyState === 1) { if (performance.now() - heard > 9000) { const w = ws; ws = { readyState: 3 }; w.onclose = null; w.close(); ws = null; tries++; state('again'); open(); return; } say({ k: 'ping', t: performance.now() }); } }, 2000); beat.unref?.(); late = null; return L;
}
