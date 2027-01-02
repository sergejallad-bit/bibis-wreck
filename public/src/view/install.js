// The game as an app: the install button, and always the newest version. Only on pages from the online server, which puts the version into the page.
const $ = id => document.getElementById(id), mm = s => typeof matchMedia === 'function' && matchMedia(s).matches, UA = navigator.userAgent;
export const VERSION = document.querySelector('meta[name=bibis-online]')?.content || '';
/** Started from its own icon, without a browser around it. */
export const APP = navigator.standalone === true || ['fullscreen', 'standalone', 'minimal-ui'].some(m => mm(`(display-mode: ${m})`));
const IPHONE = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), SAFARI = /Macintosh/.test(UA) && /Version\/\d+.*Safari/.test(UA);

/** Loads the page again when the server has a newer version, at most once for each. Returns whether it does. */
export async function renew(before) {
  if (!VERSION) return false; let v; try { const r = await fetch('/files.json', { cache: 'no-store' }); if (!r.ok) return false; v = (await r.json()).v; } catch { return false; }
  if (!v || v === VERSION) return false; try { if (sessionStorage.getItem('bw-renewed') === v) return false; sessionStorage.setItem('bw-renewed', v); } catch { return false; } if (before && before() === false) { sessionStorage.removeItem('bw-renewed'); return false; } window.bwRenew = true; location.reload(); return true; // no question from the browser
}
/** idle(): nobody is driving, waiting in a room or typing, so the page may load again. */
export function setupInstall(idle) {
  if (!VERSION) return; const look = () => { if (!document.hidden && idle()) renew(idle); }, sw = navigator.serviceWorker;
  look(); document.addEventListener('visibilitychange', look); setInterval(look, 10 * 60e3); // an app can stay open for days
  if (sw) sw.register('/sw.js', { updateViaCache: 'none' }).then(() => sw.ready).then(r => setTimeout(() => r.active?.postMessage('fill'), 3000)).catch(() => {});
  const b = $('install'), show = () => { b.hidden = APP || !(window.bwInstall || IPHONE || SAFARI); }; show(); addEventListener('bw-install', show); addEventListener('appinstalled', () => { window.bwInstall = null; b.hidden = true; });
  b.onclick = async () => { const q = window.bwInstall; if (q) { window.bwInstall = null; b.hidden = true; await q.prompt(); return; } $('addsteps').innerHTML = (IPHONE ? ['Open this page in Safari.', 'Tap Share. If you don’t see it, tap ••• first.', 'Choose “Add to Home Screen”, then “Add”.'] : ['Open the File menu at the top of the screen.', 'Choose “Add to Dock”, then “Add”.']).map(s => `<li>${s}</li>`).join(''); $('add').hidden = false; $('addok').focus(); };
  $('addok').onclick = () => { $('add').hidden = true; };
}
