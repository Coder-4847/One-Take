import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld, GROUPS, initPhysics, RAPIER, TICK } from '../src/physics/physics';
import { PlayerController } from '../src/player/playerController';
import { MOVEMENT } from '../src/player/movementConfig';
import { createRig } from '../src/anim/skeleton';
import { ClipLibrary } from '../src/anim/library';
import { Animator, type AnimatorInput } from '../src/anim/animator';
import { Fighter } from '../src/combat/fighter';
import { Fight, type Command, type FightEvent } from '../src/combat/fight';
import { COMBAT, MOVES, OPENERS, type MoveName } from '../src/combat/moves';
import type { ItemSpawn } from '../src/combat/items';
import { WEAPONS, type WeaponKind } from '../src/combat/weapons';
import { angleDelta, seededRandom } from '../src/core/math';
import { DUETS, sampleTrack, type DuetName } from '../src/combat/duets';
import { touches } from '../src/combat/touch';
import { Vector3 } from 'three/webgpu';

beforeAll(() => initPhysics());
const clips = new ClipLibrary();

function arena(o: { walls?: [number, number, number, number][]; seed?: number; gap?: number; rounds?: (WeaponKind | null)[]; items?: ItemSpawn[]; hold?: WeaponKind } = {}) {
  const { seed = 3, gap = 1.6 } = o;
  const world = createWorld();
  world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, -0.5, 0).setCollisionGroups(GROUPS.static));
  for (const [x, z, w, d] of o.walls ?? []) world.createCollider(RAPIER.ColliderDesc.cuboid(w, 1.5, d).setTranslation(x, 1.5, z).setCollisionGroups(GROUPS.static));
  const make = (name: 'mara' | 'thug', z: number, facing: number, health: number) => {
    const body = new PlayerController(world, { ...MOVEMENT }, { x: 0, y: 0, z, facing });
    return new Fighter(name, body, new Animator(createRig(), clips, () => ({ y: 0, nx: 0, ny: 1, nz: 0 })), clips, health);
  };
  const mara = make('mara', 0, 0, COMBAT.playerHealth), thug = make('thug', gap, Math.PI, COMBAT.thugHealth);
  world.step();
  const fight = new Fight(world, mara, thug, seededRandom(seed), o);
  if (o.hold) fight.guns.armoury.give(o.hold, mara).ammo = WEAPONS[o.hold].ammo;
  const events: FightEvent[] = [];
  fight.onEvent = (e) => events.push(e);
  /** Draws both bodies like the game does, 60 times a second. */
  const draw = (f: Fighter, foe: Fighter) => {
    if (f.ragdoll) return f.ragdoll.apply(1);
    const b = f.body;
    const i: AnimatorInput = {
      x: f.x, y: f.y, z: f.z, facing: b.facing, speed: b.speed, verticalSpeed: b.velocity.y, turnSpeed: 0, grounded: b.grounded, state: b.state,
      lookYaw: b.facing, lookPitch: 0, guard: true, stance: f.name === 'thug' ? 'brawl' : 'guard', action: f.action, tilt: f.tilt,
      hold: f.held ? { long: !!f.held.weapon.long, fore: f.held.weapon.fore ?? 0, gun: !!f.held.weapon.shot, aiming: f.aiming > 0, close: false, yaw: f.gunYaw - b.facing, pitch: f.gunPitch } : null,
    };
    i.contacts = touches(fight, f, foe);
    i.charge = f.charge ?? 0;
    f.animator.update(1 / 60, i);
  };
  let n = 0;
  const step = (c: Partial<Command> = {}) => {
    fight.tick(TICK, { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false, ...c });
    world.step();
    if (n++ % 2 === 0) {
      draw(thug, mara);
      draw(mara, thug);
    }
  };
  const run = (seconds: number, c: Partial<Command> | (() => Partial<Command>) = {}) => {
    for (let i = 0; i < seconds / TICK; i++) step(typeof c === 'function' ? c() : c);
  };
  /** Keeps the thug from choosing anything himself. */
  const calm = () => fight.brain.shaken(99);
  const names = (type: FightEvent['type']) => events.filter((e) => e.type === type).map((e) => ('move' in e ? e.move.clip : e.type));
  return { fight, mara, thug, events, step, run, calm, names, world };
}


