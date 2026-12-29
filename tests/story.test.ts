import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, TICK } from '../src/physics/physics';
import { buildLevel } from '../src/level/build';
import { BUILT_IN } from '../src/level/store';
import { CHAPTERS, SCENES, sceneAfter, type Line, type Scene } from '../src/story/chapters';
import { easeOf, Progress } from '../src/story/progress';
import { LESSONS, Lessons, type LessonName } from '../src/story/lessons';
import { readingTime, ScenePlay } from '../src/story/scenePlay';
import { NOODLE_BAR } from '../src/world/noodleBar';
import { ROOFTOPS } from '../src/world/rooftops';
import { MOVES } from '../src/combat/moves';
import type { StageData } from '../src/world/stageTypes';
import { label } from '../src/input/bindings';
import { bar, person } from './people';

beforeAll(() => initPhysics());
const placeOf = (s: Scene): StageData => {
  const base = s.stage === 'bar' ? NOODLE_BAR : s.stage === 'roofs' ? ROOFTOPS : buildLevel(BUILT_IN.get(s.stage)!);
  return s.men ? { ...base, groups: s.men.map((men, i) => ({ men: [...men], post: base.posts?.[i] })) } : base;
};
const scene = (id: string) => SCENES.find((s) => s.id === id)!;

describe('chapter 1', () => {
  it('has seven fights, two set pieces and a boss at the end, each in a place that exists', () => {
    const { scenes } = CHAPTERS[0];
    expect(scenes).toHaveLength(10);
    for (const [kind, n] of [['fight', 7], ['set piece', 2], ['boss', 1]] as const) expect(scenes.filter((s) => s.kind === kind)).toHaveLength(n);
    expect(scenes[9].kind).toBe('boss');
    expect(new Set(scenes.map((s) => s.id)).size).toBe(10);
    for (const s of scenes) expect(['bar', 'roofs'].includes(s.stage) || BUILT_IN.has(s.stage), s.stage).toBe(true);
  });
  it('only speaks for groups and changes that exist, in lines short enough to read in a fight', () => {
    for (const s of SCENES) {
      const groups = placeOf(s).groups!, { start, open, won, groups: g = {}, phases = {} } = s.says;
      for (const k of Object.keys(g)) expect(groups[Number(k)], `${s.id} group ${k}`).toBeTruthy();
      for (const line of [start, open, won, ...Object.values(g), ...Object.values(phases)].filter((l): l is Line => !!l)) {
        const text = typeof line === 'string' ? line : line[1];
        expect(text.length, text).toBeLessThan(76);
        expect(readingTime(text)).toBeLessThan(6);
      }
    }
  });

  const quick = SCENES.filter((s) => s.men && s.stage !== 'roofs');
  it.each(quick.map((s) => [s.id, s] as const))('scene %s can be won with its own people', (_, s) => {
    const a = bar(5, placeOf(s)), { mara, take } = a, press = person(a.fight, { skill: 0.8 }, 5, a.map);
    for (let i = 0; i < 170 / TICK && !take.won; i++) {
      mara.health = Math.max(mara.health, 60);
      a.step(press());
    }
    expect(take.won).toBe(true);
  }, 60000);
});

describe('the roofs', () => {
  it('each group waits on its own roof and can be beaten there', () => {
    // Crossing is tested in parkour.test.ts, so she is carried from roof to roof here.
    const a = bar(5, placeOf(scene('1-6'))), { mara, take, fight } = a, press = person(fight, { skill: 0.8 }, 5, a.map);
    let at = -1;
    for (let i = 0; i < 200 / TICK && !take.won; i++) {
      if (take.index !== at) {
        at = take.index;
        const post = ROOFTOPS.posts![at].at;
        mara.body.place(post[0], post[1] + 0.02, post[2] + 1.6, Math.PI);
      }
      mara.health = Math.max(mara.health, 60);
      a.step(press());
    }
    expect([at, take.won]).toEqual([3, true]);
  }, 60000);
});

