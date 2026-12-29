/**
 * Builds a level with real clicks and touches, plays it, shares it, and plays the levels of the game.
 * Run `npm run build` first. Add `desk`, `phone` or `play` for one part, and `webgpu` or `webgl` for one backend.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { preview } from 'vite';
import { softwareWebGPU } from './gpu.mjs';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(`${execSync('npm root -g').toString().trim()}/playwright`);
}
const args = process.argv.slice(2), wants = (n) => !args.some((a) => ['desk', 'phone', 'play'].includes(a)) || args.includes(n);
const backends = ['webgl', 'webgpu'].filter((b) => !args.some((a) => a.startsWith('web')) || args.includes(b));
mkdirSync('.shots', { recursive: true });
const port = 4300 + Math.floor(Math.random() * 300);
const server = await preview({ preview: { port }, logLevel: 'error' });
const failures = [];
const expect = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};
const FLAGS = { webgl: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], webgpu: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
const errors = [];
async function open(backend, options) {
  const browser = await playwright.chromium.launch({ args: args.includes('--gpu') ? [] : FLAGS[backend] });
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], ...options }), page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${e}\n${e.stack}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => localStorage.getItem('one-take/settings') || localStorage.setItem('one-take/settings', JSON.stringify({ quality: 'low' })));
  if (backend === 'webgpu' && !args.includes('--gpu')) await page.addInitScript(softwareWebGPU);
  const shot = async (name) => {
    await page.evaluate(() => window.showWebGPUImage?.());
    const png = await page.screenshot({ path: `.shots/level-${backend}-${name}.png` });
    expect(png.length > 90_000, `${backend}: picture "${name}" is not blank`);
  };
  return { browser, page, shot };
}
/** The editor draws only when asked, because pictures are slow without a graphics card. */
const ready = async (page) => {
  await page.waitForFunction(() => window.oneTakeEditor, null, { timeout: 90000 });
  await page.evaluate(() => {
    const g = window.oneTakeEditor;
    g.view.renderer.setAnimationLoop(null);
    window.go = async (n = 2) => {
      const draw = g.view.render.bind(g.view);
      g.view.render = () => {};
      for (let i = 0; i < n; i++) g.frame(1 / 60);
      g.view.render = draw;
      g.frame(1 / 60);
    };
    window.where = (x, y, z) => {
      const c = g.view.camera;
      c.updateMatrixWorld();
      const p = g.orbit.target.clone().set(x, y, z).project(c);
      return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
    };
  });
  await page.evaluate(() => window.go(20));
};
const level = (page) => page.evaluate(() => structuredClone(window.oneTakeEditor.doc.level));
/** The same text for the same level, whatever order its fields are in. */
const plain = (v) => JSON.stringify(v, (k, o) => (k === 'turn' && !o ? undefined : o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).sort()) : o));
const where = (page, ...at) => page.evaluate((a) => window.where(...a), at);
const near = (a, b, by = 0.3) => a.every((v, i) => Math.abs(v - b[i]) <= by);

