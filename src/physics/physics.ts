import RAPIER from '@dimforge/rapier3d-compat';

export { RAPIER };
export type World = RAPIER.World;

export const TICK = 1 / 120;

const STATIC = 1;
const PLAYER = 2;
const PROP = 4;
/** Rapier packs membership in the high 16 bits and the filter in the low 16. */
const groups = (member: number, filter: number) => (member << 16) | filter;

export const GROUPS = {
  static: groups(STATIC, 0xffff),
  player: groups(PLAYER, STATIC | PROP),
  prop: groups(PROP, 0xffff),
  /** The camera passes through loose props, so a tumbling box never yanks the view. */
  cameraQuery: groups(0xffff, STATIC),
  groundQuery: groups(PLAYER, STATIC | PROP),
};

let ready: Promise<void> | null = null;
export const initPhysics = () => (ready ??= RAPIER.init());

export function createWorld(): World {
  const world = new RAPIER.World({ x: 0, y: -18, z: 0 });
  world.timestep = TICK;
  return world;
}