describe('what is kept between scenes', () => {
  const box = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it('opens one scene after the other and keeps the best grade', () => {
    const store = box(), p = new Progress(store), [one, two, three] = SCENES;
    expect(p.next).toBe(one);
    expect([p.open(one), p.open(two)]).toEqual([true, false]);
    p.finish(one, { grade: 'A', points: 75 });
    p.finish(one, { grade: 'C', points: 40 });
    const again = new Progress(store);
    expect(again.won['1-1']).toEqual({ grade: 'A', points: 75 });
    expect(again.next).toBe(two);
    expect([again.open(two), again.open(three)]).toEqual([true, false]);
    expect(sceneAfter(one)).toBe(two);
    expect(sceneAfter(SCENES[SCENES.length - 1])).toBeNull();
  });
  it('gets a little kinder after every defeat, except on hard', () => {
    const p = new Progress(box()), s = SCENES[3];
    p.fail(s);
    p.fail(s);
    expect(easeOf('normal', p.defeats[s.id])).toBeCloseTo(0.76);
    expect(easeOf('normal', 50)).toBeCloseTo(0.64);
    expect(easeOf('hard', 50)).toBe(easeOf('hard', 0));
    p.finish(s, { grade: 'B', points: 55 });
    expect(p.defeats[s.id]).toBeUndefined();
  });
  it('survives damaged storage and a browser that refuses', () => {
    for (const bad of ['{', 'null', '{"won":{"1-1":{"grade":"Z","points":"x"}},"defeats":{"1-1":"many"}}']) expect(new Progress({ getItem: () => bad, setItem: () => {} }).next).toBe(SCENES[0]);
    const p = new Progress({ getItem: () => null, setItem: () => { throw new Error('full'); } });
    p.finish(SCENES[0], { grade: 'B', points: 60 });
    expect(p.next).toBe(SCENES[1]);
  });
});

describe('lessons', () => {
  it('shows one at a time and goes on when she has done it', () => {
    const a = bar(1, placeOf(scene('1-1'))), l = new Lessons(a.fight, ['move', 'light']);
    const run = (s: number) => { for (let t = 0; t < s; t += TICK) l.tick(TICK); };
    run(3);
    expect(l.current).toBe('move');
    for (let i = 0; i < 60; i++) a.step({ x: 0, z: -1 });
    l.tick(TICK);
    expect(l.done).toBe(true);
    run(2.5);
    expect(l.current).toBe('light');
    l.on({ type: 'hit', by: a.mara, who: a.fight.thug, move: MOVES.jab, angle: 0, counter: false, ko: false, x: 0, y: 0, z: 0 });
    run(3);
    expect(l.current).toBeNull();
  });
  it('one that nobody follows makes room for the next', () => {
    const a = bar(1, placeOf(scene('1-1'))), l = new Lessons(a.fight, ['move', 'light']), seen = new Set<LessonName>();
    for (let t = 0; t < 40; t += TICK) {
      l.tick(TICK);
      if (l.current) seen.add(l.current);
    }
    expect([...seen]).toEqual(['move', 'light']);
  });
  it('names keys for both devices', () => {
    for (const l of Object.values(LESSONS)) for (const d of ['keyboard', 'gamepad'] as const) for (const k of l.keys) expect(label(k, d)).toBeTruthy();
  });
});

