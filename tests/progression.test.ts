import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initPhysics, TICK } from '../src/physics/physics';
import { SCENES } from '../src/story/chapters';
import { parseSave, Progress } from '../src/story/progress';
import { before, BRANCHES, PLAIN, traitsOf, UPGRADES } from '../src/story/upgrades';
import { JACKETS } from '../src/story/jackets';
import { DRILLS, ENTRIES, type Entry } from '../src/story/moveList';
import { Practice } from '../src/story/practice';
import { MOVES, type MoveName } from '../src/combat/moves';
import { FOCUS } from '../src/combat/focus';
import type { Command } from '../src/combat/fight';
import { bound, label, rebind, sanitizeCustom, SLOTS, useCustom, type Custom } from '../src/input/bindings';
import { bar } from './people';
import { SOUNDSTAGE } from '../src/world/soundstage';

beforeAll(() => initPhysics());
const box = (start: Record<string, string> = {}) => {
  const m = new Map(Object.entries(start));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const win = (p: Progress, n: number, points = 90) => SCENES.slice(0, n).forEach((s) => p.finish(s, { grade: 'S', points }));

describe('saved games', () => {
  it('brings an older save along, into the first of three', () => {
    const s = box({ 'one-take/story': '{"won":{"1-1":{"grade":"A","points":75}},"defeats":{"1-2":2}}' }), p = new Progress(s);
    expect([p.slot, p.won['1-1'].points, p.defeats['1-2'], p.points]).toEqual([1, 75, 2, 75]);
    // Emptied, it does not come back.
    p.clear(1);
    expect(new Progress(s).begun).toBe(false);
  });
  it('keeps three games apart', () => {
    const s = box(), p = new Progress(s);
    win(p, 2);
    p.use(2);
    expect(p.begun).toBe(false);
    win(p, 1, 50);
    p.use(1);
    expect([p.points, p.slots.map((x) => x && Object.keys(x.won).length)]).toEqual([180, [2, 1, null]]);
    p.use(2);
    expect(new Progress(s).slot).toBe(2);
    p.clear(2);
    expect([p.begun, p.slots[1]]).toEqual([false, null]);
  });
  it('writes a file and reads it again, into any slot', () => {
    const p = new Progress(box());
    win(p, 4);
    p.buy(UPGRADES[0]);
    const text = p.file(1), q = new Progress(box());
    expect(q.import(3, text)).toBe(true);
    expect(q.begun).toBe(false);
    q.use(3);
    expect([Object.keys(q.won).length, q.upgrades]).toEqual([4, ['padding']]);
    for (const bad of ['', '{', '[]', 'null', '{"game":"chess","won":{}}', '{"game":"one-take"}']) expect(q.import(1, bad), bad).toBe(false);
  });
  it('puts right what somebody changed by hand', () => {
    const s = parseSave({ won: { '1-1': { grade: 'S', points: 9999 }, nowhere: { grade: 'S', points: 100 } }, upgrades: ['stand', 'padding', 'closer', 7], stats: { takes: -4, seconds: 'x' }, drills: 'no' });
    expect(s.won).toEqual({ '1-1': { grade: 'S', points: 100 } });
    // One more take needs three others first, and there are only 100 points.
    expect(s.upgrades).toEqual(['padding']);
    expect([s.stats, s.drills]).toEqual([{ takes: 0, knockouts: 0, seconds: 0 }, []]);
  });
});

describe('style points and upgrades', () => {
  it('pays every scene once, and again only for a better take', () => {
    const p = new Progress(box()), [one] = SCENES;
    expect([60, 60, 40, 85].map((points) => p.finish(one, { grade: 'B', points }))).toEqual([60, 0, 0, 25]);
    expect(p.earned).toBe(85);
  });
  it('has three branches of six, learned from top to bottom', () => {
    for (const b of BRANCHES) expect(UPGRADES.filter((u) => u.branch === b)).toHaveLength(6);
    const p = new Progress(box());
    win(p, 10);
    const [first, second] = UPGRADES;
    expect(p.closed(second)).toBe(`Needs ${first.name}`);
    expect([p.buy(second), p.buy(first), p.buy(first), p.buy(second)]).toEqual([false, true, false, true]);
    expect(p.points).toBe(900 - first.cost - second.cost);
    p.forget();
    expect([p.points, p.upgrades.length]).toEqual([900, 0]);
  });
  it('the first four of each branch cost one good chapter, all of them the whole story', () => {
    const all = UPGRADES.reduce((n, u) => n + u.cost, 0);
    const early = BRANCHES.flatMap((b) => UPGRADES.filter((u) => u.branch === b).slice(0, 4)).reduce((n, u) => n + u.cost, 0);
    expect(early).toBeGreaterThan(1000);
    expect(early).toBeLessThan(1300);
    // Fifty scenes at a C are enough for everything.
    expect(all).toBeLessThan(SCENES.length * 55);
    // Two good scenes are enough for the first one in each branch.
    for (const u of UPGRADES) if (!before(u)) expect(u.cost).toBeLessThanOrEqual(60);
  });
  it('every upgrade changes something', () => {
    for (const u of UPGRADES) expect(traitsOf([u.id]), u.id).not.toEqual(PLAIN);
    expect(traitsOf([])).toEqual(PLAIN);
  });

  const fight = (ids: string[]) => {
    const a = bar(1);
    a.fight.traits = traitsOf(ids);
    a.fight.reset();
    return a;
  };
  it('is felt in the fight: health, Focus and a last stand that works once', () => {
    const a = fight(['padding', 'rehearsed', 'stand']), { mara, fight: f } = a;
    expect([mara.maxHealth, mara.health, f.focus.value]).toEqual([120, 120, FOCUS.start + 33]);
    const blow = () => f.hurt(f.thug, mara, null, { ...MOVES.thugSwing, damage: 500 }, 0, f.spot(mara, 1));
    blow();
    expect([mara.state !== 'dead', mara.health]).toEqual([true, 25]);
    blow();
    expect(mara.state).toBe('dead');
    f.reset();
    blow();
    expect(mara.health).toBe(25);
  });
  it('is felt in the fight: counters, throws and weapons', () => {
    const hit = (ids: string[], move: MoveName, counter: boolean) => {
      const { fight: f, mara } = fight(ids), before = f.thug.health;
      if (counter) mara.counter = 1;
      f.hurt(mara, f.thug, null, { ...MOVES[move], damage: 10 }, 0, f.spot(f.thug, 1));
      return before - f.thug.health;
    };
    expect(hit(['payback'], 'jab', true) / hit([], 'jab', true)).toBeCloseTo(2 / 1.5);
    expect(hit(['aim'], 'toss', false) / hit([], 'toss', false)).toBeCloseTo(1.3);
    expect(hit(['aim'], 'jab', false)).toBeCloseTo(hit([], 'jab', false));
    const blows = (ids: string[]) => {
      const { fight: f, mara } = fight(ids);
      f.guns.armoury.give('katana', mara);
      let n = 0;
      while (mara.held && n < 99) f.guns.wear(mara), n++;
      return n;
    };
    expect(blows(['grip']) / blows([])).toBeCloseTo(1.45, 0);
  });
});

describe('jackets', () => {
  it('starts with one, and all of them can be earned in the story', () => {
    expect(JACKETS.filter((j) => j.earned({})).map((j) => j.id)).toEqual(['rust']);
    const p = new Progress(box());
    win(p, SCENES.length);
    for (const j of JACKETS) expect(j.earned(p.won), j.id).toBe(true);
    expect(new Set(JACKETS.map((j) => JSON.stringify(j.colours))).size).toBe(JACKETS.length);
  });
});

describe('keys', () => {
  beforeEach(() => useCustom({ keys: {}, pad: {} }));
  it('names every control on both devices', () => {
    expect([label('light', 'keyboard'), label('heavy', 'gamepad'), label('move', 'keyboard'), label('slide', 'gamepad'), label('focus', 'keyboard'), label('pause', 'keyboard')]).toEqual(['Left click', 'Y', 'W A S D', 'B', 'Middle click', 'P']);
    for (const [slot] of SLOTS) expect(label(slot, 'keyboard'), slot).toBeTruthy();
  });
  it('swaps two actions instead of leaving one without a key', () => {
    const c: Custom = { keys: {}, pad: {} };
    rebind(c, 'parry', 'keyboard', 'KeyE');
    expect([bound('parry', 'keyboard'), bound('grab', 'keyboard')]).toEqual(['KeyE', 'KeyQ']);
    rebind(c, 'light', 'keyboard', 'KeyJ');
    rebind(c, 'forward', 'keyboard', 'Mouse0');
    rebind(c, 'jump', 'gamepad', 2);
    expect([label('light', 'keyboard'), label('jump', 'gamepad'), label('light', 'gamepad')]).toEqual(['J', 'X', 'A']);
    // Read back from storage it is the same.
    useCustom({ keys: {}, pad: {} });
    useCustom(sanitizeCustom(JSON.parse(JSON.stringify(c))));
    expect(bound('grab', 'keyboard')).toBe('KeyQ');
  });
  it('refuses what is not a key', () => {
    expect(sanitizeCustom({ keys: { parry: 'Escape', light: 'Mouse9', grab: 7, jump: '<b>', nothing: 'KeyA' }, pad: { light: 9, heavy: 99, parry: 5 } })).toEqual({ keys: {}, pad: { parry: 5 } });
  });
});

describe('the move list', () => {
  it('has a name, a text and something to press for everything', () => {
    expect(new Set(ENTRIES.map((e) => e.id)).size).toBe(ENTRIES.length);
    for (const e of ENTRIES) {
      expect(e.text.length, e.id).toBeGreaterThan(10);
      for (const s of e.steps) for (const p of s.press) for (const d of ['keyboard', 'gamepad'] as const) expect(label(p, d), `${e.id} ${p}`).toBeTruthy();
    }
  });
  it('lists only strings that exist', () => {
    for (const e of DRILLS.filter((d) => !d.setup)) for (const [i, s] of e.steps.entries()) {
      const next = e.steps[i + 1], from = [s.move].flat()[0], to = [next?.move].flat()[0];
      if (from && to) expect(MOVES[from].next[next.press[0] as 'light'], `${e.id}: ${from}`).toBe(to);
    }
  });

  /** Somebody who reads what stands there and presses it. */
  const drill = (e: Entry, seconds = 40) => {
    const a = bar(3, { ...SOUNDSTAGE, items: [], breakables: undefined, doors: [], groups: undefined, posts: undefined }), { fight, mara } = a;
    const practice = new Practice(fight), on = fight.onEvent;
    fight.onEvent = (ev) => (on(ev), practice.on(ev));
    practice.choose(e);
    let wait = 0.4, run = false;
    for (let t = 0; t < seconds && !practice.count; t += TICK) {
      const s = practice.step!, c: Partial<Command> = {}, foe = fight.thug, { angle, distance } = mara.toward(foe);
      const go = () => Object.assign(c, { x: Math.sin(angle), z: Math.cos(angle) });
      wait -= TICK;
      const [press] = s.press, sprints = e.steps[0].press[0] === 'sprint' && e.id !== 'dodge';
      if (!practice.at) run &&= distance > 2.4;
      if (sprints) {
        // Takes a run-up first.
        if (!run && !practice.at) {
          if (distance < 6.5 && mara.state === 'free') Object.assign(c, { x: -Math.sin(angle), z: -Math.cos(angle) });
          else run = true;
        }
        if (run || practice.at) Object.assign(go(), { sprint: true });
        const near = distance < 2.9;
        if (practice.at && press === 'light' && near) c.light = true;
        if (practice.at && press === 'slide' && near) c.slide = c.slideHeld = true;
        if (practice.at && press === 'heavy') {
          c.heavy = mara.charge === null && (s.hold || near) && mara.state === 'free';
          c.heavyHeld = c.heavy || !!(s.hold && distance > 3.4);
        }
      } else if (e.id === 'dive') {
        go();
        if (!practice.at && distance > 2.5 && wait < 0) Object.assign(c, { jump: true, jumpHeld: true }), (wait = 1.5);
        else if (practice.at && mara.time >= 0) c.light = true;
        if (distance < 2.4 && !practice.at) Object.assign(c, { x: -Math.sin(angle), z: -Math.cos(angle) });
      } else if (fight.partner === 'attack') {
        if (distance > 1.8 && mara.state === 'free') go();
        const due = foe.state === 'attack' && !foe.struck ? foe.moment('hit') - foe.time : 9;
        if (e.id === 'block') c.guard = c.parry = foe.state === 'attack' && !foe.move!.unblockable ? due < 0.7 : false;
        else if (press === 'parry' && due < 0.12) c.parry = c.guard = true;
        else if (press === 'sprint' && due < 0.14) Object.assign(c, { dodge: true, x: Math.cos(angle), z: -Math.sin(angle) });
        else if (press === 'heavy') c.heavy = true;
      } else if (distance > (press === 'shoot' ? 4 : 1.6)) go();
      else if (wait < 0) {
        if (s.hold && press === 'focus') Object.assign(c, { focus: true, lookYaw: angle, lookPitch: 0 });
        else for (const p of s.press) c[p as 'light'] = true;
        if (e.id === 'aimed' && practice.at) Object.assign(c, { focus: true, lookYaw: angle, lookPitch: 0 });
        wait = practice.at || s.hold ? 0 : 0.1;
      }
      a.step(c);
      practice.tick(TICK);
    }
    return practice.count;
  };
  it.each(DRILLS.map((e) => [e.name, e] as const))('%s can be practised', (_, e) => {
    expect(drill(e)).toBe(1);
  }, 30000);
  it('starts over when another move comes out', () => {
    const a = bar(3, SOUNDSTAGE), p = new Practice(a.fight);
    p.choose(DRILLS[0]);
    const swing = (name: MoveName) => {
      a.mara.attack(name, 0);
      p.on({ type: 'swing', who: a.mara, move: MOVES[name], x: 0, y: 0, z: 0 });
      return p.at;
    };
    expect([swing('jab'), swing('cross'), swing('uppercut'), swing('cross'), swing('jab')]).toEqual([1, 2, 0, 0, 1]);
  });
});
