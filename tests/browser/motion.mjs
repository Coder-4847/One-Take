/** Draws side-view motion strips to .shots/motion.png, for judging the stride by eye. */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(`${execSync('npm root -g').toString().trim()}/playwright`);
}
mkdirSync('.shots', { recursive: true });
const server = await preview({ preview: { port: 4190 }, logLevel: 'error' });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 200, height: 260 } });
await page.goto('http://localhost:4190/?renderer=webgl');
await page.waitForFunction(() => window.oneTake);
const { image, slide } = await page.evaluate(async () => {
  const g = window.oneTake, r = g.view.renderer;
  r.setAnimationLoop(null);
  const draw = g.view.render.bind(g.view);
  g.view.render = () => {};
  document.querySelector('.menu button').click();
  const W = 200, H = 260, N = 9;
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  const run = (s) => { for (let i = 0; i < Math.round(s * 120); i++) g.frame(1 / 120); };
  const rows = [
    ['idle, turning view', [], 0.5, 0.05], ['walk', ['KeyC!', 'KeyW'], 1, 0.09], ['run', ['KeyW'], 1, 0.06], ['sprint', ['KeyW', 'ShiftLeft'], 0.8, 0.055],
    ['jump', ['KeyW', 'Space'], 0, 0.08], ['pivot', ['KeyW', 'ShiftLeft', '>KeyS'], 0.7, 0.05],
  ];
  const sheet = document.createElement('canvas');
  sheet.width = W * N;
  sheet.height = H * rows.length;
  const ctx = sheet.getContext('2d');
  ctx.font = '16px sans-serif';
  const slide = {};
  run(1.5);
  for (const [row, [name, keys, warm, gap]] of rows.entries()) {
    for (const c of ['KeyW', 'KeyS', 'ShiftLeft', 'Space']) key('keyup', c);
    g.restart();
    run(0.5);
    for (const k of keys) if (!k.startsWith('>')) key('keydown', k.replace('!', ''));
    run(name === 'jump' ? 0.02 : warm);
    for (const k of keys) if (k.startsWith('>')) { key('keyup', 'KeyW'); key('keydown', k.slice(1)); }
    // How far a planted foot drifts over the ground, relative to distance travelled.
    if (['walk', 'run', 'sprint'].includes(name)) {
      let drift = 0, planted = 0;
      const foot = g.standIn.legs[0];
      for (let i = 0; i < 240; i++) {
        const p0 = foot.foot.getWorldPosition(foot.foot.position.clone());
        g.frame(1 / 240);
        g.standIn.root.updateMatrixWorld(true);
        const p1 = foot.foot.getWorldPosition(foot.foot.position.clone());
        if (p1.y - g.player.current.y < 0.092) { drift += Math.abs(p1.z - p0.z); planted++; }
      }
      slide[name] = +((drift / planted) * 240).toFixed(3);
    }
    for (let i = 0; i < N; i++) {
      run(gap);
      const c = g.view.camera, p = g.pose;
      const a = name.startsWith('idle') ? (i / N) * Math.PI * 2 : Math.PI / 2;
      const f = Math.PI;
      c.fov = 32;
      c.updateProjectionMatrix();
      c.position.set(p.x + Math.sin(f + a) * 4, p.y + 1.05, p.z + Math.cos(f + a) * 4);
      c.lookAt(p.x, p.y + 0.95, p.z);
      // The renderer refreshes positions once per browser frame.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      draw();
      ctx.drawImage(r.domElement, i * W, row * H, W, H);
    }
    ctx.fillStyle = '#fff';
    ctx.fillText(name, 8, row * H + 20);
    if (name === 'walk') { key('keyup', 'KeyC'); key('keydown', 'KeyC'); run(0.05); key('keyup', 'KeyC'); }
  }
  return { image: sheet.toDataURL('image/png').split(',')[1], slide };
});
writeFileSync('.shots/motion.png', Buffer.from(image, 'base64'));
console.log('planted foot slide in m/s:', slide);
await browser.close();
await server.close();
