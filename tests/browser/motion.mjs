/**
 * Draws motion strips to .shots/motion-<set>.png, for judging animation by eye.
 * Sets: `move` (default), `fight`, `look`. They can run at the same time.
 */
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
const set = process.argv[2] ?? 'move';
const port = 4190 + ['move', 'fight', 'look'].indexOf(set);
mkdirSync('.shots', { recursive: true });
const server = await preview({ preview: { port }, logLevel: 'error' });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 220, height: 280 } });
await page.goto(`http://localhost:${port}/?renderer=webgl`);
await page.waitForFunction(() => window.oneTake);
const { image, slide } = await page.evaluate(async (want) => {
  const g = window.oneTake, r = g.view.renderer;
  r.setAnimationLoop(null);
  const draw = g.view.render.bind(g.view);
  g.view.render = () => {};
  document.querySelector('.menu button').click();
  const W = 220, H = 280, N = 9;
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  const run = (s) => { for (let i = 0; i < Math.round(s * 240); i++) g.frame(1 / 240); };
  const side = Math.PI / 2, front = 0.35;
  const punch = () => g.animator.punch();
  // name, camera angle from the front, seconds before the first picture, seconds between pictures, start
  const sets = {
    move: [
      ['walk', side, 1, 0.09, () => { key('keydown', 'KeyC'); run(0.05); key('keyup', 'KeyC'); key('keydown', 'KeyW'); }],
      ['walk, front', front, 1, 0.09, () => { key('keydown', 'KeyC'); run(0.05); key('keyup', 'KeyC'); key('keydown', 'KeyW'); }],
      ['run', side, 1, 0.057, () => key('keydown', 'KeyW')],
      ['run, front', front, 1, 0.057, () => key('keydown', 'KeyW')],
      ['sprint', side, 0.8, 0.053, () => { key('keydown', 'KeyW'); key('keydown', 'ShiftLeft'); }],
      ['start and stop', side, 0.02, 0.09, () => { key('keydown', 'KeyW'); }],
    ],
    fight: [
      ['jab', side, 0.03, 0.045, punch],
      ['jab, front', front, 0.03, 0.045, punch],
      ['cross', side, 0.3, 0.05, () => { punch(); run(0.05); punch(); }],
      ['cross, front', front, 0.3, 0.05, () => { punch(); run(0.05); punch(); }],
      ['guard and back to idle', front, 0.45, 0.28, punch],
      ['punch while walking', side, 0.05, 0.06, () => { key('keydown', 'KeyW'); run(0.4); punch(); }],
    ],
    look: [
      ['idle, turning view', 'spin', 0.5, 0.05, () => {}],
      ['face', 'face', 0.5, 0.05, () => {}],
      ['turn on the spot', front, 0.02, 0.07, () => { g.player.facing += 2; g.player.current.facing = g.player.facing; }],
      ['jump', side, 0.02, 0.08, () => { key('keydown', 'KeyW'); run(0.4); key('keydown', 'Space'); }],
      ['pivot', side, 0.01, 0.05, () => { key('keydown', 'KeyW'); key('keydown', 'ShiftLeft'); run(0.7); key('keyup', 'KeyW'); key('keydown', 'KeyS'); }],
      ['stairs', side, 0.6, 0.07, () => { put(15, 0, -3); key('keydown', 'KeyW'); }],
      ['stand on stairs', front + 2.4, 0.6, 0.12, () => { put(15, 0.4, -6.35); }],
    ],
  };
  const put = (x, y, z) => {
    g.player.body.setTranslation({ x, y: y + 1.05, z }, true);
    g.player.current = g.player.previous = { x, y, z, facing: Math.PI };
    run(0.4);
  };
  const rows = sets[want];
  const sheet = document.createElement('canvas');
  sheet.width = W * N;
  sheet.height = H * rows.length;
  const ctx = sheet.getContext('2d');
  ctx.font = '16px sans-serif';
  const slide = {};
  run(1.5);
  let walking = false;
  for (const [row, [name, angle, warm, gap, start]] of rows.entries()) {
    for (const c of ['KeyW', 'KeyS', 'ShiftLeft', 'Space']) key('keyup', c);
    if (walking) { key('keydown', 'KeyC'); run(0.05); key('keyup', 'KeyC'); }
    walking = name.startsWith('walk');
    g.restart();
    run(0.6);
    start();
    run(warm);
    if (['walk', 'run', 'sprint'].includes(name)) {
      // How fast the ball of a planted foot drifts over the floor.
      let drift = 0, time = 0, worst = 0;
      const foot = g.animator.rig.joints.footL.bone, spot = foot.position.clone();
      const at = () => { g.animator.rig.root.updateMatrixWorld(true); return foot.localToWorld(spot.clone().set(0, -0.085, 0.12)); };
      for (let i = 0; i < 240; i++) {
        const a = at();
        g.frame(1 / 240);
        const b = at();
        if (g.animator.phase < g.animator.clips.get(name).gait.duty * 0.97 && g.animator.phase > g.animator.clips.get(name).gait.duty * 0.24) {
          const d = Math.abs(b.z - a.z);
          drift += d; time += 1 / 240; worst = Math.max(worst, d * 240);
        }
      }
      slide[name] = { average: +(drift / time).toFixed(3), worst: +worst.toFixed(2) };
      if (name === 'sprint') { g.restart(); run(0.8); }
    }
    for (let i = 0; i < N; i++) {
      run(gap);
      if (name === 'start and stop' && i === 4) key('keyup', 'KeyW');
      const c = g.view.camera, p = g.pose, y = g.animator.rig.root.position.y;
      const face = angle === 'face';
      const a = (name.startsWith('turn') ? Math.PI : p.facing) + (angle === 'spin' ? (i / N) * Math.PI * 2 : face ? -1.4 + (i / (N - 1)) * 2.8 : angle);
      const d = face ? 1.1 : 4;
      c.fov = face ? 22 : 31;
      c.aspect = W / H;
      c.updateProjectionMatrix();
      c.position.set(p.x + Math.sin(a) * d, y + (face ? 1.62 : 1.1), p.z + Math.cos(a) * d);
      c.lookAt(p.x, y + (face ? 1.6 : 0.95), p.z);
      // The renderer refreshes positions once per browser frame.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      draw();
      ctx.drawImage(r.domElement, i * W, row * H, W, H);
    }
    ctx.fillStyle = '#fff';
    ctx.fillText(name, 8, row * H + 20);
  }
  return { image: sheet.toDataURL('image/png').split(',')[1], slide };
}, set);
writeFileSync(`.shots/motion-${set}.png`, Buffer.from(image, 'base64'));
if (set === 'move') console.log('drift of the planted foot in m/s:', JSON.stringify(slide));
await browser.close();
await server.close();
