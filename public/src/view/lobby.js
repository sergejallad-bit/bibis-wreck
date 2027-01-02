// Playing online: finding an open room or making one, sending its link, and waiting together. Only there when the page comes from the online
// server (server/index.js), which says so in the page itself.
import { connect } from '../net/link.js';
import { CARS } from '../sim/cars.js';
import { VERSION, renew, setupInstall } from './install.js';

const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const ONLINE = !!document.querySelector('meta[name=bibis-online]');
const WHY = { closed: 'This room is closed. Choose an open one or make your own.', full: 'This room is full: ten is the limit.', busy: 'All rooms are taken right now. Try again in a few minutes.', kicked: 'The host removed you from this room.', old: 'There is a newer version of the game. Close it and open it again.', lost: 'The connection is gone. Check your internet and join again.', elsewhere: 'You opened this room in another window.', broken: 'Something broke in this room, sorry. Make a new one.' };
const tab = { get(k) { try { return sessionStorage.getItem('bw-' + k) || ''; } catch { return ''; } }, set(k, v) { try { sessionStorage.setItem('bw-' + k, v); } catch { /* private window */ } } };

/** api: {store, pick(), sky(), start(q), line(), audio(), wide()}. */
export function setupLobby(api) {
  const code0 = new URLSearchParams(location.search).get('r') || '', P = { link: null, open: false, room: null }; let code = code0, note = '', title = '', busy = false, tabNow = 'rooms', open = api.store.get('open', '0') === '1', list = null, listed = false, sure = 0, drawn = '', who = api.store.get('who', '');
  if (!who) api.store.set('who', who = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''));
  let old = false; if (!ONLINE) return P; setupInstall(() => api.idle() && !P.room && !busy && document.activeElement?.tagName !== 'INPUT'); $('friends').hidden = false; $('nick').value = api.store.get('nick', ''); const url = () => location.origin + location.pathname + '?r=' + code;
  const address = c => { try { history.replaceState(null, '', c ? '?r=' + c : location.pathname); } catch { /* a page inside another page */ } };
  const link = () => (P.link ??= connect(location.origin.replace(/^http/, 'ws') + '/play', {
    in(q) { busy = listed = false; note = ''; code = q.code; tab.set('room-' + code, q.token); address(code); }, room(q) { P.room = q; draw(); }, start: q => api.start(q), state() { api.line(); draw(); },
    look(q) { title = q.name; draw(); }, rooms(q) { list = q.list; rows(); }, bye(q) { out(q.why); }, error(q) { if (q.why === 'old') { const c = code; old = true; renew(() => address(c)).then(y => { if (!y) out('old'); }); return; } out(q.why); }, done() { draw(); } }));
  function out(why) { busy = false; note = WHY[why] || WHY.lost; P.room = null; if (why === 'closed' || why === 'kicked' || listed) { code = ''; address(''); } listed = false; P.show(true); api.gone(); }
  P.show = on => { P.open = on; $('room').hidden = !on; $('menu').classList.toggle('inroom', on); $('start').hidden = $('friends').hidden = on; draw(); ask(); };
  /** The list of open rooms stays fresh while somebody looks at it. */
  function ask() { if (!P.open || old || P.room || code || busy || tabNow !== 'rooms' || document.hidden) return; const L = link(); if (L.state === 'on') L.say({ k: 'rooms' }); else if (L.state === 'off') L.enter({ k: 'rooms', v: VERSION }); }
  setInterval(ask, 3000);
  P.car = id => { if (P.room) P.link.say({ k: 'car', car: id }); };
  P.leave = () => { P.link?.leave(); P.link = P.room = null; code = ''; title = ''; note = ''; list = null; address(''); P.show(false); };
  function enter(c = code) { const name = $('nick').value.trim(); if (busy) return; if (!name) { note = 'The others need to know who wrecked them: type a name.'; draw(); $('nick').focus(); return; } api.store.set('nick', name); api.audio(); listed = !!c && !code; code = c; busy = true; note = ''; draw(); link().enter({ k: 'join', v: VERSION, code, name, who, room: $('rname').value, open, car: api.pick(), sky: api.sky(), token: code ? tab.get('room-' + code) : '' }); }
  function rows() {
    const find = $('search').value.trim().toLowerCase(), L = (list || []).filter(r => r.name.toLowerCase().includes(find)).sort((a, b) => (a.people >= a.most) - (b.people >= b.most) || a.play - b.play || b.people - a.people);
    const html = L.map(r => `<li><span><b>${esc(r.name)}</b><small>${r.people} of ${r.most} people, ${r.play ? 'round running' : 'waiting to start'}</small></span><button data-code="${esc(r.code)}" aria-label="Join ${esc(r.name)}"${r.people >= r.most || busy ? ' disabled' : ''}>${r.people >= r.most ? 'Full' : 'Join'}</button></li>`).join('');
    if (html !== drawn) $('rooms').innerHTML = drawn = html; $('norooms').textContent = L.length ? '' : !list ? 'Looking for open rooms…' : find && list.length ? 'No open room has this name.' : 'No open rooms right now. Make a public one and others can join you.';
  }
  function draw() {
    if (!P.open) return; const R = P.room, me = R && R.you, boss = R && R.host === me, mine = R?.players.find(p => p.id === me), h = R?.players.find(p => p.id === R.host); $('ask').hidden = !!R; $('inside').hidden = !R; $('roomnote').textContent = P.link?.state === 'again' ? 'Connection lost, trying again…' : note;
    if (!R) { const go = code && !listed; $('tabs').hidden = !!go; $('find').hidden = !!go || tabNow !== 'rooms'; $('make').hidden = !!go || tabNow !== 'make'; $('enter').hidden = !go && tabNow === 'rooms'; for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.tab === tabNow); for (const b of $('make').querySelectorAll('[data-open]')) b.setAttribute('aria-checked', (b.dataset.open === '1') === open);
      $('rname').placeholder = $('nick').value.trim() ? `${$('nick').value.trim()}'s room` : 'For example: Mar Mikhael at night'; rows(); $('roomtitle').textContent = go ? title || 'A room is waiting' : 'Play online'; $('asktext').textContent = go ? 'Pick a car on the left, type your name and join.' : 'Up to ten people in a room. Computer drivers take the empty places.'; $('enter').textContent = busy ? 'One moment…' : go ? 'Join' : 'Make a room'; $('enter').disabled = busy; return; }
    $('roomtitle').textContent = R.name; $('openlabel').hidden = !boss; $('opened').value = R.open ? '1' : '0'; $('link').value = url(); $('who').innerHTML = R.players.map(p => `<li class="${p.id === me ? 'me' : ''}"><img src="cars/${p.car}.webp" alt=""><span><b>${esc(p.name)}</b><small>${p.id === R.host ? 'Host' : ''}${p.id === R.host && p.in ? ', ' : ''}${p.in ? 'driving' : p.id === R.host ? '' : p.ready ? '<i>Ready</i>' : 'Not ready yet'}</small></span>${boss && p.id !== me ? `<button data-kick="${p.id}" aria-label="Remove ${esc(p.name)}">${sure === p.id ? 'Remove?' : '✕'}</button>` : ''}</li>`).join('');
    const bots = Math.max(0, R.field - R.players.length); $('size').hidden = !boss; $('places').value = String(R.field); $('bots').textContent = bots ? `${bots} computer ${bots > 1 ? 'drivers fill' : 'driver fills'} the round up to ${R.field} cars.` : 'No computer drivers in this round.';
    const go = $('go'), back = R.play && mine?.in, can = boss && R.idle, others = R.players.filter(p => p.id !== R.host), set = others.filter(p => p.ready).length;
    go.textContent = back ? 'Back into the round' : can ? (others.length ? 'Start the round' : 'Start alone') : boss ? `Round running, ${R.left} left` : mine?.ready ? 'Ready! Tap to undo' : "I'm ready"; go.disabled = boss && !back && !can; go.dataset.do = back ? 'sync' : boss ? 'start' : 'ready'; go.classList.toggle('set', !back && (boss ? can && others.length > 0 && set === others.length : !!mine?.ready));
    $('wait').textContent = back ? '' : boss ? (!can || !others.length ? '' : set === others.length ? 'Everybody is ready.' : `${set} of ${others.length} ready. You can start anyway.`) : R.play ? `A round is running, ${R.left} cars left. The next one starts when ${h?.name || 'the host'} starts it.` : `Only ${h?.name || 'the host'} can start the round.`;
  }
  $('friends').onclick = () => P.show(true); $('enter').onclick = () => enter(); $('nick').oninput = draw;
  for (const b of $('tabs').children) b.onclick = () => { tabNow = b.dataset.tab; note = ''; draw(); ask(); }; for (const b of $('make').querySelectorAll('[data-open]')) b.onclick = () => { open = b.dataset.open === '1'; api.store.set('open', open ? '1' : '0'); draw(); };
  $('search').oninput = rows; $('search').onkeydown = e => e.stopPropagation(); $('rname').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') enter(); }; $('rooms').onclick = e => { const c = e.target.dataset.code; if (c) enter(c); }; $('opened').onchange = e => P.link?.say({ k: 'open', on: e.target.value === '1' });
  $('who').onclick = e => { const id = +e.target.dataset.kick; if (!id) return; if (sure === id) P.link?.say({ k: 'kick', id }); else { sure = id; setTimeout(() => { if (sure === id) { sure = 0; draw(); } }, 3000); } draw(); };
  $('nick').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && !$('enter').hidden) enter(); }; $('leave').onclick = $('noroom').onclick = P.leave; $('go').onclick = () => { api.audio(); api.wide(); const k = $('go').dataset.do, R = P.room; P.link?.say(k === 'ready' ? { k, on: !R?.players.find(p => p.id === R.you)?.ready } : { k }); }; $('places').onchange = e => P.link?.say({ k: 'field', n: +e.target.value });
  const flash = (b, t) => { const was = b.dataset.t ??= b.textContent; b.textContent = t; setTimeout(() => { b.textContent = was; }, 1600); }; $('copy').onclick = async () => { const i = $('link'); try { await navigator.clipboard.writeText(i.value); } catch { i.focus(); i.select(); document.execCommand?.('copy'); } flash($('copy'), 'Copied'); };
  $('send').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent('Yalla, come and wreck my car in Gemmayzeh: ' + url()), '_blank', 'noopener');
  if (code) { P.show(true); link().enter({ k: 'look', code, v: VERSION }); } return P;
}
export const carName = id => CARS[id]?.name || id;
