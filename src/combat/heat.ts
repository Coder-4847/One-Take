import { angleDelta, clamp, DEG } from '../core/math';
import type { HotSpot } from '../world/stageTypes';
import type { Fight, Spot } from './fight';
import type { Fighter } from './fighter';
import type { Item } from './items';
import { MOVES, type Move } from './moves';

export const HEAT = {
  /** What a stove or a fire does to one of them, and to her. */
  damage: 20,
  mine: 6,
  /** Boiling soup, near the middle of the puddle. */
  soup: 24,
  soupMine: 6,
  /** How fast somebody has to be driven into it, in m/s. Nobody burns by walking past. */
  speed: 1.5,
  /** Seconds until the same person can burn again. */
  wait: 1.6,
  /** Metres from the edge of a stove to the middle of a body that touches it. */
  touch: 0.52,
};

const BURN: Move = { ...MOVES.pushkick, clip: 'burn', posture: 55, push: 4.2, lift: 1.4, reaction: 'stagger', stop: 0.07, heavy: true, limb: undefined };

/** The point of it that is closest to somebody. A live rail is long. */
function nearest(s: HotSpot, p: { x: number; z: number }) {
  const a = s.turn * DEG, dx = p.x - s.at[0], dz = p.z - s.at[2], c = Math.cos(a), n = Math.sin(a);
  const x = clamp(dx * c - dz * n, -s.size[0] / 2, s.size[0] / 2) * 0.6, z = clamp(dx * n + dz * c, -s.size[1] / 2, s.size[1] / 2) * (s.size[1] > 3 ? 1 : 0.6);
  return { x: s.at[0] + x * c + z * n, z: s.at[2] - x * n + z * c };
}

/** Stoves, fires and boiling pots. They only hurt those who are thrown, kicked or knocked into them. */
export class Heat {
  private readonly cool = new Map<Fighter, number>();

  constructor(private readonly fight: Fight, readonly spots: readonly HotSpot[]) {}

  reset() {
    this.cool.clear();
  }

  tick(dt: number) {
    if (!this.spots.length) return;
    const { mara, foes } = this.fight;
    for (const [f, left] of this.cool) this.cool.set(f, left - dt);
    if (this.fight.stunt.name) return;
    for (const f of [mara, ...foes.filter((o) => o.present).map((o) => o.fighter)]) {
      if ((this.cool.get(f) ?? 0) > 0) continue;
      let p: Spot, speed: number;
      if (f.ragdoll) {
        if (f.state === 'dead' && f.time > 1.5) continue;
        const { p: q, last } = f.ragdoll.points.chest;
        p = q;
        speed = f.time < 0.25 ? 9 : Math.hypot(q.x - last.x, q.z - last.z) * 120;
      } else {
        if (f.state !== 'hit' && f.state !== 'stunned') continue;
        p = { x: f.x, y: f.y + 0.8, z: f.z };
        speed = Math.hypot(f.slide.x, f.slide.z);
      }
      if (speed < HEAT.speed) continue;
      const spot = this.spots.find((s) => this.reaches(s, p));
      if (spot) this.touch(f, spot, p);
    }
  }

  /** Somebody she knocks away near a fire goes into it. Gives the way he flies, and how much further. */
  draw(f: Fighter, move: Move, angle: number) {
    if (move.clip === 'burn' || move.push < 2) return { angle, more: 1 };
    let best = 0.62, to: { angle: number; more: number } | null = null;
    for (const s of this.spots) {
      const p = nearest(s, f), dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz);
      if (d > (move.reaction === 'down' ? 2.6 : 1.6) || Math.abs(s.at[1] - f.y) > 0.5) continue;
      const a = Math.atan2(dx, dz), off = Math.abs(angleDelta(angle, a));
      if (off < best) {
        best = off;
        to = { angle: a, more: 1.45 };
      }
    }
    return to ?? { angle, more: 1 };
  }

  /** The closest hot thing that a body here would touch. */
  private reaches(s: HotSpot, p: Spot) {
    const a = s.turn * DEG, dx = p.x - s.at[0], dz = p.z - s.at[2];
    const x = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - s.size[0] / 2, z = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - s.size[1] / 2;
    return Math.hypot(Math.max(0, x), Math.max(0, z)) < HEAT.touch && p.y > s.at[1] - 0.2 && p.y < s.at[1] + s.height + 0.8;
  }

  private touch(f: Fighter, s: HotSpot, p: Spot) {
    this.cool.set(f, HEAT.wait);
    const c = nearest(s, p), away = Math.atan2(p.x - c.x, p.z - c.z), at = { x: p.x - Math.sin(away) * 0.2, y: s.at[1] + s.height, z: p.z - Math.cos(away) * 0.2 };
    this.fight.emit({ type: 'burn', who: f, strength: 1, how: s.kind ?? 'fire', ...at });
    this.scorch(f, f === this.fight.mara ? HEAT.mine : HEAT.damage, away, at);
    // Whatever was boiling there comes down with him.
    const pot = this.fight.guns.armoury.items.find((i) => i.weapon.thrown.scalds && i.state === 'rest' && !i.gone && Math.hypot(i.p.x - p.x, i.p.z - p.z) < 1.1);
    if (pot) this.fight.guns.spill(pot, { x: p.x + Math.sin(away) * 0.5, y: f.y + 0.1, z: p.z + Math.cos(away) * 0.5 });
  }

  /** Boiling soup goes everywhere. */
  splash(item: Item, thrower: Fighter | null) {
    const r = item.weapon.thrown.scalds!, { mara, foes } = this.fight, at = { x: item.p.x, y: item.p.y, z: item.p.z };
    // A fire extinguisher throws everyone off balance rather than burning them.
    const cold = item.kind === 'extinguisher';
    if (cold) this.fight.emit({ type: 'cloud', who: thrower ?? mara, angle: 0, strength: r, ...at });
    else this.fight.emit({ type: 'spill', who: thrower ?? mara, strength: r, ...at });
    for (const f of [mara, ...foes.filter((o) => o.present).map((o) => o.fighter)]) {
      const angle = Math.atan2(f.x - at.x, f.z - at.z), d = Math.hypot(f.x - at.x, f.z - at.z), mine = f === mara;
      // What she throws herself only reaches her when she stands in the middle of it.
      if (f.state === 'dead' || f.state === 'dodge' || Math.abs(f.y - at.y) > 2 || d > (mine ? r * (thrower === mara ? 0.35 : 0.6) : r)) continue;
      this.cool.set(f, HEAT.wait);
      this.scorch(f, (mine ? HEAT.soupMine : HEAT.soup) * (cold ? 0.45 : 1) * clamp(1.25 - d / r / 2, 0.6, 1.1), angle, this.fight.spot(f, 0.9));
    }
  }

  private scorch(f: Fighter, damage: number, angle: number, at: Spot) {
    const { fight } = this;
    if (!f.limp) {
      if (f.standing) fight.hurt(f === fight.mara ? fight.thug : fight.mara, f, null, { ...BURN, damage }, angle, at);
      return;
    }
    if (f.state === 'dead') return;
    f.health = Math.max(fight.floor(f), f.health - damage);
    f.ragdoll!.push({ x: Math.sin(angle) * 2, y: 2.4, z: Math.cos(angle) * 2 }, 'chest', 0.7);
    if (f.health <= 0) fight.countKnockout(f === fight.mara ? fight.thug : fight.mara, f);
  }
}
