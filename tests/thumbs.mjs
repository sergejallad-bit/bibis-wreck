// Takes the pictures of the car list: node tests/shot.mjs tests/thumbs.mjs . Run it again whenever a car changes its looks.
import fs from 'node:fs';
export default async ({ page }) => {
  const pics = await page.evaluate(async () => {
    const T = await import('three'), { CarView } = await import('/src/view/carmodels.js'), { CARS, CAR_IDS } = await import('/src/sim/cars.js'), out = {};
    const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(480, 270, false); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = T.SRGBColorSpace;
    const s = new T.Scene(), sky = new T.Scene(), dome = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; void main(){ float y=normalize(d).y; vec3 c=y>0.?mix(vec3(1.,.93,.8),vec3(.35,.6,1.),smoothstep(0.,.5,y)):vec3(.42,.36,.28); gl_FragColor=vec4(c,1.); }' })); sky.add(dome);
    s.environment = new T.PMREMGenerator(r).fromScene(sky).texture; const sun = new T.DirectionalLight('#ffe8c4', 4.2); sun.position.set(3, 6, 5); s.add(sun, new T.HemisphereLight('#dbe8f5', '#b59a70', .9));
    for (const id of CAR_IDS) {
      const v = new CarView(id, 0), c = CARS[id], cam = new T.PerspectiveCamera(24, 16 / 9, .1, 100), a = .62; v.update({ spec: c, x: 0, z: 0, h: a, y: 0, roll: 0, pitch: 0, vx: 0, vz: 0, w: 0, accelF: 0 }, .016, .35); s.add(v.root); v.root.updateMatrixWorld(true);
      cam.position.set(0, 3.2, 15); cam.lookAt(0, c.ht / 2, 0); cam.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const p = new T.Vector3(); // frame it by its box
      for (const i of [-1, 1]) for (const j of [0, 1]) for (const k of [-1, 1]) { const lx = i * c.hl, lz = k * c.hw; p.set(lx * Math.cos(a) - lz * Math.sin(a), j * c.ht, lx * Math.sin(a) + lz * Math.cos(a)).project(cam); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      const W = 480, H = 270, w = Math.max((x1 - x0) * 1.06, (y1 - y0) * 1.12) / 2 * 1, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; cam.setViewOffset(W, H, (cx - w) * W / 2 + W / 2, (-cy - w) * H / 2 + H / 2, w * W, w * H); r.render(s, cam); out[id] = r.domElement.toDataURL('image/webp', .86); v.root.removeFromParent();
    } return out;
  });
  for (const id in pics) { const b = Buffer.from(pics[id].split(',')[1], 'base64'); fs.writeFileSync(`public/cars/${id}.webp`, b); console.log(id, b.length); }
};
