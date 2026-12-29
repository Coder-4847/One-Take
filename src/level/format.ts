import type { LookName } from '../combat/take';
import type { GroundName, RoofName, Vec3, WallName } from '../world/stageTypes';
import { MOODS, type MoodName } from './moods';
import { PARTS, type PartName } from './parts';
import { clamp } from '../core/math';

/** One thing in a level. Everything but `part` and `at` may be left out. */
export interface PartData {
  part: PartName;
  /** Metres. y is what it stands on. */
  at: Vec3;
  /** Degrees. 0 faces +z. */
  turn?: number;
  /** Width, height and depth, where the part allows it. */
  size?: Vec3;
  color?: string;
  kind?: string;
  text?: string;
}
export type ManName = LookName | 'any';
export interface GroupData {
  men: ManName[];
  /** Where they wait. Without a place they come in through the doors. */
  at?: Vec3;
  facing?: number;
}
/** A whole level. This is what a level file holds. */
export interface LevelData {
  format: 1;
  name: string;
  mood: MoodName;
  /** Width and depth between the walls. */
  size: [number, number];
  height: number;
  walls: WallName;
  wallColor: string;
  ground: GroundName;
  groundColor: string;
  roof: RoofName;
  rain: boolean;
  /** How much small detail is added by itself: pipes, posters, cables, litter. 0 to 1. */
  clutter: number;
  /** Paper lanterns on the cables over an open place. */
  lanterns: boolean;
  /** What is special about this place. */
  twist: TwistName;
  /** Changes the houses and the small detail. */
  seed: number;
  /** Multiplies the brightness of the picture. */
  light: number;
  start: { at: Vec3; facing: number };
  groups: GroupData[];
  parts: PartData[];
}

export type TwistName = 'none' | 'ride' | 'roof' | 'ambush' | 'chase' | 'storm' | 'ship' | 'swing';
export const TWISTS: Record<TwistName, string> = { none: 'Nothing special', ride: 'Moving train', roof: 'On top of a moving train', ambush: 'Ambush in the fog', chase: 'Chase along the marks', storm: 'Storm with gusts of wind', ship: 'Inside a ship at sea', swing: 'Hanging from a crane over the sea' };

export const LIMITS = { width: [3.4, 44], depth: [8, 44], height: [3, 9], groups: 6, men: 4, all: 14, parts: 400, name: 40 } as const;
export const MEN: Record<ManName, string> = {
  any: 'Surprise me', cook: 'Cook', porter: 'Porter', runner: 'Runner', blade: 'Sword fighter', shooter: 'Gunman', spotter: 'Rifleman', bruiser: 'Bruiser', guard: 'Shield guard', catcher: 'Catcher', boss: 'Boss', collector: 'The Collector',
  dad: 'Dad with an apron', jogger: 'Jogger', gardener: 'Gardener', slugger: 'Slugger', agent: 'Halden agent', neighbour: 'The Neighbour',
  commuter: 'Commuter', skater: 'Skater', officer: 'Transit officer', cleaner: 'Cleaner with an extinguisher', conductor: 'The Conductor',
  logger: 'Logger with an axe', trapper: 'Trapper', stalker: 'Stalker with a crossbow', hunter: 'The Hunter',
  docker: 'Docker with a wrench', lasher: 'Lasher with a hook', welder: 'Welder with a flare gun', machine: 'Halden machine', foreman: 'The Foreman',
};
export const WALLS: Record<WallName, string> = { houses: 'Houses', tiles: 'Tiles and plaster', brick: 'Brick', concrete: 'Concrete', panels: 'Wood panels', fences: 'Garden fences', station: 'Station tiles', car: 'Train car', forest: 'Forest', logs: 'Log cabin', containers: 'Stacked containers', hull: 'Ship steel' };
export const GROUNDS: Record<GroundName, string> = { asphalt: 'Asphalt', paving: 'Paving stones', tiles: 'Tiles', planks: 'Floorboards', concrete: 'Concrete', grass: 'Lawn', carpet: 'Carpet', gravel: 'Gravel', steel: 'Steel plates', needles: 'Forest floor' };
export const ROOFS: Record<RoofName, string> = { open: 'Open sky', beams: 'Wood beams', slab: 'Concrete', trusses: 'Steel trusses', car: 'Train car', ceiling: 'Plaster ceiling' };

const COLOR = /^#[0-9a-f]{6}$/i;
export const hex = (c: string) => parseInt(c.slice(1), 16);
const number = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(Math.round(v * 1000) / 1000, lo, hi) : or);
const text = (v: unknown, most: number, or: string) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').slice(0, most) : or);
const oneOf = <T extends string>(v: unknown, list: object, or: T) => (typeof v === 'string' && Object.hasOwn(list, v) ? (v as T) : or);
const color = (v: unknown, or: string) => (typeof v === 'string' && COLOR.test(v) ? v.toLowerCase() : or);
const angle = (v: unknown) => ((number(v, -36000, 36000, 0) % 360) + 360) % 360;
const place = (v: unknown, x: number, z: number, or: Vec3 = [0, 0, 0]): Vec3 => (Array.isArray(v) && v.length === 3 ? [number(v[0], -x, x, or[0]), number(v[1], 0, 12, or[1]), number(v[2], -z, z, or[2])] : [...or]);

export class LevelError extends Error {}

