import type { Breakables } from '../src/world/breakables';
import { createWorld, GROUPS, RAPIER, TICK, type World } from '../src/physics/physics';
import { PlayerController } from '../src/player/playerController';
import { MOVEMENT } from '../src/player/movementConfig';
import { createRig } from '../src/anim/skeleton';
import { ClipLibrary } from '../src/anim/library';
import { Animator, type AnimatorInput } from '../src/anim/animator';
import { Fighter } from '../src/combat/fighter';
import { Fight, type Command, type FightEvent } from '../src/combat/fight';
import { COMBAT } from '../src/combat/moves';
import type { ItemSpawn } from '../src/combat/items';
import { WEAPONS, type WeaponKind } from '../src/combat/weapons';
import { seededRandom } from '../src/core/math';

export const clips = new ClipLibrary();

/** Two fighters on an empty floor. */
export function arena(o: { seed?: number; gap?: number; rounds?: (WeaponKind | null)[]; items?: ItemSpawn[]; hold?: WeaponKind; men?: number; holds?: (WeaponKind | null)[]; floor?: number; build?: (world: World) => { breakables?: Breakables; pit?: number } } = {}) {
  const { seed = 3, gap = 1.6 } = o;
  const world = createWorld();
  world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.5, o.floor ?? 20).setTranslation(0, -0.5, 0).setCollisionGroups(GROUPS.static));
  const set = o.build?.(world);
  const make = (name: 'mara' | 'thug', z: number, facing: number, health: number) => {
    const body = new PlayerController(world, { ...MOVEMENT }, { x: 0, y: 0, z, facing });
    return new Fighter(name, body, new Animator(createRig(), clips, () => ({ y: 0, nx: 0, ny: 1, nz: 0 })), clips, health);
  };
  const mara = make('mara', 0, 0, COMBAT.playerHealth), thugs = Array.from({ length: o.men ?? 1 }, () => make('thug', gap, Math.PI, COMBAT.thugHealth)), thug = thugs[0];
  world.step();
  const fight = new Fight(world, mara, thugs, seededRandom(seed), { ...o, ...set });
  // Placed again, because the others take their marks beside the first man.
  fight.reset();
  if (o.hold) fight.guns.armoury.give(o.hold, mara).ammo = WEAPONS[o.hold].ammo;
  o.holds?.forEach((kind, i) => kind && fight.guns.armoury.give(kind, thugs[i]));
  const events: FightEvent[] = [];
  fight.onEvent = (e) => events.push(e);
  /** Draws both bodies like the game does, 60 times a second. */
  const draw = (f: Fighter) => {
    if (f.ragdoll) return f.ragdoll.apply(1);
    const b = f.body;
    const i: AnimatorInput = {
      x: f.x, y: f.y, z: f.z, facing: b.facing, speed: b.speed, verticalSpeed: b.velocity.y, turnSpeed: 0, grounded: b.grounded, state: b.state,
      lookYaw: b.facing, lookPitch: 0, guard: true, stance: f.stance, action: f.action, tilt: f.tilt,
      hold: f.held ? { long: !!f.held.weapon.long, fore: f.held.weapon.fore ?? 0, gun: !!f.held.weapon.shot, low: f.held.weapon.melee?.style === 'katana', shield: f.held.weapon.melee?.style === 'shield', aiming: f.aiming > 0, close: false, yaw: f.gunYaw - b.facing, pitch: f.gunPitch } : null,
    };
    f.animator.update(1 / 60, i);
  };
  let n = 0;
  const step = (c: Partial<Command> = {}) => {
    fight.tick(TICK, { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false, ...c });
    world.step();
    if (n++ % 2 === 0) [mara, ...thugs].forEach(draw);
  };
  const run = (seconds: number, c: Partial<Command> | (() => Partial<Command>) = {}) => {
    for (let i = 0; i < seconds / TICK; i++) step(typeof c === 'function' ? c() : c);
  };
  /** Keeps the thug from choosing anything himself. */
  const calm = () => fight.brain.shaken(99);
  const names = (type: FightEvent['type']) => events.filter((e) => e.type === type).map((e) => ('move' in e ? e.move.clip : e.type));
  return { fight, mara, thug, thugs, events, step, run, calm, names, world };
}


export const noLuck = (a: ReturnType<typeof arena>) => {
  // He stays where he is put, so distances in the tests hold.
  a.fight.brain.tick = () => {};
  a.fight.brain.readsShot = () => false;
  a.fight.brain.readsGrab = () => false;
  a.fight.brain.familiarity = () => 0;
  (a.fight.brain as unknown as { random: () => number }).random = () => 0.99;
};
