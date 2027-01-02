// One room: who is in it, and the match they play. The match itself is public/src/sim/, the same code as in single player.
import { randomBytes } from 'node:crypto';
import { createMatch, CARS, CAR_IDS } from '../public/src/sim/match.js';
import { makeBrain } from '../public/src/sim/ai.js';
import { rude } from './words.js';
import { EVERY, PAUSE, TPS, changes, facts, packCars, round, setMargin, tidy } from '../public/src/net/wire.js';

export const MOST = 10;
const SKIES = ['sunset', 'rain', 'night', 'sunrise', 'cloudy', 'rainynight', 'day'], NEVER = new Set(['jump', 'melon', 'powerEnd', 'repairStop']);
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', code = n => [...randomBytes(n)].map(b => LETTERS[b % LETTERS.length]).join('');
/** Names are shown to others: short, one line, no control or invisible characters. */
export const cleanName = (s, most = 16) => String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, most).trim();
const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const known = id => typeof id === 'string' && Object.hasOwn(CARS, id);
const IDLE = round({ hand: 0 }), PRESS = ['power', 'boost', 'hack', 'reset'];

export class Room {
  /** open: everybody finds it in the list of rooms. Otherwise only people with the link come in. */
  constructor(sky = '', { name = '', open = false } = {}) { this.open = open === true; this.title = cleanName(name, 24); this.blocked = new Set(); this.was = new Map(); this.code = code(7); this.players = []; this.field = MOST; this.sky = SKIES.includes(sky) ? sky : ''; this.turn = Math.floor(Math.random() * SKIES.length); this.m = null; this.emptySince = Date.now(); this.n = 0; }
  get name() { const t = this.title && !(this.open && rude(this.title)) ? this.title : ''; return t || `${this.host?.name || 'Driver'}'s room`; }
  get online() { return this.players.filter(p => p.ws); }
  get host() { return this.online[0] || null; }
  /** Nobody left to disturb: a new round may begin. */
  get idle() { return !this.m || this.m.over || !this.online.some(p => p.seat && !this.m.byId[p.seat].dead); }

  // ---------- people ----------
  /** token: this page was here before. who: this browser was here before. again: the same page, back after a broken connection. */
  join(ws, { name, car, token, who = '', again = false }) {
    let p = (token && this.players.find(q => q.token === token)) || (who && this.players.find(q => q.who === who && !q.ws)) || null;
    if (p) { if (p.ws && p.ws !== ws) { p.ws.room = null; this.tell(p, { k: 'bye', why: 'elsewhere' }); p.ws.close(); } }
    else { if (this.online.length >= MOST) return null; p = { token: code(20), id: ++this.n, seat: null, who }; this.players.push(p); }
    // whoever was wrecked and opens the link again waits in the room, and a round that nobody drives in or watches is over
    if (!again && p.seat && !this.drives(p)) this.release(p); if (this.m && !this.players.some(q => q !== p && q.seat && (q.ws || this.drives(q))) && !p.seat) { this.m = null; for (const q of this.players) q.seat = null; }
    if (!again) p.ready = false; p.ws = ws; p.gone = 0; p.name = this.free(this.polite(name), p); if (known(car)) p.car = car; p.car ??= 'taxi'; this.fresh(p); this.tell(p, { k: 'in', code: this.code, token: p.token, id: p.id });
    if (this.m && !this.m.over && !p.seat) this.takeOver(p); this.update(); if (p.seat && this.m) this.begin(p); else if (again) this.tell(p, { k: 'done' }); return p;
  }
  drives(p) { const c = p.seat && this.m?.byId[p.seat]; return !!c && !c.dead; }
  polite(name) { const n = cleanName(name); return n && !(this.open && rude(n)) ? n : 'Driver'; }
  free(name, me) { let n = name, i = 2; while (this.players.some(q => q !== me && (q.ws || this.drives(q)) && q.name === n)) n = `${name.slice(0, 13)} ${i++}`; return n; }
  fresh(p) { p.inputs = new Map(); p.held = IDLE; p.late = {}; p.newest = -1e9; p.margin = 99; }
  /** A connection broke. The seat stays theirs for a while; a computer driver keeps it warm. */
  drop(p) { p.ws = null; p.gone = Date.now(); if (!p.seat) this.players = this.players.filter(q => q !== p); this.update(); }
  leave(p) { this.release(p); this.players = this.players.filter(q => q !== p); p.ws = null; this.update(); }
  release(p) { const c = p.seat && this.m?.byId[p.seat]; p.seat = null; if (c && p.who) this.was.set(p.who, c.id); if (!c || c.dead) return; c.brain ??= makeBrain(this.bot++); c.human = false; this.rename(c, c.brain.who.name); }
  /** Somebody opens the link in the middle of a round: they get the car of a computer driver. Who left this round gets only their own car back, and nothing once it is wrecked. */
  takeOver(p) { const own = this.was.get(p.who), taken = new Set(this.players.map(q => q.seat)), L = this.m.cars.filter(c => c.brain && !c.dead && !taken.has(c.id) && (!own || c.id === own)).sort((a, b) => (b.car === p.car) - (a.car === p.car) || b.hp - a.hp), c = L[0]; if (!c) return; p.seat = c.id; p.away = false; c.brain = null; c.human = true; this.rename(c, p.name); }
  rename(c, name) { const was = c.name; c.name = name; this.extra.push({ type: 'seat', t: this.m.t, g: 0, id: c.id, name, was }); }

