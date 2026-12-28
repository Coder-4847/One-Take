import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld, initPhysics, TICK } from '../src/physics/physics';
import { PlayerController } from '../src/player/playerController';
import { MOVEMENT } from '../src/player/movementConfig';
import { createRig } from '../src/anim/skeleton';
import { ClipLibrary } from '../src/anim/library';
import { Animator, type AnimatorInput } from '../src/anim/animator';
import { Fighter } from '../src/combat/fighter';
import { Fight, type Command, type FightEvent } from '../src/combat/fight';
import { COMBAT } from '../src/combat/moves';
import { grade, score } from '../src/combat/take';
import { seededRandom } from '../src/core/math';
import { buildColliders, buildProps } from '../src/world/stageGeometry';
import { Breakables } from '../src/world/breakables';
import { NOODLE_BAR, ROOM } from '../src/world/noodleBar';

beforeAll(() => initPhysics());
const clips = new ClipLibrary();

function bar(seed: number) {
  const world = createWorld(), stage = NOODLE_BAR;
  buildColliders(world, stage);
  buildProps(world, stage);
  const animator = () => new Animator(createRig(), clips, () => ({ y: 0, nx: 0, ny: 1, nz: 0 }));
  const make = (name: 'mara' | 'thug', at: [number, number, number], facing: number, config = {}) =>
    new Fighter(name, new PlayerController(world, { ...MOVEMENT, ...config }, { x: at[0], y: at[1], z: at[2], facing: (facing * Math.PI) / 180 }), animator(), clips, COMBAT.playerHealth);
  const mara = make('mara', stage.spawn.at, stage.spawn.facing);
  const thug = make('thug', stage.opponent.at, stage.opponent.facing, { runSpeed: 4.4, strafeSpeed: 1.9, acceleration: 24, turnRate: 12 });
  const breakables = new Breakables(world, stage);
  world.step();
  const random = seededRandom(seed);
  const fight = new Fight(world, mara, thug, random, { items: stage.items, doors: stage.doors, breakables, shuffle: random });
  fight.onEntrance = () => (thug.animator = animator());
  const events: FightEvent[] = [];
  fight.onEvent = (e) => events.push(e);
  fight.reset();
  const draw = (f: Fighter) => {
    if (f.ragdoll) return f.ragdoll.apply(1);
    const b = f.body;
    f.animator.update(1 / 30, {
      x: f.x, y: f.y, z: f.z, facing: b.facing, speed: b.speed, verticalSpeed: 0, turnSpeed: 0, grounded: b.grounded, state: b.state,
      lookYaw: b.facing, lookPitch: 0, guard: true, stance: f.name === 'thug' ? 'brawl' : 'guard', action: f.action, tilt: f.tilt,
    } as AnimatorInput);
  };
  let n = 0;
  const step = (c: Partial<Command> = {}) => {
    fight.tick(TICK, { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false, ...c });
    world.step();
    if (n++ % 4 === 0) [mara, thug].forEach(draw);
  };
  return { fight, mara, thug, events, step, breakables, take: fight.take! };
}

/** Someone who sees a strike coming with chance `skill`, and otherwise keeps hitting. */
function play(seed: number, skill: number, mash = false, limit = 260) {
  const a = bar(seed), { fight, mara, thug, take } = a, dice = seededRandom(seed * 31 + 5);
  let seen = -1, answer: 'parry' | 'dodge' | null = null, next = 0.3, stuck = 0, worst = 0, last = { x: 0, z: 0 };
  let outside = 0;
  for (let i = 0; i < limit / TICK && !take.won && mara.state !== 'dead'; i++) {
    const t = i * TICK, to = mara.toward(thug), c: Partial<Command> = {};
    if (thug.standing && to.distance > 1.9) {
      c.x = Math.sin(to.angle);
      c.z = Math.cos(to.angle);
      // Round tables and stools, like anyone would.
      if (mara.body.speed < 0.6 && mara.state === 'free' && i % 240 > 120) {
        c.x = Math.cos(to.angle);
        c.z = -Math.sin(to.angle);
      }
    }
    if (thug.state === 'attack' && thug.action!.id !== seen) {
      seen = thug.action!.id;
      const shot = thug.move!.effect === 'shoot';
      answer = dice() > skill ? null : thug.move!.unblockable || shot ? 'dodge' : 'parry';
    }
    const left = thug.state === 'attack' ? thug.moment('hit') - thug.time : 9;
    if (answer && left < 0.12) {
      if (answer === 'dodge') Object.assign(c, { dodge: true, x: Math.cos(to.angle), z: -Math.sin(to.angle) });
      else Object.assign(c, { parry: true, guard: true });
      answer = null;
      next = t + 0.25;
    } else if (t > next && to.distance < 2.4 && thug.standing && left > 0.3) {
      if (mash) c.light = true;
      else if (fight.finishable) c.parry = c.grab = true;
      else if (dice() < 0.12) c.grab = true;
      else c[dice() < 0.6 ? 'light' : 'heavy'] = true;
      next = t + 0.16 + dice() * 0.3;
    }
    a.step(c);
    // He may circle or wait, but must never run on the spot against furniture.
    const pushing = thug.state === 'free' && Math.hypot(thug.intent.x, thug.intent.z) > 0.7, moved = Math.hypot(thug.x - last.x, thug.z - last.z) / TICK;
    stuck = pushing && moved < 0.25 ? stuck + TICK : 0;
    worst = Math.max(worst, stuck);
    last = { x: thug.x, z: thug.z };
    if (Math.abs(mara.x) > ROOM.x + 1.5 || Math.abs(mara.z) > ROOM.z || mara.y < -0.2 || mara.y > 2.6) outside++;
  }
  return { ...a, won: take.won, down: fight.knockouts, seconds: take.seconds, worst, outside, result: take.result(fight), broken: a.breakables.list.filter((f) => f.broken).length };
}

