import type { TrapSpot } from '../world/stageTypes';
import type { Fight } from './fight';
import type { Fighter } from './fighter';
import { COMBAT, MOVES } from './moves';

export const TRAPS = { reach: 0.34, damage: 14, theirs: 34, hold: 0.9 };
export interface Trap extends TrapSpot { shut: boolean }

/** Iron jaws in the leaves. The men know where they lie, so only a man who is pushed steps into one. */
export class Traps {
  readonly list: Trap[];
  constructor(private readonly fight: Fight, spots: readonly TrapSpot[]) {
    this.list = spots.map((s) => ({ ...s, shut: false }));
  }
  reset() {
    for (const t of this.list) t.shut = false;
  }
  tick() {
    const { fight } = this;
    if (!this.list.length || fight.stunt.name) return;
    for (const f of [fight.mara, ...fight.foes.filter((o) => o.present).map((o) => o.fighter)]) for (const t of this.list) {
      if (t.shut) continue;
      const p = f.ragdoll?.points.hips.p ?? f, d = Math.hypot(p.x - t.at[0], p.z - t.at[2]);
      if (d > (f.ragdoll ? 0.5 : TRAPS.reach) || Math.abs(p.y - t.at[1]) > (f.ragdoll ? 0.45 : 0.25)) continue;
      const mine = f === fight.mara, driven = ['hit', 'stunned', 'recoil'].includes(f.state);
      if (f.ragdoll ? f.state === 'dead' && f.time > 2 : !f.body.grounded || (mine ? fight.parkour.active : !driven)) continue;
      this.snap(t, f);
    }
  }
  /** A weapon that lands in one shuts it as well. */
  private snap(t: Trap, f: Fighter) {
    t.shut = true;
    const { fight } = this, mine = f === fight.mara, [x, y, z] = t.at;
    fight.emit({ type: 'trap', who: f, strength: 1, x, y: y + 0.2, z });
    if (f.state === 'dead') return;
    const damage = mine ? TRAPS.damage : TRAPS.theirs;
    if (f.limp) {
      f.health = Math.max(fight.floor(f), f.health - damage);
      if (f.health <= 0) fight.countKnockout(mine ? fight.thug : fight.mara, f);
      return;
    }
    fight.hurt(mine ? fight.thug : fight.mara, f, null, { ...MOVES.pushkick, clip: 'trap', damage, posture: mine ? 40 : COMBAT.posture, reaction: 'leg', push: 0, lift: 0, height: 'low', stop: 0.08, heavy: false, limb: undefined }, f.body.facing, { x, y: y + 0.25, z });
    f.slide.x = f.slide.z = 0;
  }
}
