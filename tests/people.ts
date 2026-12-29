import { createWorld, TICK } from '../src/physics/physics';
import { PlayerController } from '../src/player/playerController';
import { MOVEMENT } from '../src/player/movementConfig';
import { createRig } from '../src/anim/skeleton';
import { Animator, type AnimatorInput } from '../src/anim/animator';
import { Fighter } from '../src/combat/fighter';
import { Fight, type Command, type FightEvent } from '../src/combat/fight';
import { COMBAT } from '../src/combat/moves';
import { seededRandom } from '../src/core/math';
import { buildColliders, buildProps } from '../src/world/stageGeometry';
import { Breakables } from '../src/world/breakables';
import { NOODLE_BAR } from '../src/world/noodleBar';
import type { StageData } from '../src/world/stageTypes';
import { Nav } from '../src/combat/nav';
import { clips } from './arena';

/** The noodle bar with everybody in it, or another place. */
export function bar(seed: number, stage: StageData = NOODLE_BAR) {
  const world = createWorld();
  buildColliders(world, stage);
  buildProps(world, stage);
  const animator = () => new Animator(createRig(), clips, () => ({ y: 0, nx: 0, ny: 1, nz: 0 }));
  const make = (name: 'mara' | 'thug', at: [number, number, number], facing: number, config = {}) =>
    new Fighter(name, new PlayerController(world, { ...MOVEMENT, ...config }, { x: at[0], y: at[1], z: at[2], facing: (facing * Math.PI) / 180 }), animator(), clips, COMBAT.playerHealth);
  const find = () => (stage.maze ? new Nav(world, { x: stage.bounds.halfX, z: stage.bounds.halfZ }, Math.min(stage.bounds.height, 9) - 0.1) : undefined);
  world.step();
  const nav = find(), map = find();
  const mara = make('mara', stage.spawn.at, stage.spawn.facing);
  const thugs = [0, 1, 2, 3].map(() => make('thug', stage.opponent.at, stage.opponent.facing, { runSpeed: 4.4, strafeSpeed: 1.9, acceleration: 24, turnRate: 12 }));
  const breakables = new Breakables(world, stage);
  world.step();
  const random = seededRandom(seed);
  const fight = new Fight(world, mara, thugs, random, { items: stage.items, doors: stage.doors, breakables, shuffle: random, groups: stage.groups, posts: stage.posts, zips: stage.zips, nav, hot: stage.hot, exit: stage.exit, pit: stage.pit, traps: stage.traps, ride: stage.ride, loads: stage.loads, ambush: stage.ambush, chase: stage.chase });
  fight.onEntrance = (_, f) => (f.animator = animator());
  const events: FightEvent[] = [];
  fight.onEvent = (e) => events.push(e);
  map?.furnish(breakables.list.filter((f) => f.kind === 'table' || f.kind === 'panel'));
  fight.reset();
  const draw = (f: Fighter) => {
    if (f.ragdoll) return f.ragdoll.apply(1);
    const b = f.body;
    f.animator.update(1 / 30, {
      x: f.x, y: f.y, z: f.z, facing: b.facing, speed: b.speed, verticalSpeed: 0, turnSpeed: 0, grounded: b.grounded, state: b.state,
      lookYaw: b.facing, lookPitch: 0, guard: true, stance: f.stance, action: f.action, tilt: f.tilt,
    } as AnimatorInput);
  };
  let n = 0;
  const step = (c: Partial<Command> = {}) => {
    fight.tick(TICK, { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false, ...c });
    world.step();
    if (n++ % 4 === 0) [mara, ...fight.foes.filter((f) => f.present).map((f) => f.fighter)].forEach(draw);
  };
  return { fight, mara, events, step, breakables, take: fight.take!, map };
}

/** How somebody plays. */
export interface Habits {
  /** Chance to see a strike coming and answer it. */
  skill: number;
  /** Always the same button. */
  mash?: boolean;
  /** Seconds between presses: from, and how much more at most. */
  rhythm?: [number, number];
}

/** A stand-in for a person at the controls. Knows no more than what the screen shows. */
export function person(fight: Fight, { skill, mash, rhythm = [0.16, 0.3] }: Habits, seed: number, map?: Nav) {
  const { mara } = fight, dice = seededRandom(seed * 31 + 5);
  const seen = new Map<Fighter, number>(), answers = new Map<Fighter, 'parry' | 'dodge'>();
  let t = 0, next = 0.3, stuck = 0;
  return (): Partial<Command> => {
    t += TICK;
    const men = fight.foes.filter((f) => f.target).map((f) => f.fighter), c: Partial<Command> = {};
    if (!men.length) {
      // Nobody left: to the way out.
      const { take } = fight;
      if (!take?.open || take.won) return c;
      const [x, y, z] = take.exit!, d = { x: x - mara.x, z: z - mara.z };
      map?.aim({ x, y, z });
      const a = map?.way({ x: mara.x, y: mara.y, z: mara.z }) ?? Math.atan2(d.x, d.z);
      return { x: Math.sin(a), z: Math.cos(a), sprint: true };
    }
    const near = men.reduce((a, b) => (mara.toward(b).distance < mara.toward(a).distance ? b : a)), to = mara.toward(near);
    // With walls about she looks for the way round them.
    if (map && to.distance > 1.9) map.aim({ x: near.x, y: near.y, z: near.z });
    const goal = to.distance > 1.9 ? map?.way({ x: mara.x, y: mara.y, z: mara.z }) ?? to.angle : null;
    if (goal !== null) {
      stuck = mara.body.speed < 0.6 && mara.state === 'free' ? stuck + TICK : 0;
      // Round tables and stools, like anyone would.
      const a = stuck > 0.4 && Math.floor(t) % 2 ? goal + Math.PI / 2 : goal;
      c.x = Math.sin(a);
      c.z = Math.cos(a);
    }
    let soonest = 9;
    for (const m of men) {
      if (m.state !== 'attack' || m.struck) continue;
      const id = m.action!.id, way = m.toward(mara), left = m.moment('hit') - m.time, shot = m.move!.effect === 'shoot';
      if (seen.get(m) !== id) {
        seen.set(m, id);
        if (dice() < skill) answers.set(m, m.move!.unblockable || m.move!.effect ? 'dodge' : 'parry');
        else answers.delete(m);
      }
      if (!shot && way.distance > m.move!.reach + 0.7) continue;
      soonest = Math.min(soonest, left);
      if (left > 0.12 || !answers.has(m)) continue;
      if (answers.get(m) === 'dodge') Object.assign(c, { dodge: true, x: Math.cos(way.angle), z: -Math.sin(way.angle) });
      else Object.assign(c, { parry: true, guard: true });
      answers.delete(m);
      next = t + 0.25;
      return c;
    }
    if (t > next && to.distance < 2.4 && soonest > 0.3) {
      if (mash) c.light = true;
      else if (fight.finishable) c.parry = c.grab = true;
      else if (dice() < 0.12) c.grab = true;
      else c[dice() < 0.6 ? 'light' : 'heavy'] = true;
      next = t + rhythm[0] + dice() * rhythm[1];
    }
    return c;
  };
}
