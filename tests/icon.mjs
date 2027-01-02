// Draws the picture of the installed game (a taxi after one crash too many): node tests/shot.mjs tests/icon.mjs
import fs from 'node:fs';
export default async ({ page }) => {
  const pics = await page.evaluate(async () => {
    const T = await import('three'), { CarView } = await import('/src/view/carmodels.js'), { CARS } = await import('/src/sim/cars.js'), N = 1024;
    const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(N, N, false); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.outputColorSpace = T.SRGBColorSpace;
    const s = new T.Scene(), sky = new T.Scene(); sky.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; void main(){ float y=normalize(d).y; vec3 c=y>0.?mix(vec3(1.,.93,.8),vec3(.35,.6,1.),smoothstep(0.,.5,y)):vec3(.42,.36,.28); gl_FragColor=vec4(c,1.); }' })));
    s.environment = new T.PMREMGenerator(r).fromScene(sky).texture; const sun = new T.DirectionalLight('#ffe8c4', 4.4); sun.position.set(3, 6, 6); s.add(sun, new T.HemisphereLight('#dbe8f5', '#b59a70', 1));
    const c = CARS.taxi, v = new CarView('taxi', 0), a = -.98; for (let i = 0; i < 2; i++) v.dent(c.hl, .45, -1, -.12, 15, { front: 24, rear: 0, left: 0, right: 6 }); v.settle();
    v.update({ spec: c, x: 0, z: 0, h: -a, y: 0, roll: 0, pitch: 0, vx: 0, vz: 0, w: 0, accelF: 0 }, .016, .35); v.shade.visible = false; const g = new T.Group(); g.add(v.root); g.rotation.z = .13; s.add(g);
    const cam = new T.PerspectiveCamera(30, 1, .1, 100); cam.position.set(0, 2.3, 8.6); cam.lookAt(0, .74, 0); r.render(s, cam); const car = r.domElement;
    const draw = (size, grow) => { // grow < 1 keeps everything inside the circle that Android may cut out
      const e = document.createElement('canvas'); e.width = e.height = size; const q = e.getContext('2d'); q.scale(size / N, size / N); const b = q.createRadialGradient(512, 540, 60, 512, 540, 760); b.addColorStop(0, '#ffe27a'); b.addColorStop(.45, '#ffb42e'); b.addColorStop(1, '#c9291c'); q.fillStyle = b; q.fillRect(0, 0, N, N);
      q.save(); q.translate(512, 560); q.fillStyle = '#b3261e38'; for (let i = 0; i < 14; i++) { const w = i / 14 * Math.PI * 2; q.beginPath(); q.moveTo(0, 0); q.lineTo(Math.cos(w) * 1100, Math.sin(w) * 1100); q.lineTo(Math.cos(w + .22) * 1100, Math.sin(w + .22) * 1100); q.fill(); } q.restore();
      q.translate(512, 530); q.scale(grow, grow); q.translate(-526, -530); const star = (R, k, col) => { q.fillStyle = col; q.beginPath(); for (let i = 0; i < 26; i++) { const w = i / 26 * Math.PI * 2 + .1, l = i % 2 ? R * .66 : R * (1 + .13 * Math.sin(i * 2.7)); q.lineTo(512 + Math.cos(w) * l, 530 + Math.sin(w) * l * k); } q.fill(); }; star(478, .9, '#211a14'); star(446, .9, '#b3261e'); star(345, .9, '#fff4dc');
      const ink = document.createElement('canvas'); ink.width = ink.height = N; const i = ink.getContext('2d'); i.drawImage(car, 0, 0); i.globalCompositeOperation = 'source-in'; i.fillStyle = '#211a14'; i.fillRect(0, 0, N, N); for (let k = 0; k < 40; k++) q.drawImage(ink, Math.cos(k / 40 * 6.283) * 13, Math.sin(k / 40 * 6.283) * 13); q.drawImage(car, 0, 0); return e; };
    const out = {}; for (const [n, size, grow] of [['icon-512', 512, .93], ['icon-192', 192, .93], ['apple-180', 180, .93], ['mask-512', 512, .78]]) out[n] = draw(size, grow).toDataURL('image/png'); return out;
  });
  fs.mkdirSync('public/icons', { recursive: true }); for (const n in pics) { const b = Buffer.from(pics[n].split(',')[1], 'base64'); fs.writeFileSync(`public/icons/${n}.png`, b); console.log(n, b.length); }
};