describe('one take', () => {
  it('brings five different men in through the doors, in a new order each time', () => {
    const orders = [1, 2, 3, 4, 5, 6].map((s) => {
      const { take } = bar(s);
      expect(take.cast).toHaveLength(5);
      expect(take.cast[0].hold).toBeNull();
      expect(take.cast[4].look).toBe('boss');
      return take.cast.map((r) => r.look).join();
    });
    expect(new Set(orders).size).toBeGreaterThan(2);
  });

  it('lets a good player finish, with nobody stuck and the last body left lying', () => {
    const runs = [1, 2, 3].map((s) => play(s, 0.92));
    console.log('good', runs.map((r) => `${r.won ? 'won' : 'lost'} ${r.down}/5 ${r.seconds.toFixed(0)}s hits ${r.result.hits} moves ${r.result.moves} ${r.result.grade}${r.result.points} stuck ${r.worst.toFixed(2)} broken ${r.broken}`).join(' | '));
    expect(runs.filter((r) => r.won).length).toBeGreaterThanOrEqual(2);
    for (const r of runs) {
      expect(r.outside).toBe(0);
      expect(r.worst).toBeLessThan(1);
      expect(r.fight.remains.length).toBe(Math.min(r.down, 4));
    }
  }, 40000);

  it('is seldom won by mashing one button, and all attack without defence is a gamble', () => {
    const attack = [4, 5, 6, 10, 11, 12].map((s) => play(s, 0));
    console.log('all attack', attack.map((r) => `${r.won ? 'won' : 'lost'} ${r.down}/5`).join(' | '));
    expect(attack.filter((r) => r.won).length).toBeLessThan(5);
    const runs = [4, 5, 6, 10, 11, 12].map((s) => play(s, 0, true));
    console.log('mashing', runs.map((r) => `${r.won ? 'won' : 'lost'} ${r.down}/5 ${r.seconds.toFixed(0)}s`).join(' | '));
    expect(runs.filter((r) => r.won).length).toBeLessThan(3);
    // But gets past the first man now and then.
    expect(Math.max(...runs.map((r) => r.down))).toBeGreaterThan(0);
  }, 40000);

  it('sits in between for an ordinary player', () => {
    const runs = [7, 8, 9].map((s) => play(s, 0.6));
    console.log('ordinary', runs.map((r) => `${r.won ? 'won' : 'lost'} ${r.down}/5 ${r.seconds.toFixed(0)}s ${r.result.grade}${r.result.points}`).join(' | '));
    expect(runs.reduce((s, r) => s + r.down, 0)).toBeGreaterThan(5);
  }, 40000);

  it('grades fairly', () => {
    expect(grade(score(75, 8, 19, 20))).toBe('S');
    expect(grade(score(105, 25, 15, 14))).toBe('A');
    expect(grade(score(260, 200, 3, 0))).toBe('D');
  });
});

describe('breaking the set', () => {
  it('a thrown body takes a table and everything on it', () => {
    const a = bar(1), table = a.breakables.list.findIndex((f) => f.kind === 'table' && f.at[0] > 0);
    const { at } = a.breakables.list[table];
    a.fight.alert = true;
    a.fight.brain.shaken(99);
    for (let i = 0; i < 2; i++) {
      a.mara.body.place(at[0] - 2.8, 0, at[2], Math.PI / 2);
      a.thug.body.place(at[0] - 1.7, 0, at[2], -Math.PI / 2);
    }
    for (let i = 0; i < 40; i++) a.step();
    (a.fight as unknown as { throwDown: (...p: unknown[]) => void }).throwDown(a.thug, { reaction: 'down', push: 6.5, lift: 2.6, height: 'high' }, Math.PI / 2);
    for (let i = 0; i < 240; i++) a.step();
    expect(a.breakables.list[table].broken).toBe(true);
    expect(a.breakables.list.filter((f) => f.broken).length).toBeGreaterThan(2);
    a.fight.reset();
    expect(a.breakables.list.some((f) => f.broken)).toBe(false);
  });
  it('a bullet breaks the bottle it passes', () => {
    const a = bar(1), bottle = a.breakables.list.find((f) => f.kind === 'bottle')!;
    a.breakables.line({ x: bottle.at[0] - 3, y: bottle.at[1] + 0.1, z: bottle.at[2] }, { x: bottle.at[0] + 1, y: bottle.at[1] + 0.1, z: bottle.at[2] });
    expect(bottle.broken).toBe(true);
  });
});
