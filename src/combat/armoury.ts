import { clamp, lerp, remap } from '../core/math';
import { GROUPS, RAPIER, type World } from '../physics/physics';
import type { Fighter } from './fighter';
import { Item, type ItemSpawn } from './items';
import { COMBAT, MOVES, type Move } from './moves';
import { MISSILES, WEAPONS, type WeaponKind } from './weapons';

type P = { x: number; y: number; z: number };

/** All weapons on the stage, and the geometry of shots. The fight decides what a hit means. */
export class Armoury {
  readonly items: Item[] = [];

  constructor(
    private readonly world: World,
    private readonly spawns: readonly ItemSpawn[],
  ) {
    this.reset();
  }

  reset() {
    this.items.length = 0;
    for (const s of this.spawns) this.items.push(new Item(s.kind, s));
  }

  /** Puts used and scattered weapons back, except what someone is holding. */
  restock() {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      if (item.state === 'held' && !item.gone) continue;
      if (item.home) item.goHome();
      else this.items.splice(i, 1);
    }
  }

  give(kind: WeaponKind, to: Fighter) {
    const item = new Item(kind, null, WEAPONS[kind].thug?.ammo);
    item.take(to, 0.01);
    item.join = 1;
    this.items.push(item);
    return item;
  }

  /** One piece out of a hand that holds several. */
  single(kind: WeaponKind) {
    const item = new Item(kind, null, 1);
    this.items.push(item);
    return item;
  }

  /** Closest free item, measured flat along the floor. */
  nearest(from: P, state: 'rest' | 'air', reach: number, minY: number, maxY: number) {
    let best: Item | null = null, distance = reach;
    for (const item of this.items) {
      if (item.gone || item.pin || MISSILES.has(item.kind) || item.state !== state || item.thrower) continue;
      const height = item.p.y - from.y;
      const d = Math.hypot(item.p.x - from.x, item.p.z - from.z);
      if (d >= distance || height < minY || height > (item.stuck ? 2.2 : maxY)) continue;
      best = item;
      distance = d;
    }
    return best;
  }

  /** Nothing solid between two chests. */
  clear(a: Fighter, b: Fighter) {
    const from = { x: a.x, y: a.y + 1.35, z: a.z }, to = { x: b.x, y: b.y + 1.15, z: b.z };
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    return !this.world.castRay(new RAPIER.Ray(from, d), 1, true, undefined, GROUPS.groundQuery);
  }

  /** Where a bullet ends. It knocks loose boxes on its way. */
  trace(from: P, yaw: number, pitch: number, force: number, range = 45) {
    const dir = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
    const hit = this.world.castRay(new RAPIER.Ray(from, dir), range, true, undefined, GROUPS.groundQuery);
    const d = hit?.timeOfImpact ?? range;
    const at = { x: from.x + dir.x * d, y: from.y + dir.y * d, z: from.z + dir.z * d };
    const body = hit?.collider.parent();
    if (body?.isDynamic() && force) body.applyImpulseAtPoint({ x: dir.x * force, y: dir.y * force + force * 0.2, z: dir.z * force }, at, true);
    return { ...at, wall: !!hit, distance: d };
  }
}

/** Turns a shot into a blow the fight can judge like any other. */
export function shotMove(kind: WeaponKind, distance: number, byThug: boolean, power = 1): Move {
  const w = WEAPONS[kind], s = w.shot!;
  const base = MOVES.thugShoot;
  const heavy = s.pellets > 1 || s.posture >= 30;
  if (byThug) {
    const t = w.thug!;
    return { ...base, damage: s.pellets > 1 ? t.damage * lerp(1, 0.35, remap(distance, 3, 9)) : t.damage, reaction: t.reaction, posture: 10, heavy, stop: 0.05 };
  }
  const close = distance < COMBAT.pointBlank;
  const reach = clamp(remap(distance, s.near, s.far), 0, 1);
  return {
    ...base,
    damage: lerp(s.damage, s.farDamage, reach) * (close && !s.beam ? 1.2 : 1) * power,
    posture: s.posture * (s.beam ? 1 : lerp(1, 0.5, reach)) * power,
    reaction: power < 0.85 ? (power < 0.5 ? 'body' : 'stagger') : close ? s.closeReaction : s.pellets > 1 && reach > 0.8 ? 'body' : s.reaction,
    push: s.push * lerp(1, 0.4, reach), lift: s.lift, stop: s.stop * (close ? 1.7 : 1),
    height: close || !heavy ? 'mid' : 'high', heavy,
  };
}
