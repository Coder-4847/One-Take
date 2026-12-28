import { GROUPS, RAPIER, type World } from '../physics/physics';
import type { Breakable, StageData } from './stageTypes';

type P = { x: number; y: number; z: number };

export interface Fragile extends Breakable {
  index: number;
  broken: boolean;
  collider: RAPIER.Collider | null;
}

/** Everything on the set that gives way: tables under a body, glass and bowls near a blow or a bullet. */
export class Breakables {
  readonly list: Fragile[];
  onBreak: (f: Fragile, angle: number) => void = () => {};

  constructor(world: World, stage: StageData) {
    this.list = (stage.breakables ?? []).map((b, index) => {
      let collider: RAPIER.Collider | null = null;
      if (b.kind === 'table') {
        const [w, h, l] = b.size!;
        collider = world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(b.at[0], b.at[1] + h / 2, b.at[2]).setCollisionGroups(GROUPS.static).setFriction(0.6));
      }
      return { ...b, index, broken: false, collider };
    });
  }

  reset() {
    for (const f of this.list) {
      f.broken = false;
      f.collider?.setEnabled(true);
    }
  }

  private smash(f: Fragile, angle: number) {
    if (f.broken) return;
    f.broken = true;
    f.collider?.setEnabled(false);
    this.onBreak(f, angle);
    if (f.kind !== 'table') return;
    // What stood on it goes too.
    for (const o of this.list) if (!o.broken && o.kind !== 'table' && this.over(f, { x: o.at[0], y: 0, z: o.at[2] }, 0.05)) this.smash(o, angle);
  }

  /** Point above or beside a table, up to `edge` outside it. */
  private over(f: Fragile, p: P, edge: number) {
    return Math.abs(p.x - f.at[0]) < f.size![0] / 2 + edge && Math.abs(p.z - f.at[2]) < f.size![2] / 2 + edge;
  }

  /** A body hits something at `speed`. */
  impact(p: P, speed: number, angle: number) {
    for (const f of this.list) {
      if (f.broken) continue;
      if (f.kind === 'table') {
        if (speed > 2.6 && p.y > 0.45 && p.y < 1.5 && this.over(f, p, 0.32)) this.smash(f, angle);
      } else if (speed > 1.6 && Math.hypot(p.x - f.at[0], p.y - f.at[1], p.z - f.at[2]) < 0.3 + Math.min(speed, 7) * 0.05) this.smash(f, angle);
    }
  }

  /** Someone is driven into the furniture while still on their feet. Returns true when a table went. */
  shove(p: P, speed: number, angle: number) {
    let went = false;
    for (const f of this.list) {
      if (f.broken || f.kind !== 'table' || speed < 3 || p.y > 0.4 || !this.over(f, p, 0.42)) continue;
      const toward = (f.at[0] - p.x) * Math.sin(angle) + (f.at[2] - p.z) * Math.cos(angle);
      if (toward < 0) continue;
      this.smash(f, angle);
      went = true;
    }
    return went;
  }

  /** A bullet's path. */
  line(a: P, b: P, reach = 0.13) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l2 = dx * dx + dy * dy + dz * dz || 1;
    for (const f of this.list) {
      if (f.broken || f.kind === 'table') continue;
      const x = f.at[0] - a.x, y = f.at[1] + 0.1 - a.y, z = f.at[2] - a.z;
      const k = (x * dx + y * dy + z * dz) / l2;
      if (k < 0 || k > 1 + 2.6 / Math.sqrt(l2)) continue;
      if (Math.hypot(x - dx * k, y - dy * k, z - dz * k) < reach) this.smash(f, Math.atan2(dx, dz));
    }
  }
}
