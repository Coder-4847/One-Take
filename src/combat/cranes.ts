import type { LoadSpot } from '../world/stageTypes';
import { DEG } from '../core/math';
import type { Fight } from './fight';
import type { Fighter } from './fighter';
import { MOVES } from './moves';

export const CRANE = {
  /** Seconds between two swings of the same load: at least, and how much more at most. */
  pause: [6.5, 6],
  /** So long before it lets go the horn sounds and the lane lights up. */
  notice: 1.5,
  /** Seconds from one end of the lane to the other. */
  swing: 1.7,
  /** How far off the floor it hangs in the middle, and how much higher at the ends. */
  low: 0.32,
  lift: 2.5,
  /** Metres along the lane that the load itself takes up. */
  depth: 2.3,
  damage: 22,
  theirs: 55,
};

/** Where a load hangs, `s` of the way from one end of its lane (-1) to the other (1): along it, and above the floor. */
export const hangs = (spot: LoadSpot, s: number) => ({ along: s * (spot.size[2] / 2), up: CRANE.low + s * s * CRANE.lift });
/** The way from -1 to 1 of a load that swings to `side`, `k` of its time after it was let go. */
export const swung = (side: number, k: number) => -side * Math.cos(Math.PI * Math.min(1, Math.max(0, k)));

export interface Load {
  readonly spot: LoadSpot;
  /** -1 or 1: the end it hangs at, or goes to while it swings. */
  side: number;
  /** Seconds until it is let go. Negative while it swings. */
  wait: number;
  warned: boolean;
  s: number;
}

/**
 * Loads that hang from a crane and swing across the floor. The horn sounds first and the lane
 * lights up. Then whoever stands in it is swept away, no matter whose side he is on.
 */
export class Cranes {
  readonly loads: Load[];
  /** Faster in the last part of a boss fight. */
  haste = 1;
  /** Who has been swept by the swing that is going on, and who has made up his mind about it. */
  private readonly swept = new Set<Fighter>();
  private readonly told = new Set<Fighter>();

  constructor(private readonly fight: Fight, spots: readonly LoadSpot[]) {
    this.loads = spots.map((spot) => ({ spot, side: 1, wait: 0, warned: false, s: 1 }));
    this.reset();
  }
  reset() {
    this.haste = 1;
    this.loads.forEach((l, i) => Object.assign(l, { side: i % 2 ? -1 : 1, s: i % 2 ? -1 : 1, wait: 5.5 + i * 4.2, warned: false }));
    this.swept.clear();
    this.told.clear();
  }

  /** A place in the lane's own directions: across it, and along it. */
  private local({ at, turn }: LoadSpot, p: { x: number; z: number }) {
    const dx = p.x - at[0], dz = p.z - at[2], c = Math.cos(turn * DEG), n = Math.sin(turn * DEG);
    return { across: dx * c - dz * n, along: dx * n + dz * c };
  }

  tick(dt: number) {
    const { fight } = this;
    if (!this.loads.length || !fight.active || (fight.take && !fight.take.seconds)) return;
    this.loads.forEach((l, i) => {
      if (l.wait <= 0) return this.swing(l, dt);
      // One at a time, and not while somebody is held in a planned move.
      if (this.loads.some((o) => o !== l && (o.warned || o.wait <= 0)) && !l.warned) return;
      l.wait -= dt * (l.warned ? 1 : this.haste);
      if (!l.warned && l.wait <= CRANE.notice) {
        l.warned = true;
        this.told.clear();
        fight.emit({ type: 'load', who: fight.mara, strength: 0, load: i, side: -l.side, ...this.middle(l) });
      }
      if (l.warned) this.warn(l);
      if (l.wait <= 0) {
        if (fight.stunt.name) return void (l.wait = 0.05);
        l.side = -l.side;
        l.wait = 0;
        this.swept.clear();
        fight.emit({ type: 'load', who: fight.mara, strength: 1, load: i, side: l.side, ...this.middle(l) });
      }
    });
  }
  private middle({ spot: { at } }: Load) {
    return { x: at[0], y: at[1] + 1, z: at[2] };
  }
  /** Mara stands where the next load comes through. */
  get danger() {
    return this.loads.some((l) => (l.warned || l.wait <= 0) && this.inLane(l, this.fight.mara, 0.2));
  }
  private inLane({ spot }: Load, f: { x: number; y: number; z: number }, more: number) {
    const { across, along } = this.local(spot, f);
    return Math.abs(across) < spot.size[0] / 2 + more && Math.abs(along) < spot.size[2] * 0.45 && Math.abs(f.y - spot.at[1]) < 1.6;
  }

