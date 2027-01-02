// One broken pixel must not turn the picture black, on any graphics setting, and the shade on Rich belongs to the frame it is drawn on: PHONE=1 W=435 H=200 node tests/shot.mjs tests/black.mjs
// OLD=1 takes the protection away first, to see that the test can fail.
export default async ({ page }) => {
  const r = await page.evaluate(async old => {
    const { WORLD: W } = await import('/src/sim/world.js'), T = await import('three'), out = [], gl = BW.renderer.getContext();
    const light = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); let n = 0, k = 0; for (let i = 0; i < b.length; i += 4) { k++; if (b[i] + b[i + 1] + b[i + 2] > 0) n++; } return n / k; };
    BW.mood('day'); BW.start('fancy', 3); BW.run(3); const d = W.decks.find(q => q.under), i = d.count >> 2, h = Math.atan2(d.U[i][1], d.U[i][0]); Object.assign(BW.me.b, { x: d.X[i], z: d.Z[i], g: d.Y[i], y: 0, h, vx: Math.cos(h) * 12, vz: Math.sin(h) * 12 }); BW.cam.snap = true; BW.run(.1);
    for (const q of [1, 2]) { BW.quality(q); const C = BW.composer, [first] = C.passes, ao = q === 2 ? C.passes[1] : null, glow = C.passes[q];
      if (old) { glow.materialHighPassFilter.fragmentShader = glow.materialHighPassFilter.fragmentShader.replace(/if \(broken\(texel.rgb\)\).*?;/, '').replace('texel = clamp(texel, 0., 40.);', ''); if (ao) ao.pdMaterial.fragmentShader = ao.pdMaterial.fragmentShader.replace(/if \(broken\(denoised\)\).*?;/, ''); }
      const plain = (BW.render(), light());
      // a few broken pixels in the scene itself, then in the shade
      const m = new T.ShaderMaterial({ uniforms: { z: { value: 0 } }, depthTest: false, depthWrite: false, vertexShader: 'void main() { gl_Position = vec4(position.xy * .02, 0., 1.); }', fragmentShader: 'uniform float z; void main() { gl_FragColor = vec4(vec3(z / z), 1.); }' }), dot = new T.Mesh(new T.PlaneGeometry(1, 1), m), S = new T.Scene(), cam = new T.Camera(); dot.frustumCulled = false; S.add(dot);
      const spoil = (p, t) => { const o = p.render; p.render = (...a) => { o.apply(p, a); const R = BW.renderer, c = R.autoClear; R.autoClear = false; R.setRenderTarget(t(a)); R.render(S, cam); R.autoClear = c; }; return () => { p.render = o; }; };
      const undo = spoil(first, a => a[2]); BW.render(); const scene = light(); undo(); let shade = null;
      if (ao) { const o = ao._renderPass; ao._renderPass = function (R, mat, t, ...a) { o.call(this, R, mat, t, ...a); if (t === ao.gtaoRenderTarget) { const c = R.autoClear; R.autoClear = false; R.setRenderTarget(t); R.render(S, cam); R.autoClear = c; } }; BW.render(); shade = light(); ao._renderPass = o; }
      out.push({ q, plain, scene, shade, fresh: !ao || [1, 2, 3].every(() => { let ok; const o = first.render; first.render = (...a) => { ok = a[2].depthTexture === ao.depthTexture; o.apply(first, a); }; BW.render(); first.render = o; return ok; }) }); }
    return out; }, !!process.env.OLD);
  console.log(JSON.stringify(r)); if (r.some(x => x.plain < .9 || x.scene < .9 || (x.shade != null && x.shade < .9) || !x.fresh)) throw new Error('black picture');
};
