import { buildPart, INWARD, onWall, wallOf } from '../level/build';
import { sizeOf, type LevelData, type PartData } from '../level/format';
import type { Pile } from '../level/kit';
import { PARTS } from '../level/parts';
import { clamp, DEG } from '../core/math';
import { expandPiece, type Solid } from '../world/stageGeometry';
import type { Vec3 } from '../world/stageTypes';

export const GRID = 0.25;
export const snap = (v: number, step: number = GRID) => Math.round(v / step) * step;
/** How far up something may climb when it is pulled over an edge. */
const CLIMB = 1.35;

/** What other things can stand on. */
export const tops = (pile: Pile): Solid[] => [
  ...pile.pieces.flatMap(expandPiece).filter((s) => !s.ghost && !s.q),
  ...pile.breakables.filter((b) => b.kind === 'table').map((b) => ({ shape: 'box', center: [b.at[0], b.at[1] + b.size![1] / 2, b.at[2]], size: b.size!, turn: 0 }) as unknown as Solid),
];

/** The height something comes to rest at here, coming from height `from`. Big things only rest on big ones. */
export function restAt(x: number, z: number, from: number, solids: readonly Solid[], big: boolean) {
  let best = 0;
  for (const s of solids) {
    const dx = x - s.center[0], dz = z - s.center[2], sin = Math.sin(s.turn), cos = Math.cos(s.turn), [w, h, d] = s.size;
    const u = dx * cos - dz * sin, v = dx * sin + dz * cos;
    if (Math.abs(u) > w / 2 || Math.abs(v) > d / 2 || (big && Math.min(w, d) < 1)) continue;
    // A slope rises from its front to its back.
    const top = s.center[1] - h / 2 + (s.shape === 'wedge' ? h * (0.5 - v / d) : h);
    if (top > best && top <= from + CLIMB) best = top;
  }
  return Math.round(best * 1000) / 1000;
}

/** The box round a part in its own space. */
export function localBox(p: PartData): { min: Vec3; max: Vec3 } {
  const out = buildPart({ ...p, at: [0, 0, 0], turn: 0 }, 1), min: Vec3 = [9, 9, 9], max: Vec3 = [-9, -9, -9];
  const add = (c: readonly number[], r: readonly number[]) => {
    for (const i of [0, 1, 2]) {
      min[i] = Math.min(min[i], c[i] - r[i]);
      max[i] = Math.max(max[i], c[i] + r[i]);
    }
  };
  for (const s of out.pieces.flatMap(expandPiece)) {
    const flat = s.q ? Math.max(...s.size) : 0, sin = Math.abs(Math.sin(s.turn)), cos = Math.abs(Math.cos(s.turn));
    // Tilted pieces are thin, so half their longest side is always enough.
    if (flat) add(s.center, s.size.map((v) => Math.min(v, flat) / 2));
    else add(s.center, [(s.size[0] * cos + s.size[2] * sin) / 2, s.size[1] / 2, (s.size[0] * sin + s.size[2] * cos) / 2]);
  }
  for (const b of out.breakables) add([b.at[0], b.at[1] + (b.size?.[1] ?? 0.24) / 2, b.at[2]], b.size?.map((v) => v / 2) ?? [0.09, 0.12, 0.09]);
  for (const b of out.props) add([b.at[0], b.at[1] + b.size[1] / 2, b.at[2]], b.size.map((v) => v / 2));
  for (const b of out.items) add([b.at[0], b.at[1] + 0.05, b.at[2]], [0.45, 0.08, 0.25]);
  for (const b of out.decor.posters) add(b.at, [b.width / 2, b.width * 0.7, 0.02]);
  for (const b of out.decor.hanging) add([b.at[0], b.at[1] - (b.drop + 0.35) / 2, b.at[2]], [0.3, (b.drop + 0.35) / 2, 0.3]);
  if (out.doors.length) add([0, 1.2, 0], [0.8, 1.2, 0.25]);
  return { min, max };
}

/** A part at a new place, on the wall, floor or furniture it belongs to. */
export function settle(p: PartData, x: number, z: number, level: LevelData, solids: readonly Solid[], onto?: { y: number; wall: number | null }, fine = false): PartData {
  const def = PARTS[p.part], X = level.size[0] / 2, Z = level.size[1] / 2, step = fine ? 0.05 : GRID;
  const tidy = (v: number) => Math.round(v * 1000) / 1000;
  if (p.part === 'door') {
    const w = wallOf(x, z, level.size), wall = { ...w, along: snap(w.along, step) }, [dx, dz] = onWall(wallOf(...onWall(wall, 0, level.size), level.size), 0, level.size);
    return { ...p, at: [tidy(dx), 0, tidy(dz)], turn: (INWARD[w.side] + 360) % 360 };
  }
  if (def.wall !== undefined) {
    // On a wall inside the level when the pointer is on one, otherwise on the nearest outer wall.
    const inner = onto?.wall != null ? { turn: ((Math.round((onto.wall / DEG) * 10) / 10) + 360) % 360, x, z } : wallNear(x, z, solids);
    const near = Math.min(X - Math.abs(x), Z - Math.abs(z));
    if (inner && near > 0.3) return { ...p, at: [tidy(inner.x), p.at[1], tidy(inner.z)], turn: inner.turn };
    const w = wallOf(x, z, level.size), half = Math.max(0, (w.side < 2 ? Z : X) - sizeOf(p)[0] / 2);
    const along = clamp(snap(w.side < 2 ? z : x, step), -half, half), [wx, wz] = onWall({ side: w.side, along }, 0, level.size);
    return { ...p, at: [tidy(wx), p.at[1], tidy(wz)], turn: (INWARD[w.side] + 360) % 360 };
  }
  const sx = clamp(snap(x, step), -X, X), sz = clamp(snap(z, step), -Z, Z);
  if (def.hangs !== undefined) return { ...p, at: [tidy(sx), p.at[1], tidy(sz)] };
  const small = p.part === 'weapon' || p.part === 'dishes', gx = small ? clamp(snap(x, 0.05), -X, X) : sx, gz = small ? clamp(snap(z, 0.05), -Z, Z) : sz;
  return { ...p, at: [tidy(gx), restAt(gx, gz, onto?.y ?? p.at[1], solids, def.group === 'Building' || p.part === 'stall'), tidy(gz)] };
}

/** The side of a wall inside the level that is within reach of a point. */
function wallNear(x: number, z: number, solids: readonly Solid[]) {
  let best: { x: number; z: number; turn: number } | null = null, least = 0.7;
  for (const s of solids) {
    const [w, h, d] = s.size;
    if (s.shape !== 'box' || h < 1.6 || Math.max(w, d) < 1) continue;
    const dx = x - s.center[0], dz = z - s.center[2], sin = Math.sin(s.turn), cos = Math.cos(s.turn), u = dx * cos - dz * sin, v = dx * sin + dz * cos;
    if (Math.abs(u) > w / 2) continue;
    const side = v >= 0 ? 1 : -1, off = Math.abs(Math.abs(v) - d / 2);
    if (off >= least) continue;
    least = off;
    const out = side * (d / 2), at = clamp(snap(u), -w / 2, w / 2);
    best = { x: s.center[0] + at * cos + out * sin, z: s.center[2] - at * sin + out * cos, turn: ((s.turn / DEG + (side < 0 ? 180 : 0)) % 360 + 360) % 360 };
  }
  return best;
}

/** A new part with its usual height. */
export const fresh = (name: PartData['part']): PartData => ({ part: name, at: [0, PARTS[name].wall ?? PARTS[name].hangs ?? 0, 0] });
