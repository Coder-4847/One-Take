import type { GroundName, Piece, PrintName, StageData, Vec3 } from '../world/stageTypes';
import { Kit, pile, type Pile } from './kit';
import { hex, sizeOf, type LevelData, type PartData } from './format';
import { MOODS } from './moods';
import { PARTS } from './parts';
import { clamp } from '../core/math';

/** Room behind the walls you see: how deep the passages behind the doors are. */
const BEHIND = 1.7;
export const DOOR = { half: 0.68, height: 2.2 };

/** Adds one part to a pile. */
export function buildPart(p: PartData, seed: number, out: Pile = pile()) {
  const def = PARTS[p.part];
  const k = new Kit(out, p.at, p.turn ?? 0, seed);
  def.build(k, {
    size: sizeOf(p),
    color: hex(p.color ?? def.color ?? '#ffffff'),
    kind: p.kind ?? Object.keys(def.kinds ?? { plain: '' })[0],
    text: p.text ?? def.text ?? '',
  });
  return out;
}
/** Small differences belong to the part, not to its place in the list. */
export const seedOf = (p: PartData) => Math.round(Math.abs(p.at[0] * 7919 + p.at[2] * 104729)) + p.part.length;

export interface Side { side: 0 | 1 | 2 | 3; along: number }
/** The wall a door belongs to: 0 +x, 1 -x, 2 +z, 3 -z, and where along it. */
export function wallOf(x: number, z: number, size: readonly [number, number]): Side {
  const X = size[0] / 2, Z = size[1] / 2;
  const gaps = [X - x, X + x, Z - z, Z + z], side = gaps.indexOf(Math.min(...gaps)) as Side['side'];
  const reach = (side < 2 ? Z : X) - DOOR.half - 0.35;
  return { side, along: clamp(side < 2 ? z : x, -reach, reach) };
}
/** Out of the wall into the room, in degrees. */
export const INWARD = [-90, 90, 180, 0] as const;
/** A point on a wall. `out` goes away from the room. */
export function onWall({ side, along }: Side, out: number, size: readonly [number, number]): [number, number] {
  const X = size[0] / 2 + out, Z = size[1] / 2 + out;
  return side === 0 ? [X, along] : side === 1 ? [-X, along] : side === 2 ? [along, Z] : [along, -Z];
}

