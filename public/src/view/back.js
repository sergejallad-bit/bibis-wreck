// The Back button of phones and browsers. While a round runs, two extra places in the history catch it, so that it asks instead of closing the game.
// Two, because the second press answers the question; the next tap puts them back.
const N = 2, FREE = window.top === window; // inside another page the history is not ours alone
let depth = 0, want = false, home = false, press = null, url = location.href;
const write = (how, n) => { try { history[how](n ? { bw: n } : null, '', url); return true; } catch { return false; } };
function put() { while (want && !home && depth < N) { if (!write('pushState', depth + 1)) return; depth++; } }
function clear() { if (!depth || home) return; home = true; history.go(-depth); }

/** on: a round or a demonstration is on the screen. */
export function guard(on) { if (!FREE) return; want = on; if (on) put(); else clear(); }
/** The address of the page, for example the link of a room. */
export function address(u) { url = new URL(u, location.href).href; write('replaceState', depth); }
/** f: what Back does during a round. */
export function setupBack(f) {
  if (!FREE) return; press = f; depth = history.state?.bw || 0; clear(); // the page was loaded again in the middle of a round
  addEventListener('popstate', e => {
    const was = depth, mine = home; depth = e.state?.bw || 0; home = false; write('replaceState', depth); // older places still have the old address
    if (mine) { if (want) put(); else clear(); } else if (!want) clear(); else if (depth < was) press();
  });
  for (const k of ['pointerup', 'keydown']) addEventListener(k, put, true); // browsers only count places made after a tap or a key
}
