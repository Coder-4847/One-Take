import type { Step } from '../world/stageTypes';
import type { Breakables } from '../world/breakables';
import type { Fight } from './fight';
import type { Foe } from './foe';
import type { Role } from './take';

export const CHASE = {
  /** He runs on when she is this close, whoever is still in her way. */
  close: 5.5,
  /** Further behind than this he stops and looks round for her. */
  far: 15,
  /** How close he has to come to a mark. */
  near: 0.55,
};

/**
 * Somebody runs away from her: from mark to mark, over fences and straight through them. He cannot
 * be lost. He looks round when she falls behind, waits while his friends hold her up, and at the
 * last mark there is nowhere left to run.
 */
export class Chase {
  foe: Foe | null = null;
  /** The mark he is on his way to. */
  index = 0;
  private stuck = 0;
  private best = 9;
  private waited = 0;

  constructor(private readonly fight: Fight, readonly steps: readonly Step[], private readonly breakables: Breakables | null) {}

  /** Still running. */
  get on() {
    return !!this.foe?.away;
  }
  begin(foe: Foe, _role: Role) {
    this.foe = foe;
    foe.away = true;
    this.index = 1;
    this.stuck = this.waited = 0;
    this.best = 9;
    const [x, y, z] = this.steps[0].at, [a, , b] = this.steps[1].at;
    for (let k = 0; k < 2; k++) foe.fighter.body.place(x, y, z, Math.atan2(a - x, b - z));
  }
  reset() {
    if (this.foe) this.foe.away = false;
    this.foe = null;
  }

  tick(dt: number) {
    const { foe, fight, steps } = this;
    if (!foe?.away) return;
    const f = foe.fighter, { mara } = fight, step = steps[this.index], { intent } = f, behind = f.toward(mara);
    delete intent.face;
    delete intent.drive;
    intent.walk = false;
    if (!step) return this.turn();
    const dx = step.at[0] - f.x, dz = step.at[2] - f.z, d = Math.hypot(dx, dz), way = Math.atan2(dx, dz);
    const before = steps[this.index - 1];
    // Out of breath, or his friends are busy with her.
    const waiting = before.how === 'wait' && behind.distance > CHASE.close && (fight.living > 0 || behind.distance > 9);
    if (f.body.grounded && (waiting || behind.distance > CHASE.far) && this.waited < 40) {
      this.waited += dt;
      Object.assign(intent, { x: 0, z: 0, sprint: false, face: behind.angle });
      if (f.state === 'free' && f.flourish <= 0 && this.waited > 1.2 && Math.floor(this.waited / 4) !== Math.floor((this.waited - dt) / 4)) f.perform('tauntCome');
      this.stuck = 0;
      this.best = d;
      return;
    }
    if (f.flourish > 0) {
      f.flourish = 0;
      f.action = null;
    }
    this.waited = 0;
    Object.assign(intent, { x: Math.sin(way), z: Math.cos(way), sprint: true });
    if (step.how === 'smash' && f.body.speed > 2) this.breakables?.shove(f, 9, way);
    // Whatever holds him up, he is never left standing in a corner.
    this.stuck = d < this.best - 0.02 ? 0 : this.stuck + dt;
    this.best = Math.min(this.best, d);
    if (this.stuck > 1.4) {
      const [x, y, z] = step.at;
      if (step.how === 'smash') for (const b of this.breakables?.list ?? []) if (!b.broken && b.kind === 'panel' && Math.hypot(b.at[0] - (f.x + x) / 2, b.at[2] - (f.z + z) / 2) < 1.6) this.breakables!.smash(b, way);
      f.body.place(x, y, z, way);
      return this.next();
    }
    if (d > CHASE.near + f.body.speed * 0.03) return;
    if (step.how === 'hop' && f.body.grounded && steps[this.index + 1]) {
      const [x, , z] = steps[this.index + 1].at, a = Math.atan2(x - f.x, z - f.z), far = Math.min(4.2, Math.hypot(x - f.x, z - f.z)), g = f.body.gravity, up = Math.sqrt(2 * g * 1.35), air = (2 * up) / g;
      f.body.facing = a;
      f.body.launch((Math.sin(a) * far) / air, up, (Math.cos(a) * far) / air);
      fight.emit({ type: 'leap', who: f, strength: 0.6, ...fight.spot(f, 0.1) });
    }
    this.next();
  }
  private next() {
    this.index++;
    this.stuck = 0;
    this.best = 99;
    if (this.index >= this.steps.length) this.turn();
  }
  /** Cornered. */
  private turn() {
    const { foe, fight } = this;
    if (!fight.take!.last) {
      // His friends are still between them.
      const { intent } = foe!.fighter;
      Object.assign(intent, { x: 0, z: 0, sprint: false, face: foe!.fighter.toward(fight.mara).angle });
      return;
    }
    foe!.away = false;
    foe!.alert = true;
    foe!.fighter.intent.sprint = false;
    foe!.brain.reset(1);
    fight.emit({ type: 'cornered', who: foe!.fighter, strength: 1, ...fight.spot(foe!.fighter, 1) });
  }
}