  // ---------- messages ----------
  send(p, data) { const w = p.ws; if (w && w.readyState === 1) w.send(data); }
  tell(p, o) { this.send(p, JSON.stringify(o)); }
  info(p) { const h = this.host; return { k: 'room', code: this.code, name: this.name, open: this.open, field: this.field, play: !!this.m && !this.m.over, idle: this.idle, left: this.m && !this.m.over ? this.m.alive().length : 0, host: h?.id ?? 0, you: p?.id ?? 0, players: this.online.map(q => ({ id: q.id, name: q.name, car: q.car, ready: !!q.ready, in: !!(this.m && !this.m.over && q.seat && !this.m.byId[q.seat].dead) })) }; }
  /** One line in the list of open rooms. */
  get card() { return { code: this.code, name: this.name, people: this.online.length, most: MOST, play: !this.idle }; }
  update() { for (const p of this.online) this.tell(p, this.info(p)); if (this.online.length) this.emptySince = 0; else this.emptySince ||= Date.now(); }
  hear(p, q) {
    if (q.k === 'car' && known(q.car)) { p.car = q.car; this.update(); } else if (q.k === 'name') { p.name = this.free(this.polite(q.name || p.name), p); this.update(); }
    else if (q.k === 'field' && p === this.host) { this.field = Math.min(MOST, Math.max(2, Math.round(+q.n) || MOST)); this.update(); } else if (q.k === 'sky' && p === this.host) this.sky = SKIES.includes(q.sky) ? q.sky : '';
    else if (q.k === 'open' && p === this.host) { this.open = q.on === true; for (const o of this.online) { const n = this.polite(o.name); if (n !== o.name) o.name = this.free(n, o); } this.update(); }
    else if (q.k === 'ready' && !!p.ready !== (q.on === true)) { p.ready = q.on === true; this.update(); }
    else if (q.k === 'kick' && p === this.host) { const o = this.online.find(o => o.id === q.id && o !== p); if (o) { if (o.who) this.blocked.add(o.who); this.tell(o, { k: 'bye', why: 'kicked' }); const w = o.ws; w.room = null; this.leave(o); w.close(); } }
    else if (q.k === 'start' && p === this.host && this.idle) this.start(); else if (q.k === 'sync' && this.m && p.seat && Date.now() - (p.synced || 0) > 1500) { p.synced = Date.now(); this.fresh(p); this.begin(p); }
  }
  steer(p, from, list) {
    if (!p.seat || !this.m) return; list.forEach((i, k) => { const t = from + k; if (t > this.tick + 120) return; if (t <= this.tick) { for (const b of PRESS) if (i[b]) p.late[b] = 1; if (t >= p.newest) p.held = i; } else p.inputs.set(t, i); if (t > p.newest) p.newest = t; }); if (p.inputs.size > 200) p.inputs.clear();
  }

