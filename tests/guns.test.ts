import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld, GROUPS, initPhysics, RAPIER, TICK } from '../src/physics/physics';
import { PlayerController } from '../src/player/playerController';
import { MOVEMENT } from '../src/player/movementConfig';
import { createRig } from '../src/anim/skeleton';
import { ClipLibrary } from '../src/anim/library';
import { Animator, type AnimatorInput } from '../src/anim/animator';
import { Fighter } from '../src/combat/fighter';
import { Fight, type Command, type FightEvent } from '../src/combat/fight';
import { COMBAT, MOVES } from '../src/combat/moves';
import type { ItemSpawn } from '../src/combat/items';
import { WEAPONS, type WeaponKind } from '../src/combat/weapons';
import { seededRandom } from '../src/core/math';

beforeAll(() => initPhysics());
const clips = new ClipLibrary();

function arena(o: { seed?: number; gap?: number; rounds?: (WeaponKind | null)[]; items?: ItemSpawn[]; hold?: WeaponKind } = {}) {
  const { seed = 3, gap = 1.6 } = o;
  const world = createWorld();
  world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, -0.5, 0).setCollisionGroups(GROUPS.static));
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
  const draw = (f: Fighter) => {
    if (f.ragdoll) return f.ragdoll.apply(1);
    const b = f.body;
    const i: AnimatorInput = {
      x: f.x, y: f.y, z: f.z, facing: b.facing, speed: b.speed, verticalSpeed: b.velocity.y, turnSpeed: 0, grounded: b.grounded, state: b.state,
      lookYaw: b.facing, lookPitch: 0, guard: true, stance: f.name === 'thug' ? 'brawl' : 'guard', action: f.action, tilt: f.tilt,
      hold: f.held ? { long: !!f.held.weapon.long, fore: f.held.weapon.fore ?? 0, gun: !!f.held.weapon.shot, aiming: f.aiming > 0, close: false, yaw: f.gunYaw - b.facing, pitch: f.gunPitch } : null,
    };
    f.animator.update(1 / 60, i);
  };
  let n = 0;
  const step = (c: Partial<Command> = {}) => {
    fight.tick(TICK, { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false, ...c });
    world.step();
    if (n++ % 2 === 0) [mara, thug].forEach(draw);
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

describe('shooting', () => {
  it('fires within a tenth of a second, uses a round and hurts less from far away', () => {
    const damage = (gap: number) => {
      const a = arena({ gap, hold: 'pistol' });
      noLuck(a);
      a.fight.alert = true;
      a.step({ shoot: true });
      a.run(0.1);
      expect(a.names('shot')).toHaveLength(1);
      expect(a.mara.held!.ammo).toBe(WEAPONS.pistol.ammo - 1);
      return COMBAT.thugHealth - a.thug.health;
    };
    const close = damage(1.4), far = damage(8);
    expect(close).toBeGreaterThan(far * 1.8);
    expect(far).toBeGreaterThan(5);
  });

  it('does not go through walls, and pushes what it hits', () => {
    const a = arena({ gap: 5, hold: 'pistol' });
    noLuck(a);
    a.world.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, 0.1).setTranslation(0, 1, 2.5).setCollisionGroups(GROUPS.static));
    const box = a.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1.35, 1.6));
    a.world.createCollider(RAPIER.ColliderDesc.cuboid(0.3, 0.3, 0.3).setDensity(14).setCollisionGroups(GROUPS.prop), box);
    a.step();
    a.step({ shoot: true });
    a.run(0.15);
    expect(a.names('shot')).toHaveLength(1);
    expect(a.thug.health).toBe(COMBAT.thugHealth);
    expect(box.linvel().z).toBeGreaterThan(0.2);
  });

  it('holds down an automatic, but not a pistol', () => {
    for (const [kind, least, most] of [['smg', 8, 13], ['pistol', 1, 1]] as const) {
      const a = arena({ gap: 6, hold: kind });
      noLuck(a);
      a.step({ shoot: true, shootHeld: true });
      a.run(1, { shootHeld: true });
      expect(a.names('shot').length, kind).toBeGreaterThanOrEqual(least);
      expect(a.names('shot').length, kind).toBeLessThanOrEqual(most);
    }
  });

  it('works in the middle of a dodge and on the run', () => {
    const a = arena({ gap: 3, hold: 'pistol' });
    noLuck(a);
    a.fight.alert = true;
    a.step({ dodge: true, x: 1 });
    a.run(0.08);
    a.step({ shoot: true, x: 1 });
    a.run(0.1, { x: 1 });
    expect(a.mara.state).toBe('dodge');
    expect(a.names('shot')).toHaveLength(1);

    // He is off to her side, so she keeps running and only twists.
    const b = arena({ gap: 12, hold: 'pistol' });
    noLuck(b);
    b.thug.body.place(12, 0, 8, Math.PI);
    b.run(0.7, { x: 1, sprint: true });
    const speed = b.mara.body.speed;
    b.step({ shoot: true, x: 1, sprint: true, lookYaw: 0 });
    b.run(0.3, { x: 1, sprint: true, lookYaw: 0 });
    expect(b.names('shot')).toHaveLength(1);
    expect(b.mara.body.speed).toBeGreaterThan(speed * 0.97);
  });
});

