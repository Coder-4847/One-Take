/**
 * Plays the built game in a real browser and saves pictures to .shots.
 * Run `npm run build` first, then `npm run check:browser`. Needs Playwright on this machine.
 * Add `webgpu` or `webgl` to test one backend, and `--gpu` to use the real graphics card.
 */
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
const args = process.argv.slice(2);
const backends = ['webgl', 'webgpu'].filter((b) => !args.some((a) => a.startsWith('web')) || args.includes(b));
mkdirSync('.shots', { recursive: true });
const port = 4170 + (backends.length > 1 ? 0 : backends[0].length) + (args.includes('bar') ? 10 : args.includes('roofs') ? 20 : 0);
const server = await preview({ preview: { port }, logLevel: 'error' });
const failures = [];
const expect = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

/** The rooftops: the first moves on a real keyboard, the whole route by a runner, a fall, four groups and the end card. */
async function checkRoofs(page, backend, shot, expect) {
  await shot('roofs-title');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const g = window.oneTake;
    g.view.renderer.setAnimationLoop(null);
    const draw = window.drawNow ?? g.view.render.bind(g.view);
    window.step = (seconds, show = true) => {
      g.view.render = () => {};
      for (let i = 0; i < Math.round(seconds * 60); i++) g.frame(1 / 60);
      g.view.render = draw;
      if (show) draw();
    };
    window.step(1.6);
  });
  await shot('roofs-start');
  const where = () => page.evaluate(() => { const g = window.oneTake; return { x: g.player.current.x, y: g.player.current.y, z: g.player.current.z, links: g.fight.parkour.links, best: g.fight.parkour.best }; });

  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  let at = await where();
  for (let i = 0; i < 90 && at.z > 25; i++) {
    await page.evaluate(() => window.step(1 / 20, false));
    at = await where();
  }
  await page.keyboard.press('Space');
  for (let i = 0; i < 30 && at.z > 15; i++) {
    await page.evaluate(() => window.step(1 / 20, false));
    at = await where();
  }
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  expect(at.links >= 2 && at.y > 7 && at.z < 18, `${backend}: W, Shift and Space carry her over the wall, under the duct and across the gap (${JSON.stringify(at)})`);

  const run = await page.evaluate(() => {
    const g = window.oneTake, f = g.fight, line = [[-11.5, 24.6, 'jump'], [-11.5, 7.6, 'jump'], [-14, 0], [-16.2, -7.3, 'jump'], [-14, -19], [-7.1, -21.9, 'grab'], [11, 8.6, 'jump'], [13.4, 16], [14.9, 20.6, 'jump'], [12, 31], [11, 36]];
    g.restart();
    f.active = false;
    window.step(0.1, false);
    let i = 0, hidden = 0, frames = 0, jump = 0, far = 0;
    const tick = f.tick;
    let was = Math.hypot(g.rig.position.x - g.player.current.x, g.rig.position.y - g.player.current.y, g.rig.position.z - g.player.current.z);
    f.tick = (dt, c) => {
      const t = line[Math.min(i, line.length - 1)], dx = t[0] - f.mara.x, dz = t[1] - f.mara.z, d = Math.hypot(dx, dz), there = d < 0.75 && !f.parkour.active;
      tick.call(f, dt, { ...c, x: dx / d, z: dz / d, sprint: true, jumpHeld: true, jump: there && t[2] === 'jump', grab: there && t[2] === 'grab' });
      if (there) i++;
      const turn = Math.atan2(dx, dz) - g.rig.yaw;
      g.rig.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.03;
    };
    while (i < line.length && frames < 2400) {
      window.step(1 / 60, false);
      frames++;
      if (g.rig.armLength <= 0.62) hidden++;
      const p = g.rig.position;
      jump = Math.max(jump, Math.abs(Math.hypot(p.x - g.player.current.x, p.y - g.player.current.y, p.z - g.player.current.z) - was));
      was = Math.hypot(p.x - g.player.current.x, p.y - g.player.current.y, p.z - g.player.current.z);
      if (![p.x, p.y, p.z].every(Number.isFinite)) far++;
    }
    f.tick = tick;
    return { i, seconds: +(frames / 60).toFixed(1), best: f.parkour.best, hidden, jump: +jump.toFixed(2), far };
  });
  expect(run.i >= 11 && run.best >= 5 && !run.far, `${backend}: the whole route runs in one flow (${JSON.stringify(run)})`);
  expect(run.jump < 0.6, `${backend}: the camera never snaps in or out (at most ${run.jump} m in a frame)`);
  expect(run.hidden <= 6, `${backend}: she stays in view the whole way (${run.hidden} frames hidden)`);

  await page.evaluate(() => {
    const g = window.oneTake;
    g.restart();
    window.step(0.3, false);
    for (let i = 0; i < 2; i++) g.fight.mara.body.place(-3, 7, 14, 0);
    window.step(1.4);
  });
  const back = await page.evaluate(() => ({ y: window.oneTake.player.current.y, health: window.oneTake.fight.mara.health }));
  expect(back.y > 6 && back.health < 100 && back.health > 0, `${backend}: a fall puts her back on a roof for some health (${JSON.stringify(back)})`);

  await page.evaluate(() => { window.oneTake.fight.active = true; window.oneTake.restart(); window.step(0.5, false); });
  const sizes = await page.evaluate(() => window.oneTake.take.groups.map((x) => x.length).join());
  expect(sizes === '1,2,2,3', `${backend}: a group waits on every roof (${sizes})`);
  for (let n = 0, group = -1; n < 12 && !(await page.evaluate(() => window.oneTake.take.won)); n++) {
    const now = await page.evaluate(() => {
      const g = window.oneTake, { fight } = g, { mara } = fight;
      for (const f of fight.foes) f.brain.consider = f.brain.tick = () => {};
      const foe = fight.foes.find((f) => f.target);
      if (!foe) return -1;
      const { thug } = Object.assign(fight, { target: foe });
      for (let i = 0; i < 2; i++) mara.body.place(thug.x + Math.sin(thug.body.facing) * 1.1, thug.y, thug.z + Math.cos(thug.body.facing) * 1.1, thug.body.facing + Math.PI);
      g.rig.yaw = mara.body.facing;
      window.step(0.4);
      return g.take.index;
    });
    if (now !== group && now > 0) await shot(`roofs-group${now + 1}`);
    group = now;
    await page.evaluate(() => {
      const { fight } = window.oneTake;
      fight.thug.held = null;
      fight.thug.health = 1;
      fight.mara.attack('cross', fight.mara.toward(fight.thug).angle);
      window.step(2, false);
    });
  }
  await page.evaluate(() => window.step(2.5));
  await page.waitForTimeout(1100);
  await shot('roofs-end');
  const card = await page.evaluate(() => ({ won: window.oneTake.take.won, grade: document.querySelector('.grade').textContent, text: document.querySelector('.cut').innerText, saved: !!localStorage.getItem('one-take/best-roofs') }));
  expect(card.won && /^[SABCD]$/.test(card.grade) && card.saved, `${backend}: everybody down ends the take with a grade (${card.text.replace(/\s+/g, ' ')})`);
  for (const q of ['low', 'medium', 'high']) {
    await page.evaluate((v) => { window.oneTake.view.setQuality(v); window.step(0.05); }, q);
    await page.waitForTimeout(150);
    await shot(`roofs-${q}`);
  }
  const info = await page.evaluate(() => { let n = 0; window.oneTake.view.scene.traverse((o) => (n += o.isMesh || o.isSprite ? 1 : 0)); return n; });
  console.log(`     ${backend}: ${info} objects in the scene`);
}

