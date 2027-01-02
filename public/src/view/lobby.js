// Playing with friends: making a room, sending its link, and waiting together. Only there when the page comes from the online
// server (server/index.js), which says so in the page itself.
import { connect } from '../net/link.js';
import { CARS } from '../sim/cars.js';

const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const ONLINE = !!document.querySelector('meta[name=bibis-online]');
const WHY = { closed: 'This room is closed. Ask your friends for a new link, or make your own room.', full: 'This room is full: ten is the limit.', busy: 'All rooms are taken right now. Try again in a few minutes.', lost: 'The connection is gone. Check your internet and join again.', elsewhere: 'You opened this room in another window.', broken: 'Something broke in this room, sorry. Make a new one.' };
const tab = { get(k) { try { return sessionStorage.getItem('bw-' + k) || ''; } catch { return ''; } }, set(k, v) { try { sessionStorage.setItem('bw-' + k, v); } catch { /* private window */ } } };

/** api: {store, pick(), sky(), start(q), line(), audio(), wide()}. */
export function setupLobby(api) {
  const code0 = new URLSearchParams(location.search).get('r') || '', P = { link: null, open: false, room: null }; let code = code0, note = '', host = '', busy = false;
  if (!ONLINE) return P; $('friends').hidden = false; $('nick').value = api.store.get('nick', ''); const url = () => location.origin + location.pathname + '?r=' + code;
  const address = c => { try { history.replaceState(null, '', c ? '?r=' + c : location.pathname); } catch { /* a page inside another page */ } };
  const link = () => (P.link ??= connect(location.origin.replace(/^http/, 'ws') + '/play', {
    in(q) { busy = false; note = ''; code = q.code; tab.set('room-' + code, q.token); address(code); }, room(q) { P.room = q; draw(); }, start: q => api.start(q), state() { api.line(); draw(); },
    look(q) { host = q.players.find(p => p.id === q.host)?.name || ''; draw(); }, bye(q) { out(q.why); }, error(q) { out(q.why); }, done() { draw(); } }));
  function out(why) { busy = false; note = WHY[why] || WHY.lost; P.room = null; if (why === 'closed') { code = ''; address(''); } P.show(true); api.gone(); }
  P.show = on => { P.open = on; $('room').hidden = !on; $('menu').classList.toggle('inroom', on); $('start').hidden = $('friends').hidden = on; draw(); };
  P.car = id => { if (P.room) P.link.say({ k: 'car', car: id }); };
  P.leave = () => { P.link?.leave(); P.link = P.room = null; code = ''; host = ''; note = ''; address(''); P.show(false); };
  function enter() { const name = $('nick').value.trim(); if (!name) { note = 'Your friends need to know who wrecked them: type a name.'; draw(); $('nick').focus(); return; } api.store.set('nick', name); api.audio(); busy = true; note = ''; draw(); link().enter({ k: 'join', code, name, car: api.pick(), sky: api.sky(), token: code ? tab.get('room-' + code) : '' }); }
  function draw() {
    if (!P.open) return; const R = P.room, me = R && R.you, boss = R && R.host === me, mine = R?.players.find(p => p.id === me), h = R?.players.find(p => p.id === R.host); $('ask').hidden = !!R; $('inside').hidden = !R; $('roomnote').textContent = P.link?.state === 'again' ? 'Connection lost, trying again…' : note;
    if (!R) { $('roomtitle').textContent = code ? (host ? `${host}'s room` : 'A room is waiting') : 'Play with friends'; $('asktext').textContent = code ? 'Pick a car on the left, type your name and join.' : 'Make a private room and send the link. Up to ten people can join, computer drivers take the empty places.'; $('enter').textContent = busy ? 'One moment…' : code ? 'Join' : 'Make a room'; $('enter').disabled = busy; return; }
    $('roomtitle').textContent = boss ? 'Your room' : `${h?.name || 'Your'}'s room`; $('link').value = url(); $('who').innerHTML = R.players.map(p => `<li class="${p.id === me ? 'me' : ''}"><img src="cars/${p.car}.webp" alt=""><span><b>${esc(p.name)}</b><small>${p.id === R.host ? 'Host' : ''}${p.id === R.host && p.in ? ', ' : ''}${p.in ? 'driving' : ''}</small></span></li>`).join('');
    const bots = Math.max(0, R.field - R.players.length); $('size').hidden = !boss; $('places').value = String(R.field); $('bots').textContent = bots ? `${bots} computer ${bots > 1 ? 'drivers fill' : 'driver fills'} the round up to ${R.field} cars.` : 'No computer drivers in this round.';
    const go = $('go'), back = R.play && mine?.in, can = boss && R.idle; go.textContent = back ? 'Back into the round' : can ? (R.players.length > 1 ? 'Start the round' : 'Start alone') : R.play ? `Round running, ${R.left} left` : `${h?.name || 'The host'} starts the round`; go.disabled = !back && !can; go.dataset.do = back ? 'sync' : 'start';
  }
  $('friends').onclick = () => P.show(true); $('enter').onclick = enter; $('nick').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') enter(); }; $('leave').onclick = $('noroom').onclick = P.leave; $('go').onclick = () => { api.audio(); api.wide(); P.link?.say({ k: $('go').dataset.do }); }; $('places').onchange = e => P.link?.say({ k: 'field', n: +e.target.value });
  const flash = (b, t) => { const was = b.dataset.t ??= b.textContent; b.textContent = t; setTimeout(() => { b.textContent = was; }, 1600); }; $('copy').onclick = async () => { const i = $('link'); try { await navigator.clipboard.writeText(i.value); } catch { i.focus(); i.select(); document.execCommand?.('copy'); } flash($('copy'), 'Copied'); };
  $('send').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent('Yalla, come and wreck my car in Gemmayzeh: ' + url()), '_blank', 'noopener');
  if (code) { P.show(true); link().enter({ k: 'look', code }); } return P;
}
export const carName = id => CARS[id]?.name || id;
