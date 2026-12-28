import { beforeAll, describe, expect, it } from 'vitest';
import { ClipLibrary } from '../src/anim/library';
import { createRig } from '../src/anim/skeleton';
import { Animator } from '../src/anim/animator';
import { Fight, type Command, type FightEvent } from '../src/combat/fight';
import { Fighter } from '../src/combat/fighter';
import { COMBAT } from '../src/combat/moves';
import { seededRandom } from '../src/core/math';
import { createFloorProbe, createWorld, initPhysics, TICK } from '../src/physics/physics';
import { MOVEMENT } from '../src/player/movementConfig';
import type { ParkourKind } from '../src/player/parkour';
import { PlayerController } from '../src/player/playerController';
import { buildColliders } from '../src/world/stageGeometry';
import { ROOFTOPS } from '../src/world/rooftops';
import type { Piece, StageData } from '../src/world/stageTypes';

beforeAll(() => initPhysics());

const flat = (pieces: Piece[], more: Partial<StageData> = {}): StageData => ({
  name: 'test', spawn: { at: [0, 0, 0], facing: 0 }, opponent: { at: [0, 0, 30], facing: 180 }, bounds: { halfX: 40, halfZ: 40, height: 30 },
  pieces, props: [], items: [], labels: [], tape: [], ...more,
});

function runner(stage: StageData, seed = 3) {
  const world = createWorld(), clips = new ClipLibrary();
  buildColliders(world, stage);
  const make = (name: 'mara' | 'thug', at: StageData['spawn'], health: number) => {
    const body = new PlayerController(world, name === 'mara' ? { ...MOVEMENT } : { ...MOVEMENT, runSpeed: 4.4, strafeSpeed: 1.9 }, { x: at.at[0], y: at.at[1], z: at.at[2], facing: (at.facing * Math.PI) / 180 });
    return new Fighter(name, body, new Animator(createRig(), clips, createFloorProbe(world, body.collider)), clips, health);
  };
  const mara = make('mara', stage.spawn, 100), thug = make('thug', stage.opponent, COMBAT.thugHealth);
  world.step();
  const fight = new Fight(world, mara, thug, seededRandom(seed), { items: stage.items, zips: stage.zips, posts: stage.posts, pit: stage.pit });
  if (stage.posts) fight.reset();
  const done: ParkourKind[] = [], events: FightEvent[] = [];
  fight.parkour.onMove = (k) => done.push(k);
  fight.onEvent = (e) => events.push(e);
  const step = (c: Partial<Command> = {}) => {
    fight.tick(TICK, { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false, ...c });
    world.step();
  };
  const run = (seconds: number, c: Partial<Command> | (() => Partial<Command>), each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / TICK); i++) { step(typeof c === 'function' ? c() : c); each?.(); }
  };
  return { world, fight, mara, thug, done, events, step, run };
}
const box = (at: [number, number, number], size: [number, number, number]): Piece => ({ kind: 'box', at, size, color: 0 });
const SPRINT = { z: 1, sprint: true };