async function desk(backend) {
  const { browser, page, shot } = await open(backend, { viewport: { width: 1360, height: 800 } }), url = `http://localhost:${port}/?renderer=${backend}`;
  await page.goto(`${url}&edit=start`);
  await ready(page);
  await shot('start');
  await page.getByRole('button', { name: /^Empty room/ }).click();
  await page.evaluate(() => window.go(20));
  let l = await level(page);
  expect(l.name === 'My room' && l.roof === 'beams' && l.parts.length === 5, `${backend}: a template opens`);
  const shelf = page.getByRole('navigation', { name: 'Parts' }), put = async (group, name, at) => {
    await shelf.getByRole('button', { name: group, exact: true }).click();
    await shelf.getByRole('button', { name, exact: true }).click();
    await page.mouse.click(...(await where(page, ...at)));
    await page.evaluate(() => window.go(1));
    return (await level(page)).parts.at(-1);
  };
  let p = await put('Room', 'Counter', [2, 0, -3]);
  expect(p.part === 'counter' && near(p.at, [2, 0, -3]), `${backend}: a click puts a part where it points (${p.at})`);
  // Drag it, and take that back.
  const grab = await where(page, 2, 0.6, -3), to = await where(page, -2, 0.6, 1);
  await page.mouse.move(...grab);
  await page.mouse.down();
  await page.mouse.move((grab[0] + to[0]) / 2, (grab[1] + to[1]) / 2, { steps: 4 });
  await page.mouse.move(...to, { steps: 4 });
  await page.mouse.up();
  p = (await level(page)).parts.at(-1);
  expect(near(p.at, [-2, 0, 1], 0.5), `${backend}: it follows the mouse (${p.at})`);
  await page.keyboard.press('Control+z');
  expect(near((await level(page)).parts.at(-1).at, [2, 0, -3]), `${backend}: undo brings it back`);
  await page.keyboard.press('Control+Shift+z');
  expect(near((await level(page)).parts.at(-1).at, [-2, 0, 1], 0.5), `${backend}: redo does it again`);
  await page.mouse.click(...(await where(page, p.at[0], 0.6, p.at[2])));
  await page.keyboard.press('r');
  await page.keyboard.press('ArrowRight');
  const turned = (await level(page)).parts.at(-1);
  expect(turned.turn === 45 && Math.abs(Math.hypot(turned.at[0] - p.at[0], turned.at[2] - p.at[2]) - 0.25) < 0.01, `${backend}: R turns it and an arrow moves it one step`);
  const small = await put('Fight', 'Bowls and bottles', [turned.at[0], 1.06, turned.at[2]]);
  expect(Math.abs(small.at[1] - 1.06) < 0.02, `${backend}: small things stand on furniture (${small.at[1]})`);
  const sign = await put('Light', 'Neon sign', [-1, 2.4, -7]);
  expect(near(sign.at, [-1, 2.7, -7], 0.3) && !sign.turn, `${backend}: a sign goes onto the wall that was clicked (${sign.at})`);
  await page.getByLabel('Words on the sign').fill('BAR 9');
  await page.getByRole('button', { name: 'Flickers' }).click();
  l = await level(page);
  expect(l.parts.at(-1).text === 'BAR 9' && l.parts.at(-1).kind === 'flicker', `${backend}: words and kind can be changed`);
  const door = await put('Fight', 'Enemy door', [2, 1, -7]);
  expect(near(door.at, [2, 0, -7], 0.3), `${backend}: a door goes into the wall (${door.at})`);
  await page.keyboard.press('Delete');
  expect((await level(page)).parts.at(-1).part === 'neon', `${backend}: Delete takes a part away`);
  // A slider is one step back, however many values it passed.
  const panel = page.locator('.leveled aside');
  await panel.getByRole('button', { name: 'Level', exact: true }).click();
  await panel.getByLabel('Width').evaluate((e) => { for (const v of [15, 16, 18]) { e.value = v; e.dispatchEvent(new Event('input')); } });
  l = await level(page);
  expect(l.size[0] === 18 && l.parts[1].at[0] === 9, `${backend}: doors stay in the wall when the room grows (${l.size} ${JSON.stringify(l.parts.slice(0, 3))})`);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect((await level(page)).size[0] === 14, `${backend}: a whole slider move is one undo`);
  await panel.getByRole('button', { name: 'Last sun' }).click();
  await panel.getByRole('button', { name: 'Opponents', exact: true }).click();
  await panel.getByRole('button', { name: 'Add a group' }).click();
  await panel.getByRole('combobox', { name: 'Man 1 of group 4' }).selectOption('boss');
  l = await level(page);
  expect(l.groups.length === 4 && l.groups[3].men[0] === 'boss', `${backend}: a group with a boss is added`);
  // Something in front of Mara is found and shown.
  const block = await put('Street', 'Crates', [0, 0, 5.5]);
  await page.waitForTimeout(700);
  await panel.getByRole('button', { name: /^Check/ }).click();
  const told = await panel.innerText();
  expect(/Mara starts inside/.test(told), `${backend}: the check says what is wrong (${block.at})`);
  await page.evaluate(() => window.go(4));
  await shot('check');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByLabel('Name of the level').fill('Test room');
  await page.getByLabel('Name of the level').press('Enter');
  await page.waitForTimeout(800);
  const id = await page.evaluate(() => window.oneTakeEditor.getId());
  l = await level(page);
  expect(/^my-/.test(id ?? '') && new URL(page.url()).searchParams.get('edit') === id, `${backend}: it is kept by itself (${id})`);
  await page.reload();
  await ready(page);
  const again = await level(page), odd = Object.keys(l).filter((k) => plain(l[k]) !== plain(again[k]));
  expect(!odd.length, `${backend}: after a reload it is all still there ${odd.map((k) => `${plain(l[k])} / ${plain(again[k])}`)}`);
  await shot('room');

  // File and link.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save file' }).click()]);
  const path = `.shots/${download.suggestedFilename()}`;
  await download.saveAs(path);
  expect(JSON.parse(readFileSync(path, 'utf8')).name === 'Test room', `${backend}: a file is saved (${path})`);
  await page.locator('input[type=file]:not(.menu *)').setInputFiles(path);
  await page.waitForFunction((was) => window.oneTakeEditor.getId() && window.oneTakeEditor.getId() !== was, id, { timeout: 5000 });
  expect((await level(page)).parts.length === l.parts.length, `${backend}: and opened again as a new level`);
  writeFileSync('.shots/bad.json', '{"no":1}');
  await page.locator('input[type=file]:not(.menu *)').setInputFiles('.shots/bad.json');
  await page.waitForTimeout(200);
  expect(/not a One Take level/.test(await page.locator('.say').innerText()), `${backend}: another file is refused in words`);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await page.waitForTimeout(200);
  const link = await page.evaluate(() => navigator.clipboard.readText());
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForFunction(() => window.oneTake, null, { timeout: 90000 });
  const inGame = await page.evaluate(() => {
    const g = window.oneTake;
    g.view.renderer.setAnimationLoop(null);
    return g.take.groups.map((x) => x.length).join();
  });
  expect(inGame === '1,2,3,2', `${backend}: Play starts it with the same groups (${inGame})`);
  await page.getByRole('button', { name: 'Back to the editor' }).click();
  await ready(page);
  expect((await level(page)).name === 'Test room', `${backend}: and there is a way back to the editor`);
  await page.goto(link.replace('#', `?renderer=${backend}#`));
  await page.waitForFunction(() => window.oneTake, null, { timeout: 90000 });
  expect(await page.evaluate(() => window.oneTake.take.groups.length === 4), `${backend}: the link plays the level (${link.length} characters)`);
  await browser.close();
}

