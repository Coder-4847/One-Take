/** Uses the pose editor like a person would, at desktop and phone size. Pictures go to .shots. */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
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
const server = await preview({ preview: { port: 4195 }, logLevel: 'error' });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const failures = [];
const expect = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

// Each size runs in its own window, at the same time.
await Promise.all([['desktop', { viewport: { width: 1280, height: 720 } }], ['phone', { viewport: { width: 412, height: 860 }, hasTouch: true, isMobile: true }]].map(async ([size, options]) => {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const problems = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver Message/.test(m.text()) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.addInitScript(() => localStorage.setItem('one-take/settings', '{"quality":"low"}'));
  const start = async () => {
    await page.goto('http://localhost:4195/?renderer=webgl&stage=sound');
    await page.waitForFunction(() => window.oneTake && !document.querySelector('#loading'));
    await page.getByRole('button', { name: 'Free play' }).click();
    await page.getByRole('button', { name: 'Pose editor' }).click();
    await page.getByRole('navigation', { name: 'Moves' }).waitFor();
  };
  const button = (name) => page.getByRole('button', { name, exact: true });
  const doc = () => page.evaluate(() => {
    const e = window.oneTake.getEditor();
    return { clip: e.doc.clip, time: e.time, playing: e.playing, selected: e.doc.selected };
  });

  await start();
  const rows = await page.evaluate(() => {
    const bar = document.querySelector('.editor footer .bar');
    return [bar.clientHeight, bar.firstElementChild.offsetHeight];
  });
  expect(rows[0] >= rows[1], `${size}: the play buttons are not cut off (${rows.join(' of ')} px)`);
  await button('Jab').click();
  expect((await doc()).playing, `${size}: choosing a move plays it`);
  await button('Pause').click();
  await button('Next key').click();
  await button('Next key').click();
  await button('Chest').click();
  const before = await doc();
  const twist = page.getByRole('spinbutton', { name: 'Twist' });
  await twist.fill('25');
  await twist.press('Enter');
  const after = await doc();
  expect(after.clip.keys[after.selected].pose.chest[1] === 25, `${size}: typing a number changes the pose`);
  expect(after.clip.keys.length === before.clip.keys.length, `${size}: editing on a key adds no extra key`);
  await button('Undo').click();
  expect(JSON.stringify((await doc()).clip) === JSON.stringify(before.clip), `${size}: undo restores the move`);

  // Pick the left hand on her body and drag the arrows.
  await page.evaluate(() => window.oneTake.getEditor().selectPart(null));
  const spot = (joint) => page.evaluate((j) => {
    const g = window.oneTake, b = g.animator.rig.joints[j].bone;
    g.view.camera.updateMatrixWorld();
    const p = b.getWorldPosition(b.position.clone()).project(g.view.camera);
    return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
  }, joint);
  let [x, y] = await spot('footL');
  if (size === 'phone') await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.oneTake.getEditor().part?.channel === 'footL'), `${size}: tapping a marker selects that part`);
  if (size === 'desktop') {
    const foot = (await doc()).clip.keys[(await doc()).selected].pose.footL;
    // The proxy sits on the floor under the ankle: pull its centre handle.
    [x, y] = await page.evaluate(() => {
      const g = window.oneTake, e = g.getEditor();
      const p = e.proxy.getWorldPosition(e.proxy.position.clone()).project(g.view.camera);
      return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
    });
    await page.mouse.move(x, y);
    await page.waitForTimeout(200);
    await page.mouse.down();
    await page.mouse.move(x + 20, y - 25, { steps: 4 });
    await page.mouse.move(x + 40, y - 50, { steps: 4 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `.shots/editor-${size}-drag.png` });
    await page.mouse.up();
    const d = await doc();
    const moved = d.clip.keys[d.selected].pose.footL;
    expect(Math.hypot(moved[0] - foot[0], moved[1] - foot[1], moved[2] - foot[2]) > 0.05, `${size}: dragging moves the foot`);
    const placed = await page.evaluate(() => window.oneTake.animator.rig.joints.footL.p.toArray());
    expect(Math.abs(placed[1] - 0.085 - moved[1]) < 0.12, `${size}: the leg follows the foot`);
    await page.keyboard.press('Control+z');
    expect(JSON.stringify((await doc()).clip) === JSON.stringify(before.clip), `${size}: one undo takes back the whole drag`);
  }

  // Scrub between keys and add one.
  const track = await page.locator('.track').boundingBox();
  await page.mouse.click(track.x + track.width * 0.52, track.y + 4);
  await button('Add key').click();
  expect((await doc()).clip.keys.length === before.clip.keys.length + 1, `${size}: Add key works between keys`);
  await button('Mirror pose').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `.shots/editor-${size}.png` });

  // Edits must survive a reload and be used by the game itself.
  await start();
  expect((await page.evaluate(() => window.oneTake.clips.get('jab').keys.length)) === before.clip.keys.length + 1, `${size}: edits are still there after a reload`);
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await button('Pause').click();
  expect(await button('Left foot').isDisabled(), `${size}: feet of a run come from the step settings`);
  await page.locator('.gait summary').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `.shots/editor-${size}-run.png` });
  await page.getByRole('navigation').getByRole('button', { name: /^Jab/ }).click();
  await button('Restore original').click();
  expect(await page.evaluate(() => !window.oneTake.clips.isEdited('jab')), `${size}: Restore original works`);
  await page.locator('input[type=file]:not(.menu *)').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{oops') });
  await page.getByText('That file is not valid JSON.').waitFor();
  expect(true, `${size}: a broken file is refused with a clear message`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(!overflow, `${size}: nothing runs off the screen`);
  await button('Try in game').click();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.oneTake.getMode()) === 'playing', `${size}: Try in game starts the game`);
  expect(problems.length === 0, `${size}: no errors or warnings`);
  if (problems.length) console.log([...new Set(problems)].slice(0, 5).join('\n').slice(0, 2000));
  await context.close();
}));
await browser.close();
await server.close();
console.log(failures.length ? `${failures.length} failed` : 'All editor checks passed');
process.exit(failures.length ? 1 : 0);
