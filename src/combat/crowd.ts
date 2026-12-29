import { angleDelta, clamp, DEG } from '../core/math';
import type { Fight } from './fight';
import type { Foe } from './foe';
import { MOVES, type MoveName } from './moves';

/** Every number that decides how hard a group presses. */
export const CROWD = {
  /** Seconds between two men starting to attack, by how many are standing. */
  pause: { 2: 0.55, 3: 0.5, 4: 0.42 } as Record<number, number>,
  /** How many may be attacking at the same time. */
  seats: { 2: 1, 3: 2, 4: 2 } as Record<number, number>,
  /** Blows from different men never land closer together than this, so each can be parried. */
  apart: 0.44,
  /** Seconds between shots from different guns. */
  shots: 1.5,
  /** Nobody new attacks for this long after she was hit, or got up. */
  mercy: 0.75,
  mercyUp: 1.1,
  /** Half of what the camera sees, in degrees, and how long someone outside it has to wait for a turn. */
  view: 40,
  patience: 2.6,
  /** Extra warning from outside the picture, in seconds. */
  notice: 0.22,
  /** Distance from her at which the others wait. */
  ring: 3.1,
};

/**
 * Directs a group. It hands out turns, keeps blows apart, and spreads the men around her, so a
 * crowd presses without ever landing two blows she could not have answered. One man alone is
 * left to himself.
 */
export class Crowd {
  private sinceStart = 9;
  private sinceShot = 9;
  private mercy = 0;

  constructor(private readonly fight: Fight) {}

  reset() {
    this.sinceStart = this.sinceShot = 9;
    this.mercy = 0;
  }

  /** She was hit, or is getting up. */
  spare(seconds: number) {
    this.mercy = Math.max(this.mercy, seconds);
  }

  /** Whether the camera shows him. It stands behind her and looks along `look`. */
  sees(foe: Foe, look: number) {
    const { mara } = this.fight, f = foe.fighter;
    const x = f.x - mara.x + Math.sin(look) * 3, z = f.z - mara.z + Math.cos(look) * 3;
    return Math.abs(angleDelta(look, Math.atan2(x, z))) < CROWD.view * DEG;
  }

  tick(dt: number, look: number | undefined) {
    const { fight } = this, { mara } = fight;
    this.sinceStart += dt;
    this.sinceShot += dt;
    this.mercy -= dt;
    const men = fight.foes.filter((f) => f.living && f.alert);
    for (const f of men) f.unseen = look !== undefined && !this.sees(f, look);
    if (men.length < 2 && men[0]?.stalks) return this.stalk(dt, men[0]);
    if (men.length < 2) {
      for (const f of men) f.turn = true;
      return;
    }
    const n = Math.min(men.length, 4);
    let busy = 0, guns = 0;
    for (const f of men) {
      const { fighter } = f, attacking = fighter.state === 'attack';
      f.waited += dt;
      f.taunt -= dt;
      if (!f.turn) continue;
      f.turnTime += dt;
      if (attacking) f.used = true;
      // The turn ends with the string, when he is hit out of it, or when he makes nothing of it.
      if (!attacking && ((f.used && !f.brain.stringing) || f.turnTime > (fighter.ranged ? 3 : 2) || !['free', 'guard'].includes(fighter.state))) {
        f.turn = false;
        f.waited = 0;
      } else if (fighter.ranged) guns++;
      else busy++;
    }
    const open = this.mercy <= 0 && mara.standing && !fight.stunt.name;
    if (open && this.sinceStart > CROWD.pause[n]) {
      const next = men
        .filter((f) => !f.turn && ['free', 'guard'].includes(f.fighter.state) && !f.entrance && (f.fighter.ranged ? !guns && this.sinceShot > CROWD.shots && !f.unseen : busy < CROWD.seats[n]))
        .filter((f) => !f.unseen || f.waited > CROWD.patience)
        .map((f) => ({ f, score: this.claim(f) }))
        .sort((a, b) => b.score - a.score)[0];
      if (next) {
        Object.assign(next.f, { turn: true, turnTime: 0, used: false });
        this.sinceStart = 0;
        next.f.brain.eager(0.04 + fight.random() * 0.24);
        if (next.f.stalks && next.f.fighter.toward(mara).distance > 6) fight.emit({ type: 'rustle', who: next.f.fighter, strength: 1, ...fight.spot(next.f.fighter, 0.5) });
      }
    }
    this.spread(men);
  }

