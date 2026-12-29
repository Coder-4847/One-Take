/**
 * Draws motion strips to .shots/motion-<set>.png, for judging animation by eye.
 * Sets: `move` (default), `look`, `light`, `heavy`, `thug`, `falls`, `guns`, `hands`, `run`, `close`, `kicks`, `leaps`, `takedowns`, `finishers`, `flow`, `ends`, `turns`, `enemy`, `katana`, `katana2`, `knife`, `club`, `stars`, `beams`, `armed`, `last`, `places`, `aims`, `bat`, `new`. They can run at the same time.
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
const port = 4190 + ['move', 'look', 'light', 'heavy', 'thug', 'falls', 'guns', 'hands', 'run', 'close', 'kicks', 'leaps', 'takedowns', 'finishers', 'flow', 'ends', 'turns', 'enemy', 'katana', 'katana2', 'knife', 'club', 'stars', 'beams', 'armed', 'last', 'places', 'aims', 'bat', 'new'].indexOf(set);
mkdirSync('.shots', { recursive: true });
const server = await preview({ preview: { port }, logLevel: 'error' });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: ['move', 'look', 'turns'].includes(set) ? { width: 220, height: 280 } : { width: 300, height: 260 } });
await page.goto(`http://localhost:${port}/?renderer=webgl&stage=sound`);
await page.waitForFunction(() => window.oneTake);
const { image, slide } = await page.evaluate(async (want) => {
  const g = window.oneTake, r = g.view.renderer;
  r.setAnimationLoop(null);
  const draw = g.view.render.bind(g.view);
  g.view.render = () => {};
  document.querySelector('.menu button').click();
  const wide = !['move', 'look', 'turns'].includes(want);
  const W = wide ? 300 : 220, H = wide ? 260 : 280, N = wide ? 8 : 9;
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  let auto = null;
  const run = (s) => {
    for (let i = 0; i < Math.round(s * 240); i++) {
      if (auto?.left > 0 && mara.action && mara.time > mara.moment('chain') - 0.06 && mara.action.id === auto.id) { press(auto.button); auto.left--; auto.id = -1; }
      else if (auto && auto.id === -1 && mara.time < 0.02) auto.id = mara.action?.id;
      g.frame(1 / 240);
    }
  };
  const side = Math.PI / 2, front = 0.35;
  const { fight } = g, { mara, thug } = fight;
  const fighting = !['move', 'look', 'turns'].includes(want);
  fight.active = fighting;
  // Both stand on open floor, close enough to touch, and the thug waits for orders.
  const meet = (distance = 1.6) => {
    fight.alert = true;
    fight.brain.shaken(999);
    arm(thug, null);
    arm(mara, null);
    fight.brain.tick = () => {};
    mara.body.place(0, 0, 6, Math.PI);
    thug.body.place(0, 0, 6 - distance, 0);
    mara.body.place(0, 0, 6, Math.PI);
    thug.body.place(0, 0, 6 - distance, 0);
    run(0.8);
  };
  /** Puts a weapon in a hand, or empties it. */
  const arm = (f, kind) => {
    const { items } = fight.guns.armoury;
    if (f.held) items.splice(items.indexOf(f.held), 1);
    f.held = null;
    if (kind) fight.guns.armoury.give(kind, f);
  };
  const act = (o) => fight.tick(1 / 120, { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false, lookYaw: Math.PI, lookPitch: 0, ...o });
  const armed = (kind, distance, then) => () => { meet(distance); arm(mara, kind); fight.brain.readsShot = fight.brain.readsGrab = () => false; run(0.5); then?.(); };
  const press = (...names) => { for (const n of names) { fight.tick(1 / 120, { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false, [n]: true, guard: n === 'parry' }); } };
  /** Plays a string of buttons, each pressed during the move before it, and stops just before the last. */
  const combo = (...names) => {
    meet();
    fight.brain.familiarity = () => 0;
    fight.brain.random = () => 0.99;
    names.forEach((n, i) => {
      const before = mara.action?.id;
      press(n);
      for (let k = 0; k < 90 && mara.action?.id === before; k++) run(1 / 120);
      if (i < names.length - 1) run(Math.max(0, mara.moment('chain') - mara.time - 0.03));
    });
  };
  const solo = (name) => { meet(1.25); thug.streak = -9; mara.attack(name, Math.PI); };
  const withWeapon = (kind, move, distance = 1.7) => () => { armed(kind, distance)(); thug.streak = -9; mara.attack(move, Math.PI); };
  const sentWith = (kind, move) => () => { meet(2.2); arm(thug, kind); run(0.3); thug.attack(move, thug.toward(mara).angle); };
  const duet = (name, mirror = false, gun = null) => { meet(1.2); if (gun) { arm(mara, gun); run(0.4); } thug.health = 60; fight.stunt.start(name, mirror); };
  /** Keeps pressing a button while the pictures are taken. */

  const string = (button, count, ready) => { if (!ready) { meet(1.4); fight.opener = null; } fight.brain.familiarity = () => 0; fight.brain.random = () => 0.99; press(button); auto = { button, left: count - 1, id: mara.action?.id }; };
  const sent = (move) => () => { meet(1.8); thug.attack(move, thug.toward(mara).angle); };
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
    light: [
      ['jab', side, 0.02, 0.045, () => combo('light')],
      ['cross', side, 0.02, 0.05, () => combo('light', 'light')],
      ['hook', side, 0.02, 0.05, () => combo('light', 'light', 'light')],
      ['hook, front', front + 2.6, 0.02, 0.05, () => combo('light', 'light', 'light')],
      ['circling', front + 2.4, 0.3, 0.09, () => { meet(2); key('keydown', 'KeyD'); }],
      ['backing off', side, 0.2, 0.08, () => { meet(1.4); key('keydown', 'KeyS'); }],
    ],
    heavy: [
      ['roundhouse', side, 0.03, 0.065, () => combo('heavy')],
      ['roundhouse, front', front + 2.6, 0.03, 0.065, () => combo('heavy')],
      ['spin kick', side, 0.03, 0.075, () => combo('heavy', 'heavy')],
      ['uppercut', side, 0.03, 0.055, () => combo('light', 'light', 'heavy')],
      ['sweep', side, 0.03, 0.06, () => combo('light', 'heavy')],
      ['sweep, behind', front + 2.6, 0.03, 0.06, () => combo('light', 'heavy')],
    ],
    thug: [
      ['straight', side, 0.05, 0.09, sent('thugStraight')],
      ['swing', side, 0.05, 0.1, sent('thugSwing')],
      ['kick', side, 0.05, 0.11, sent('thugKick')],
      ['parried', side, 0.01, 0.07, () => { sent('thugStraight')(); run(0.4); key('keydown', 'KeyQ'); }],
      ['blocked', side, 0.01, 0.07, () => { sent('thugSwing')(); run(0.2); key('keydown', 'KeyQ'); run(0.28); }],
      ['dodged', front + 2.6, 0.01, 0.07, () => { sent('thugKick')(); run(0.62); fight.tick(1 / 120, { x: 1, z: 0, sprint: false, walk: false, jumpHeld: false, dodge: true }); }],
      ['stunned', front, 0.05, 0.2, () => { meet(); fight.strain(thug, 100); }],
    ],
    falls: [
      ['spin kick fall', side, 0.38, 0.1, () => combo('heavy', 'heavy')],
      ['uppercut fall', side, 0.28, 0.1, () => combo('light', 'light', 'heavy')],
      ['sweep fall', side, 0.32, 0.1, () => combo('light', 'heavy')],
      ['getting up', side, 1.6, 0.14, () => combo('heavy', 'heavy')],
      ['getting up from sweep', side, 1.6, 0.14, () => combo('light', 'heavy')],
      ['Mara falls', side, 0.78, 0.16, sent('thugKick')],
    ],
    guns: [
      ['pistol, ready and two shots', side, 0.05, 0.055, armed('pistol', 3, () => { act({ shoot: true }); })],
      ['pistol, point blank', side, 0.01, 0.045, armed('pistol', 1.3, () => { act({ shoot: true }); })],
      ['jab, shot, cross', side, 0.09, 0.055, armed('pistol', 1.45, () => { act({ light: true }); act({}); run(0.11); act({ shoot: true }); run(0.09); act({ light: true }); })],
      ['shotgun, ready then fired', side, 0.01, 0.05, armed('shotgun', 2.6, () => { act({ shoot: true }); })],
      ['shotgun, front', front + 2.6, 0.01, 0.05, armed('shotgun', 2.6, () => { act({ shoot: true }); })],
      ['SMG', front + 2.6, 0.01, 0.05, armed('smg', 2.6, () => { act({ shoot: true }); })],
    ],
    hands: [
      ['disarm', side, 0.01, 0.05, () => { meet(1.5); arm(thug, 'pistol'); run(0.2); fight.sendThug('thugShoot'); run(0.55); act({ grab: true }); }],
      ['disarm, front', front + 2.6, 0.01, 0.05, () => { meet(1.5); arm(thug, 'pistol'); run(0.2); fight.sendThug('thugShoot'); run(0.55); act({ grab: true }); }],
      ['body throw', side, 0.03, 0.09, () => { meet(1.3); fight.brain.readsGrab = () => false; act({ grab: true }); }],
      ['body throw, behind', 0.35, 0.03, 0.09, () => { meet(1.3); fight.brain.readsGrab = () => false; act({ grab: true }); }],
      ['throws the empty gun', side, 0.01, 0.05, armed('pistol', 2.4, () => { mara.held.ammo = 0; act({ shoot: true }); })],
      ['parry and catch', side, 0.01, 0.075, () => { meet(1.6); arm(thug, 'pistol'); run(0.2); fight.sendThug('thugShoot'); run(0.68); act({ parry: true, guard: true }); for (let i = 0; i < 90 && fight.guns.choice()?.kind !== 'catch'; i++) run(1 / 120); run(0.12); act({ grab: true }); }],
      ['thug aims', front + 1.2, 0.05, 0.13, () => { meet(2.6); arm(thug, 'shotgun'); run(0.4); fight.sendThug('thugShoot'); }],
    ],
    run: [
      ['run with a pistol', side, 0.7, 0.057, () => { armed('pistol', 9)(); key('keydown', 'KeyW'); }],
      ['run with a shotgun', side, 0.7, 0.057, () => { armed('shotgun', 9)(); key('keydown', 'KeyW'); }],
      ['run and shoot sideways', front, 0.03, 0.057, () => { armed('pistol', 9)(); thug.body.place(5, 0, 2, 0); key('keydown', 'KeyW'); run(0.7); act({ shoot: true, z: -1 }); }],
      ['dodge and shoot', front + 2.6, 0.01, 0.05, armed('pistol', 2.6, () => { act({ x: 1, dodge: true }); run(0.08); act({ x: 1, shoot: true }); })],
      ['kick a gun up from the floor', side, 0.01, 0.05, () => { meet(9); const it = fight.guns.armoury.give('pistol', mara); it.release({ x: mara.x, y: 0.1, z: mara.z - 0.6 }, { x: 0, y: 0, z: 0 }, 0); run(0.8); act({ grab: true }); }],
      ['bottle throw', side, 0.01, 0.05, armed('bottle', 2.6, () => { act({ shoot: true }); })],
    ],
    close: [
      ['elbow', side, 0.02, 0.05, () => solo('elbow')],
      ['body hook', side, 0.02, 0.05, () => solo('bodyhook')],
      ['knee', side, 0.02, 0.055, () => solo('knee')],
      ['backfist', side, 0.02, 0.07, () => solo('backfist')],
      ['backfist, front', front + 2.6, 0.02, 0.07, () => solo('backfist')],
    ],
    kicks: [
      ['push kick', side, 0.03, 0.065, () => solo('pushkick')],
      ['leg kick', side, 0.03, 0.055, () => solo('legkick')],
      ['axe kick', side, 0.03, 0.085, () => solo('axekick')],
      ['axe kick, front', front + 2.6, 0.03, 0.085, () => solo('axekick')],
    ],
    leaps: [
      ['charging run', side, 0.3, 0.08, () => { meet(9); act({ z: -1, sprint: true }); key('keydown', 'KeyW'); key('keydown', 'ShiftLeft'); run(0.6); mara.charge = 0.6; }],
      ['leaping punch', side, 0.02, 0.07, () => { meet(3); mara.attack('superman', Math.PI); }],
      ['flying knee', side, 0.02, 0.075, () => { meet(3); mara.attack('flyingknee', Math.PI); }],
      ['flying kick', side, 0.02, 0.09, () => { meet(3.4); mara.attack('flyingkick', Math.PI, 1.6); }],
    ],
    takedowns: [
      ['over the top', side, 0.12, 0.165, () => duet('over')],
      ['over the top, front', front, 0.12, 0.165, () => duet('over')],
      ['over the top, mirrored', side, 0.12, 0.165, () => duet('over', true)],
      ['hip throw', side, 0.08, 0.13, () => duet('hip')],
      ['clinch', side, 0.12, 0.135, () => duet('knees')],
    ],
    finishers: [
      ['last word', side, 0.1, 0.12, () => duet('finale')],
      ['last word, late', side, 0.78, 0.09, () => duet('finale')],
      ['broken wing', side, 0.12, 0.13, () => duet('lock')],
      ['broken wing, late', side, 0.98, 0.09, () => duet('lock')],
      ['close-up', side, 0.12, 0.17, () => { duet('gun', false, 'pistol'); }],
    ],
    places: [
      ['into the wall', side, 0.1, 0.12, () => duet('wall')],
      ['into the wall, late', side, 0.8, 0.09, () => duet('wall')],
      ['through the table', side, 0.1, 0.125, () => duet('table')],
      ['mind the gap', side, 0.12, 0.09, () => duet('ledge')],
      ['mind the gap, late', side, 0.84, 0.09, () => duet('ledge')],
      ['riot act', side, 0.08, 0.1, () => duet('ram', false, 'shield')],
      ['riot act, late', side, 0.86, 0.09, () => duet('ram', false, 'shield')],
    ],
    aims: [
      ['palm to the chin', side, 0.02, 0.05, () => solo('aimHead')],
      ['kick to the hand', side, 0.02, 0.05, () => solo('aimHand')],
      ['kick to the hand, front', front + 2.6, 0.02, 0.05, () => solo('aimHand')],
      ['heel to the knee', side, 0.02, 0.05, () => solo('aimLeg')],
    ],
    flow: [
      ['string one', side, 0.05, 0.13, () => string('light', 4)],
      ['string two', side, 0.05, 0.13, () => { meet(1.4); fight.opener = { name: 'jab', ago: 0 }; string('light', 4, true); }],
      ['hit: turned', side, 0.02, 0.09, () => { meet(1.2); thug.enter('hit', 'hitTurn', { fade: 0.03 }); }],
      ['hit: leg', side, 0.02, 0.08, () => { meet(1.2); thug.enter('hit', 'hitLeg', { fade: 0.03 }); }],
    ],
    // The camera keeps its direction in these, so the turn itself is what moves.
    turns: [
      ['turn left on the run', front, 0.01, 0.04, () => { key('keydown', 'KeyW'); run(0.7); key('keyup', 'KeyW'); key('keydown', 'KeyA'); }],
      ['turn right round on the run', side, 0.01, 0.045, () => { key('keydown', 'KeyW'); run(0.7); key('keyup', 'KeyW'); key('keydown', 'KeyS'); }],
      ['turn right round, sprinting', -side, 0.01, 0.055, () => { key('keydown', 'KeyW'); key('keydown', 'ShiftLeft'); run(0.8); key('keyup', 'KeyW'); key('keydown', 'KeyS'); }],
      ['turn round, front', front, 0.01, 0.055, () => { key('keydown', 'KeyW'); key('keydown', 'ShiftLeft'); run(0.8); key('keyup', 'KeyW'); key('keydown', 'KeyS'); }],
      ['turn to a stop', -side, 0.01, 0.045, () => { key('keydown', 'KeyW'); key('keydown', 'ShiftLeft'); run(0.8); key('keyup', 'KeyW'); }],
    ],
    enemy: [
      ['hook', side, 0.05, 0.085, sent('thugHook')],
      ['uppercut', side, 0.05, 0.095, sent('thugUpper')],
      ['knee', side, 0.05, 0.085, sent('thugKnee')],
      ['backfist', side, 0.05, 0.1, sent('thugBack')],
      ['leg kick', side, 0.05, 0.085, sent('thugLow')],
      ['push kick', side, 0.05, 0.095, sent('thugPush')],
      ['roundhouse', side, 0.05, 0.1, sent('thugRound')],
      ['leap', side, 0.05, 0.095, () => { meet(3.2); thug.attack('thugLeap', thug.toward(mara).angle); }],
      ['sweep', side, 0.05, 0.1, sent('thugSweep')],
    ],
    katana: [
      ['guard', side, 0.5, 0.2, armed('katana', 2.6)],
      ['cut', side, 0.02, 0.05, withWeapon('katana', 'katanaCut')],
      ['return cut', side, 0.02, 0.05, withWeapon('katana', 'katanaBack')],
      ['rising cut', side, 0.02, 0.055, withWeapon('katana', 'katanaRise')],
      ['spinning cut', side, 0.02, 0.075, withWeapon('katana', 'katanaSpin')],
      ['spinning cut, front', front + 2.6, 0.02, 0.075, withWeapon('katana', 'katanaSpin')],
    ],
    katana2: [
      ['overhead', side, 0.02, 0.07, withWeapon('katana', 'katanaOver')],
      ['thrust', side, 0.02, 0.065, withWeapon('katana', 'katanaThrust')],
      ['running cut', side, 0.02, 0.075, withWeapon('katana', 'katanaDash', 3.4)],
      ['string', front + 2.4, 0.05, 0.13, () => { armed('katana', 1.6)(); string('light', 4, true); }],
      ['run', side, 0.7, 0.057, () => { armed('katana', 9)(); key('keydown', 'KeyW'); }],
      ['block and parry a bullet', side, 0.01, 0.07, () => { armed('katana', 3)(); arm(thug, 'pistol'); run(0.2); fight.sendThug('thugShoot'); run(0.6); key('keydown', 'KeyQ'); }],
    ],
    knife: [
      ['guard', side, 0.5, 0.2, armed('knife', 2.6)],
      ['slash', side, 0.02, 0.045, withWeapon('knife', 'knifeSlash')],
      ['return slash', side, 0.02, 0.045, withWeapon('knife', 'knifeBack')],
      ['stab', side, 0.02, 0.05, withWeapon('knife', 'knifeStab')],
      ['spin', side, 0.02, 0.07, withWeapon('knife', 'knifeSpin')],
      ['lunge', side, 0.02, 0.06, withWeapon('knife', 'knifeLunge')],
    ],
    bat: [
      ['bat swing', side, 0.02, 0.055, armed('bat', 1.7, () => mara.attack('batSwing', Math.PI))],
      ['bat back', front + 2.6, 0.02, 0.055, armed('bat', 1.7, () => mara.attack('batBack', Math.PI))],
      ['bat low', side, 0.02, 0.055, armed('bat', 1.7, () => mara.attack('batLow', Math.PI))],
      ['bat over', side, 0.02, 0.065, armed('bat', 1.7, () => mara.attack('batOver', Math.PI))],
      ['bat home run', front + 2.6, 0.02, 0.075, armed('bat', 1.7, () => mara.attack('batHome', Math.PI))],
      ['slugger wide', side, 0.05, 0.1, () => { meet(1.8); arm(thug, 'bat'); run(0.3); fight.sendThug('batWide'); }],
      ['slugger home run', side, 0.05, 0.12, () => { meet(1.8); arm(thug, 'bat'); run(0.3); fight.sendThug('batHomer'); }],
    ],
    new: [
      ['axe over', side, 0.02, 0.065, armed('axe', 1.7, () => mara.attack('batOver', Math.PI))],
      ['duck', side, 0.0, 0.08, () => { meet(2); mara.enter('dodge', 'duck', { fade: 0.05 }); mara.ducks = true; }],
      ['crossbow', side, 0.01, 0.05, armed('crossbow', 3, () => { act({ shoot: true }); })],
      ['extinguisher', side, 0.01, 0.05, armed('extinguisher', 1.9, () => { act({ shoot: true }); })],
      ['extinguisher swing', side, 0.02, 0.055, armed('extinguisher', 1.7, () => { act({ light: true }); })],
    ],
    club: [
      ['guard', side, 0.5, 0.2, armed('wok', 2.6)],
      ['swing', side, 0.02, 0.055, withWeapon('baton', 'clubSwing')],
      ['backhand', side, 0.02, 0.055, withWeapon('wok', 'clubBack')],
      ['low', side, 0.02, 0.055, withWeapon('baton', 'clubLow')],
      ['upswing', side, 0.02, 0.06, withWeapon('wok', 'clubUp')],
      ['overhead', side, 0.02, 0.07, withWeapon('baton', 'clubOver')],
    ],
    stars: [
      ['two stars', side, 0.01, 0.045, armed('shuriken', 3, () => { act({ shoot: true }); })],
      ['two stars, front', front + 2.6, 0.01, 0.045, armed('shuriken', 3, () => { act({ shoot: true }); auto = null; })],
      ['he throws one', side, 0.05, 0.1, () => { meet(3.4); arm(thug, 'shuriken'); run(0.3); fight.sendThug('thugFlick'); }],
      ['parried back', side, 0.01, 0.07, () => { meet(3.4); arm(thug, 'shuriken'); run(0.3); fight.sendThug('thugFlick'); run(0.56); key('keydown', 'KeyQ'); }],
    ],
    beams: [
      ['laser pistol', side, 0.03, 0.03, armed('laserpistol', 3, () => { act({ shoot: true }); })],
      ['laser rifle, charging', side, 0.05, 0.1, armed('laserrifle', 3.4, () => { key('keydown', 'KeyF'); })],
      ['laser rifle, full', side, 0.0, 0.035, armed('laserrifle', 3.4, () => { key('keydown', 'KeyF'); run(1); key('keyup', 'KeyF'); })],
      ['rifle', side, 0.01, 0.045, armed('rifle', 3.4, () => { key('keydown', 'KeyF'); })],
      ['revolver', side, 0.01, 0.05, armed('revolver', 3, () => { act({ shoot: true }); })],
    ],
    armed: [
      ['slash', side, 0.05, 0.09, sentWith('katana', 'thugSlash')],
      ['backhand slash', side, 0.05, 0.085, sentWith('knife', 'thugBackSlash')],
      ['chop', side, 0.05, 0.115, sentWith('katana', 'thugChop')],
      ['stab', side, 0.05, 0.09, sentWith('katana', 'thugStab')],
      ['baton', front + 2.6, 0.05, 0.09, sentWith('baton', 'thugSlash')],
    ],
    last: [
      ['one cut', side, 0.08, 0.1, () => duet('cut', false, 'katana')],
      ['one cut, late', side, 0.85, 0.13, () => duet('cut', false, 'katana')],
      ['one cut, front', front, 0.2, 0.17, () => duet('cut', false, 'katana')],
      ['home run', side, 0.08, 0.11, () => duet('club', false, 'baton')],
      ['home run, late', side, 0.95, 0.1, () => duet('club', false, 'wok')],
    ],
    ends: [
      ['over the top, the throw', side, 1.75, 0.09, () => duet('over')],
      ['over the top, the throw, front', front, 1.75, 0.09, () => duet('over')],
      ['clinch, the kick', side, 1.15, 0.09, () => duet('knees')],
      ['last word, the kick', side, 1.5, 0.12, () => duet('finale')],
      ['broken wing, the axe', side, 1.5, 0.12, () => duet('lock')],
      ['close-up, the last shot', side, 1.5, 0.12, () => duet('gun', false, 'pistol')],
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
    for (const c of ['KeyW', 'KeyS', 'KeyD', 'KeyQ', 'ShiftLeft', 'Space', 'KeyF']) key('keyup', c);
    if (walking) { key('keydown', 'KeyC'); run(0.05); key('keyup', 'KeyC'); }
    walking = name.startsWith('walk');
    auto = null;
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
      const centre = want === 'run' ? p : fighting ? { x: (mara.x + thug.x) / 2, z: (mara.z + thug.z) / 2 } : p;
      const a = (fighting || name.startsWith('turn') ? Math.PI : p.facing) + (angle === 'spin' ? (i / N) * Math.PI * 2 : face ? -1.4 + (i / (N - 1)) * 2.8 : angle);
      const d = face ? 1.1 : fighting ? 4.6 : 4;
      c.fov = face ? 22 : 31;
      c.aspect = W / H;
      c.updateProjectionMatrix();
      c.position.set(centre.x + Math.sin(a) * d, y + (face ? 1.62 : 1.1), centre.z + Math.cos(a) * d);
      c.lookAt(centre.x, y + (face ? 1.6 : 0.95), centre.z);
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
