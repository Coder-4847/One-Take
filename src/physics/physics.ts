import RAPIER from '@dimforge/rapier3d-compat';

export { RAPIER };
export type World = RAPIER.World;

export const TICK = 1 / 120;

const STATIC = 1;
const PLAYER = 2;
const PROP = 4;
/** Rapier packs membership in the high 16 bits and the filter in the low 16. */
const CAMERA = 0x0100;
const groups = (member: number, filter: number) => (member << 16) | filter;

export const GROUPS = {
  static: groups(STATIC, 0xffff),
  /** Solid, but the chase camera slips past: posts, pipes and beams she runs between. */
  slender: groups(STATIC, 0xffff & ~CAMERA),
  chaseQuery: groups(CAMERA, STATIC),
  player: groups(PLAYER, STATIC | PROP),
  prop: groups(PROP, 0xffff),
  /** The camera passes through loose props, so a tumbling box never yanks the view. */
  cameraQuery: groups(0xffff, STATIC),
  groundQuery: groups(PLAYER, STATIC | PROP),
  propQuery: groups(PLAYER, PROP),
  /** Limp bodies only meet the set itself, so loose boxes never launch them. */
  ragdollQuery: groups(PLAYER, STATIC),
};

let ready: Promise<void> | null = null;
export const initPhysics = () => (ready ??= RAPIER.init());

export function createWorld(): World {
  const world = new RAPIER.World({ x: 0, y: -18, z: 0 });
  world.timestep = TICK;
  return world;
}

/** Casts straight down for the feet. Reuses one ray because it runs for both feet every frame. */
export function createFloorProbe(world: World, ignore: RAPIER.Collider) {
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  return (x: number, z: number, fromY: number) => {
    ray.origin = { x, y: fromY, z };
    const hit = world.castRayAndGetNormal(ray, 0.95, true, undefined, GROUPS.groundQuery, ignore);
    // Starting inside something means a wall or tall box, not a floor.
    if (!hit || hit.timeOfImpact < 1e-4) return null;
    return { y: fromY - hit.timeOfImpact, nx: hit.normal.x, ny: hit.normal.y, nz: hit.normal.z };
  };
}