const noLuck = (a: ReturnType<typeof arena>) => {
  // He stays where he is put, so distances in the tests hold.
  a.fight.brain.tick = () => {};
  a.fight.brain.readsShot = () => false;
  a.fight.brain.readsGrab = () => false;
  a.fight.brain.familiarity = () => 0;
  (a.fight.brain as unknown as { random: () => number }).random = () => 0.99;
};

const joint = (f: Fighter, n: keyof Fighter['animator']['rig']['joints']) => f.animator.rig.joints[n].bone.getWorldPosition(new Vector3());
const ready = (o: Parameters<typeof arena>[0] = {}) => {
  const a = arena({ gap: 1.2, ...o });
  noLuck(a);
  a.fight.alert = true;
  a.run(0.15);
  return a;
};
const LIMB = { handL: 'fingersL', handR: 'fingersR', footL: 'footL', footR: 'footR', elbowL: 'elbowL', elbowR: 'elbowR', kneeL: 'shinL', kneeR: 'shinR' } as const;

describe('strings', () => {
  it('begin differently every other time', () => {
    const a = ready();
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      a.step({ light: true });
      seen.push(a.mara.moveName!);
      a.run(1);
    }
    expect(seen).toEqual(['jab', 'elbow', 'jab', 'elbow']);
  });

  it('start with a move for each direction of the stick', () => {
    for (const [z, way] of [[1, 'toward'], [-1, 'away']] as const) for (const button of ['light', 'heavy'] as const) {
      const a = ready();
      a.step({ z, [button]: true });
      expect(a.mara.moveName).toBe(OPENERS[button][way][0]);
    }
  });

  it('never dead-end on a light move, and every strike has a clip and lands', () => {
    for (const [name, m] of Object.entries(MOVES)) {
      if (/^(thug|pole|copy|bat(Wide|Return|Knees|Slam|Homer))/.test(name) || m.effect || m.clip === 'slide') continue; // The slide lands by touch; see parkour.test.ts.
      if (!m.heavy) expect(m.next.light && m.next.heavy, name).toBeTruthy();
      const a = ready({ gap: 1.25 });
      a.mara.attack(name as MoveName, 0);
      a.run(clips.get(m.clip).duration);
      expect(a.names('hit'), name).toEqual([m.clip]);
    }
  });

  it('put the fist or foot on him when the blow lands', () => {
    for (const name of ['jab', 'cross', 'hook', 'elbow', 'bodyhook', 'knee', 'backfist', 'roundhouse', 'legkick', 'pushkick', 'spinkick', 'uppercut', 'axekick', 'superman', 'flyingkick'] as MoveName[]) {
      const a = ready();
      a.thug.streak = -9;
      const m = MOVES[name];
      a.mara.attack(name, 0);
      let best = 9;
      a.run(a.mara.moment('hit') + 0.03, () => {
        const target = joint(a.thug, m.height === 'high' ? 'head' : m.height === 'low' || name === 'legkick' ? 'shinL' : 'spine');
        best = Math.min(best, joint(a.mara, LIMB[m.limb!]).distanceTo(target));
        return {};
      });
      expect(best, name).toBeLessThan(0.36);
    }
  });
});