/** Turns a level into a stage the game can play. */
export function buildLevel(level: LevelData): StageData {
  const out = pile(), { size, height } = level, X = size[0] / 2, Z = size[1] / 2;
  for (const p of level.parts) buildPart(p, seedOf(p) + level.seed, out);

  const openings = out.doors.map(({ at, kind }) => ({ ...wallOf(at[0], at[2], size), look: kind as 'curtain' | 'steel', light: kind === 'steel' ? 0xffb46a : 0xff5a2c }));
  const top = level.roof === 'open' ? 12 : height;
  const walls: Piece[] = [];
  const wall = (side: Side['side'], from: number, to: number, y0: number, y1: number) => {
    if (to - from < 0.01) return;
    const [x, z] = onWall({ side, along: (from + to) / 2 }, 0.1, size);
    walls.push({ kind: 'box', at: [x, y0, z], size: side < 2 ? [0.2, y1 - y0, to - from] : [to - from, y1 - y0, 0.2], color: 0, hidden: true });
  };
  for (const side of [0, 1, 2, 3] as const) {
    const half = side < 2 ? Z : X;
    let from = -half;
    for (const o of openings.filter((d) => d.side === side).sort((a, b) => a.along - b.along)) {
      wall(side, from, o.along - DOOR.half, 0, top);
      wall(side, o.along - DOOR.half, o.along + DOOR.half, DOOR.height, top);
      // The passage behind it.
      for (const s of [-1, 1]) {
        const [x, z] = onWall({ side, along: o.along + s * (DOOR.half + 0.1) }, 0.9, size);
        walls.push({ kind: 'box', at: [x, 0, z], size: side < 2 ? [1.6, 2.6, 0.2] : [0.2, 2.6, 1.6], color: 0x17181b });
      }
      const [x, z] = onWall(o, 0.9, size);
      walls.push({ kind: 'box', at: [x, 2.3, z], size: side < 2 ? [1.6, 0.2, 1.36] : [1.36, 0.2, 1.6], color: 0x17181b });
      from = Math.max(from, o.along + DOOR.half);
    }
    wall(side, from, half, 0, top);
  }
  if (level.roof !== 'open') walls.push({ kind: 'box', at: [0, height, 0], size: [size[0] + 3, 0.3, size[1] + 3], color: 0, hidden: true });

  const roof = level.twist === 'roof', { twist } = level, hanging = twist === 'swing';
  const { label: _, ...mood } = MOODS[level.mood], big = Math.max(...size) > 26;
  const room: [number, number, number, number] = [-X + 0.4, -Z + 0.4, X - 0.4, Z - 0.4];
  // On a train everyone stays on the car he stands on.
  const cars = roof || hanging ? level.parts.filter((p) => p.part === 'carroof' || p.part === 'hungbox') : [];
  const areaOf = ([x, , z]: Vec3): [number, number, number, number] => {
    for (const car of cars) {
      const { at, turn } = car, s = sizeOf(car);
      const across = turn === 90 || turn === 270, w = (across ? s![2] : s![0]) / 2, l = (across ? s![0] : s![2]) / 2;
      if (Math.abs(x - at[0]) < w && Math.abs(z - at[2]) < l) return [at[0] - w + 0.35, at[2] - l + 0.35, at[0] + w - 0.35, at[2] + l - 0.35];
    }
    return room;
  };
  const first = level.groups[0];
  // The first man stands across the room when nobody said where.
  const facing = level.start.facing, a = (facing * Math.PI) / 180, [sx, sy, sz] = level.start.at;
  const across: Vec3 = [clamp(sx + Math.sin(a) * 6, -X + 1, X - 1), sy, clamp(sz + Math.cos(a) * 6, -Z + 1, Z - 1)];
  return {
    name: level.name,
    shell: 'level',
    // She starts with a wall behind her, so the title looks across the level instead.
    titleSide: level.start.at[0] > 0 ? -1.62 : 1.62,
    spawn: level.start,
    opponent: { at: first?.at ?? across, facing: first?.at ? (first.facing ?? 0) : facing + 180 },
    bounds: { halfX: X + BEHIND, halfZ: Z + BEHIND, height: top },
    room: { x: X, z: Z },
    wet: level.rain && level.roof === 'open' ? 1 : ({ planks: 0.14, grass: 0, carpet: 0, needles: 0, gravel: 0.06, steel: 0.2 } as Partial<Record<GroundName, number>>)[level.ground] ?? 0.3,
    maze: true,
    pieces: [...walls, ...out.pieces],
    props: out.props,
    breakables: out.breakables,
    items: out.items,
    zips: out.zips,
    hot: out.hot,
    traps: out.traps,
    loads: out.loads,
    ride: twist === 'storm' || twist === 'ship' || hanging ? { scenery: 'sea', speed: 0, beams: false, wind: true, sway: twist === 'storm' ? 0 : twist === 'ship' ? 0.7 : 1 } : roof || twist === 'ride' ? { scenery: level.walls === 'forest' ? 'forest' : 'tunnel', speed: 21, beams: roof } : undefined,
    ambush: level.twist === 'ambush',
    chase: level.twist === 'chase' && out.chase.length > 1 ? out.chase : undefined,
    // Beside the train there is nothing to stand on.
    ...((roof || hanging) && { floating: true, pit: hanging ? -2.6 : -1.5 }),
    exit: out.exit ?? undefined,
    doors: openings.map((o) => {
      const [x, z] = onWall(o, 0.75, size);
      return { at: [x, 0, z], facing: INWARD[o.side] };
    }),
    groups: level.groups.map((g) => ({ men: g.men, post: g.at && { at: g.at, facing: g.facing ?? 0, area: areaOf(g.at) } })),
    labels: [],
    tape: [],
    mood: {
      ...mood,
      exposure: mood.exposure * level.light,
      key: { ...mood.key, ...(big ? {} : { area: Math.max(10, Math.hypot(...size) * 0.66) }) },
      lamps: out.lamps,
      roaming: true,
    },
    decor: {
      shell: {
        size, height, walls: level.walls, wallColor: hex(level.wallColor), ground: level.ground, groundColor: hex(level.groundColor),
        roof: level.roof, rain: level.rain && level.roof === 'open', clutter: level.clutter, lanterns: level.lanterns, seed: level.seed,
        prints: ({ golden: 'suburb', parlor: 'suburb', underground: 'transit', express: 'transit', pines: 'forest', cabin: 'forest', storm: 'port', hold: 'port' } as Partial<Record<string, PrintName>>)[level.mood] ?? 'market',
      },
      openings,
      ...out.decor,
    },
  };
}
