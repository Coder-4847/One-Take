import { beforeAll, describe, expect, it } from 'vitest';
import { GROUPS, initPhysics, RAPIER, type World } from '../src/physics/physics';
import { Breakables } from '../src/world/breakables';
import type { StageData } from '../src/world/stageTypes';
import { FOCUS, type Part } from '../src/combat/focus';
import { arena, noLuck } from './arena';

beforeAll(() => initPhysics());
type Arena = ReturnType<typeof arena>;

function ready(o: Parameters<typeof arena>[0] = {}) {
  const a = arena(o);
  noLuck(a);
  a.calm();
  a.run(0.3);
  return a;
}
/** Holds Focus with the view on one part of the man, like a player who aims well. */
const aimAt = (a: Arena, part: Part, more = {}) => {
  const eye = a.fight.spot(a.mara, 1.6), p = a.fight.focus.parts(a.fight.foes[0]).find((x) => x.part === part)!;
  const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z;
  return { focus: true, eye, lookYaw: Math.atan2(dx, dz), lookPitch: Math.atan2(dy, Math.hypot(dx, dz)), ...more };
};
const wall = (x: number, y: number, z: number, w: number, h: number, l: number) => (world: World) => {
  world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(x, y, z).setCollisionGroups(GROUPS.static));
  return {};
};

describe('the Focus meter', () => {
  it('fills with different moves and gets nothing from the same one again and again', () => {
    const { fight, mara, thug } = ready(), { focus } = fight;
    focus.value = 0;
    const land = (name: 'jab' | 'cross' | 'roundhouse') => {
      const before = focus.value;
      mara.attack(name, 0);
      fight.emit({ type: 'hit', who: thug, by: mara, move: mara.move!, angle: 0, counter: false, ko: false, x: 0, y: 1, z: 1 });
      return focus.value - before;
    };
    const first = land('jab');
    expect(first).toBeGreaterThan(2);
    expect(land('jab')).toBeLessThan(first * 0.5);
    land('jab');
    expect(land('jab')).toBe(0);
    expect(focus.last.stale).toBe(true);
    expect(land('roundhouse')).toBeGreaterThan(5);
  });

  it('slows time while held, runs out, and needs someone to aim at', () => {
    const a = ready(), { focus } = a.fight;
    focus.value = FOCUS.full;
    a.step(aimAt(a, 'head'));
    expect(focus.on).toBe(true);
    expect(focus.pace).toBe(FOCUS.pace);
    // Real seconds a full meter lasts.
    let t = 0;
    while (focus.on && t < 5) { a.step(aimAt(a, 'head')); t += 1 / 120; }
    expect(t / FOCUS.pace).toBeGreaterThan(5);
    expect(t / FOCUS.pace).toBeLessThan(9);
    focus.value = FOCUS.full;
    a.step({ focus: true, eye: a.fight.spot(a.mara, 1.6), lookYaw: Math.PI, lookPitch: 0 });
    expect(focus.on).toBe(false);
  });
});

describe('an aimed blow', () => {
  const strike = (part: Part, o: Parameters<typeof arena>[0] = {}) => {
    const a = ready({ gap: 3, ...o });
    a.fight.focus.value = FOCUS.full;
    a.run(0.03, () => aimAt(a, part));
    expect(a.fight.focus.aim?.part).toBe(part);
    a.step(aimAt(a, part, { light: true }));
    a.run(0.6, () => aimAt(a, part));
    return a;
  };
  it('crosses the gap and lands on the head', () => {
    const a = strike('head');
    expect(a.names('hit')).toEqual(['aimHead']);
    expect(a.fight.focus.value).toBeLessThan(FOCUS.full - FOCUS.blow + 1);
  });
  it('empties a hand', () => {
    const a = strike('hand', { holds: ['baton'] });
    expect(a.names('hit')).toEqual(['aimHand']);
    expect(a.thug.held).toBe(null);
    expect(a.thug.sore).toBe(true);
  });
  it('takes a leg away', () => {
    expect(strike('leg').thug.limp).toBe(true);
  });
  it('works with a gun, on each part', () => {
    const shoot = (part: Part) => {
      const a = ready({ gap: 5, hold: 'pistol', holds: ['baton'] });
      a.fight.focus.value = FOCUS.full;
      a.run(0.4, () => aimAt(a, part));
      a.step(aimAt(a, part, { shoot: true }));
      a.run(0.3, () => aimAt(a, part));
      expect(a.names('hit').length, part).toBe(1);
      return a;
    };
    const head = shoot('head'), hand = shoot('hand'), leg = shoot('leg');
    expect(head.thug.health).toBeLessThan(hand.thug.health - 10);
    expect(hand.thug.held).toBe(null);
    expect(leg.thug.limp).toBe(true);
  });
});

describe('finishers with the surroundings', () => {
  const finish = (a: Arena) => {
    a.thug.health = 8;
    (a.fight as unknown as { random: () => number }).random = () => 0.1;
    a.run(0.1);
    a.step({ parry: true, grab: true });
    a.run(0.1);
    const { name } = a.fight.stunt;
    a.run(2.4);
    return name;
  };
  it('use a wall behind him', () => {
    const a = ready({ gap: 1.2, build: wall(0, 1.5, 2.7, 6, 3, 0.4) });
    expect(a.fight.stunt.places().map((p) => p.name)).toEqual(['wall']);
    expect(finish(a)).toBe('wall');
    expect(a.thug.state).toBe('dead');
    for (const p of Object.values(a.thug.ragdoll!.points)) expect(p.p.z).toBeLessThan(2.75);
  });
  it('break a table', () => {
    let set!: Breakables;
    const a = ready({ gap: 1.2, build: (w) => ({ breakables: (set = new Breakables(w, { breakables: [{ kind: 'table', at: [0, 0, 2.55], turn: 0, size: [1.4, 0.76, 0.9] }] } as unknown as StageData)) }) });
    expect(a.fight.stunt.places().map((p) => p.name)).toEqual(['table']);
    expect(finish(a)).toBe('table');
    expect(set.list[0].broken).toBe(true);
    expect(a.thug.state).toBe('dead');
  });
  it('kick him over an edge, and she stays on the roof', () => {
    const a = ready({ gap: 1.2, floor: 2.6, build: () => ({ pit: -6 }) });
    expect(a.fight.stunt.places().map((p) => p.name)).toEqual(['ledge']);
    expect(finish(a)).toBe('ledge');
    expect(a.thug.ragdoll!.points.hips.p.y).toBeLessThan(-1);
    expect(a.mara.y).toBeGreaterThan(-0.1);
    expect(a.fight.knockouts).toBe(1);
  });
  it('end for both when one is torn out, even if she looks at another man by then', () => {
    const a = ready({ gap: 1.2, men: 2 }), { fight, mara, thugs } = a;
    fight.target = fight.foes[0];
    fight.stunt.start('finale', false);
    a.run(0.2);
    fight.target = fight.foes[1];
    mara.enter('hit', 'hitBody');
    a.run(0.1);
    expect(thugs[0].state).not.toBe('duet');
    expect(fight.stunt.name).toBe(null);
    expect(thugs.concat(mara).some((f) => f.state === 'duet')).toBe(false);
  });
  it('are left alone in the open', () => {
    expect(ready({ gap: 1.2 }).fight.stunt.places()).toEqual([]);
  });
});
