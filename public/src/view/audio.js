// All sound is made live from oscillators and noise. Nothing is recorded.
let ctx, out, noise, wet; const engines = new Map(); let muted = false, hushed = false;
const level = () => (muted || hushed ? 0 : .75); // the one place that decides how loud everything is: M, and the pause
/** Somebody starts something: whatever was paused before, it can be heard. */
export function startAudio() {
  quiet(false); if (ctx) { ctx.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = new AC(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; out = ctx.createGain(); out.gain.value = level(); out.connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  wet = ctx.createConvolver(); const ir = ctx.createBuffer(2, ctx.sampleRate * .9, ctx.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); } wet.buffer = ir; const wg = ctx.createGain(); wg.gain.value = .22; wet.connect(wg).connect(out); // stone streets echo
}
export function toggleMute() { muted = !muted; loud(); return muted; }
export function quiet(q) { hushed = q; loud(); }
function loud() { if (out) out.gain.setTargetAtTime(level(), ctx.currentTime, .05); }
// A call, or another app on the phone, can put the sound to sleep: the next touch or key wakes it.
for (const e of ['pointerup', 'keydown']) addEventListener(e, () => { if (ctx && ctx.state !== 'running') ctx.resume(); });
const VOICE = { taxi: [40, .7, 620, 'sawtooth'], fancy: [58, 1.5, 1500, 'sawtooth'], suv: [54, .8, 760, 'triangle'], micra: [62, .85, 820, 'triangle'], batta: [44, 1.15, 980, 'sawtooth'], van: [34, .75, 560, 'square'], hummer: [27, .6, 460, 'sawtooth'], bus: [24, .55, 380, 'square'], tow: [28, .62, 430, 'sawtooth'], truck: [26, .58, 420, 'sawtooth'], scooter: [88, 1.25, 1250, 'square'] };
export function engine(id, car, rev, load, vol, pan) {
  if (!ctx) return; let e = engines.get(id); const [f0, k, cut, type] = VOICE[car];
  if (!e) { if (vol < .01) return; e = { a: ctx.createOscillator(), b: ctx.createOscillator(), c: ctx.createOscillator(), n: ctx.createBufferSource(), ng: ctx.createGain(), f: ctx.createBiquadFilter(), g: ctx.createGain(), p: ctx.createStereoPanner() }; e.a.type = type; e.b.type = 'sawtooth'; e.c.type = 'triangle'; e.n.buffer = noise; e.n.loop = true; e.f.type = 'lowpass'; e.g.gain.value = 0; const w = ctx.createGain(); w.gain.value = .5; e.a.connect(w); e.b.connect(w); e.c.connect(w); e.n.connect(e.ng).connect(w); w.connect(e.f).connect(e.g).connect(e.p).connect(out); for (const o of [e.a, e.b, e.c, e.n]) o.start(); engines.set(id, e); }
  const t = ctx.currentTime, f = f0 + rev * 95 * k + Math.sin(t * 31) * 1.2; e.a.frequency.setTargetAtTime(f, t, .04); e.b.frequency.setTargetAtTime(f * 1.503, t, .04); e.c.frequency.setTargetAtTime(f * .5, t, .04); e.f.frequency.setTargetAtTime(cut * (.55 + rev * 1.6 + load * .9), t, .06); e.ng.gain.setTargetAtTime(.1 + load * .16, t, .05); e.g.gain.setTargetAtTime(vol * (.55 + load * .35), t, .06); e.p.pan.setTargetAtTime(pan, t, .05);
}
export function stopEngine(id) { const e = engines.get(id); if (e) { e.g.gain.setTargetAtTime(0, ctx.currentTime, .1); setTimeout(() => { for (const o of [e.a, e.b, e.c, e.n]) o.stop(); }, 500); engines.delete(id); } }
export function stopAll() { for (const id of [...engines.keys()]) stopEngine(id); skid(0); rain(0); }
let sk; export function skid(v) { if (!ctx) return; if (!sk) { sk = { n: ctx.createBufferSource(), f: ctx.createBiquadFilter(), g: ctx.createGain() }; sk.n.buffer = noise; sk.n.loop = true; sk.f.type = 'bandpass'; sk.f.frequency.value = 1150; sk.f.Q.value = 5; sk.g.gain.value = 0; sk.n.connect(sk.f).connect(sk.g).connect(out); sk.n.start(); } sk.g.gain.setTargetAtTime(v * .5, ctx.currentTime, .05); sk.f.frequency.setTargetAtTime(900 + v * 500, ctx.currentTime, .1); }
function burst(f, q, dur, vol, type = 'bandpass', to = f * .4) { if (vol < .001) return; const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; n.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); n.connect(b).connect(g); g.connect(out); g.connect(wet); n.start(t, Math.random()); n.stop(t + dur); }
function tone(f, dur, vol, type = 'sine', to = f, when = 0) { if (vol < .001) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + when; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(out); g.connect(wet); o.start(t); o.stop(t + dur + .02); }
export function crash(v, vol) { if (!ctx || vol < .02) return; const k = Math.min(1, v / 22); burst(260, .7, .22 + k * .3, vol * (.7 + k), 'lowpass', 60); burst(2300 - k * 900, 1.2, .12 + k * .2, vol * .55 * (.4 + k)); tone(95, .18 + k * .2, vol * k * 1.1, 'sine', 38); for (let i = 0; i < 2 + k * 5; i++) tone(310 + Math.random() * 1700, .12 + Math.random() * .4 * k, vol * .075 * (.4 + k), 'triangle', 200 + Math.random() * 600, Math.random() * .06); if (k > .45) for (let i = 0; i < 7; i++) tone(2600 + Math.random() * 4200, .05 + Math.random() * .1, vol * .05, 'sine', 2400, .05 + Math.random() * .4); }
export function boom(vol) { if (!ctx || vol < .02) return; burst(420, .5, 1.5, vol * 1.7, 'lowpass', 35); tone(80, .8, vol * 1.3, 'sine', 24); burst(3000, .8, .35, vol * .5); }
export function clatter(vol) { if (!ctx || vol < .03) return; burst(1500, 1.5, .12, vol * .5); for (let i = 0; i < 3; i++) tone(400 + Math.random() * 900, .08, vol * .12, 'triangle', 250, i * .05); }
export function coin(n = 1) { if (!ctx) return; for (let i = 0; i < Math.min(5, n); i++) { tone(1175, .09, .13, 'square', 1175, i * .07); tone(1568, .22, .12, 'square', 1568, .06 + i * .07); } }
/** The repair shops are about to blow up. */
export function alarm(vol) { if (!ctx || vol < .02) return; for (let i = 0; i < 4; i++) { tone(880, .24, vol * .3, 'square', 620, i * .5); tone(620, .24, vol * .3, 'square', 880, i * .5 + .25); } }
export function blip(vol) { if (!ctx || vol < .02) return; tone(1320, .05, vol * .2, 'square', 1320); tone(1760, .07, vol * .2, 'square', 1760, .07); }
export function hacked() { if (!ctx) return; for (let i = 0; i < 7; i++) tone([523, 784, 659, 1047, 880, 1319, 1568][i], .06, .12, 'square', 1, i * .07); }
export function deny() { if (!ctx) return; tone(190, .14, .2, 'square', 150); tone(150, .2, .2, 'square', 110, .13); }
export function ready() { if (!ctx) return; tone(660, .1, .12, 'triangle'); tone(990, .2, .12, 'triangle', 990, .09); }
export function wrench() { if (!ctx) return; for (let i = 0; i < 5; i++) burst(3200, 6, .05, .35, 'bandpass', 2600); tone(1900, .07, .08, 'square', 1500); }
export function horn(vol) { if (!ctx) return; for (const f of [392, 494]) tone(f, .35, vol * .22, 'sawtooth', f); }
export function hook() { if (!ctx) return; for (let i = 0; i < 9; i++) tone(1400 + (i % 2) * 300, .03, .1, 'square', 900, i * .03); burst(900, 2, .3, .4); }
export function bigHorn(vol) { if (!ctx || vol < .02) return; for (const f of [311, 370, 466, 233, 116]) for (const w of [0, .22]) tone(f, w ? 1.15 : .15, vol * .3, 'sawtooth', f * .985, w); burst(500, .6, .7, vol * .6, 'lowpass', 80); }
export function shield(vol) { if (!ctx) return; for (const [i, n] of [0, 4, 7, 12].entries()) tone(440 * 2 ** (n / 12), .7, vol * .12, 'triangle', 440 * 2 ** (n / 12), i * .05); }
export function beeps(vol) { if (!ctx) return; for (let i = 0; i < 4; i++) tone(1850, .06, vol * .13, 'square', 1850, i * .1); }
export function cough(vol) { if (!ctx) return; for (const t of [0, 1, 2]) { tone(70, .14, vol * .5, 'sawtooth', 34, t * .17); burst(240, 1, .2, vol * .5, 'lowpass', 70); } }
export function splash(vol) { if (!ctx || vol < .04) return; burst(900, .8, .35, vol * .3, 'bandpass', 2600); }
export function snap(vol, n) { if (!ctx || vol < .05) return; for (let i = 0; i < Math.min(9, 2 + n / 8); i++) tone(900 + Math.random() * 1800, .05, vol * .1, 'square', 300, Math.random() * .22); burst(1400, 3, .3, vol * .35, 'bandpass', 500); }
export function splat(vol) { if (!ctx) return; burst(900, .8, .22, vol * .9, 'lowpass', 120); tone(180, .12, vol * .4, 'sine', 60); }
export function fanfare(win) { if (!ctx) return; (win ? [0, 4, 7, 12, 7, 12, 16] : [7, 6, 5, 4, 0]).forEach((n, i) => { const f = 392 * Math.pow(2, n / 12); tone(f, .35, .18, 'sawtooth', f, i * .14); tone(f / 2, .35, .12, 'triangle', f / 2, i * .14); }); }
/** The punch under every superpower. */
export function impact(vol) { if (!ctx || vol < .03) return; tone(150, .55, vol * 1.2, 'sine', 28); burst(700, .6, .5, vol * .9, 'lowpass', 50); burst(3400, .7, .18, vol * .35); }
export function whoosh(vol) { if (!ctx || vol < .03) return; burst(400, 1.2, .45, vol * .8, 'bandpass', 2600); }
/** Tyres that will not see the end of the month. */
export function screech(vol, d = 3) { if (!ctx || vol < .03) return; for (let t = 0; t < d; t += .3) { tone(780 + Math.random() * 160, .34, vol * .07, 'sawtooth', 640, t); tone(1130 + Math.random() * 120, .3, vol * .05, 'triangle', 900, t + .1); } burst(1700, 2.5, d, vol * .3, 'bandpass', 1300); }
export function boing(vol) { if (!ctx || vol < .03) return; tone(140, .5, vol * .4, 'triangle', 620); tone(280, .5, vol * .2, 'sine', 1240); }