describe('gun to fist', () => {
  /** Plays buttons, each pressed as soon as the fight takes it, and returns the gaps between blows. */
  function flow(keys: string, hold: WeaponKind, expected = keys.length) {
    const a = arena({ gap: 1.4, hold });
    noLuck(a);
    a.thug.health = 9999;
    a.fight.alert = true;
    a.run(0.2);
    const press = { L: 'light', H: 'heavy', S: 'shoot', E: 'grab' } as const;
    const blows: { t: number; what: string }[] = [];
    let idle = 0, i = 0, n = a.events.length, wait = 0;
    for (let k = 0; k < 5 / TICK && blows.length < expected; k++) {
      const c: Partial<Command> = {};
      if (i < keys.length && wait <= 0) {
        c[press[keys[i] as keyof typeof press]] = true;
        i++;
        wait = 99;
      }
      a.step(c);
      wait -= TICK;
      for (; n < a.events.length; n++) {
        const e = a.events[n];
        if ((e.type === 'hit' && e.who === a.thug)) {
          blows.push({ t: k * TICK, what: 'move' in e ? e.move.clip : '' });
          wait = 0;
        }
      }
      // Standing still with nothing going on, between the first blow and the last.
      if (blows.length && blows.length < expected && a.mara.state === 'free' && a.mara.aiming === 0) idle += TICK;
    }
    return { a, blows, idle, gaps: blows.slice(1).map((b, k) => +(b.t - blows[k].t).toFixed(2)) };
  }

  for (const [keys, hold] of [['LSLS', 'pistol'], ['LLSH', 'pistol'], ['SLSLS', 'pistol'], ['HSL', 'pistol'], ['LSL', 'shotgun'], ['LSSL', 'smg']] as [string, WeaponKind][]) {
    it(`${keys} with a ${hold} never leaves her standing idle`, () => {
      // A shotgun up close takes him off his feet, so the string ends there.
      const expected = hold === 'shotgun' ? 2 : keys.length;
      const { blows, idle, gaps } = flow(keys, hold, expected);
      expect(blows, JSON.stringify(blows)).toHaveLength(expected);
      expect(idle).toBe(0);
      expect(Math.max(...gaps), gaps.join()).toBeLessThan(0.42);
    });
  }

  it('a shot in the middle keeps the string going', () => {
    const { blows } = flow('LSLSH', 'pistol');
    expect(blows.map((b) => b.what)).toEqual(['jab', 'thugAim', 'cross', 'thugAim', 'uppercut']);
  });
});