/** The take in the noodle bar: four groups, doors, breaking furniture, the end card and a retry. */
async function checkBar(page, backend, shot, expect) {
  await shot('bar-title');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const g = window.oneTake;
    g.view.renderer.setAnimationLoop(null);
    const draw = window.drawNow ?? g.view.render.bind(g.view);
    window.step = (seconds) => {
      g.view.render = () => {};
      for (let i = 0; i < Math.round(seconds * 60); i++) g.frame(1 / 60);
      g.view.render = draw;
      draw();
    };
    window.stand = (mx, mz, tx, tz) => {
      const foe = g.fight.foes.find((f) => f.target);
      if (foe) g.fight.target = foe;
      const { mara, thug } = g.fight, a = Math.atan2(tx - mx, tz - mz);
      g.fight.alert = true;
      g.fight.brain.shaken(99);
      // He holds still for the camera.
      g.fight.brain.consider = () => {};
      if (thug.state !== 'free') thug.free();
      if (mara.state !== 'free') mara.free();
      for (let i = 0; i < 2; i++) {
        mara.body.place(mx, 0, mz, a);
        thug.body.place(tx, 0, tz, a + Math.PI);
      }
      g.rig.yaw = a;
      window.step(0.4);
    };
  });
  const step = async (s) => {
    await page.evaluate((v) => window.step(v), s);
    await page.waitForTimeout(150);
  };
  await step(1.5);
  await shot('bar-start');
  const start = await page.evaluate(() => ({ men: window.oneTake.take.cast.length, health: window.oneTake.fight.thug.maxHealth }));
  expect(start.men === 9, `${backend}: nine opponents in four groups`);
  await page.evaluate(() => {
    const g = window.oneTake;
    window.stand(3.7, 1, 4.8, 1);
    g.fight.throwDown(g.fight.thug, { reaction: 'down', push: 6.5, lift: 2.6, height: 'high' }, Math.PI / 2);
    window.step(0.42);
  });
  await page.waitForTimeout(150);
  await shot('bar-table');
  expect(await page.evaluate(() => window.oneTake.breakables.list.some((f) => f.kind === 'table' && f.broken)), `${backend}: a thrown man breaks a table`);
  await page.evaluate(() => { const { fight } = window.oneTake; window.step(2.2, false); window.stand(0, 1.5, 0, -0.9); fight.brain.tick = fight.brain.consider = () => {}; fight.focus.value = 90; window.oneTake.rig.yaw = fight.mara.toward(fight.thug).angle; window.step(0.1, false); });
  await page.mouse.down({ button: 'middle' });
  await step(0.5);
  await page.waitForTimeout(250);
  await shot('bar-focus');
  const aim = await page.evaluate(() => { const { focus } = window.oneTake.fight; return { on: focus.on, part: focus.aim?.part, pace: focus.pace, marks: document.querySelectorAll('.aims div.on').length, left: Math.round(focus.value) }; });
  await page.mouse.up({ button: 'middle' });
  await step(0.2);
  expect(aim.on && !!aim.part && aim.pace < 0.3 && aim.marks === 5 && aim.left < 90 && !(await page.evaluate(() => window.oneTake.fight.focus.on)), `${backend}: middle click slows time and marks where she can aim (${JSON.stringify(aim)})`);
  let seenThem = false;
  for (let n = 0; n < 60 && !(await page.evaluate(() => window.oneTake.take.won)); n++) {
    await page.evaluate((n) => {
      const g = window.oneTake, { fight } = g;
      if (!fight.foes.some((f) => f.target)) return window.step(0.9);
      window.stand(-1.6 + (n % 5) * 0.7, 1.4, -0.6 + (n % 5) * 0.7, 1.2);
      // The same punch nine times: nobody may learn it here.
      for (const f of fight.foes) Object.assign(f.brain, { consider: () => {}, eager: () => {}, familiarity: () => 0, random: () => 0.99 });
      for (const f of fight.foes) f.brain.shaken(99);
      fight.thug.free();
      fight.mara.health = 100;
      fight.thug.held = null;
      fight.thug.health = 1;
      fight.mara.attack('cross', fight.mara.toward(fight.thug).angle);
      window.step(0.9);
    }, n);
    if (seenThem || (await page.evaluate(() => window.oneTake.take.index)) !== 1) continue;
    seenThem = true;
    await step(0.8);
    await shot('bar-entrance');
    const seen = await page.evaluate(() => { window.step(0.7); const { fight, rig } = window.oneTake; return Math.min(...fight.foes.filter((f) => f.living).map((f) => { const a = Math.atan2(f.fighter.x - rig.position.x, f.fighter.z - rig.position.z) - rig.yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); })); });
    expect(seen < 0.8, `${backend}: the camera has found the group that came in (${((seen * 180) / Math.PI).toFixed(0)}° off centre)`);
  }
  const last = await page.evaluate(() => ({ index: window.oneTake.take.index, down: window.oneTake.fight.knockouts, shown: [...window.oneTake.view.scene.children].filter((c) => c.visible && c.children.some((m) => m.isSkinnedMesh)).length }));
  expect(last.index === 3 && last.down === 9 && last.shown === 10, `${backend}: all nine are on the floor and still drawn (${JSON.stringify(last)})`);
  await page.evaluate(() => window.step(4));
  await page.waitForTimeout(1100);
  await shot('bar-end');
  const card = await page.evaluate(() => ({ grade: document.querySelector('.grade').textContent, text: document.querySelector('.cut').innerText, saved: localStorage.getItem('one-take/best') }));
  expect(/^[SABCD]$/.test(card.grade) && !!card.saved, `${backend}: the end card shows a grade and keeps the best (${card.text.replace(/\s+/g, ' ')})`);
  // The film of the take.
  const steady = () => page.evaluate(() => { const { rigs } = window.oneTake.recorder; return rigs.slice(1).map((r) => { const p = r.joints.hips.bone.matrixWorld.elements; return [p[12], p[13], p[14]].map((v) => v.toFixed(2)).join(); }).join(' '); });
  const near = (a, b) => { const p = b.split(/[ ,]/); return a.split(/[ ,]/).every((v, i) => Math.abs(v - p[i]) < 0.1); };
  const lay = await steady();
  await page.keyboard.press('KeyE');
  await step(0.05);
  const film = await page.evaluate(() => { const f = window.oneTake.getFilm()?.film; return f && { mode: window.oneTake.getMode(), length: f.length, shots: f.shots.length, setups: new Set(f.shots.map((s) => s.setup)).size, card: getComputedStyle(document.querySelector('.cut')).display }; });
  expect(film?.mode === 'film' && film.length > 8 && film.shots > 5 && film.setups > 3 && film.card === 'none', `${backend}: E shows the take as a film (${JSON.stringify(film)})`);
  await page.evaluate(() => window.oneTake.view.setQuality('medium'));
  await step(film.length * 0.45);
  await page.waitForTimeout(200);
  await shot('bar-film');
  await page.evaluate(() => window.oneTake.view.setQuality('low'));
  await page.keyboard.press('Space');
  await step(0.05);
  const held = await page.evaluate(() => { const f = window.oneTake.getFilm(), at = f.at; window.step(0.5); return f.at === at; });
  expect(held, `${backend}: Space holds the film`);
  await page.keyboard.press('Space');
  await page.keyboard.press('KeyE');
  await step(0.05);
  expect(await page.evaluate(() => { const f = window.oneTake.getFilm(); return f.film.style === 'cuts' && f.at > 1; }), `${backend}: E changes to cuts at the same moment`);
  await page.evaluate((s) => window.step(s), film.length);
  expect((await page.evaluate(() => window.oneTake.getMode() === 'playing' && !window.oneTake.getFilm() && document.querySelector('.cut').classList.contains('on'))) && near(await steady(), lay), `${backend}: the film ends on the end card, with everybody where they fell`);
  if (!near(await steady(), lay)) console.log(`     before ${lay}\n     after  ${await steady()}`);
  await page.mouse.down();
  await step(0.05);
  await page.mouse.up();
  await step(0.3);
  expect(await page.evaluate(() => window.oneTake.take.index === 0 && document.querySelector('.cut').hidden && !window.oneTake.breakables.list.some((f) => f.broken) && window.oneTake.fight.remains.length === 0), `${backend}: a click starts a new take on a clean set`);
  for (const q of ['low', 'medium', 'high']) {
    await page.evaluate((v) => window.oneTake.view.setQuality(v), q);
    await step(0.05);
    await shot(`bar-${q}`);
  }
  const info = await page.evaluate(() => { let calls = 0; window.oneTake.view.scene.traverse((o) => (calls += o.isMesh || o.isSprite ? 1 : 0)); return calls; });
  console.log(`     ${backend}: ${info} objects in the room`);
}

