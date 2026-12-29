/**
 * From the menu to the credits: the safehouse with everything in it, saves and options that last, and the scenes of every chapter in order.
 * Run `npm run build` first. Add `credits`, `chapter2`, `chapter3`, `chapter4`, `chapter5`, `home` or `options` for one part, and `webgpu` or `webgl` for one backend.
 */
import { expect, open, run } from './page.mjs';

const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('one-take/save-1') ?? '{}'));
const mode = (page) => page.evaluate(() => window.oneTake.getMode());
/** A key as the player presses it, while the time moves on. */
const key = async (page, step, code) => {
  await page.keyboard.down(code);
  await step(0.05);
  await page.keyboard.up(code);
  await step(0.05);
};

const LAST = 5;
/** One chapter from its first scene to its end. The ones before are won already. */
async function chapter(backend, c) {
  const { browser, page, ready, step, shot, press } = await open(backend, { width: 960, height: 540 });
  /** What plays now. A checked frame is short, so the sound gets a moment of real time to begin. */
  const tune = async () => {
    await page.waitForTimeout(150);
    await step(0.1);
    return page.evaluate(() => window.oneTake.soundtrack.now);
  };
  const heard = [];
  await page.addInitScript((before) => localStorage.getItem('one-take/save-1') || localStorage.setItem('one-take/save-1', JSON.stringify({ game: 'one-take', format: 2, won: Object.fromEntries(Array.from({ length: before }, (_, i) => [`${1 + Math.floor(i / 10)}-${(i % 10) + 1}`, { grade: 'B', points: 70 }])) })), (c - 1) * 10);
  await ready('');
  await page.mouse.click(700, 60);
  expect((await tune()) === 'title', `${backend}: the title has its tune`);
  await press(c === 1 ? 'Start' : 'Continue');
  for (let n = 1; n <= 10; n++) {
    await step(1.2);
    heard.push(await tune());
    const won = await page.evaluate(() => {
      const { fight: f, take } = window.oneTake;
      // Everybody is down. What the other checks play for real is only skipped here.
      take.index = take.groups.length - 1;
      for (const x of f.foes) x.present = false;
      if (take.exit) {
        take.open = true;
        f.mara.body.place(...take.exit, Math.PI);
      } else take.won = true;
      window.step(0.3);
      return take.won;
    });
    expect(won, `${backend}: scene ${c}-${n} is won`);
    if (!won) break;
    await step(3.6);
    if (n === 1) await shot(`menu-card-${c}`);
    const card = await page.evaluate(() => document.querySelector('.cut').innerText);
    expect(n < 10 ? /Next scene/.test(card) && /style points/.test(card) : /End the chapter/.test(card), `${backend}: its card pays and leads on (${card.replace(/\s+/g, ' ').slice(-150)})`);
    await page.mouse.move(480, 200);
    await page.mouse.down();
    if (n < 10) {
      await Promise.all([page.waitForURL(new RegExp(`scene=${c}-${n + 1}$`), { timeout: 30000 }), step(0.05).catch(() => {})]);
      await page.mouse.up().catch(() => {});
      await ready();
      await page.click('.column .primary');
    } else {
      await step(0.05);
      await page.mouse.up();
    }
  }
  await step(4);
  const roll = await page.evaluate(() => ({ on: !document.querySelector('.credits').hidden, mode: window.oneTake.getMode(), tune: window.oneTake.soundtrack.now, text: document.querySelector('.credits').innerText }));
  await shot(`menu-credits-${c}`);
  expect(roll.on && roll.mode === 'film' && roll.tune === (c < LAST ? 'credits' : 'ending') && (c < LAST ? roll.text.includes(`Chapter ${c + 1}`) : /10 of 10 scenes/.test(roll.text) && /Thank you for playing/i.test(roll.text)), `${backend}: after the tenth scene the credits run over her own film, with their tune (${roll.tune})`);
  expect(new Set(heard).size === 10 && !heard.includes(null), `${backend}: every scene has its own music (${heard.join(' ')})`);
  await Promise.all([page.waitForURL(/stage=safehouse/, { timeout: 60000 }), step(120).catch(() => {})]);
  await ready();
  const s = await save(page);
  expect(s.credits === true && Object.keys(s.won).length === c * 10, `${backend}: they end by themselves in the safehouse, and it is kept`);
  await browser.close();
}

const credits = (b) => chapter(b, 1), chapter2 = (b) => chapter(b, 2), chapter3 = (b) => chapter(b, 3), chapter4 = (b) => chapter(b, 4), chapter5 = (b) => chapter(b, 5);