describe('parkour moves', () => {
  it('vaults a low wall at full speed without a press', () => {
    const r = runner(flat([box([0, 0, 9], [8, 1, 0.4])]));
    r.fight.active = false;
    let slow = 9;
    r.run(2.4, SPRINT, () => { if (r.mara.z > 6 && r.mara.z < 12) slow = Math.min(slow, r.mara.body.speed); });
    expect(r.done).toEqual(['vault']);
    expect(r.mara.z).toBeGreaterThan(12);
    expect(slow).toBeGreaterThan(6);
  });
  it('mounts something deep, and climbs or runs up what is high', () => {
    for (const [height, kind] of [[1.1, 'mount'], [2.3, 'climb'], [3.7, 'runup']] as const) {
      const r = runner(flat([box([0, 0, 28], [8, height, 40])]));
      r.fight.active = false;
      let pressed = false;
      r.run(3, () => { const near = r.mara.z > 6.6 && !pressed; if (near) pressed = true; return { z: 1, sprint: true, jump: near }; });
      expect(r.done[0], `${height}`).toBe(kind);
      expect(r.mara.y, `${height}`).toBeCloseTo(height, 1);
      expect(r.mara.state).toBe('free');
    }
  });
  it('hangs from an edge until told what to do', () => {
    const r = runner(flat([box([0, 0, 12], [8, 2.5, 8])]));
    r.fight.active = false;
    let pressed = false;
    r.run(1.6, () => { const near = r.mara.z > 6.9 && !pressed; if (near) pressed = true; return pressed && !near ? {} : { z: 1, sprint: true, jump: near }; });
    expect(r.fight.parkour.kind).toBe('hang');
    r.run(1, { z: 1 });
    expect(r.mara.y).toBeCloseTo(2.5, 1);
  });
  it('slides under a beam and only stands up behind it', () => {
    const r = runner(flat([box([0, 1.08, 10], [8, 1.4, 1.2])]));
    r.fight.active = false;
    r.run(2.2, SPRINT);
    expect(r.done).toEqual(['slide']);
    expect(r.mara.z).toBeGreaterThan(12);
    expect(r.mara.body.grounded).toBe(true);
  });
  it('runs along a wall over a gap she could never jump, and kicks off it', () => {
    const far = runner(flat([box([0, 0, 0], [6, 5, 20]), box([0, 0, 23], [6, 5, 10]), box([3.4, 0, 14], [0.8, 14, 30])], { spawn: { at: [2.2, 5, 0], facing: 0 }, pit: 1 }));
    far.fight.active = false;
    let pressed = false;
    far.run(3, () => { const near = far.mara.z > 9.3 && !pressed; if (near) pressed = true; return { x: 0.2, z: 1, sprint: true, jump: near, jumpHeld: true }; });
    expect(far.done).toContain('wallrun');
    expect(far.mara.y).toBeCloseTo(5, 1);
    expect(far.mara.z).toBeGreaterThan(18);

    const off = runner(flat([box([0, 0, 0], [6, 5, 20]), box([3.4, 0, 14], [0.8, 14, 30]), box([-4, 0, 17], [6, 5, 8])], { spawn: { at: [2.2, 5, 0], facing: 0 }, pit: 1 }));
    off.fight.active = false;
    let first = false, second = false;
    off.run(3, () => {
      const jump = (off.mara.z > 9.3 && !first && (first = true)) || (off.fight.parkour.kind === 'wallrun' && off.mara.z > 13 && !second && (second = true));
      return { x: second ? -0.7 : 0.2, z: second ? 0.7 : 1, sprint: true, jump: !!jump, jumpHeld: true };
    });
    expect(off.done).toContain('walljump');
    expect(off.mara.x).toBeLessThan(-0.9);
    expect(off.mara.y).toBeCloseTo(5, 1);
  });
  it('rolls out of a high fall and keeps running', () => {
    const r = runner(flat([box([0, 0, 0], [6, 4, 10])], { spawn: { at: [0, 4, 0], facing: 0 } }));
    r.fight.active = false;
    let slow = 9;
    r.run(2.6, SPRINT, () => { if (r.mara.y < 0.1) slow = Math.min(slow, r.mara.body.speed); });
    expect(r.done).toEqual(['roll']);
    expect(slow).toBeGreaterThan(5);
  });
  it('rides a line down and flies on from its end', () => {
    const r = runner(flat([box([0, 0, 0], [6, 6, 6])], { spawn: { at: [0, 6, 1.5], facing: 0 }, zips: [{ from: [0, 8.3, 2.4], to: [0, 3.2, 22] }] }));
    r.fight.active = false;
    let fast = 0, pressed = false;
    r.run(4, () => { const grab = !pressed; pressed = true; return { z: 1, grab }; }, () => { fast = Math.max(fast, r.mara.body.speed); });
    expect(r.done[0]).toBe('zip');
    expect(fast).toBeGreaterThan(10);
    expect(r.mara.z).toBeGreaterThan(22);
    expect(r.mara.y).toBeCloseTo(0, 1);
  });
  it('never moves her through anything, and never jerks', () => {
    const r = runner(flat([box([0, 0, 9], [8, 1, 0.4]), box([0, 1.08, 15], [8, 1.4, 1.2]), box([0, 0, 30], [8, 2.3, 20])]));
    r.fight.active = false;
    let old = { ...r.mara.body.velocity }, jerk = 0, pressed = false;
    r.run(5, () => { const near = r.mara.z > 18.7 && !pressed; if (near) pressed = true; return { z: 1, sprint: true, jump: near }; }, () => {
      const v = r.mara.body.velocity;
      jerk = Math.max(jerk, Math.hypot(v.x - old.x, v.z - old.z));
      old = { ...v };
    });
    expect(r.done).toEqual(['vault', 'slide', 'climb']);
    expect(jerk).toBeLessThan(6.5);
  });
});