for (const backend of backends) {
  const browser = await playwright.chromium.launch({
    args: args.includes('--gpu') ? [] : ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const problems = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver Message/.test(m.text()) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
  // Software rendering is slow, so start light. Every quality level is still rendered at the end.
  if (!args.includes('--gpu')) await page.addInitScript(() => localStorage.setItem('one-take/settings', '{"quality":"low"}'));
  await page.addInitScript(() => {
    window.fakePad = null;
    navigator.getGamepads = () => [window.fakePad];
    window.setPad = (axes = [0, 0, 0, 0], pressed = []) => {
      window.fakePad = {
        connected: true, mapping: 'standard', timestamp: performance.now(), axes, id: 'test', index: 0,
        buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
      };
    };
  });
  if (backend === 'webgpu' && !args.includes('--gpu')) {
    // Software WebGPU cannot present to a canvas: even a page that only clears to red loses its
    // device. Hand the renderer an ordinary texture instead and read the finished image from it.
    await page.addInitScript(() => {
      const proto = GPUCanvasContext.prototype;
      const configure = proto.configure;
      const textures = new WeakMap();
      proto.configure = function (o) {
        this.testDevice = o.device;
        this.testFormat = o.format;
        window.testContext = this;
        return configure.call(this, o);
      };
      proto.getCurrentTexture = function () {
        const { width, height } = this.canvas;
        let t = textures.get(this);
        if (!t || t.width !== width || t.height !== height) {
          t = this.testDevice.createTexture({ size: [width, height], format: this.testFormat, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
          textures.set(this, t);
        }
        return t;
      };
      window.showWebGPUImage = async () => {
        const c = window.testContext, t = c.getCurrentTexture(), d = c.testDevice;
        const row = Math.ceil((t.width * 4) / 256) * 256;
        const buffer = d.createBuffer({ size: row * t.height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
        const e = d.createCommandEncoder();
        e.copyTextureToBuffer({ texture: t }, { buffer, bytesPerRow: row }, [t.width, t.height]);
        d.queue.submit([e.finish()]);
        await buffer.mapAsync(GPUMapMode.READ);
        const src = new Uint8Array(buffer.getMappedRange());
        let copy = document.querySelector('#webgpu-copy');
        if (!copy) {
          copy = document.createElement('canvas');
          copy.id = 'webgpu-copy';
          copy.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
          c.canvas.after(copy);
        }
        copy.width = t.width;
        copy.height = t.height;
        const ctx = copy.getContext('2d'), image = ctx.createImageData(t.width, t.height);
        const swap = c.testFormat.startsWith('bgra');
        for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) {
          const s = y * row + x * 4, o = (y * t.width + x) * 4;
          image.data[o] = src[s + (swap ? 2 : 0)];
          image.data[o + 1] = src[s + 1];
          image.data[o + 2] = src[s + (swap ? 0 : 2)];
          image.data[o + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
        buffer.destroy();
      };
    });
  }
  const address = (stage) => `http://localhost:${port}/?${[backend === 'webgl' && 'renderer=webgl', stage && `stage=${stage}`].filter(Boolean).join('&')}`;
  // `roofs` checks only the rooftops, `bar` only the noodle bar, `stage` only the training stage.
  const barOnly = args.includes('bar'), roofs = args.includes('roofs');
  await page.goto(address(barOnly ? 'bar' : roofs ? '' : 'sound'));
  await page.waitForFunction(() => window.oneTake || document.querySelector('.failure'), null, { timeout: 120000 });
  expect(await page.evaluate(() => !!window.oneTake), `${backend}: game starts`);
  if (!(await page.evaluate(() => !!window.oneTake))) {
    console.log(problems.join('\n'));
    await browser.close();
    continue;
  }
  const name = await page.evaluate(() => window.oneTake.view.backend);
  expect(name === (backend === 'webgl' ? 'WebGL2' : 'WebGPU'), `${backend}: running on ${name}`);
  if (backend === 'webgpu' && !args.includes('--gpu')) {
    // Nothing slows the loop down without a real screen, so drop frames while one is drawing.
    await page.evaluate(() => {
      const { view } = window.oneTake;
      const draw = view.render.bind(view);
      let busy = false;
      view.render = () => {
        if (busy) return;
        busy = true;
        draw();
        view.renderer.backend.device.queue.onSubmittedWorkDone().then(() => (busy = false));
      };
      window.drawNow = draw;
    });
  }
  await page.waitForTimeout(2500);
  const shot = async (n) => {
    await page.evaluate(() => window.showWebGPUImage?.());
    const path = `.shots/${backend}-${n}.png`;
    const png = await page.screenshot({ path });
    // A blank frame compresses to almost nothing.
    expect(png.length > 150_000, `${backend}: picture "${n}" is not blank`);
  };
  if (barOnly || roofs) {
    await (roofs ? checkRoofs : checkBar)(page, backend, shot, expect);
    expect(problems.length === 0, `${backend}: no errors or warnings`);
    if (problems.length) console.log([...new Set(problems)].slice(0, 8).join('\n').slice(0, 3000));
    await browser.close();
    continue;
  }
  await shot('title');

  // Real loop, real keyboard.
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.oneTake.getMode()) === 'playing', `${backend}: Enter starts the game`);
  expect(await page.evaluate(() => !!document.pointerLockElement), `${backend}: mouse is captured`);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.oneTake.player.current.z < 8), `${backend}: W moves the player`);
  await page.keyboard.up('KeyW');

  // From here on, step frames by hand so results do not depend on this machine's speed.
  await page.evaluate(() => {
    const g = window.oneTake;
    g.view.renderer.setAnimationLoop(null);
    const draw = window.drawNow ?? g.view.render.bind(g.view);
    window.step = (seconds) => {
      g.view.render = () => {};
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) g.frame(1 / 60);
      g.view.render = draw;
      draw();
    };
    window.place = (x, y, z, facing) => {
      g.restart();
      g.player.body.setTranslation({ x, y: y + 1.05, z }, true);
      g.player.facing = facing;
      g.player.current = g.player.previous = { x, y, z, facing };
      window.step(0.4);
      g.rig.yaw = facing;
      window.step(0.4);
    };
  });
  const step = async (s) => {
    await page.evaluate((v) => window.step(v), s);
    await page.waitForTimeout(150);
  };
  const place = (...a) => page.evaluate((v) => window.place(...v), a);
  const state = () => page.evaluate(() => ({ ...window.oneTake.player.current, state: window.oneTake.player.state, speed: window.oneTake.player.speed, mode: window.oneTake.getMode() }));

  // Movement first, with nobody else on the stage.
  await page.evaluate(() => {
    window.oneTake.view.setQuality('medium');
    window.oneTake.fight.active = false;
  });
  await step(1.5);
  await place(0, 0, 9, Math.PI);
  await shot('idle');
  await page.keyboard.down('KeyW');
  await step(0.7);
  await shot('run');
  await page.keyboard.down('ShiftLeft');
  await step(0.6);
  expect((await state()).state === 'sprint', `${backend}: Shift sprints`);
  await shot('sprint');
  await page.keyboard.down('Space');
  await step(0.22);
  expect((await state()).y > 0.6, `${backend}: Space jumps`);
  await shot('jump');
  await page.keyboard.up('Space');
  await step(0.7);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');
  await step(0.1);
  expect((await state()).state === 'pivot', `${backend}: reversing a sprint plants a foot`);
  await shot('pivot');
  await page.keyboard.up('KeyS');
  await page.keyboard.up('ShiftLeft');

  await place(15, 0, -3, Math.PI);
  await page.keyboard.down('KeyW');
  await step(0.75);
  await shot('stairs');
  await page.keyboard.up('KeyW');
  await place(17.75, 0, 8, Math.PI);
  await shot('corridor');
  await place(-19.2, 0.9, 12.6, Math.PI);
  await shot('gaps');
  await place(3, 0, -1, Math.PI - 0.3);
  await page.keyboard.down('KeyW');
  await step(0.95);
  await shot('cartons');
  await page.keyboard.up('KeyW');

  // Left click punches, a second click chains, and the hand really travels forward.
  await place(0, 0, 9, Math.PI);
  await step(0.3);
  const reach = () => page.evaluate(() => {
    const j = window.oneTake.animator.rig.joints;
    return [j.handL.p.z, j.handR.p.z];
  });
  await page.mouse.down();
  await step(0.05);
  await page.mouse.up();
  let jab = 0;
  for (let i = 0; i < 5; i++) {
    await step(0.017);
    jab = Math.max(jab, (await reach())[0]);
  }
  await shot('jab');
  for (let i = 0; i < 4; i++) {
    await step(0.017);
    jab = Math.max(jab, (await reach())[0]);
  }
  expect(jab > 0.75, `${backend}: a click throws a jab (${jab.toFixed(2)} m)`);
  await page.mouse.down();
  await step(0.05);
  await page.mouse.up();
  let cross = 0;
  for (let i = 0; i < 12; i++) {
    await step(0.034);
    cross = Math.max(cross, (await reach())[1]);
  }
  expect(cross > 0.75, `${backend}: a second click follows with a cross (${cross.toFixed(2)} m)`);
  await step(1);

  // One fight, seen through the real camera and played with real clicks and keys.
  await page.evaluate(() => {
    const g = window.oneTake;
    window.arm = (f, kind) => {
      const { armoury } = g.fight.guns;
      if (f.held) armoury.items.splice(armoury.items.indexOf(f.held), 1);
      f.held = null;
      if (kind) armoury.give(kind, f);
    };
    window.meet = (gap) => {
      g.fight.active = true;
      g.restart();
      for (let i = 0; i < 2; i++) {
        g.fight.mara.body.place(0, 0, 6, Math.PI);
        g.fight.thug.body.place(0, 0, 6 - gap, 0);
      }
      window.arm(g.fight.thug, null);
      window.arm(g.fight.mara, null);
      g.fight.alert = true;
      g.fight.brain.shaken(999);
      g.fight.brain.random = () => 0.99;
      g.rig.yaw = Math.PI;
      window.step(1.4);
    };
  });
  const fightState = () => page.evaluate(() => {
    const { mara, thug, knockouts } = window.oneTake.fight;
    return { mara: mara.state, thug: thug.state, health: mara.health, foe: thug.health, max: thug.maxHealth, knockouts };
  });
  const untilStrike = (move, lead) => page.evaluate(([m, l]) => {
    const { fight } = window.oneTake, { thug } = fight;
    if (thug.state !== 'attack') fight.sendThug(m);
    for (let i = 0; i < 200 && thug.moment('hit') - thug.time > l; i++) window.step(1 / 60);
  }, [move, lead]);
  const meet = (gap) => page.evaluate((g) => window.meet(g), gap);
  const click = async (button) => {
    await page.mouse.down({ button });
    await step(0.034);
    await page.mouse.up({ button });
  };

  await meet(2.6);
  await shot('fight-stance');
  await click('right');
  await step(0.3);
  await shot('fight-roundhouse');
  await step(0.4);
  let f = await fightState();
  expect(f.foe < f.max, `${backend}: right click lands a kick (${f.max} to ${f.foe})`);

  await meet(1.7);
  await untilStrike('thugStraight', 0.28);
  await shot('fight-warning');
  await untilStrike('thugStraight', 0.09);
  await page.keyboard.down('KeyQ');
  await step(0.14);
  await shot('fight-parry');
  await step(0.15);
  await page.keyboard.up('KeyQ');
  f = await fightState();
  expect(f.thug === 'recoil' && f.health === 100, `${backend}: Q parries a punch (he is in ${f.thug}, her health ${f.health})`);

  await meet(1.7);
  await untilStrike('thugKick', 0.3);
  await shot('fight-danger');
  await page.keyboard.down('KeyD');
  await untilStrike('thugKick', 0.12);
  await page.keyboard.press('ShiftLeft', { delay: 0 });
  await step(0.1);
  expect((await fightState()).mara === 'dodge', `${backend}: Shift starts a dodge in a fight`);
  await shot('fight-dodge');
  await step(0.4);
  await page.keyboard.up('KeyD');
  f = await fightState();
  expect(f.health === 100, `${backend}: Shift dodges a kick (her health ${f.health})`);

  // Guns: shoot from a distance and up close, throw the empty one, disarm him and shoot back.
  const arm = (who, kind) => page.evaluate(([w, k]) => window.arm(window.oneTake.fight[w], k), [who, kind]);
  const held = (who) => page.evaluate((w) => window.oneTake.fight[w].held?.kind ?? null, who);
  const tap = async (code) => {
    await page.keyboard.down(code);
    await step(0.034);
    await page.keyboard.up(code);
  };
  await meet(5);
  await page.evaluate(() => { window.oneTake.fight.brain.tick = () => {}; window.oneTake.fight.brain.readsShot = window.oneTake.fight.brain.readsGrab = () => false; });
  await arm('mara', 'pistol');
  await step(0.4);
  await shot('gun-ready');
  await page.keyboard.down('KeyF');
  for (let i = 0; i < 20 && !(await page.evaluate(() => window.oneTake.fight.mara.fired)); i++) await step(1 / 60);
  await shot('gun-pistol');
  await page.keyboard.up('KeyF');
  f = await fightState();
  expect(f.foe < f.max, `${backend}: F shoots him from 5 m (${f.max} to ${f.foe.toFixed(0)})`);
  await page.evaluate(() => (window.oneTake.fight.mara.held.ammo = 0));
  await tap('KeyF');
  await step(0.19);
  await shot('gun-thrown');
  await step(0.4);
  expect((await held('mara')) === null, `${backend}: F throws the empty gun`);
  for (const kind of ['shotgun', 'smg']) {
    await meet(kind === 'smg' ? 3.4 : 1.45);
    await arm('mara', kind);
    await step(0.4);
    await page.keyboard.down('KeyF');
    for (let i = 0; i < 20 && !(await page.evaluate(() => window.oneTake.fight.mara.fired)); i++) await step(1 / 60);
    await shot(`gun-${kind}`);
    await page.keyboard.up('KeyF');
    await step(0.3);
    await shot(`gun-${kind}-after`);
  }
  await meet(6);
  await arm('thug', 'pistol');
  await untilStrike('thugShoot', 0.35);
  await shot('gun-aimed-at');
  await untilStrike('thugShoot', 0.1);
  await shot('gun-about-to-fire');
  await step(0.6);
  f = await fightState();
  expect(f.health < 100, `${backend}: standing still in his sights hurts (${f.health})`);
  await meet(1.5);
  await arm('thug', 'pistol');
  await untilStrike('thugShoot', 0.3);
  await shot('gun-disarm-prompt');
  await tap('KeyE');
  await step(0.12);
  await shot('gun-disarm');
  await step(0.3);
  expect((await held('mara')) === 'pistol' && (await held('thug')) === null, `${backend}: E takes the gun out of his hand`);
  await meet(1.2);
  await page.evaluate(() => {
    // He moves in and out on his own, so put him within reach just before the grab.
    const { mara, thug } = window.oneTake.fight;
    for (let i = 0; i < 2; i++) thug.body.place(mara.x, 0, mara.z - 1.15, 0);
  });
  await tap('KeyE');
  await step(0.35);
  await shot('takedown');
  expect(['over', 'hip', 'knees'].includes(await page.evaluate(() => window.oneTake.fight.stunt.name)), `${backend}: E starts a takedown`);
  await step(1.6);
  expect((await fightState()).thug === 'down', `${backend}: E throws him when he is unarmed`);

  // Both buttons finish a nearly beaten man.
  await step(3);
  await meet(1.2);
  await page.evaluate(() => { window.oneTake.fight.thug.health = 15; });
  await step(0.1);
  expect(await page.evaluate(() => document.querySelector('.prompt').textContent.includes('Finish him')), `${backend}: the finisher is offered`);
  await shot('finisher-prompt');
  await page.keyboard.down('KeyQ');
  await step(0.05);
  await page.keyboard.down('KeyE');
  await step(0.05);
  await page.keyboard.up('KeyQ');
  await page.keyboard.up('KeyE');
  expect(await page.evaluate(() => !!window.oneTake.fight.stunt.duet?.finisher && document.querySelector('.letterbox').classList.contains('on')), `${backend}: Q and E start a finisher`);
  await step(0.7);
  await shot('finisher');
  await step(5);
  expect(await page.evaluate(() => window.oneTake.fight.knockouts > 0 && !window.oneTake.fight.stunt.name && !document.querySelector('.letterbox').classList.contains('on')), `${backend}: the finisher ends the fight and gives control back`);

  // Heavy held in a sprint charges, letting go leaps.
  await meet(9);
  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  await step(0.45);
  await page.mouse.down({ button: 'right' });
  await step(0.45);
  const charge = await page.evaluate(() => window.oneTake.fight.mara.charge);
  await shot('charging');
  await page.mouse.up({ button: 'right' });
  await step(0.1);
  const leapt = await page.evaluate(() => window.oneTake.fight.mara.moveName);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  expect(charge > 0.3 && leapt === 'flyingkick', `${backend}: right click held in a sprint charges a flying kick (${charge?.toFixed(2)}, ${leapt})`);
  await step(1.5);

  await page.evaluate(() => {
    const { items } = window.oneTake.fight.guns.armoury, it = items.find((i) => i.home && i.kind !== 'bottle');
    window.oneTake.fight.active = false;
    window.place(it.p.x, 0, it.p.z + 1, Math.PI);
  });
  await step(0.3);
  await shot('gun-pickup-prompt');
  await tap('KeyE');
  await step(0.5);
  expect((await held('mara')) !== null, `${backend}: E picks up a gun (${await held('mara')})`);
  await shot('gun-picked-up');
  await page.evaluate(() => window.oneTake.restart());
  await step(0.3);
  expect((await held('mara')) === null, `${backend}: restarting puts it back`);

  await meet(1.7);
  await page.evaluate(() => (window.oneTake.fight.thug.health = 1));
  await click('left');
  await step(0.5);
  await shot('fight-knockout');
  await step(1.5);
  await shot('fight-floor');
  expect((await fightState()).knockouts === 1, `${backend}: a knockout is counted`);
  await step(6);
  f = await fightState();
  expect(f.foe === f.max, `${backend}: he gets up for another round`);

  await meet(1.7);
  await page.evaluate(() => (window.oneTake.fight.mara.health = 1));
  await untilStrike('thugSwing', 0.02);
  await step(5);
  await page.waitForTimeout(700);
  await shot('fight-cut');
  expect(await page.evaluate(() => !document.querySelector('.cut').hidden), `${backend}: losing shows the Cut screen`);
  await click('left');
  await step(0.2);
  f = await fightState();
  expect(f.mara === 'free' && f.health === 100, `${backend}: a click starts again`);
  await page.evaluate(() => (window.oneTake.fight.active = false));

  // A crowd on the training stage: chosen in the menu, spread out, seen or pointed at.
  await page.evaluate(() => { document.querySelector('[aria-label="4 opponents"]').click(); window.oneTake.fight.active = true; window.oneTake.fight.alert = true; });
  await step(2.5);
  await shot('crowd');
  const group = await page.evaluate(() => {
    const { fight } = window.oneTake, tags = document.querySelectorAll('.crowd .on').length;
    const drawn = [...window.oneTake.view.scene.children].filter((c) => c.visible && c.children.some((m) => m.isSkinnedMesh)).length;
    let most = 0;
    for (let i = 0; i < 600; i++) { fight.mara.health = 100; window.step(1 / 60, false); most = Math.max(most, fight.foes.filter((f) => f.fighter.state === 'attack' && !f.fighter.struck).length); }
    return { men: fight.living, tags, drawn, most };
  });
  await shot('crowd-later');
  expect(group.men === 4 && group.tags === 4 && group.drawn === 5, `${backend}: four men at once, each with a bar or an arrow (${JSON.stringify(group)})`);
  expect(group.most >= 1 && group.most <= 3, `${backend}: they take turns (at most ${group.most} at a time)`);
  await page.evaluate(() => { [...document.querySelectorAll('.places button')].find((b) => b.textContent === '1 opponent').click(); });
  await page.evaluate(() => (window.oneTake.fight.active = false));

  // Controller only: walk, sprint with a tap, pause, change a setting, resume.
  await place(0, 0, 9, Math.PI);
  await page.evaluate(() => window.setPad([0, -0.45, 0, 0]));
  await step(1);
  const walk = await state();
  expect(walk.speed > 0.6 && walk.speed < 3, `${backend}: half stick walks (${walk.speed.toFixed(2)} m/s)`);
  await page.evaluate(() => window.setPad([0, -1, 0, 0], [1]));
  await step(0.05);
  await page.evaluate(() => window.setPad([0, -1, 0, 0]));
  await step(0.6);
  expect((await state()).state === 'sprint', `${backend}: a tap of B keeps sprinting`);
  await shot('pad-hints');
  const press = async (b) => {
    await page.evaluate((i) => window.setPad([0, 0, 0, 0], [i]), b);
    await step(0.034);
    await page.evaluate(() => window.setPad());
    await step(0.034);
  };
  await press(9);
  expect((await state()).mode === 'paused', `${backend}: Start pauses`);
  for (let i = 0; i < 12 && (await page.evaluate(() => document.activeElement.textContent)) !== 'Settings'; i++) await press(13);
  await press(0);
  await press(13);
  const before = await page.evaluate(() => document.querySelector('.settings output').textContent);
  await press(15);
  const after = await page.evaluate(() => document.querySelector('.settings output').textContent);
  expect(before !== after, `${backend}: controller changes a setting (${before} to ${after})`);
  await page.waitForTimeout(900);
  await shot('settings');
  await press(1);
  await press(1);
  expect((await state()).mode === 'playing', `${backend}: B resumes`);

  // Rebuild the shadow map and image size at each quality level.
  for (const q of ['low', 'medium', 'high']) {
    await page.evaluate((v) => window.oneTake.view.setQuality(v), q);
    await step(0.05);
    if (q === 'low') await shot('low');
  }
  expect(problems.length === 0, `${backend}: no errors or warnings`);
  if (problems.length) console.log([...new Set(problems)].slice(0, 8).join('\n').slice(0, 3000));
  await browser.close();
}
await server.close();
console.log(failures.length ? `${failures.length} failed` : 'All browser checks passed');
process.exit(failures.length ? 1 : 0);
