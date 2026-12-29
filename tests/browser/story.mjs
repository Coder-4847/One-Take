/**
 * Goes through the story as a new player: slate, lessons, a won scene, the next one, the kitchen and its way out, and the boss.
 * Run `npm run build` first. Add `flow`, `places`, `moments`, `later`, `photo` or `phone` for one part, and `webgpu` or `webgl` for one backend.
 */
import { expect, open, run } from './page.mjs';

const read = (page) => page.evaluate(() => ({
  where: document.querySelector('.slate-card .where').textContent, title: document.querySelector('.slate-card h2').textContent,
  caption: document.querySelector('.story .caption').classList.contains('on') ? document.querySelector('.story .caption').textContent : '',
  lesson: document.querySelector('.story .lesson').classList.contains('on') ? document.querySelector('.story .lesson span').textContent : '',
  goal: document.querySelector('.story .goal').textContent, search: location.search, story: JSON.parse(localStorage.getItem('one-take/save-1') ?? '{}'),
}));

async function flow(backend) {
  const { browser, page, ready, step, shot, press } = await open(backend, { width: 1280, height: 720 });
  await ready('');
  let s = await read(page);
  expect(/Chapter 1/.test(s.where) && s.title === 'Last Call', `${backend}: a new player starts with scene 1 (${s.where} ${s.title})`);
  await shot('story-slate');
  await press('Chapters');
  const list = await page.evaluate(() => [...document.querySelectorAll('.map .node')].map((b) => b.disabled));
  expect(list.length === 50 && !list[0] && list.slice(1).every(Boolean), `${backend}: all the others are closed`);
  await press('Back');
  await page.click('.column .primary');
  await step(2.8);
  s = await read(page);
  expect(/look around/.test(s.lesson) && s.goal === 'Clear the noodle bar', `${backend}: the first lesson is how to move (${s.lesson})`);
  expect(/closed/.test(s.caption), `${backend}: the cook speaks (${s.caption})`);
  await page.keyboard.down('KeyW');
  await step(0.6);
  await page.keyboard.up('KeyW');
  expect(await page.evaluate(() => document.querySelector('.story .lesson').classList.contains('done')), `${backend}: it is ticked off when she moves`);
  await shot('story-lesson');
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
  await shot('story-won');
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
    await shot(`story-${id}`);
    expect(await page.evaluate(() => window.oneTake.getMode() === 'playing' && window.oneTake.fight.foes.some((f) => f.living)), `${backend}: ${id} plays`);
  }
  await browser.close();
}

async function moments(backend) {
  const { browser, page, ready, step, shot } = await open(backend, { width: 960, height: 540 }, { quality: 'high' });
  await ready('&scene=1-4');
  await page.click('.column .primary');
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
  await shot('story-exit');
  expect(kitchen.way && kitchen.goal === 'Get out', `${backend}: an arrow shows the way out of the kitchen`);
  expect(await page.evaluate(() => { window.oneTake.fight.mara.body.place(0, 0, -17.8, Math.PI); window.step(0.2); return window.oneTake.take.won; }), `${backend}: and reaching it wins the scene`);
  await ready('&scene=1-10');
  await page.click('.column .primary');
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
  await shot('story-boss');
  expect(boss.seen.join() === 'pole,baton,katana' && boss.name === 'The Collector' && boss.red > 0.5, `${backend}: the Collector changes twice (${JSON.stringify(boss)})`);
  await browser.close();
}

/** What each of the later chapters adds, seen in the browser: maps, chase, moving train, fog. */
async function later(backend) {
  const { browser, page, ready, step, shot } = await open(backend, { width: 1280, height: 720 }, { quality: 'high' });
  await page.addInitScript(() => localStorage.setItem('one-take/save-1', JSON.stringify({ game: 'one-take', format: 2, won: Object.fromEntries(Array.from({ length: 44 }, (_, i) => [`${1 + Math.floor(i / 10)}-${(i % 10) + 1}`, { grade: 'SABC'[i % 4], points: 70 }])) })));
  await ready('&stage=safehouse');
  await page.evaluate(() => document.querySelector('.chapters') && [...document.querySelectorAll('.menu button')].find((b) => b.textContent === 'Chapters').click());
  for (const n of [1, 2, 3, 4, 5]) {
    const seen = await page.evaluate((k) => {
      document.querySelectorAll('.chapters .tab')[k - 1].click();
      const maps = [...document.querySelectorAll('.chapters .map')].filter((m) => m.offsetParent);
      return { maps: maps.length, nodes: maps[0]?.querySelectorAll('.node').length, title: document.querySelector('.chapters h2').textContent };
    }, n);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `.shots/${backend}-story-map-${n}.png` });
    expect(seen.maps === 1 && seen.nodes === 10 && seen.title.includes(`Chapter ${n}`), `${backend}: chapter ${n} has its own map (${JSON.stringify(seen)})`);
  }
  for (const [scene, what] of [['2-4', 'chase'], ['3-4', 'ride'], ['4-4', 'fog'], ['5-3', 'load'], ['5-7', 'machine']]) {
    await ready(`&scene=${scene}`);
    await page.click('.column .primary');
    await step(3);
    const s = await page.evaluate(() => {
      const { fight: f } = window.oneTake, before = f.ride?.travelled ?? 0;
      window.step(1);
      return { chase: !!f.chase?.on, ride: !!f.ride && window.oneTake.getMode() === 'playing', fog: f.foes.some((x) => x.stalks), load: f.cranes.loads.length === 2, machine: f.foes[0].role.look === 'machine', before };
    });
    await shot(`story-${what}`);
    expect(s[what], `${backend}: ${scene} is a ${what} (${JSON.stringify(s)})`);
  }
  for (const [stage, name] of [['the-neighbour', 'The Neighbour'], ['the-conductor', 'The Conductor'], ['the-hunter', 'The Hunter'], ['the-foreman', 'The Foreman']]) {
    await ready(`&stage=${stage}`);
    await page.click('.column .primary');
    await step(2);
    const shown = await page.evaluate(() => document.querySelector('.bars.thug .name').textContent);
    expect(shown === name, `${backend}: the bar names the boss (${shown})`);
  }
  await browser.close();
}

