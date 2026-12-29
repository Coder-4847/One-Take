/** What the checks of the story and of the menus share: a browser with the game in it whose time is moved by hand. */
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
const args = process.argv.slice(2);
mkdirSync('.shots', { recursive: true });
const port = 4600 + Math.floor(Math.random() * 300);
const server = await preview({ preview: { port }, logLevel: 'error' });
const failures = [], errors = [];
export const expect = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};
/** Runs the wanted parts on the wanted backends, and ends the program. */
export async function run(parts) {
  const named = Object.keys(parts).filter((n) => args.includes(n));
  for (const backend of ['webgl', 'webgpu'].filter((b) => !args.some((a) => a.startsWith('web')) || args.includes(b))) for (const n of named.length ? named : Object.keys(parts)) await parts[n](backend);
  expect(errors.length === 0, `no errors on the pages ${errors.slice(0, 3).join('\n').slice(0, 1500)}`);
  await server.close();
  console.log(failures.length ? `\n${failures.length} failed` : '\nAll checks passed');
  process.exit(failures.length ? 1 : 0);
}
const GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan'];

export async function open(backend, viewport, settings = { quality: 'low' }) {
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
    await page.screenshot({ path: `.shots/${backend}-${name}.png` });
  };
  const press = async (text) => {
    const hit = await page.evaluate((t) => {
      const all = [...document.querySelectorAll('.menu button')].filter((o) => o.offsetParent), b = all.find((o) => o.textContent === t) ?? all.find((o) => o.textContent.startsWith(t));
      b?.click();
      return !!b;
    }, text);
    if (!hit) expect(false, `${backend}: a button called ${text}`);
  };
  return { browser, page, ready, step, shot, press };
}