/** Rain on roofs and metal: one loop of noise, softer under a bridge. */
let rn; export function rain(v) { if (!ctx || (!rn && !v)) return; if (!rn) { rn = { n: ctx.createBufferSource(), f: ctx.createBiquadFilter(), h: ctx.createBiquadFilter(), g: ctx.createGain(), v: -1 }; rn.n.buffer = noise; rn.n.loop = true; rn.n.playbackRate.value = .8; rn.h.type = 'highpass'; rn.h.frequency.value = 500; rn.f.type = 'lowpass'; rn.f.frequency.value = 5200; rn.g.gain.value = 0; rn.n.connect(rn.h).connect(rn.f).connect(rn.g).connect(out); rn.n.start(); } if (rn.v === v) return; rn.v = v; rn.g.gain.setTargetAtTime(v * .07, ctx.currentTime, .4); rn.f.frequency.setTargetAtTime(v < .5 ? 1100 : 5200, ctx.currentTime, .2); }
/** The electricity leaves, or comes back. */
export function power(on) { if (!ctx) return; if (on) { tone(70, .5, .25, 'sawtooth', 100); tone(880, .12, .1, 'triangle', 880, .3); tone(1320, .2, .1, 'triangle', 1320, .42); } else { tone(110, .9, .35, 'sawtooth', 28); burst(1800, .8, .12, .25); } }
