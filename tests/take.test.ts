import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, TICK } from '../src/physics/physics';
import type { Fighter } from '../src/combat/fighter';
import { grade, score } from '../src/combat/take';
import { ROOM } from '../src/world/noodleBar';
import { bar, person, type Habits } from './people';

beforeAll(() => initPhysics());

/** Plays a whole take and keeps an eye on everybody. */
function play(seed: number, habits: Habits, limit = 300) {
  const a = bar(seed), { fight, mara, take } = a, press = person(fight, habits, seed);
  const last = new Map<Fighter, { x: number; z: number; stuck: number }>();
  let worst = 0, outside = 0;
  for (let i = 0; i < limit / TICK && !take.won && mara.state !== 'dead'; i++) {
    a.step(press());
    for (const { fighter: f, present } of fight.foes) {
      if (!present) continue;
      // He may circle or wait, but must never run on the spot against furniture.
      const was = last.get(f) ?? { x: f.x, z: f.z, stuck: 0 };
      const pushing = f.state === 'free' && Math.hypot(f.intent.x, f.intent.z) > 0.7, moved = Math.hypot(f.x - was.x, f.z - was.z) / TICK;
      const stuck = pushing && moved < 0.25 ? was.stuck + TICK : 0;
      worst = Math.max(worst, stuck);
      last.set(f, { x: f.x, z: f.z, stuck });
    }
    if (Math.abs(mara.x) > ROOM.x + 1.5 || Math.abs(mara.z) > ROOM.z || mara.y < -0.2 || mara.y > 2.6) outside++;
  }
  return { ...a, won: take.won, down: fight.knockouts, seconds: take.seconds, worst, outside, result: take.result(fight), broken: a.breakables.list.filter((f) => f.broken).length };
}
const tell = (r: ReturnType<typeof play>) => `${r.won ? 'won' : 'lost'} ${r.down}/${r.take.cast.length} ${r.seconds.toFixed(0)}s hits ${r.result.hits} moves ${r.result.moves} ${r.result.grade}${r.result.points} stuck ${r.worst.toFixed(2)} broken ${r.broken}`;

describe('one take', () => {
  it('brings groups of different people in through the doors, in a new order each time', () => {
    const orders = [1, 2, 3, 4, 5, 6].map((s) => {
      const { take } = bar(s);
      expect(take.groups.map((g) => g.length)).toEqual([1, 2, 3, 3]);
      // Nobody comes twice, and no group has two guns in it.
      expect(new Set(take.cast.map((r) => r.look)).size).toBe(take.cast.length);
      for (const g of take.groups) expect(g.filter((r) => ['shooter', 'spotter'].includes(r.look)).length).toBeLessThan(2);
      expect(take.cast[0].hold).toBeNull();
      expect(take.cast.at(-1)!.look).toBe('boss');
      return take.cast.map((r) => r.look).join();
    });
    expect(new Set(orders).size).toBeGreaterThan(4);
  });

  it('lets a good player finish, with nobody stuck and every body left lying', () => {
    const runs = [1, 2, 3].map((s) => play(s, { skill: 0.92 }));
    console.log('good', runs.map(tell).join(' | '));
    expect(runs.filter((r) => r.won).length).toBeGreaterThanOrEqual(2);
    for (const r of runs) {
      expect(r.outside).toBe(0);
      expect(r.worst).toBeLessThan(1);
      const lying = r.fight.remains.length + r.fight.foes.filter((f) => f.present && f.fighter.state === 'dead').length;
      expect(lying).toBe(r.down);
    }
  }, 60000);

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
      a.fight.thug.body.place(at[0] - 1.7, 0, at[2], -Math.PI / 2);
    }
    for (let i = 0; i < 40; i++) a.step();
    (a.fight as unknown as { throwDown: (...p: unknown[]) => void }).throwDown(a.fight.thug, { reaction: 'down', push: 6.5, lift: 2.6, height: 'high' }, Math.PI / 2);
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