describe('hands', () => {
  it('throws an empty gun with the same button, which staggers him and bounces up to be caught', () => {
    const a = arena({ gap: 3, hold: 'pistol' });
    noLuck(a);
    a.fight.alert = true;
    a.mara.held!.ammo = 0;
    a.step({ shoot: true });
    for (let i = 0; i < 0.6 / TICK && !a.names('hit').length; i++) a.step();
    expect(a.names('hit')).toEqual(['toss']);
    expect(a.thug.state).toBe('hit');
    expect(a.mara.held).toBeNull();
    const gun = a.fight.guns.armoury.items[0];
    a.run(0.15);
    expect(gun.state).toBe('air');
    expect(gun.p.y).toBeGreaterThan(1.5);
  });

  it('disarms him while he aims, and the gun fires at once', () => {
    const a = arena({ rounds: ['pistol'] });
    noLuck(a);
    a.fight.alert = true;
    a.run(0.2);
    a.fight.sendThug('thugShoot');
    a.run(0.5);
    a.step({ grab: true });
    a.run(0.16);
    expect(a.mara.held?.kind).toBe('pistol');
    expect(a.thug.held).toBeNull();
    a.step({ shoot: true });
    a.run(0.3);
    expect(a.events.filter((e) => e.type === 'shot').map((e) => e.who.name)).toEqual(['mara']);
    expect(a.mara.health).toBe(COMBAT.playerHealth);
    expect(a.thug.health).toBeLessThan(COMBAT.thugHealth);
  });

  it('a close parry knocks the gun into the air, and she catches it', () => {
    const a = arena({ rounds: ['pistol'] });
    noLuck(a);
    a.fight.alert = true;
    a.run(0.2);
    a.fight.sendThug('thugShoot');
    a.run(a.thug.moment('hit') - 0.1);
    a.step({ parry: true, guard: true });
    a.run(0.14, { guard: true });
    expect(a.names('parry')).toHaveLength(1);
    expect(a.names('pop')).toHaveLength(1);
    a.run(0.25);
    expect(a.fight.guns.choice()?.kind).toBe('catch');
    a.step({ grab: true });
    a.run(0.2);
    expect(a.mara.held?.kind).toBe('pistol');
    expect(a.mara.health).toBe(COMBAT.playerHealth);
  });

  it('throws an unarmed man to the floor, even through his guard', () => {
    const a = arena({ gap: 1.2 });
    noLuck(a);
    a.fight.alert = true;
    a.run(0.2);
    a.thug.enter('guard', 'block');
    expect(a.fight.guns.choice()?.kind).toBe('throw');
    a.step({ grab: true });
    a.run(0.1);
    expect(a.thug.state).toBe('duet');
    a.run(1.7);
    expect(a.thug.state).toBe('down');
    a.run(0.8);
    for (const p of Object.values(a.thug.ragdoll!.points)) expect(p.p.y).toBeGreaterThan(-0.01);
    a.run(3);
    expect(a.thug.standing).toBe(true);
  });

  it('learns to break a repeated grab', () => {
    const a = arena();
    for (let i = 0; i < 5; i++) a.fight.brain.sawHit('grab');
    let broken = 0;
    for (let i = 0; i < 40; i++) if (a.fight.brain.readsGrab()) broken++;
    expect(broken).toBeGreaterThan(25);
  });

  it('picks up from the floor and from a table, and swaps', () => {
    const items: ItemSpawn[] = [{ kind: 'pistol', at: [0.5, 0, 0.3], turn: 0 }, { kind: 'shotgun', at: [-0.6, 0, -0.5], turn: 0 }];
    const a = arena({ gap: 12, items });
    a.run(0.3);
    a.step({ grab: true });
    a.run(0.5);
    expect(a.mara.held?.kind).toBe('pistol');
    a.step({ grab: true });
    a.run(1.5);
    expect(a.mara.held?.kind).toBe('shotgun');
    const pistol = a.fight.guns.armoury.items.find((i) => i.kind === 'pistol')!;
    expect(pistol.state).toBe('rest');
    expect(pistol.p.y).toBeGreaterThan(0);
    expect(pistol.p.y).toBeLessThan(0.08);
  });

  it('a bottle breaks on him', () => {
    const a = arena({ gap: 4, hold: 'bottle' });
    noLuck(a);
    a.fight.alert = true;
    a.step({ shoot: true });
    a.run(0.6);
    expect(a.names('shatter')).toHaveLength(1);
    expect(a.names('hit')).toHaveLength(1);
  });
});