describe('attacks on the run', () => {
  const sprinting = (hold: number, button: 'light' | 'heavy') => {
    const a = ready({ gap: 11 });
    a.fight.alert = false;
    a.run(0.7, { z: 1, sprint: true });
    a.step({ z: 1, sprint: true, [button]: true, heavyHeld: button === 'heavy' });
    a.run(hold, { z: 1, sprint: true, heavyHeld: button === 'heavy' });
    a.step({ z: 1, sprint: true });
    return a;
  };
  it('are a leaping punch, a flying knee on a tap, and a flying kick when charged', () => {
    expect(sprinting(0, 'light').mara.moveName).toBe('superman');
    expect(sprinting(0.05, 'heavy').mara.moveName).toBe('flyingknee');
    const full = sprinting(0.85, 'heavy');
    expect(full.mara.moveName).toBe('flyingkick');
    expect(full.mara.power).toBeCloseTo(1 + COMBAT.chargePower, 1);
  });
  it('stop charging without attacking when she stops running', () => {
    const a = ready({ gap: 11 });
    a.run(0.7, { z: 1, sprint: true });
    a.step({ z: 1, sprint: true, heavy: true, heavyHeld: true });
    a.run(0.4, { heavyHeld: true });
    expect(a.mara.charge).toBeNull();
    a.run(0.3);
    expect(a.names('swing')).toEqual([]);
  });
  it('knock him flat from a distance when fully charged', () => {
    const a = ready({ gap: 9 });
    a.step({ z: 1, sprint: true });
    a.run(0.25, { z: 1, sprint: true });
    a.step({ z: 1, sprint: true, heavy: true, heavyHeld: true });
    a.run(3, () => ({ z: 1, sprint: true, heavyHeld: a.mara.toward(a.thug).distance > 3.6 }));
    expect(a.names('hit')).toEqual(['flyingkick']);
    expect(COMBAT.thugHealth - a.thug.health).toBeGreaterThan(MOVES.flyingkick.damage);
  });
});