  /** One man alone in the fog: comes, strikes, and is gone again. */
  private stalk(dt: number, f: Foe) {
    const { fight } = this, { fighter } = f, attacking = fighter.state === 'attack';
    Object.assign(f.hold, { range: 10, drift: Math.sin(this.sinceShot * 0.2) > 0 ? 0.8 : -0.8 });
    f.waited += dt;
    if (f.turn) {
      f.turnTime += dt;
      if (attacking) f.used = true;
      if (!attacking && ((f.used && !f.brain.stringing) || f.turnTime > 6)) Object.assign(f, { turn: false, waited: 0 });
    } else if (f.waited > 2.4 && this.mercy <= 0) {
      Object.assign(f, { turn: true, turnTime: 0, used: false });
      f.brain.eager(0.1);
      fight.emit({ type: 'rustle', who: fighter, strength: 1, ...fight.spot(fighter, 0.5) });
    }
  }

  /** Who should go next: whoever waited longest, is close, and is in the picture. */
  private claim(f: Foe) {
    const { fight } = this, { distance } = f.fighter.toward(fight.mara);
    return Math.min(f.waited, 8) * 0.5 - Math.max(0, distance - 2.4) * 0.45 - (f.unseen ? 1.6 : 0) - (f.lost ? 4 : 0) + (f === fight.target ? 0.7 : 0) - (f.role?.temper.patient ?? 0) * (fight.foes.filter((o) => o.living).length - 1) + fight.random() * 1.1;
  }

  /** Those who wait stand round her instead of behind each other. The shield goes in front of a gun. */
  private spread(men: Foe[]) {
    const { fight } = this, { mara } = fight;
    const at = men.map((f) => mara.toward(f.fighter).angle);
    const gun = men.findIndex((f) => f.fighter.ranged);
    men.forEach((f, i) => {
      let nearest = Infinity;
      men.forEach((_, j) => {
        if (j === i) return;
        const off = angleDelta(at[j], at[i]);
        if (Math.abs(off) < Math.abs(nearest)) nearest = off || 0.01 * (i - j);
      });
      const crowded = clamp(1.5 - Math.abs(nearest), 0, 1);
      let drift = Math.sign(nearest) * crowded;
      if (f.role?.look === 'guard' && gun >= 0 && gun !== i) {
        // Beside the line of fire, not in it.
        const want = angleDelta(at[i], at[gun]);
        drift = clamp(want - Math.sign(want) * 0.42, -1, 1);
      }
      f.hold.drift = drift;
      // Out of the fog and back into it.
      f.hold.range = f.stalks ? 9.2 + (i % 2) * 1.6 : CROWD.ring + (i % 2) * 0.55 + (f.brain.temper.nimble < 0.7 ? -0.3 : 0);
    });
  }

  /** Whether one more may hit back right now without it being his turn. */
  room(foe: Foe) {
    const men = this.fight.foes.filter((f) => f.living);
    if (men.length < 2 || foe.turn) return true;
    return this.mercy <= 0 && men.filter((f) => f.turn && !f.fighter.ranged).length < (CROWD.seats[Math.min(men.length, 4)] ?? 2);
  }

  /** Someone starts an attack. Returns the seconds he should hold his wind-up so blows do not land together. */
  began(foe: Foe, name: MoveName, landing: number) {
    const { fight } = this;
    const shoots = !!MOVES[name].effect;
    if (shoots) this.sinceShot = 0;
    if (fight.foes.filter((f) => f.living).length < 2) return 0;
    this.sinceStart = 0;
    if (!foe.turn) Object.assign(foe, { turn: true, turnTime: 0 });
    foe.used = true;
    let delay = foe.unseen ? CROWD.notice : 0;
    const others = fight.foes.filter((f) => f !== foe && f.present && f.fighter.state === 'attack' && !f.fighter.struck).map((f) => f.fighter.moment('hit') - f.fighter.time).sort((a, b) => a - b);
    for (const other of others) if (Math.abs(landing + delay - other) < CROWD.apart) delay = other + CROWD.apart - landing;
    return clamp(delay, 0, 0.8);
  }
}
