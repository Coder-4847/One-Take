import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, TICK } from '../src/physics/physics';
import type { Fighter } from '../src/combat/fighter';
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

/** Whole takes with different people at the controls. Slow, so they have a file of their own. */
describe('a take is', () => {
  it('seldom won by mashing one button or by attack without defence', () => {
    const attack = [4, 5, 6, 10].map((s) => play(s, { skill: 0 }));
    console.log('all attack', attack.map(tell).join(' | '));
    expect(attack.filter((r) => r.won).length).toBeLessThan(2);
    const runs = [4, 5, 6, 10].map((s) => play(s, { skill: 0, mash: true }));
    console.log('mashing', runs.map(tell).join(' | '));
    expect(runs.filter((r) => r.won).length).toBeLessThan(2);
    // But gets past the first man now and then.
    expect(Math.max(...runs.map((r) => r.down))).toBeGreaterThan(0);
  }, 90000);

  it('in between for an ordinary player', () => {
    const runs = [7, 8, 9, 11].map((s) => play(s, { skill: 0.6 }));
    console.log('ordinary', runs.map(tell).join(' | '));
    expect(runs.reduce((s, r) => s + r.down, 0)).toBeGreaterThan(12);
  }, 90000);
});