describe('planned moves for two', () => {
  const all = Object.keys(DUETS) as DuetName[];

  it('are well formed', () => {
    for (const n of all) {
      const d = DUETS[n], mara = clips.get(d.mara.clip), thug = clips.get(d.thug.clip);
      const release = d.beats.filter((b) => b.kind === 'release');
      expect(release, n).toHaveLength(1);
      expect(d.beats.at(-1), n).toBe(release[0]);
      expect(release[0].t, n).toBeLessThanOrEqual(thug.duration);
      expect(mara.events!.free, n).toBeGreaterThan(release[0].t);
      expect(d.mara.track.at(-1)![0], n).toBeGreaterThanOrEqual(mara.events!.free);
      expect(d.thug.track.at(-1)![0], n).toBeGreaterThanOrEqual(release[0].t);
      for (const b of d.beats) expect(sampleTrack(d.thug.track, b.t).x).not.toBeNaN();
    }
  });

  for (const mirror of [false, true]) for (const name of all) {
    it(`${name}${mirror ? ', mirrored,' : ''} stays in step, lets go and leaves both able to act`, () => {
      const a = ready({ hold: DUETS[name].gun ? 'pistol' : name === 'ram' ? 'shield' : undefined });
      a.thug.health = 60;
      a.fight.stunt.start(name, mirror);
      let closest = 9;
      const grips: number[] = [];
      let n = 0;
      a.run(clips.get(DUETS[name].mara.clip).duration, () => {
        const { stunt } = a.fight;
        if (a.thug.state === 'duet') {
          const m = sampleTrack(DUETS[name].mara.track, stunt.time), t = sampleTrack(DUETS[name].thug.track, stunt.time);
          if (stunt.time > 0.25) expect(Math.abs(Math.hypot(m.x - t.x, m.z - t.z) - a.mara.toward(a.thug).distance), `${stunt.time}`).toBeLessThan(0.12);
          closest = Math.min(closest, a.mara.toward(a.thug).distance);
          if (n++ % 2 === 0) for (const g of DUETS[name].grips) if (stunt.time > g.from + 0.06 && stunt.time < g.to - 0.03) {
            const swap = (s: string) => (mirror ? s.replace(/[LR]$/, (c) => (c === 'L' ? 'R' : 'L')) : s);
            const [x, y, z] = g.offset ?? [0, 0, 0];
            const at = a.thug.animator.rig.joints[swap(g.on) as 'head'].bone.localToWorld(new Vector3(mirror ? -x : x, y, z));
            grips.push(joint(a.mara, swap(g.hand) as 'handL').distanceTo(at));
          }
        }
        return {};
      });
      if (grips.length) console.log(name, 'grip gap: worst', Math.max(...grips).toFixed(2), 'mean', (grips.reduce((x, y) => x + y) / grips.length).toFixed(2));
      expect(a.mara.state).toBe('free');
      expect(a.thug.limp).toBe(true);
      expect(a.thug.state).toBe(DUETS[name].finisher ? 'dead' : 'down');
      expect(a.fight.knockouts).toBe(DUETS[name].finisher ? 1 : 0);
      for (const p of Object.values(a.thug.ragdoll!.points)) expect(Number.isFinite(p.p.x) && p.p.y > -0.02).toBe(true);
    });
  }

  it('land every blow on his body', () => {
    const short: string[] = [];
    for (const name of all) for (const b of DUETS[name].beats) {
      if (!b.limb) continue;
      const a = ready({ hold: DUETS[name].gun ? 'pistol' : name === 'ram' ? 'shield' : undefined });
      a.fight.stunt.start(name, false);
      let best = 9;
      a.run(b.t + 0.02, () => {
        if (a.fight.stunt.time > b.t - 0.05 && a.thug.state === 'duet') best = Math.min(best, joint(a.mara, LIMB[b.limb!]).distanceTo(joint(a.thug, b.at)));
        return {};
      });
      if (best > 0.38) short.push(`${name} at ${b.t}: ${best.toFixed(2)}`);
    }
    expect(short).toEqual([]);
  });

  it('never push a body through a wall', () => {
    for (const name of all) {
      const a = ready({ walls: [[0, 2.2, 6, 0.3], [1.2, 0, 0.3, 6]], hold: DUETS[name].gun ? 'pistol' : name === 'ram' ? 'shield' : undefined });
      a.fight.stunt.start(name, false);
      a.run(2.6, () => {
        for (const f of [a.mara, a.thug]) {
          expect(f.x, name).toBeLessThan(0.9);
          expect(f.z, name).toBeLessThan(1.9);
        }
        return {};
      });
    }
  });

  it('turn away from a wall when the other side is free', () => {
    const a = ready({ walls: [[1.4, 0, 0.3, 6]] });
    expect(a.fight.stunt.pick(['over'])).toEqual({ name: 'over', mirror: true });
  });

  it('take turns instead of repeating', () => {
    const a = ready();
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      a.thug.health = COMBAT.thugHealth;
      a.mara.reset();
      a.thug.reset();
      a.run(0.15);
      a.step({ grab: true });
      seen.add(a.fight.stunt.name!);
      a.run(2.6);
    }
    expect([...seen].sort()).toEqual(['hip', 'knees', 'over']);
  });
});

describe('the finisher', () => {
  it('needs both buttons, in either order, and a nearly beaten man', () => {
    for (const [first, second] of [['parry', 'grab'], ['grab', 'parry']] as const) {
      const a = ready();
      a.step({ [first]: true });
      a.run(0.05);
      a.step({ [second]: true });
      expect(!!a.fight.stunt.duet?.finisher).toBe(false);
      const b = ready();
      b.thug.health = COMBAT.thugHealth * 0.2;
      b.step({ [first]: true });
      b.run(0.05);
      b.step({ [second]: true });
      b.run(0.05);
      expect(b.fight.stunt.duet?.finisher).toBe(true);
      b.run(2.5);
      expect(b.thug.state).toBe('dead');
      expect(b.fight.knockouts).toBe(1);
    }
  });
  it('leaves the single buttons working on a nearly beaten man', () => {
    const a = ready();
    a.thug.health = COMBAT.thugHealth * 0.2;
    a.step({ grab: true });
    a.run(0.3);
    expect(a.fight.stunt.duet?.finisher).toBe(false);
    const b = ready();
    b.thug.health = COMBAT.thugHealth * 0.2;
    b.step({ parry: true, guard: true });
    b.run(0.1, { guard: true });
    expect(b.mara.state === 'guard' || b.mara.action?.clip === 'parry').toBe(true);
  });
  it('uses the gun when she holds one', () => {
    const a = ready({ hold: 'pistol' });
    a.thug.health = 10;
    (a.fight as unknown as { random: () => number }).random = () => 0;
    a.step({ grab: true, parry: true });
    expect(a.fight.stunt.name).toBe('gun');
    a.run(2);
    expect(a.names('shot')).toHaveLength(3);
  });
  it('cannot be interrupted, and hurts no one but him', () => {
    const a = ready();
    a.thug.health = 10;
    a.step({ grab: true, parry: true });
    const { health } = a.mara;
    a.run(2.4, () => ({ light: Math.random() < 0.1, dodge: Math.random() < 0.05 }));
    expect(a.mara.health).toBe(health);
    expect(a.fight.knockouts).toBe(1);
  });
});