describe('heat', () => {
  const court = () => {
    const a = bar(2, placeOf(scene('1-3'))), foe = a.fight.foes[0].fighter;
    a.fight.foes[0].brain.tick = () => {};
    // A fire barrel stands at -3.4, 2.6.
    foe.body.place(-3.4, 0, 3.7, 0);
    a.mara.body.place(-3.3, 0, 4.8, Math.PI);
    a.step();
    return { a, foe };
  };
  it('burns a man who is kicked into a fire, once', () => {
    const { a, foe } = court(), before = foe.health;
    a.fight.hurt(a.mara, foe, 'pushkick', MOVES.pushkick, Math.PI + 0.3, a.fight.spot(foe, 1));
    for (let i = 0; i < 120; i++) a.step();
    expect(a.events.filter((e) => e.type === 'burn')).toHaveLength(1);
    expect(foe.health).toBeLessThan(before - MOVES.pushkick.damage - 10);
  });
  it('does nothing to somebody who only stands beside it', () => {
    const { a, foe } = court();
    foe.body.place(-3.4, 0, 3.3, 0);
    for (let i = 0; i < 120; i++) a.step();
    expect(a.events.some((e) => e.type === 'burn')).toBe(false);
  });
  it('a boiling pot reaches everybody close to where it bursts, and is gone', () => {
    const a = bar(2, placeOf(scene('1-4'))), { fight, mara } = a, foe = fight.foes[0].fighter;
    fight.foes[0].brain.tick = () => {};
    const pots = fight.guns.armoury.items.filter((i) => i.kind === 'pot');
    expect(pots.length).toBeGreaterThan(5);
    for (let i = 0; i < 240; i++) a.step();
    // They stay on the stove until somebody takes them.
    expect(pots.every((p) => p.state === 'rest' && !p.gone)).toBe(true);
    const before = foe.health;
    foe.body.place(0, 0, 12, 0);
    pots[0].release({ x: 0.9, y: 1.2, z: 14 }, { x: 0, y: 0, z: -2 }, 8, mara);
    for (let i = 0; i < 240 && !pots[0].gone; i++) a.step();
    expect(pots[0].gone).toBe(true);
    expect(a.events.some((e) => e.type === 'spill')).toBe(true);
    expect(foe.health).toBeLessThan(before);
  });
});

describe('the Collector', () => {
  const start = () => {
    const a = bar(4, placeOf(scene('1-10'))), foe = a.fight.foes[0];
    a.step();
    foe.alert = true;
    return { a, foe, f: foe.fighter };
  };
  it('changes twice, with another weapon each time, and falls only then', () => {
    const { a, foe, f } = start(), held: string[] = [];
    const run = (s: number) => { for (let i = 0; i < s / TICK; i++) { a.mara.health = 100; a.step(); } };
    const blow = { ...MOVES.toss, damage: 9999, posture: 0, reaction: 'body' as const };
    for (let k = 0; k < 2; k++) {
      expect(a.fight.finishable && foe === a.fight.target).toBe(false);
      a.fight.hurt(a.mara, f, null, blow, 0, a.fight.spot(f, 1));
      expect(f.health).toBeGreaterThan(0);
      run(5);
      expect(foe.phase).toBe(k + 1);
      held.push(f.held?.kind ?? 'nothing');
    }
    expect(held).toEqual(['baton', 'katana']);
    expect(a.fight.foes.filter((o) => o.present).length).toBeGreaterThan(1);
    expect(a.take.won).toBe(false);
    a.fight.hurt(a.mara, f, null, blow, 0, a.fight.spot(f, 1));
    // With him it is over, whoever is still standing.
    expect(a.take.won).toBe(true);
  });
  it('says his lines when he changes', () => {
    const { a, f } = start(), play = new ScenePlay(a.fight, scene('1-10'));
    const old = a.fight.onEvent;
    a.fight.onEvent = (e) => { old?.(e); play.on(e); };
    f.health = f.maxHealth * 0.68;
    for (let i = 0; i < 3 / TICK && !play.caption?.text.startsWith('Wonderful'); i++) { a.mara.health = 100; a.step(); play.tick(TICK); }
    expect(play.caption).toMatchObject({ who: 'The Collector' });
  });
});

describe('the way out', () => {
  it('opens when everybody is down, and ends the take when she reaches it', () => {
    const a = bar(1, placeOf(scene('1-4'))), { take, fight, mara } = a, play = new ScenePlay(fight, scene('1-4'));
    expect(take.exit).toBeTruthy();
    take.index = take.groups.length - 1;
    for (const f of fight.foes) f.present = false;
    take.open = true;
    a.step();
    expect(play.goal).toBe('Get out');
    expect(play.way![2]).toBeCloseTo(-18);
    expect(take.won).toBe(false);
    mara.body.place(0, 0, -17.6, Math.PI);
    a.step();
    expect(take.won).toBe(true);
    expect(play.way).toBeNull();
  });
});