  /** They have worked here for years. Most of them get out of the way, a machine often does not. */
  private warn(l: Load) {
    const { fight } = this;
    if (l.wait > 0.62) return;
    for (const foe of fight.foes) {
      const f = foe.fighter;
      if (!foe.living || this.told.has(f) || !['free', 'guard'].includes(f.state) || !this.inLane(l, f, 0.35)) continue;
      this.told.add(f);
      if (!foe.role?.phases && foe.alert && fight.random() > (foe.brain.temper.machine ? 0.3 : 0.58)) continue;
      const out = this.local(l.spot, f).across >= 0 ? 1 : -1;
      fight.sidestep(f, l.spot.turn * DEG + (out * Math.PI) / 2);
    }
  }

  private swing(l: Load, dt: number) {
    const { fight } = this, { spot } = l, a = spot.turn * DEG;
    const before = l.s;
    l.wait -= dt;
    l.s = swung(l.side, -l.wait / CRANE.swing);
    const { along, up } = hangs(spot, l.s), way = Math.sign(l.s - before) || l.side, speed = Math.abs(l.s - before) * (spot.size[2] / 2) / dt;
    const angle = a + (way > 0 ? 0 : Math.PI);
    for (const f of [fight.mara, ...fight.foes.filter((o) => o.present).map((o) => o.fighter)]) {
      if (this.swept.has(f)) continue;
      const p = f.ragdoll?.points.hips.p ?? { x: f.x, y: f.y, z: f.z }, at = this.local(spot, p), head = f.ragdoll ? p.y + 0.3 : f.y + 1.75, foot = f.ragdoll ? p.y - 0.3 : f.y;
      if (Math.abs(at.across) > spot.size[0] / 2 + 0.24 || Math.abs(at.along - along) > CRANE.depth / 2 + 0.3) continue;
      if (head < spot.at[1] + up || foot > spot.at[1] + up + spot.size[1]) continue;
      this.swept.add(f);
      if (f.ragdoll) {
        f.ragdoll.push({ x: Math.sin(angle) * speed * 1.1, y: 2, z: Math.cos(angle) * speed * 1.1 });
        continue;
      }
      if (f.state === 'dead' || f.state === 'duet') continue;
      // Rolling clear at the last moment counts.
      if (f.state === 'dodge' && f.time < 0.3) continue;
      const mine = f === fight.mara;
      fight.hurt(mine ? fight.thug : fight.mara, f, null, { ...MOVES.pushkick, clip: 'load', damage: mine ? CRANE.damage : CRANE.theirs, posture: 70, reaction: 'down', push: 9.5, lift: 3, height: 'mid', stop: 0.12, heavy: true, limb: undefined, unblockable: true }, angle, fight.spot(f, 1.1));
    }
    if (before * l.s < 0) fight.emit({ type: 'load', who: fight.mara, strength: 2, load: this.loads.indexOf(l), side: l.side, ...this.middle(l) });
    if (-l.wait >= CRANE.swing) {
      l.s = l.side;
      l.warned = false;
      l.wait = CRANE.pause[0] + fight.random() * CRANE.pause[1];
    }
  }
}