/** The size a part really has: what the level says, within what the part allows. */
export function sizeOf(p: Pick<PartData, 'part' | 'size'>): Vec3 {
  const { size } = PARTS[p.part];
  return [0, 1, 2].map((i) => {
    const s = size?.[i];
    return s ? number(p.size?.[i], s[1], s[2], s[0]) : 0;
  }) as Vec3;
}

/** Reads a level from a file or a link. Whatever is missing or out of range is put right, so it always loads. */
export function parseLevel(data: unknown): LevelData {
  if (!data || typeof data !== 'object') throw new LevelError('This is not a One Take level.');
  const d = data as Record<string, unknown>;
  if (d.format !== 1) throw new LevelError(typeof d.format === 'number' && d.format > 1 ? 'This level was made with a newer version of One Take.' : 'This is not a One Take level.');
  const s = Array.isArray(d.size) ? d.size : [];
  const size: [number, number] = [number(s[0], ...LIMITS.width, 16), number(s[1], ...LIMITS.depth, 14)];
  const x = size[0] / 2, z = size[1] / 2;
  const start = (d.start ?? {}) as Record<string, unknown>;
  const parts: PartData[] = [];
  for (const raw of (Array.isArray(d.parts) ? d.parts : []).slice(0, LIMITS.parts)) {
    if (!raw || typeof raw !== 'object' || typeof raw.part !== 'string' || !Object.hasOwn(PARTS, raw.part)) continue;
    const name = raw.part as PartName, def = PARTS[name], p: PartData = { part: name, at: place(raw.at, x, z) };
    const turn = angle(raw.turn);
    if (turn) p.turn = turn;
    if (def.size && Array.isArray(raw.size)) p.size = sizeOf({ part: name, size: raw.size as Vec3 });
    if (def.color && raw.color !== undefined) p.color = color(raw.color, def.color);
    if (def.kinds && raw.kind !== undefined) p.kind = oneOf(raw.kind, def.kinds, Object.keys(def.kinds)[0]);
    if (def.text && raw.text !== undefined) p.text = text(raw.text, 18, def.text) || def.text;
    parts.push(p);
  }
  let left: number = LIMITS.all;
  const groups: GroupData[] = [];
  for (const raw of (Array.isArray(d.groups) ? d.groups : []).slice(0, LIMITS.groups)) {
    const men = (Array.isArray(raw?.men) ? raw.men : []).slice(0, Math.min(LIMITS.men, left)).map((m: unknown) => oneOf<ManName>(m, MEN, 'any'));
    if (!men.length) continue;
    left -= men.length;
    groups.push(raw.at ? { men, at: place(raw.at, x - 0.5, z - 0.5), facing: angle(raw.facing) } : { men });
  }
  return {
    format: 1,
    name: text(d.name, LIMITS.name, '').trim() || 'Untitled level',
    mood: oneOf(d.mood, MOODS, 'neon'),
    size,
    height: number(d.height, ...LIMITS.height, 4),
    walls: oneOf(d.walls, WALLS, 'houses'),
    wallColor: color(d.wallColor, '#4b7c78'),
    ground: oneOf(d.ground, GROUNDS, 'asphalt'),
    groundColor: color(d.groundColor, '#6b6a70'),
    roof: oneOf(d.roof, ROOFS, 'open'),
    rain: d.rain === true,
    clutter: number(d.clutter, 0, 1, 0.6),
    lanterns: d.lanterns !== false,
    twist: oneOf(d.twist, TWISTS, 'none'),
    seed: Math.round(number(d.seed, 0, 9999, 1)),
    light: number(d.light, 0.5, 1.8, 1),
    start: { at: place(start.at, x - 0.5, z - 0.5, [0, 0, z - 2]), facing: angle(start.facing ?? 180) },
    groups,
    parts,
  };
}

/** Easy to read and to compare: one part on each line. */
export function writeLevel(level: LevelData) {
  const { parts, groups, ...rest } = level;
  const list = (items: unknown[]) => (items.length ? `[\n${items.map((i) => `    ${JSON.stringify(i)}`).join(',\n')}\n  ]` : '[]');
  const head = Object.entries(rest).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  return `{\n${[...head, `  "groups": ${list(groups)}`, `  "parts": ${list(parts)}`].join(',\n')}\n}\n`;
}

const pump = async (bytes: Uint8Array, through: CompressionStream | DecompressionStream, most = Infinity) => {
  const reader = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(through as ReadableWritablePair<Uint8Array, Uint8Array<ArrayBuffer>>).getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > most) {
      await reader.cancel();
      throw new LevelError('This level is too big.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) out.set(c, at), (at += c.length);
  return out;
};
/** A level as text short enough for a link. */
export async function packLevel(level: LevelData) {
  const bytes = await pump(new TextEncoder().encode(JSON.stringify(level)), new CompressionStream('deflate-raw'));
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
export async function unpackLevel(packed: string) {
  let data: unknown;
  try {
    const bytes = Uint8Array.from(atob(packed.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    data = JSON.parse(new TextDecoder().decode(await pump(bytes, new DecompressionStream('deflate-raw'), 2_000_000)));
  } catch (error) {
    if (error instanceof LevelError) throw error;
    throw new LevelError('This link does not hold a complete level. Ask for it to be sent again.');
  }
  return parseLevel(data);
}

export const blank = (name = 'My level'): LevelData => parseLevel({ format: 1, name });