describe('the gunman', () => {
  const shootAt = (c: (left: number) => Partial<Command>, gap = 6, kind: WeaponKind = 'pistol') => {
    const a = arena({ gap, rounds: [kind] });
    noLuck(a);
    a.fight.alert = true;
    a.run(0.2);
    a.fight.sendThug('thugShoot');
    a.run(1.3, () => c(a.thug.moment('hit') - a.thug.time));
    return a;
  };
  it('hits someone who stands still, misses a sprint and a dodge', () => {
    expect(shootAt(() => ({})).mara.health).toBeLessThan(COMBAT.playerHealth);
    expect(shootAt(() => ({ x: 1, sprint: true })).mara.health).toBe(COMBAT.playerHealth);
    expect(shootAt((left) => ({ x: 1, dodge: Math.abs(left - 0.12) < TICK / 2 + 1e-6 })).mara.health).toBe(COMBAT.playerHealth);
  });
  it('shows every shot at least 0.7 s ahead', () => {
    expect(clips.get('thugAim').events!.hit).toBeGreaterThanOrEqual(0.7);
  });
  it('drops the gun when it is empty and fights on with his fists', () => {
    const a = arena({ gap: 6, rounds: ['pistol'] });
    a.thug.held!.ammo = 1;
    a.run(6);
    expect(a.names('shot')).toHaveLength(1);
    expect(a.thug.held).toBeNull();
  });
  it('shoots from afar, fights up close, makes room and shoots again, never in the same order', () => {
    const orders: string[] = [];
    let shots = 0, blows = 0, room = 0, pointBlank = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const a = arena({ seed, gap: 5, rounds: ['smg'] });
      a.thug.held!.ammo = 99;
      a.mara.health = a.mara.maxHealth;
      const order: string[] = [];
      a.fight.onEvent = (e) => {
        if (e.type !== 'warn') return;
        const near = a.mara.toward(a.thug).distance < 2.4, gun = e.move.effect === 'shoot';
        order.push(gun ? (near ? 'point-blank' : 'shot') : e.move.clip);
        if (gun) near ? pointBlank++ : shots++;
        else blows++;
      };
      let near = false;
      // She walks after him the whole time and never dies.
      a.run(24, () => {
        a.mara.health = 100;
        a.mara.posture = 0;
        const to = a.mara.toward(a.thug);
        if (to.distance < 1.9) near = true;
        if (near && to.distance > 3.2) { near = false; room++; }
        return to.distance > 1.5 ? { x: Math.sin(to.angle), z: Math.cos(to.angle) } : {};
      });
      orders.push(order.slice(0, 8).join());
    }
    console.log(`gunman: ${shots} shots, ${pointBlank} point-blank, ${blows} blows, made room ${room} times`);
    expect(shots).toBeGreaterThan(8);
    expect(blows).toBeGreaterThan(12);
    expect(room).toBeGreaterThan(8);
    expect(new Set(orders).size).toBe(6);
  });
  it('steps out of the line when she only shoots', () => {
    let evades = 0, shots = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const a = arena({ seed, gap: 7, hold: 'pistol' });
      a.fight.alert = true;
      a.run(4, () => ({ shoot: a.mara.held !== null && a.mara.held.ammo > 0 && a.fight.guns.canShoot() }));
      shots += a.events.filter((e) => e.type === 'shot' && e.who === a.mara).length;
      evades += a.names('evade').length;
    }
    expect(shots).toBeGreaterThan(25);
    expect(evades).toBeGreaterThan(4);
  });
  it('is still standing after a whole magazine from a distance', () => {
    for (const kind of ['pistol', 'smg'] as const) for (let seed = 1; seed <= 4; seed++) {
      const a = arena({ seed, gap: 7, hold: kind });
      a.fight.alert = true;
      a.run(7, () => ({ shoot: a.mara.armed && a.fight.guns.canShoot() }));
      expect(a.mara.held!.ammo).toBe(0);
      expect(a.fight.knockouts, `${kind}, ${a.thug.health} left`).toBe(0);
      expect(a.thug.health).toBeLessThan(COMBAT.thugHealth);
    }
  });
  it('brings the next weapon after a knockout', () => {
    const a = arena({ rounds: ['pistol', null, 'shotgun'] });
    noLuck(a);
    for (const want of [null, 'shotgun']) {
      a.thug.health = 1;
      a.fight.hurt(a.mara, a.thug, 'jab', MOVES.jab, 0, { x: 0, y: 1, z: 0 });
      a.run(7);
      expect(a.thug.held?.kind ?? null).toBe(want);
    }
  });
});

describe('whole fights with guns', () => {
  it('stay valid through random play in every round', () => {
    const items: ItemSpawn[] = [{ kind: 'smg', at: [2, 0, 1], turn: 0 }, { kind: 'bottle', at: [-2, 0, 1], turn: 0 }, { kind: 'shotgun', at: [0, 0, -3], turn: 0 }];
    for (const kind of ['pistol', 'smg', 'shotgun', null] as const) {
      const a = arena({ seed: 9, gap: 5, rounds: [kind], items }), r = seededRandom(17);
      a.fight.alert = true;
      for (let i = 0; i < 30 / TICK; i++) {
        const k = r();
        a.step({ x: Math.sin(i / 90), z: Math.cos(i / 70), light: k < 0.015, heavy: k > 0.992, shoot: k > 0.02 && k < 0.04, shootHeld: i % 240 < 80, grab: k > 0.05 && k < 0.06, dodge: k > 0.07 && k < 0.075, parry: k > 0.08 && k < 0.085, sprint: i % 500 < 100 });
        if (a.mara.state === 'dead') a.fight.reset();
        for (const f of [a.mara, a.thug]) {
          if (f.held && f.held.owner !== f) throw new Error('two owners');
          for (const j of Object.values(f.animator.rig.joints)) if (!Number.isFinite(j.p.x + j.p.y + j.q.w)) throw new Error(`${f.name} broke in ${f.state}`);
        }
        for (const it of a.fight.guns.armoury.items) if (!Number.isFinite(it.p.x + it.p.y + it.q.w)) throw new Error(`${it.kind} broke`);
      }
    }
  }, 30_000);
});