  // ---------- the match ----------
  start(seed = Math.floor(Math.random() * 1e9)) {
    const P = mix([...this.online]), used = {}, cast = P.map(p => ({ car: p.car, human: true, name: p.name })), rest = mix(CAR_IDS.filter(c => !P.some(p => p.car === c))), more = [...rest, ...mix([...CAR_IDS])]; this.players = this.players.filter(p => p.ws);
    while (cast.length < Math.max(this.field, P.length)) cast.push({ car: more[(cast.length - P.length) % more.length] }); for (const c of cast) c.color = used[c.car] = (used[c.car] ?? -1) + 1;
    const mood = this.sky || SKIES[this.turn++ % SKIES.length]; this.setup = { seed, rain: /rain/.test(mood), mood, cast }; this.m = createMatch({ seed, rain: this.setup.rain, players: cast.map(c => ({ ...c })) }); this.base = facts(this.m); this.facts = this.base; this.tick = -PAUSE; this.events = []; this.extra = []; this.moving = new Set(); this.moved = new Set(); this.broken = []; this.bot = 3; this.overAt = 0; this.cost = 0; this.was.clear();
    P.forEach((p, i) => { p.seat = 'c' + i; p.ready = false; p.away = false; this.fresh(p); this.begin(p); }); this.update(); this.next = performance.now();
  }
  /** Everything a browser needs to build its own copy of the match, from the beginning or in the middle. */
  begin(p) {
    const now = this.tick > 0 ? { t: this.tick, c: JSON.parse(changes(this.base, facts(this.m))), props: this.broken } : null, all = now && packCars(this.m, this.tick, this.m.parked.filter(c => this.moved.has(c.id))); this.tell(p, { k: 'start', ...this.setup, you: p.seat, tick: this.tick, now }); if (all) this.send(p, setMargin(all, 1));
  }
  drivers() {
    const I = {}; for (const p of this.players) {
      const c = p.seat && this.m.byId[p.seat]; if (!c || c.dead) continue; const lag = this.tick - p.newest, away = !p.ws || (lag > 4 * TPS && this.tick > 4 * TPS);
      if (away !== p.away) { p.away = away; c.brain = away ? makeBrain(this.bot++) : null; } if (away) continue;
      let i = p.inputs.get(this.tick); if (i) { p.held = i; p.inputs.delete(this.tick); } else i = lag > TPS / 2 ? { ...IDLE, hand: 1 } : { ...p.held, power: 0, boost: 0, hack: 0, reset: 0 }; if (PRESS.some(b => p.late[b])) { i = { ...i, ...p.late }; p.late = {}; } I[p.seat] = i; p.margin = Math.min(p.margin, p.newest - this.tick);
    } return I;
  }
  /** One step. Steps before 1 are the countdown. */
  step() {
    const m = this.m; this.tick++; const I = this.drivers();
    if (this.tick > 0) {
      m.step(I); for (const e of m.events) { if (NEVER.has(e.type)) continue; const q = { ...e }; if (e.type === 'damage' && e.l) { const a = m.byId[e.id].b, o = e.by && m.byId[e.by]; q.p = [a.x, a.z, a.h, a.g]; if (o) q.q = [o.b.x, o.b.z, o.b.h]; } if (e.type === 'prop') this.broken.push(e.i); this.events.push(q); }
      for (const c of m.parked) if (!c.rest && !c.gone) { this.moving.add(c.id); this.moved.add(c.id); } if (m.over) this.overAt ||= this.tick;
    }
    if (this.tick % EVERY === 0) this.broadcast();
    if (this.overAt && this.tick - this.overAt > 7 * TPS) { for (const p of this.players) { this.tell(p, { k: 'done' }); p.seat = null; } this.m = null; this.update(); }
  }
  broadcast() {
    const m = this.m, now = facts(m), E = this.events.concat(this.extra), moved = m.parked.filter(c => this.moving.has(c.id) && !c.gone), bytes = packCars(m, this.tick, moved), ch = changes(this.facts, now); for (const c of moved) if (c.rest) this.moving.delete(c.id); this.facts = now; this.events = []; this.extra = [];
    const text = ch !== '[]' || E.length ? `{"k":"s","t":${this.tick},"c":${ch}${E.length ? ',"e":' + JSON.stringify(E, tidy) : ''}}` : null;
    for (const p of this.online) { if (!p.seat) continue; if (p.ws.bufferedAmount > 2e6) { p.ws.terminate(); continue; } if (text) this.send(p, text); if (p.ws.bufferedAmount < 6e4) this.send(p, setMargin(bytes, p.margin)); p.margin = 99; }
    if (E.some(e => e.type === 'wreck' || e.type === 'over')) this.update();
  }
  /** Called all the time. Catches up with the clock, but never for more than a fraction of a second. */
  run(t) {
    if (!this.m) return; if (!this.online.length) { this.next = t; return; } let n = 0; while (this.m && t >= this.next && n++ < 12) { this.next += 1000 / TPS; this.step(); } if (n >= 12) this.next = t;
  }
  /** Seats of people who lost their connection long ago go to somebody else. */
  sweep() { for (const p of [...this.players]) if (!p.ws && Date.now() - p.gone > 90e3) this.leave(p); }
  get dead() { return !this.online.length && this.emptySince && Date.now() - this.emptySince > 15 * 60e3; }
}
