import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, TICK } from '../src/physics/physics';
import { buildLevel } from '../src/level/build';
import { BUILT_IN } from '../src/level/store';
import { CHAPTERS, closes, SCENES } from '../src/story/chapters';
import { MOVES } from '../src/combat/moves';
import { RIDE } from '../src/combat/ride';
import { SPOTS } from '../src/ui/chapterMaps';
import { bar } from './people';

beforeAll(() => initPhysics());
const place = (id: string) => buildLevel(BUILT_IN.get(id)!);
const run = (a: ReturnType<typeof bar>, seconds: number, each?: () => boolean | void) => {
  for (let i = 0; i < seconds / TICK; i++) {
    a.mara.health = 100;
    a.step();
    if (each?.()) return true;
  }
  return false;
};
/** Nobody thinks, so only the place itself acts. */
const quiet = (a: ReturnType<typeof bar>) => a.fight.foes.forEach((f) => (f.brain.tick = () => {}));

describe('chapters 2 to 4', () => {
  it.each(CHAPTERS.slice(1).map((c) => [c.title, c] as const))('%s has seven fights, two set pieces and a boss, each in its own place', (_, c) => {
    const kinds = c.scenes.map((s) => s.kind);
    expect([kinds.filter((k) => k === 'fight').length, kinds.filter((k) => k === 'set piece').length, kinds.at(-1)]).toEqual([7, 2, 'boss']);
    expect(new Set(c.scenes.map((s) => s.stage)).size).toBe(10);
    for (const s of c.scenes) {
      expect(BUILT_IN.has(s.stage), s.stage).toBe(true);
      expect(BUILT_IN.get(s.stage)!.name.length).toBeGreaterThan(2);
      expect(s.id.startsWith(`${c.number}-`)).toBe(true);
    }
  });
  it('marks every scene on its map, no two on top of each other', () => {
    for (const c of CHAPTERS) for (const [i, s] of c.scenes.entries()) {
      expect(SPOTS[s.id], s.id).toBeDefined();
      for (const o of c.scenes.slice(i + 1)) expect(Math.hypot(SPOTS[s.id][0] - SPOTS[o.id][0], (SPOTS[s.id][1] - SPOTS[o.id][1]) * 0.5), `${s.id} ${o.id}`).toBeGreaterThan(70);
    }
    expect(SCENES.filter(closes).map((s) => s.id)).toEqual(['1-10', '2-10', '3-10', '4-10']);
  });
  it('each has people, weapons and dangers the others do not have', () => {
    const seen = CHAPTERS.slice(1).map((c) => {
      const stages = c.scenes.map((s) => ({ level: BUILT_IN.get(s.stage)!, stage: place(s.stage) }));
      return {
        men: new Set(stages.flatMap(({ stage }) => stage.groups!.flatMap((g) => g.men)).filter((m) => m !== 'any')),
        special: [stages.some(({ stage }) => stage.chase), stages.some(({ stage }) => stage.ride), stages.some(({ stage }) => stage.ambush), stages.some(({ stage }) => stage.traps?.length)],
        moods: new Set(stages.map(({ level }) => level.mood)),
      };
    });
    for (const [i, a] of seen.entries()) for (const b of seen.slice(i + 1)) {
      expect([...a.men].filter((m) => b.men.has(m))).toEqual([]);
      expect([...a.moods].filter((m) => b.moods.has(m))).toEqual([]);
    }
    expect(seen.map((s) => s.special)).toEqual([[true, false, false, false], [false, true, false, false], [false, false, true, true]]);
  });
});

describe('fences and thin walls', () => {
  it('give way to strikes, and to somebody who is kicked into them', () => {
    const a = bar(3, place('over-the-fences')), { breakables } = a.fight, panels = breakables!.list.filter((b) => b.kind === 'panel');
    expect(panels.length).toBeGreaterThan(15);
    quiet(a);
    const pale = panels.find((p) => p.look === 'pickets' && Math.abs(p.at[2] - 15.2) < 0.1 && Math.abs(p.at[0]) < 3)!, foe = a.fight.foes[0].fighter;
    a.mara.body.place(pale.at[0], 0, 17.4, Math.PI);
    foe.body.place(pale.at[0], 0, 16.1, 0);
    a.step();
    a.fight.hurt(a.mara, foe, 'pushkick', MOVES.pushkick, Math.PI, a.fight.spot(foe, 1));
    run(a, 1.2);
    expect(pale.broken).toBe(true);
    const board = panels.find((p) => p.look === 'boards' && !p.broken)!;
    for (let i = 0; i < 12 && !board.broken; i++) breakables!.blow({ x: board.at[0], y: 1, z: board.at[2] + 0.6 }, Math.PI, 1.2, 1);
    expect(board.broken).toBe(true);
  });
});

describe('the man with the case', () => {
  it('runs ahead through the gardens, and stands only at the end', () => {
    const a = bar(3, place('over-the-fences')), { fight, mara, take } = a;
    quiet(a);
    expect(fight.chase?.on).toBe(true);
    // She goes after him, and nobody else gets up.
    let far = 0;
    const caught = run(a, 60, () => {
      const foe = fight.chase!.foe!.fighter;
      for (const f of fight.foes) if (f.present && !f.away && f.fighter !== foe && f.fighter.state !== 'dead') fight.lost(f.fighter);
      far = Math.max(far, 20 - foe.z);
      if (foe.z < mara.z - 4) mara.body.place(clampX(foe.x), 0, foe.z + 4, Math.PI);
      return a.events.some((e) => e.type === 'cornered');
    });
    expect(caught).toBe(true);
    expect(far).toBeGreaterThan(30);
    expect(take.last).toBe(true);
  });
  const clampX = (x: number) => Math.max(-6, Math.min(6, x));
});

