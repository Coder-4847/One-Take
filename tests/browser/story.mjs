/**
 * Goes through the story as a new player: slate, lessons, a won scene, the next one, the kitchen and its way out, and the boss.
 * Run `npm run build` first. Add `flow`, `places` or `phone` for one part, and `webgpu` or `webgl` for one backend.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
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
const args = process.argv.slice(2), wants = (n) => !args.some((a) => ['flow', 'places', 'phone'].includes(a)) || args.includes(n);
const backends = ['webgl', 'webgpu'].filter((b) => !args.some((a) => a.startsWith('web')) || args.includes(b));
mkdirSync('.shots', { recursive: true });
const port = 4600 + Math.floor(Math.random() * 300);
const server = await preview({ preview: { port }, logLevel: 'error' });
const failures = [], errors = [];
const expect = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};
const GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan'];

async function open(backend, viewport, settings = { quality: 'low' }) {
  const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...(backend === 'webgpu' ? GPU : [])] });
  const page = await browser.newPage({ viewport });
  page.on('pageerror', (e) => errors.push(String(e.stack)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript((s) => localStorage.getItem('one-take/settings') || localStorage.setItem('one-take/settings', JSON.stringify(s)), settings);
  if (backend === 'webgpu') await page.addInitScript(softwareWebGPU);
  /** Waits for the game, then moves its time by hand. */
  const ready = async (query) => {
    if (query !== undefined) await page.goto(`http://localhost:${port}/?renderer=${backend}${query}`);
    await page.waitForFunction(() => window.oneTake && !window.step, null, { timeout: 90000 });
    await page.evaluate(() => {
      const g = window.oneTake, draw = g.view.render.bind(g.view);
      g.view.renderer.setAnimationLoop(null);
      window.draw = draw;
      window.step = (s) => {
        g.view.render = () => {};
        for (let i = 0; i < Math.round(s * 60); i++) g.frame(1 / 60);
        g.view.render = draw;
      };
    });
  };
  const step = (s) => page.evaluate((v) => window.step(v), s);
  const shot = async (name) => {
    await page.evaluate(async () => { // Twice, so what moved while nothing was drawn does not smear.
      window.draw(); await new Promise((r) => setTimeout(r, 120)); window.step(0.02); window.draw(); await window.showWebGPUImage?.(); });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `.shots/${backend}-story-${name}.png` });
  };
  return { browser, page, ready, step, shot };
}
const read = (page) => page.evaluate(() => ({
  where: document.querySelector('.slate-card .where').textContent, title: document.querySelector('.slate-card h2').textContent,
  caption: document.querySelector('.story .caption').classList.contains('on') ? document.querySelector('.story .caption').textContent : '',
  lesson: document.querySelector('.story .lesson').classList.contains('on') ? document.querySelector('.story .lesson span').textContent : '',
  goal: document.querySelector('.story .goal').textContent, search: location.search, story: JSON.parse(localStorage.getItem('one-take/story') ?? '{}'),
}));

async function flow(backend) {
  const { browser, page, ready, step, shot } = await open(backend, { width: 1280, height: 720 });
  await ready('');
  let s = await read(page);
  expect(/Chapter 1/.test(s.where) && s.title === 'Last Call', `${backend}: a new player starts with scene 1 (${s.where} ${s.title})`);
  await shot('slate');
  await page.click('.menu [aria-controls=scenes]');
  const list = await page.evaluate(() => [...document.querySelectorAll('.scenes button')].map((b) => b.disabled));
  expect(list.length === 10 && !list[0] && list.slice(1).every(Boolean), `${backend}: the other nine are closed`);
  await page.click('.menu .primary');
  await step(2.8);
  s = await read(page);
  expect(/look around/.test(s.lesson) && s.goal === 'Clear the noodle bar', `${backend}: the first lesson is how to move (${s.lesson})`);
  expect(/closed/.test(s.caption), `${backend}: the cook speaks (${s.caption})`);
  await page.keyboard.down('KeyW');
  await step(0.6);
  await page.keyboard.up('KeyW');
  expect(await page.evaluate(() => document.querySelector('.story .lesson').classList.contains('done')), `${backend}: it is ticked off when she moves`);
  await shot('lesson');
  // Beats everybody with real strikes.
  const won = await page.evaluate(() => {
    const g = window.oneTake, f = g.fight, tick = f.tick;
    f.tick = (dt, c) => tick.call(f, dt, { ...c, light: true });
    for (let i = 0; i < 260 && !g.take.won; i++) {
      f.mara.health = 100;
      for (const x of f.foes) if (x.living) x.fighter.health = Math.min(x.fighter.health, 6);
      const near = f.foes.filter((x) => x.living && !x.fighter.limp).sort((a, b) => f.mara.toward(a.fighter).distance - f.mara.toward(b.fighter).distance)[0];
      if (near && f.mara.toward(near.fighter).distance > 1.6 && f.mara.state === 'free') {
        const t = near.fighter, a = f.mara.toward(t).angle;
        f.mara.body.place(t.x - Math.sin(a), t.y, t.z - Math.cos(a), a);
      }
      window.step(0.25);
    }
    f.tick = tick;
    return g.take.won;
  });
  await step(3.4);
  const card = await page.evaluate(() => document.querySelector('.cut').innerText.replace(/\s+/g, ' '));
  s = await read(page);
  expect(won && /Next scene/.test(card) && !!s.story.won?.['1-1'], `${backend}: winning is kept, and the card offers the next scene (${card})`);
  await shot('won');
  await page.mouse.move(640, 300);
  await page.mouse.down();
  await step(0.05).catch(() => {});
  await page.mouse.up().catch(() => {});
  await page.waitForURL(/scene=1-2/, { timeout: 20000 });
  await ready();
  s = await read(page);
  expect(s.title === 'Lantern Alley', `${backend}: a click leads to scene 2 (${s.title})`);
  await browser.close();
}