/** The camera in her pause: free, round walls, and it leaves a picture behind. */
async function photo(backend) {
  const { browser, page, ready, step, shot, press } = await open(backend, { width: 1280, height: 720 }, { quality: 'high' });
  await ready('&stage=gate-nine');
  await page.click('.column .primary');
  await step(3);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.press('KeyP');
  await step(0.1);
  await press('Photo mode');
  await step(0.1);
  const begun = await page.evaluate(() => ({ on: !!window.oneTake.getPhoto(), at: { ...window.oneTake.getPhoto()?.position }, seconds: window.oneTake.take.seconds, others: [...document.querySelectorAll('#ui > *')].filter((e) => e.offsetParent || getComputedStyle(e).display !== 'none').map((e) => e.className) }));
  expect(begun.on && begun.others.join() === 'photo', `${backend}: photo mode shows the picture and nothing else (${begun.others})`);
  await page.keyboard.down('KeyD');
  await step(0.8);
  await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyE');
  await step(0.4);
  await page.keyboard.up('KeyE');
  await step(0.1);
  const moved = await page.evaluate(() => ({ at: { ...window.oneTake.getPhoto().position }, fov: window.oneTake.view.camera.fov, seconds: window.oneTake.take.seconds }));
  expect(Math.hypot(moved.at.x - begun.at.x, moved.at.z - begun.at.z) > 1 && moved.seconds === begun.seconds, `${backend}: the camera moves and time does not`);
  await shot('story-photo');
  const saved = page.waitForEvent('download', { timeout: 20000 }).catch(() => null);
  await page.evaluate(() => {
    document.querySelector('canvas').dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    window.oneTake.frame(1 / 60);
    window.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
  });
  const file = await saved;
  if (file) await file.saveAs(`.shots/${backend}-picture.png`);
  expect(!!file && /^one-take-gate-nine-1\.png$/.test(file.suggestedFilename()), `${backend}: a picture is saved (${file?.suggestedFilename()})`);
  await page.keyboard.press('KeyP');
  await step(0.1);
  expect(await page.evaluate(() => !window.oneTake.getPhoto() && window.oneTake.getMode() === 'paused' && !!document.querySelector('.menu button').offsetParent), `${backend}: and back to the pause`);
  await browser.close();
}

async function phone(backend) {
  const { browser, page, ready, shot, press } = await open(backend, { width: 412, height: 780 });
  await ready('');
  const fits = await page.evaluate(() => {
    const c = document.querySelector('.column');
    return c.scrollWidth <= c.clientWidth + 1 && [...c.querySelectorAll('h2, p, button')].filter((e) => e.offsetParent).every((e) => e.getBoundingClientRect().right <= innerWidth);
  });
  await shot('story-phone');
  expect(fits, `${backend}: the title fits on a phone`);
  for (const name of ['Chapters', 'Moves', 'Free play', 'Saved games', 'Options']) {
    await press(name);
    const wide = await page.evaluate(() => [...document.querySelectorAll('.page:not([hidden]) :is(h2, h3, p, button, input, select, output, kbd)')].filter((e) => e.offsetParent && !e.closest('.map') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.textContent || e.tagName));
    await shot(`story-phone-${name.toLowerCase().replace(' ', '-')}`);
    expect(!wide.length, `${backend}: ${name} fits on a phone ${wide.slice(0, 4).join(', ')}`);
    await press('Back');
  }
  await browser.close();
}

await run({ flow, places, moments, later, photo, phone });
