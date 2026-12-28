import { GROUPS, RAPIER, type World } from '../physics/physics';
import type { Fight } from './fight';

/** Keeps track of the last safe place on a roof, and what a fall into the street costs. */
export class Falls {
  /** Told just before she is put back. */
  onFall: () => void = () => {};
  private safe = { x: 0, y: 0, z: 0, facing: 0 };
  private wait = 0;

  constructor(private readonly world: World, private readonly fight: Fight, readonly pit: number) {
    this.reset();
  }

  reset() {
    const { current } = this.fight.mara.body;
    this.safe = { ...current };
    this.wait = 0;
  }

  /** Solid roof all round, so she never comes back on the brink. */
  private steady(x: number, y: number, z: number) {
    return [[0.8, 0.8], [0.8, -0.8], [-0.8, 0.8], [-0.8, -0.8]].every(([dx, dz]) => {
      const hit = this.world.castRay(new RAPIER.Ray({ x: x + dx, y: y + 0.6, z: z + dz }, { x: 0, y: -1, z: 0 }), 0.9, true, undefined, GROUPS.cameraQuery);
      return !!hit && hit.timeOfImpact > 0.05;
    });
  }

  tick(dt: number) {
    const { mara, take, parkour } = this.fight;
    this.wait -= dt;
    for (const { fighter, present } of this.fight.foes) if (present && (fighter.ragdoll?.points.hips.p.y ?? fighter.y) < this.pit && !take?.won) this.fight.lost(fighter);
    if (mara.y < this.pit) {
      if (mara.state === 'dead') return;
      this.onFall();
      if (take) take.falls++;
      parkour.reset();
      const { x, y, z, facing } = this.safe;
      mara.ragdoll = null;
      mara.free();
      for (let i = 0; i < 2; i++) mara.body.place(x, y, z, facing);
      mara.health = Math.max(1, mara.health - 12);
      mara.slide.x = mara.slide.z = 0;
      this.fight.clearInput();
      return;
    }
    if (this.wait > 0 || !mara.body.grounded || mara.state !== 'free' || mara.y < this.pit + 0.5) return;
    this.wait = 0.2;
    if (this.steady(mara.x, mara.y, mara.z)) this.safe = { x: mara.x, y: mara.y, z: mara.z, facing: mara.body.facing };
  }
}