describe('on the train', () => {
  const moving = (id: string) => {
    const a = bar(3, place(id));
    quiet(a);
    a.fight.foes[0].alert = true;
    return a;
  };
  it('the brakes are heard first, then they throw whoever is not ready', () => {
    const a = moving('last-train');
    let warned = 0, at = 0, t = 0;
    run(a, 24, () => {
      t += TICK;
      const e = a.events.filter((x) => x.type === 'brake');
      if (!warned && e.length === 1) warned = t;
      if (e.length > 1) at = t;
      return !!at;
    });
    expect(at - warned).toBeGreaterThan(RIDE.notice - 0.1);
    expect(a.mara.state).toBe('hit');
  });
  it('whoever holds on stays on his feet', () => {
    const a = moving('last-train');
    for (let t = 0; t < 24 && a.events.filter((e) => e.type === 'brake').length < 2; t += TICK) {
      a.mara.health = 100;
      a.step({ parry: a.mara.state === 'free', guard: true });
    }
    expect(a.events.filter((e) => e.type === 'brake').length).toBe(2);
    expect(a.mara.state).toBe('guard');
  });
  it('a beam knocks her down on the roof, unless she ducks', () => {
    for (const ducks of [false, true]) {
      const a = moving('between-tunnels');
      a.fight.foes.forEach((f) => (f.fighter.x !== 0 ? f : f).fighter.body.place(1.6, 0, 11, 0));
      let over = false;
      for (let t = 0; t < 14 && !over; t += TICK) {
        const near = a.fight.ride!.near;
        a.step(ducks && near && a.mara.state === 'free' ? { dodge: true } : {});
        over = a.events.some((e) => (e.type === 'beam' && e.strength < 0) || (e.type === 'hit' && e.who === a.mara));
      }
      expect(a.events.some((e) => e.type === 'hit' && e.who === a.mara), `ducks ${ducks}`).toBe(!ducks);
    }
  });
});

describe('in the forest', () => {
  it('a trap closes once, on anybody, and holds him', () => {
    const a = bar(3, place('trap-line')), foe = a.fight.foes[0].fighter, [trap] = place('trap-line').traps!;
    quiet(a);
    a.step();
    const before = foe.health, shut = () => a.events.filter((e) => e.type === 'trap');
    foe.body.place(trap.at[0], 0, trap.at[2], 0);
    run(a, 0.5);
    // He knows where it lies, as long as nobody pushes him.
    expect(shut()).toHaveLength(0);
    foe.enter('hit', 'stagger');
    run(a, 1);
    expect(shut()).toHaveLength(1);
    expect(foe.health).toBeLessThan(before);
    const [, next] = place('trap-line').traps!;
    a.mara.body.place(next.at[0], 0, next.at[2], 0);
    a.mara.health = 100;
    a.step();
    a.step();
    expect(shut()).toHaveLength(2);
    expect(a.mara.health).toBeLessThan(100);
  });
  it('they hide in the fog, and rustle before they strike', () => {
    const a = bar(3, place('ambush-in-fog'));
    expect(a.fight.foes[0].stalks).toBe(true);
    const seen = run(a, 40, () => a.events.some((e) => e.type === 'rustle'));
    expect(seen).toBe(true);
  });
});

describe('the bosses', () => {
  it.each([['the-neighbour', ['knife', 'laserpistol'], 3], ['the-conductor', ['extinguisher', 'baton'], 2], ['the-hunter', ['axe', 'knife'], 2]] as const)('%s changes twice and calls for help', (id, weapons, people) => {
    const a = bar(4, place(id)), foe = a.fight.foes[0], f = foe.fighter, held: string[] = [];
    a.step();
    foe.alert = true;
    let most = 0;
    const blow = { ...MOVES.toss, damage: 9999, posture: 0, reaction: 'body' as const };
    for (let k = 0; k < 2; k++) {
      a.fight.hurt(a.mara, f, null, blow, 0, a.fight.spot(f, 1));
      expect(f.health).toBeGreaterThan(0);
      run(a, 5, () => void (most = Math.max(most, a.fight.foes.filter((o) => o.present).length)));
      expect(foe.phase).toBe(k + 1);
      held.push(f.held?.kind ?? 'nothing');
    }
    expect(held).toEqual(weapons);
    expect(most).toBe(people);
    expect(a.take.won).toBe(false);
    a.fight.hurt(a.mara, f, null, blow, 0, a.fight.spot(f, 1));
    expect(a.take.won).toBe(true);
  });
  it('one who goes over the side of the train climbs back up, and it costs him', () => {
    const a = bar(4, place('the-conductor')), f = a.fight.foes[0].fighter;
    quiet(a);
    a.step();
    const before = f.health;
    f.body.place(5.2, 0, 0, 0);
    run(a, 3);
    expect(f.health).toBeLessThan(before);
    expect(f.health).toBeGreaterThan(0);
    expect(f.y).toBeGreaterThan(-0.3);
    expect(a.take.won).toBe(false);
  });
});
