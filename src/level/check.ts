import { Nav } from '../combat/nav';
import { createWorld } from '../physics/physics';
import { buildColliders } from '../world/stageGeometry';
import type { Vec3 } from '../world/stageTypes';
import { buildLevel, onWall, wallOf } from './build';
import type { LevelData } from './format';
import { PARTS } from './parts';

/** Something that would spoil a level. `wrong` breaks it, otherwise it is a hint. */
export interface Problem { text: string; wrong: boolean; part?: number; group?: number; start?: boolean }

/** Walks through a level the way the people in it have to, and says in plain words what is in the way. */
export function checkLevel(level: LevelData): Problem[] {
  const out: Problem[] = [], stage = buildLevel(level), world = createWorld();
  try {
    buildColliders(world, stage);
    world.step();
    const nav = new Nav(world, { x: stage.bounds.halfX, z: stage.bounds.halfZ }, Math.min(stage.bounds.height, 9) - 0.1);
    const p = ([x, y, z]: Vec3) => ({ x, y, z });
    // Within a step of the place, and on its floor.
    const open = (at: Vec3) => {
      const n = nav.at(p(at), 0.5);
      return n >= 0 && Math.abs(nav.spot(n).y - at[1]) < 0.45 && Math.hypot(nav.spot(n).x - at[0], nav.spot(n).z - at[2]) < 0.45;
    };
    if (!open(level.start.at)) out.push({ text: 'Mara starts inside something. Move her mark.', wrong: true, start: true });
    nav.aim(p(level.start.at));
    const doors = level.parts.flatMap((part, i) => (part.part === 'door' ? [{ i, wall: wallOf(part.at[0], part.at[2], level.size) }] : []));
    let ways = 0;
    doors.forEach(({ i, wall }, k) => {
      const [x, z] = onWall(wall, -0.9, level.size);
      if (doors.slice(0, k).some((d) => d.wall.side === wall.side && Math.abs(d.wall.along - wall.along) < 1.8)) out.push({ text: 'Two doors are in the same place. Move one of them.', wrong: true, part: i });
      else if (nav.distance({ x, y: 0, z }) < Infinity) ways++;
      else out.push({ text: 'Something stands in front of this door, so nobody can come in.', wrong: true, part: i });
    });
    level.groups.forEach((g, i) => {
      const name = `Group ${i + 1}`;
      if (!g.at) {
        if (!ways) out.push({ text: `${name} comes in through the doors, but there is no free door. Add an enemy door, or give the group a place.`, wrong: true, group: i });
        return;
      }
      if (!open(g.at)) out.push({ text: `${name} waits inside something. Move its mark.`, wrong: true, group: i });
      else if (nav.distance(p(g.at)) === Infinity) out.push({ text: `There is no way from Mara to group ${i + 1}. Leave an opening of at least a metre, or add stairs.`, wrong: true, group: i });
      else if (i === 0 && Math.hypot(g.at[0] - level.start.at[0], g.at[2] - level.start.at[2]) < 4) out.push({ text: `${name} stands very close to where Mara starts.`, wrong: false, group: i });
    });
    if (!level.groups.length) out.push({ text: 'There are no opponents yet. Add a group.', wrong: true });
    level.parts.forEach((part, i) => {
      if (part.part !== 'weapon') return;
      // From the floor beside it, up to shoulder height.
      const reach = [0, 0.4, 0.8, 1.2, 1.6].some((d) => nav.at({ x: part.at[0], y: part.at[1] - d, z: part.at[2] }, 1, true) >= 0);
      if (!reach) out.push({ text: `Nobody can reach the ${PARTS.weapon.kinds![part.kind ?? '']?.toLowerCase() ?? 'weapon'}.`, wrong: false, part: i });
    });
    if (nav.area < 40) out.push({ text: `There are only ${Math.round(nav.area)} square metres to fight in. 60 or more feel better.`, wrong: false });
    if (level.parts.length > 260) out.push({ text: `${level.parts.length} parts are a lot. Slower computers may stutter.`, wrong: false });
  } finally {
    world.free();
  }
  return out;
}