describe('parkour into a fight', () => {
  it('takes his legs away in a slide', () => {
    const r = runner(flat([], { opponent: { at: [0, 0, 9], facing: 180 } }));
    r.fight.brain.tick = () => {};
    let pressed = false;
    r.run(2, () => { const slide = r.mara.z > 5 && !pressed; if (slide) pressed = true; return { z: 1, sprint: !r.done.length, slide, slideHeld: true }; });
    expect(r.events.some((e) => e.type === 'hit' && e.move.clip === 'slide')).toBe(true);
  });
  it('dives onto him from a roof', () => {
    for (const gap of [3, 4.5, 6]) {
      const r = runner(flat([box([0, 0, 0], [6, 3.4, 6])], { spawn: { at: [0, 3.4, 0], facing: 0 }, opponent: { at: [0, 0, 4 + gap], facing: 180 } }));
      r.fight.brain.tick = () => {};
      let pressed = false;
      r.run(2.2, () => { const light = r.mara.z > 4 && !r.mara.body.grounded && !pressed; if (light) pressed = true; return { z: 1, sprint: true, light }; });
      expect(r.events.some((e) => e.type === 'hit' && e.move.clip === 'divekick'), `${gap} m`).toBe(true);
    }
  });
  it('shoots during a slide, a wall run and on a line, but not in a vault', () => {
    const r = runner(flat([]));
    for (const [kind, can] of [['slide', true], ['wallrun', true], ['zip', true], ['vault', false], ['climb', false]] as const) {
      r.fight.parkour.kind = kind;
      expect(r.fight.parkour.handFree).toBe(can);
    }
  });
  it('counts a man kicked off the roof as beaten, and puts her back if she falls', () => {
    const r = runner(flat([box([0, 0, 0], [6, 6, 20])], { spawn: { at: [0, 6, 0], facing: 0 }, opponent: { at: [0, 6, 9], facing: 180 }, pit: 3 }));
    r.fight.throwDown(r.thug, { ...r.fight.brain && { damage: 0 }, push: 8, lift: 2, height: 'mid' } as never, 0);
    r.run(2.5, {});
    expect(r.thug.state).toBe('dead');
    const health = r.mara.health;
    r.run(3, { x: 1, sprint: true });
    expect(r.mara.y).toBeGreaterThan(5);
    expect(r.mara.health).toBeLessThan(health);
  });
});