const PLACES = ['back-court', 'fish-hall', 'card-room', 'freight-yard'];
async function places(backend) {
  // In good light, so everything new is drawn at least once with the full picture.
  const { browser, page, ready, step, shot } = await open(backend, { width: 960, height: 540 }, { quality: 'high' });
  for (const id of PLACES) {
    await ready(`&stage=${id}`);
    await page.keyboard.press('Enter');
    await step(2.5);
    await shot(id);
    expect(await page.evaluate(() => window.oneTake.getMode() === 'playing' && window.oneTake.fight.foes.some((f) => f.living)), `${backend}: ${id} plays`);
  }
  await ready('&scene=1-4');
  await page.click('.menu .primary');
  await step(1);
  const kitchen = await page.evaluate(() => {
    const g = window.oneTake, { fight: f, take } = g;
    f.mara.health = 100;
    take.index = take.groups.length - 1;
    for (const x of f.foes) x.present = false;
    take.open = true;
    window.step(2);
    const way = document.querySelector('.story .way').classList.contains('on'), goal = document.querySelector('.story .goal').textContent;
    f.mara.body.place(0, 0, -15.4, Math.PI);
    window.step(0.1);
    return { way, goal };
  });
  await shot('exit');
  expect(kitchen.way && kitchen.goal === 'Get out', `${backend}: an arrow shows the way out of the kitchen`);
  expect(await page.evaluate(() => { window.oneTake.fight.mara.body.place(0, 0, -17.8, Math.PI); window.step(0.2); return window.oneTake.take.won; }), `${backend}: and reaching it wins the scene`);
  await ready('&scene=1-10');
  await page.click('.menu .primary');
  await step(1.5);
  const boss = await page.evaluate(() => {
    const { fight: f } = window.oneTake, him = f.foes[0].fighter, seen = [him.held.kind];
    for (const share of [0.68, 0.34]) {
      him.health = him.maxHealth * share;
      f.foes[0].alert = true;
      for (let i = 0; i < 12; i++) {
        f.mara.health = 100;
        window.step(0.5);
      }
      seen.push(him.held?.kind);
    }
    return { seen, name: document.querySelector('.bars.thug .name').textContent, red: window.oneTake.view.alarm };
  });
  await shot('boss');
  expect(boss.seen.join() === 'pole,baton,katana' && boss.name === 'The Collector' && boss.red > 0.5, `${backend}: the Collector changes twice (${JSON.stringify(boss)})`);
  await browser.close();
}

async function phone(backend) {
  const { browser, page, ready, shot } = await open(backend, { width: 412, height: 780 });
  await ready('');
  const fits = await page.evaluate(() => {
    const c = document.querySelector('.column');
    return c.scrollWidth <= c.clientWidth + 1 && [...c.querySelectorAll('h2, p, button')].filter((e) => e.offsetParent).every((e) => e.getBoundingClientRect().right <= innerWidth);
  });
  await shot('phone');
  expect(fits, `${backend}: the title fits on a phone`);
  await page.evaluate(() => [...document.querySelectorAll('.menu button')].find((b) => b.textContent === 'Graphics').click());
  await shot('phone-graphics');
  await browser.close();
}

for (const backend of backends) {
  if (wants('flow')) await flow(backend);
  if (wants('places')) await places(backend);
  if (wants('phone')) await phone(backend);
}
expect(errors.length === 0, `no errors on the pages ${errors.slice(0, 3).join('\n').slice(0, 1500)}`);
await server.close();
console.log(failures.length ? `\n${failures.length} failed` : '\nAll story checks passed');
process.exit(failures.length ? 1 : 0);
