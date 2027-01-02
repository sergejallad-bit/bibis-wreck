// What the game runs on. A touch screen gets thumbs instead of keys, smaller pictures and a smaller budget of pixels.
const q = s => typeof matchMedia === 'function' && matchMedia(s).matches;
export const TOUCH = q('(hover: none) and (pointer: coarse)');
/** Phones and tablets that had better start on the light setting. */
export const WEAK = TOUCH && ((navigator.hardwareConcurrency || 8) < 8 || (navigator.deviceMemory || 8) < 6);
/** The setting to start with on this graphics chip: -1 Fastest (old phones), 0 Light, 1 Balanced. Chips that hide their name are found out by measuring, see pace() in main.js. */
export function guess(gl) {
  const e = gl.getExtension('WEBGL_debug_renderer_info'), n = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)), a = +(n.match(/Adreno\D*(\d{3})/i) || [])[1], m = +(n.match(/Mali-G(\d+)/i) || [])[1];
  if (TOUCH && ((navigator.deviceMemory || 8) < 3 || a < 600 || /Mali-[T4]/i.test(n) || m === 31 || m === 51 || /PowerVR (SGX|Rogue)/i.test(n))) return -1;
  return WEAK || a < 640 || a === 702 || a === 710 || (m >= 52 && m <= 76) || /PowerVR/i.test(n) || /Intel\D*HD Graphics/i.test(n) ? 0 : 1;
}
/** Pixels to fill per frame for Light, Balanced and Rich, whatever the size of the screen. Last: Fastest. */
const BUDGET = TOUCH ? [.7e6, 1.25e6, 2.1e6, .42e6] : [1.1e6, 2.2e6, 4.4e6, .8e6], CAP = TOUCH ? [1.6, 2.2, 3, 1.3] : [1.25, 2, 2, 1], at = q => (q < 0 ? 3 : q);
export const density = (w, h, quality) => Math.min(devicePixelRatio || 1, CAP[at(quality)], Math.sqrt(BUDGET[at(quality)] / (w * h)));
/** How far small things stay visible. */
export const reach = quality => (TOUCH ? [.6, .8, 1, .48] : [.8, 1, 1.15, .6])[at(quality)];
/** Held upright with the rotation lock on, the page turns itself, so that the phone can still be held sideways. */
export const turned = () => TOUCH && innerHeight > innerWidth;
export const VW = () => turned() ? innerHeight : innerWidth, VH = () => turned() ? innerWidth : innerHeight;
/** A finger's place on the page as the driver sees it. */
export const spot = e => turned() ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];
/** The same sentence for people without a keyboard. */
export const words = TOUCH ? s => s.replace(/Press <kbd>Shift<\/kbd>|Press Shift/g, 'Tap the ring').replace(/press Shift/g, 'tap the ring').replace(/press <kbd>E<\/kbd> and pay 3 bolts/, 'tap "Fill now" and pay 3 bolts').replace(/press <kbd>G<\/kbd>/, 'tap the purple phone button').replace(/E fills it for 3 tokens/, '"Fill now" does it for 3 tokens').replace(/ with E\b/, ' with the "Fill now" button') : s => s;
