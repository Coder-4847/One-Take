import { GROUPS, RAPIER, type World } from '../physics/physics';
import type { Breakable, StageData } from './stageTypes';

type P = { x: number; y: number; z: number };

export interface Fragile extends Breakable {
  index: number;
  broken: boolean;
  collider: RAPIER.Collider | null;
  /** What it still takes: 2 for a fence, less for glass and paper. A light blow takes 1. */
  left: number;
}
const HOLDS = { boards: 2, pickets: 2, plaster: 2, door: 2, glass: 1, paper: 1 };
const holds = (b: Breakable) => (b.kind === 'panel' ? HOLDS[b.look ?? 'boards'] : 1);

/** Everything on the set that gives way: tables under a body, glass and bowls near a blow or a bullet. */
export class Breakables {
  readonly list: Fragile[];
  onBreak: (f: Fragile, angle: number) => void = () => {};
  /** A panel took a blow and still stands. */
  onCrack: (f: Fragile, angle: number) => void = () => {};

  constructor(world: World, stage: StageData) {
    this.list = (stage.breakables ?? []).map((b, index) => {
      let collider: RAPIER.Collider | null = null;
      if (b.kind === 'table') {
        const [w, h, l] = b.size!;
        collider = world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(b.at[0], b.at[1] + h / 2, b.at[2]).setCollisionGroups(GROUPS.static).setFriction(0.6));
      }
      if (b.kind === 'panel') {
        const [w, h, l] = b.size!, a = ((b.turn ?? 0) * Math.PI) / 360;
        collider = world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, Math.max(0.05, l / 2)).setTranslation(b.at[0], b.at[1] + h / 2, b.at[2]).setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }).setCollisionGroups(GROUPS.static).setFriction(0.4));
      }
      return { ...b, index, broken: false, collider, left: holds(b) };
    });
  }

  reset() {
    for (const f of this.list) {
      f.broken = false;
      f.left = holds(f);
      f.collider?.setEnabled(true);
    }
  }

  smash(f: Fragile, angle: number) {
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
    const { x, z } = this.local(f, p);
    return Math.abs(x) < f.size![0] / 2 + edge && Math.abs(z) < f.size![2] / 2 + edge;
  }
  /** A place as the panel sees it: x along it, z through it. */
  private local(f: Fragile, p: { x: number; z: number }) {
    const a = ((f.turn ?? 0) * Math.PI) / 180, dx = p.x - f.at[0], dz = p.z - f.at[2];
    return { x: dx * Math.cos(a) - dz * Math.sin(a), z: dx * Math.sin(a) + dz * Math.cos(a) };
  }

  /** Something hits a panel. True when it gives way. */
  crack(f: Fragile, angle: number, force: number) {
    if (f.broken) return false;
    f.left -= force;
    if (f.left <= 0) this.smash(f, angle);
    else this.onCrack(f, angle);
    return f.broken;
  }
  /** A fist, a foot or a weapon swung at `angle` from here. The nearest panel in its way takes it. */
  blow(p: P, angle: number, reach: number, force: number) {
    let best: Fragile | null = null, near = reach;
    for (const f of this.list) {
      if (f.broken || f.kind !== 'panel' || p.y > f.at[1] + f.size![1] || p.y < f.at[1] - 0.6) continue;
      const here = this.local(f, p), side = Math.sign(here.z) || 1;
      if (Math.abs(here.z) > reach) continue;
      // How far along the blow it is, and whether it meets the panel or the air beside it.
      const a = angle - ((f.turn ?? 0) * Math.PI) / 180, into = -Math.cos(a) * side;
      if (into < 0.35) continue;
      const d = Math.abs(here.z) / into, x = here.x + Math.sin(a) * d;
      if (d > near || Math.abs(x) > f.size![0] / 2 + 0.12) continue;
      best = f;
      near = d;
    }
    if (best) this.crack(best, angle, force);
    return best;
  }

  /** A body hits something at `speed`. */
  impact(p: P, speed: number, angle: number) {
    for (const f of this.list) {
      if (f.broken) continue;
      if (f.kind === 'table') {
        if (speed > 2.6 && p.y > 0.45 && p.y < 1.5 && this.over(f, p, 0.32)) this.smash(f, angle);
      } else if (f.kind === 'panel') {
        if (speed > 2.2 && p.y > f.at[1] && p.y < f.at[1] + f.size![1] + 0.2 && this.over(f, p, 0.34)) this.smash(f, angle);
      } else if (speed > 1.6 && Math.hypot(p.x - f.at[0], p.y - f.at[1], p.z - f.at[2]) < 0.3 + Math.min(speed, 7) * 0.05) this.smash(f, angle);
    }
  }

  /** Someone is driven into the furniture while still on their feet. Returns true when a table went. */
  shove(p: P, speed: number, angle: number) {
    let went = false;
    for (const f of this.list) {
      if (f.broken || (f.kind !== 'table' && f.kind !== 'panel') || speed < 3 || Math.abs(p.y - f.at[1]) > 0.4 || !this.over(f, p, 0.42)) continue;
      const turn = ((f.turn ?? 0) * Math.PI) / 180, toward = f.kind === 'panel' ? -this.local(f, p).z * Math.cos(angle - turn) : (f.at[0] - p.x) * Math.sin(angle) + (f.at[2] - p.z) * Math.cos(angle);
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
      if (f.kind === 'panel') {
        if (f.look !== 'glass' && f.look !== 'paper') continue;
        // The bullet ends at the pane, so its path is drawn out a little.
        const p = this.local(f, a), q = this.local(f, { x: b.x + dx * 0.02, z: b.z + dz * 0.02 }), n = Math.sqrt(l2), ends = q.z + ((q.z - p.z) / n) * 0.3;
        if (p.z * ends > 0 || Math.abs(p.z - q.z) < 1e-4) continue;
        const k = p.z / (p.z - q.z), x = p.x + (q.x - p.x) * k, y = a.y + dy * k;
        if (Math.abs(x) < f.size![0] / 2 && y > f.at[1] && y < f.at[1] + f.size![1]) this.smash(f, Math.atan2(dx, dz));
        continue;
      }
      const x = f.at[0] - a.x, y = f.at[1] + 0.1 - a.y, z = f.at[2] - a.z;
      const k = (x * dx + y * dy + z * dz) / l2;
      if (k < 0 || k > 1 + 2.6 / Math.sqrt(l2)) continue;
      if (Math.hypot(x - dx * k, y - dy * k, z - dz * k) < reach) this.smash(f, Math.atan2(dx, dz));
    }
  }
}