async function home(backend) {
  const { browser, page, ready, step, shot, press } = await open(backend, { width: 1280, height: 720 });
  await page.addInitScript(() => localStorage.getItem('one-take/save-1') || localStorage.setItem('one-take/save-1', JSON.stringify({ game: 'one-take', format: 2, won: { '1-1': { grade: 'A', points: 88 }, '1-2': { grade: 'B', points: 70 } } })));
  await ready('&stage=safehouse');
  await press('Go in');
  await step(1);
  const stand = async (x, z) => {
    await page.evaluate(([x, z]) => { for (let i = 0; i < 2; i++) window.oneTake.player.place(x, 0, z, Math.PI); }, [x, z]);
    await step(0.3);
    return page.evaluate(() => document.querySelector('.prompt.station.on')?.textContent ?? '');
  };
  await shot('menu-home');
  expect(/Train/.test(await stand(-6.2, -0.8)), `${backend}: the bench says what it is for`);
  await key(page, step, 'KeyE');
  await press('Padded jacket');
  await shot('menu-training');
  let s = await save(page);
  expect(s.upgrades?.join() === 'padding', `${backend}: style points buy an upgrade`);
  await press('Back');
  await step(0.1);
  expect((await mode(page)) === 'playing' && (await page.evaluate(() => window.oneTake.fight.traits.health)) === 20, `${backend}: she has it at once, and going back goes on`);
  expect(/jacket/.test(await stand(6.6, 0.4)), `${backend}: the lockers too`);
  await key(page, step, 'KeyE');
  await press('Night market');
  await press('Back');
  await step(0.3);
  await shot('menu-jacket');
  s = await save(page);
  expect(s.jacket === 'market', `${backend}: she wears another jacket`);
  expect(/Practise/.test(await stand(0, 0.6)), `${backend}: and the mat`);
  await key(page, step, 'KeyE');
  await shot('menu-moves');
  await press('The classic');
  await step(0.8);
  // Four light strikes in time.
  for (let i = 0; i < 4; i++) {
    await page.mouse.down();
    await step(0.05);
    if (i === 2) await shot('menu-drill');
    await page.mouse.up();
    await step(0.35);
  }
  await step(1);
  s = await save(page);
  const count = await page.evaluate(() => document.querySelector('.drill .count-done').textContent);
  expect(s.drills?.includes('classic') && /1 time/.test(count), `${backend}: a string is practised and counted (${count})`);
  await browser.close();
}

async function options(backend) {
  const { browser, page, ready, step, shot, press } = await open(backend, { width: 1280, height: 720 });
  await ready('');
  await press('Options');
  await press('Controls');
  await page.click('[aria-label="Light attack, keyboard"]');
  await shot('menu-keys');
  await page.keyboard.press('KeyG');
  const named = () => page.evaluate(() => document.querySelector('[aria-label="Light attack, keyboard"]').textContent);
  expect((await named()) === 'G', `${backend}: a key can be changed (${await named()})`);
  // The same page with nothing but a controller.
  const pad = async (b) => {
    for (const pressed of [[b], []]) {
      await page.evaluate((p) => { navigator.getGamepads = () => [{ connected: true, mapping: 'standard', id: 'test', index: 0, timestamp: performance.now(), axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: p.includes(i), value: Number(p.includes(i)) })) }]; }, pressed);
      await step(0.034);
    }
  };
  await pad(5);
  await pad(13);
  const reached = await page.evaluate(() => `${document.querySelector('.tabs [aria-selected=true]').textContent}: ${document.activeElement.closest('.row')?.textContent}`);
  await pad(4);
  expect(/^Sound: Everything/.test(reached), `${backend}: a controller turns the tabs and moves into the page (${reached})`);
  await page.evaluate(() => { navigator.getGamepads = () => []; });
  await press('Accessibility');
  await page.evaluate(() => {
    for (const [text, value] of [['Size of what is said', '1.6'], ['Speed of the game', '0.7']]) {
      const row = [...document.querySelectorAll('.row')].find((r) => r.textContent.startsWith(text)), input = row.querySelector('input');
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    for (const text of ['Dark ground', 'Colours without', 'Press once to block']) [...document.querySelectorAll('.row')].find((r) => r.textContent.startsWith(text)).querySelector('input').click();
  });
  await shot('menu-comfort');
  await ready('');
  await press('Options');
  await press('Controls');
  expect((await named()) === 'G', `${backend}: and stays that way`);
  await press('Back');
  await press('Start');
  await step(3);
  await shot('menu-comfort-play');
  await key(page, step, 'KeyQ');
  await step(0.3);
  const held = await page.evaluate(() => window.oneTake.fight.mara.state);
  expect(held === 'guard', `${backend}: one press blocks until the next (${held})`);
  await page.keyboard.down('KeyG');
  await step(0.1);
  await page.keyboard.up('KeyG');
  await step(0.05);
  expect(await page.evaluate(() => window.oneTake.fight.mara.state === 'attack'), `${backend}: the new key strikes`);
  await key(page, step, 'KeyP');
  expect((await mode(page)) === 'paused', `${backend}: P pauses`);
  await shot('menu-pause');
  await press('Leave');
  await ready();
  await press('Saved games');
  await press('Start a new game here');
  await ready();
  expect(await page.evaluate(() => localStorage.getItem('one-take/slot') === '2'), `${backend}: another save can be used`);
  await browser.close();
}

await run({ credits, chapter2, chapter3, chapter4, chapter5, home, options });