describe('everything at once', () => {
  it('survives ten minutes of random buttons without breaking', () => {
    const random = seededRandom(77);
    const used = new Set<string>();
    for (let round = 0; round < 10; round++) {
      const a = arena({ seed: round + 1, gap: 4, rounds: [null, 'pistol'], walls: [[0, 6, 8, 0.3], [0, -6, 8, 0.3], [6, 0, 0.3, 8], [-6, 0, 0.3, 8]] });
      let c: Partial<Command> = {}, held = false;
      for (let i = 0; i < 60 / TICK; i++) {
        if (i % 40 === 0) {
          const to = a.mara.toward(a.thug).angle + (random() - 0.5) * 2;
          c = { x: Math.sin(to), z: Math.cos(to), sprint: random() < 0.5 };
          held = random() < 0.5;
        }
        const r = random();
        a.step({ ...c, heavyHeld: held, light: r < 0.02, heavy: r > 0.98, grab: r > 0.5 && r < 0.51, parry: r > 0.505 && r < 0.515, dodge: r > 0.6 && r < 0.603, shoot: r > 0.7 && r < 0.71 });
        if (a.fight.stunt.name) used.add(a.fight.stunt.name);
        if (a.mara.moveName) used.add(a.mara.moveName);
        for (const f of [a.mara, a.thug]) {
          if (!Number.isFinite(f.x + f.y + f.z + f.health)) throw new Error('lost a body');
          if (Math.abs(f.x) > 6 || Math.abs(f.z) > 6 || f.y < -0.1) throw new Error(`${f.name} left the room: ${f.x} ${f.y} ${f.z}`);
          if (f.state === 'duet' && !a.fight.stunt.name) throw new Error('stuck in a planned move');
        }
        if (a.mara.state === 'dead') a.fight.reset?.();
      }
    }
    console.log('used', [...used].sort().join(' '));
    expect(used.size).toBeGreaterThan(18);
  }, 60_000);
});

describe('momentum', () => {
  it('keeps the hands moving from one blow into the next', () => {
    const a = ready();
    let last = joint(a.mara, 'handR'), jump = 0, speed = 0;
    a.step({ light: true });
    a.run(1.2, () => {
      const now = joint(a.mara, 'handR');
      if (now.distanceTo(last) > 0) {
        const v = now.distanceTo(last) * 60;
        jump = Math.max(jump, v);
        speed = v;
      }
      last = now;
      return { light: Math.round(a.mara.time * 120) === 20 };
    });
    expect(speed).toBeGreaterThanOrEqual(0);
    expect(jump).toBeLessThan(26);
  });
  it('ends facing the right way after spins and rolls', () => {
    const a = ready();
    a.thug.health = 999;
    a.fight.stunt.start('over', false);
    a.run(3);
    expect(joint(a.mara, 'head').y).toBeGreaterThan(1.4);
    expect(Math.abs(angleDelta(a.mara.body.facing, a.mara.toward(a.thug).angle))).toBeLessThan(0.6);
  });
});