describe('market rooftops', () => {
  /** Where to run, and where to press jump or grab on the way. */
  const LINE: { x: number; z: number; jump?: boolean; grab?: boolean; kick?: boolean }[] = [
    { x: -11.5, z: 24.6, jump: true }, { x: -11.5, z: 7.6, jump: true }, { x: -14, z: 0 }, { x: -16.2, z: -7.3, jump: true }, { x: -14, z: -19 }, { x: -7.1, z: -21.9, grab: true },
    { x: 11, z: 8.6, jump: true }, { x: 13.4, z: 16 }, { x: 14.9, z: 20.6, jump: true }, { x: 12, z: 31 }, { x: 11, z: 36 },
  ];
  it('can be run from start to end in one flow', () => {
    const r = runner(ROOFTOPS);
    r.fight.active = false;
    let i = 0, seconds = 0, falls = 0;
    r.fight.falls!.onFall = () => falls++;
    const trace: string[] = [];
    while (i < LINE.length && seconds < 60) {
      const t = LINE[i], dx = t.x - r.mara.x, dz = t.z - r.mara.z, d = Math.hypot(dx, dz);
      const there = d < 0.75 && !r.fight.parkour.active;
      r.step({ x: dx / d, z: dz / d, sprint: true, jump: there && t.jump, jumpHeld: true, grab: there && t.grab });
      if (there) { i++; trace.push(`${i}@${seconds.toFixed(1)}s links ${r.fight.parkour.links}`); }
      seconds += TICK;
    }
    console.log(`route ${seconds.toFixed(1)} s, falls ${falls}, best flow ${r.fight.parkour.best}: ${r.done.join(' ')}\n${trace.join(', ')} at ${r.mara.x.toFixed(1)} ${r.mara.y.toFixed(1)} ${r.mara.z.toFixed(1)}`);
    expect(i).toBe(LINE.length);
    expect(falls).toBe(0);
    expect(new Set(r.done).size).toBeGreaterThanOrEqual(6);
    expect(r.fight.parkour.best).toBeGreaterThanOrEqual(5);
  });
  it('lets her run right past a man who has seen her', () => {
    const r = runner(ROOFTOPS);
    let i = 0, seconds = 0, seen = false;
    while (i < 6 && seconds < 30) {
      const t = LINE[i], dx = t.x - r.mara.x, dz = t.z - r.mara.z, d = Math.hypot(dx, dz), there = d < 0.75 && !r.fight.parkour.active;
      r.mara.health = 100;
      r.step({ x: dx / d, z: dz / d, sprint: true, jump: there && t.jump, jumpHeld: true });
      seen ||= r.fight.alert;
      if (there) i++;
      seconds += TICK;
    }
    expect(seen).toBe(true);
    expect(i).toBe(6);
    expect(r.fight.take!.index).toBe(1);
  });
  it('lets her leave a man behind and meet the next one', () => {
    const r = runner(ROOFTOPS);
    const next = ROOFTOPS.posts![1];
    for (let k = 0; k < 2; k++) r.mara.body.place(next.at[0], next.at[1], next.at[2] + 5, Math.PI);
    r.run(4, {}, () => { r.mara.health = 100; });
    expect(r.fight.take!.index).toBe(1);
    expect(r.thug.y).toBeCloseTo(next.at[1], 0);
    expect(r.fight.take!.won).toBe(false);
  });
  it('keeps every man on his own roof while he fights', () => {
    for (const [i, post] of ROOFTOPS.posts!.entries()) {
      const r = runner(ROOFTOPS, i + 5);
      r.fight.take!.index = i;
      (r.fight as unknown as { cast: (d: null) => void }).cast(null);
      const [x0, z0, x1, z1] = post.area;
      for (let k = 0; k < 2; k++) r.mara.body.place(post.at[0], post.at[1], post.at[2] + (post.facing ? -3 : 3), 0);
      let out = 0, t = 0;
      r.run(12, () => {
        t += TICK;
        r.mara.health = 100;
        return { x: Math.sin(t * 0.9) * 0.6, z: Math.cos(t * 0.7) * 0.6 };
      }, () => {
        const { x, z } = r.thug;
        out = Math.max(out, x0 - x, x - x1, z0 - z, z - z1);
      });
      expect(out, `post ${i}`).toBeLessThan(1);
      expect(r.thug.y).toBeCloseTo(post.at[1], 0);
    }
  });
});