async function phone(backend) {
  const { browser, page, shot } = await open(backend, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  await page.goto(`http://localhost:${port}/?renderer=${backend}&edit=start`);
  await ready(page);
  await page.getByRole('button', { name: /^Empty street/ }).tap();
  await page.evaluate(() => window.go(20));
  await page.getByRole('button', { name: 'Street', exact: true }).tap();
  await page.getByRole('button', { name: 'Dumpster', exact: true }).tap();
  await page.touchscreen.tap(...(await where(page, 1, 0, 2)));
  await page.evaluate(() => window.go(1));
  let p = (await level(page)).parts.at(-1);
  expect(p.part === 'dumpster' && near(p.at, [1, 0, 2]), `${backend}, phone: a tap puts a part down (${p.at})`);
  await shot('phone');
  const cdp = await page.context().newCDPSession(page), a = await where(page, p.at[0], 0.6, p.at[2]), b = await where(page, -2, 0.6, -1);
  const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const swipe = async (from, to) => {
    await touch('touchStart', from);
    for (let i = 1; i <= 6; i++) await touch('touchMove', from.map((v, k) => v + ((to[k] - v) * i) / 6));
    await touch('touchEnd');
  };
  await swipe(a, b);
  p = (await level(page)).parts.at(-1);
  expect(near(p.at, [-2, 0, -1], 0.5), `${backend}, phone: the chosen part follows the finger (${p.at})`);
  // Not chosen any more: now the same movement turns the camera.
  await page.getByRole('button', { name: 'Done' }).tap();
  const before = await page.evaluate(() => window.oneTakeEditor.orbit.getAzimuthalAngle());
  await swipe(b, [b[0] + 90, b[1]]);
  await page.evaluate(() => window.go(3));
  expect(near((await level(page)).parts.at(-1).at, p.at, 0.01) && Math.abs((await page.evaluate(() => window.oneTakeEditor.orbit.getAzimuthalAngle())) - before) > 0.1, `${backend}, phone: otherwise a finger turns the view`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  expect(wide, `${backend}, phone: nothing sticks out`);
  await browser.close();
}

/** Every level of the game: loads, is drawn, and she can fight in it. */
async function play(backend) {
  const { browser, page, shot } = await open(backend, { viewport: { width: 1280, height: 720 } });
  for (const id of ['lantern-alley', 'boiler-room']) {
    await page.goto(`http://localhost:${port}/?renderer=${backend}&stage=${id}`);
    await page.waitForFunction(() => window.oneTake, null, { timeout: 90000 });
    await page.keyboard.press('Enter');
    const r = await page.evaluate(async () => {
      const g = window.oneTake, f = g.fight, draw = g.view.render.bind(g.view);
      g.view.renderer.setAnimationLoop(null);
      window.step = (s) => {
        g.view.render = () => {};
        for (let i = 0; i < Math.round(s * 60); i++) g.frame(1 / 60);
        g.view.render = draw;
      };
      window.step(1.5);
      // Beats the first man by hand, so the next ones have to find her.
      const hurt = f.foes.filter((x) => x.living);
      for (const x of hurt) x.fighter.health = 1;
      let next = 0, near = 99;
      f.foes[0].fighter.die?.();
      for (let i = 0; i < 40 && g.take.index === 0; i++) {
        const t = f.thug, a = f.mara.toward(t).angle;
        for (let k = 0; k < 2; k++) f.mara.body.place(t.x - Math.sin(a), t.y, t.z - Math.cos(a), a);
        g.rig.yaw = a;
        const tick = f.tick;
        f.tick = (dt, c) => tick.call(f, dt, { ...c, light: true });
        window.step(0.5);
        f.tick = tick;
      }
      next = g.take.index;
      window.step(1);
      // Whoever has a gun keeps his distance, and has found her when he shoots.
      let shots = 0;
      const on = f.onEvent;
      f.onEvent = (e) => { if (e.type === 'shot' && e.who !== f.mara) shots++; on(e); };
      f.alert = true;
      for (let i = 0; i < 24; i++) {
        f.mara.health = 100;
        window.step(0.5);
        for (const x of f.foes) if (x.living) near = Math.min(near, f.mara.toward(x.fighter).distance);
      }
      f.onEvent = on;
      g.view.render();
      return { next, near, shots, backend: g.view.backend, outside: Math.abs(f.mara.x) > 40 };
    });
    await shot(`${id}`);
    expect(r.next === 1, `${backend}, ${id}: the second group comes when the first man is beaten`);
    expect(r.near < 3 || r.shots > 0, `${backend}, ${id}: and finds her (${r.near.toFixed(1)} m, ${r.shots} shots)`);
    await page.evaluate(() => { window.oneTake.openFilm(); window.step(2); window.oneTake.view.render(); });
    expect(await page.evaluate(() => window.oneTake.getMode() === 'film'), `${backend}, ${id}: the film of it plays`);
    await shot(`${id}-film`);
  }
  await browser.close();
}

for (const backend of backends) {
  if (wants('desk')) await desk(backend);
  if (wants('phone')) await phone(backend);
  if (wants('play')) await play(backend);
}
const own = errors.filter((e) => !/favicon|Failed to load resource/.test(e));
expect(own.length === 0, `no errors on the pages ${own.slice(0, 3).join('\n')}`);
await server.close();
console.log(failures.length ? `\n${failures.length} failed` : '\nAll level checks passed');
process.exit(failures.length ? 1 : 0);
