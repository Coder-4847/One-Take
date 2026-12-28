import { clamp } from '../core/math';
import type { Fighter } from './fighter';
import { MOVES, type MoveName } from './moves';

export interface ThugView {
  me: Fighter;
  foe: Fighter;
  attack: (move: MoveName) => void;
  guard: () => void;
  /** He has a loaded gun, a clear line to her, or an empty gun to drop. */
  armed: boolean;
  sight: boolean;
  empty: boolean;
  drop: () => void;
}

/**
 * Decides for the thug. He circles, picks a moment, and learns: repeat the same move and he
 * starts to block it, then knocks it aside and answers. He never attacks faster than his wind-up shows.
 */
export class ThugBrain {
  /** Seconds until the next attack may start. */
  private wait = 1.2;
  private side = 1;
  private sideTime = 0;
  private guardLeft = 0;
  private blocked = 0;
  private sinceKick = 0;
  private seen: MoveName[] = [];
  private follow = false;
  private answer = false;
  private watching = -1;

  constructor(private readonly random: () => number) {}

  reset(wait = 1.2) {
    this.wait = wait;
    this.guardLeft = this.blocked = this.sinceKick = 0;
    this.seen = [];
    this.shots = this.same = 0;
    this.button = '';
    this.follow = this.answer = false;
  }

  get guarding() {
    return this.guardLeft > 0;
  }

  /** The same button again and again has a rhythm he can read, whatever move it turns into. */
  private button = '';
  private same = 0;
  pressed(button: string) {
    this.same = button === this.button ? this.same + 1 : 1;
    this.button = button;
  }

  /** How well he knows this move, 0 to 1. */
  familiarity(move: MoveName) {
    const habit = MOVES[move].effect ? 0 : clamp((this.same - 4) / 4, 0, 1);
    return Math.max(habit, clamp((this.seen.filter((m) => m === move).length - 1) / 2, 0, 1));
  }

  /** Shots from a distance get easier to read each time. */
  private shots = 0;
  readsShot(streak: number) {
    this.shots = Math.min(this.shots + 1, 5);
    return streak >= 4 || this.random() < (this.shots - 1) * 0.17;
  }
  /** Grabs are broken once he expects them. */
  readsGrab() {
    return this.random() < this.familiarity('grab') * 0.85;
  }

  sawHit(move: MoveName) {
    this.seen.push(move);
    // Mixing in fists makes him forget to watch the gun.
    this.shots = Math.max(0, this.shots - 1);
    if (this.seen.length > 10) this.seen.shift();
  }

  /** He has read her: the next blow he blocks is knocked aside. */
  ready(heavy: boolean) {
    return this.guarding && this.blocked >= (heavy ? 1 : 2);
  }

  /** He knocked her strike aside and hits back as soon as his arm is free. */
  deflected() {
    this.blocked = this.guardLeft = 0;
    this.answer = true;
  }

  /** Back on his feet, he expects her to be waiting. */
  stoodUp() {
    this.guardLeft = 0.7;
  }

  blockedHit(move: MoveName) {
    this.sawHit(move);
    this.blocked++;
    this.guardLeft = Math.max(this.guardLeft, 0.62);
  }

  /** Called when he was hit or parried, so he takes a breath instead of swinging at once. */
  shaken(seconds: number) {
    this.wait = Math.max(this.wait, seconds);
    this.guardLeft = 0;
    this.follow = this.answer = false;
  }

  tick(dt: number, v: ThugView) {
    const { me, foe } = v;
    const { angle, distance } = me.toward(foe);
    this.wait -= dt;
    this.guardLeft = Math.max(0, this.guardLeft - dt);
    this.sideTime -= dt;

    if (me.state === 'attack') {
      const next = me.move?.next.light;
      if (this.follow && next && me.time >= me.moment('chain') && foe.standing && distance < 2.6) {
        this.follow = false;
        v.attack(next);
      }
      return;
    }
    const { intent } = me;
    intent.x = intent.z = 0;
    intent.face = angle;
    // Mid-combo he can only save himself from a string he has seen before.
    const reeling = me.state === 'hit' && me.time > 0.1;
    if (me.state !== 'free' && me.state !== 'guard' && !reeling) return;

    if (this.answer && foe.standing) {
      this.answer = false;
      this.start(v, 'thugStraight', this.random() < 0.5);
      return;
    }
    // React once to each attack that starts near him.
    if (foe.state === 'attack' && foe.action && foe.action.id !== this.watching && distance < 2.6) {
      this.watching = foe.action.id;
      const known = this.familiarity(foe.moveName!);
      if (this.random() < (reeling ? 0 : 0.1) + known * 0.8 || me.streak >= 5) this.guardLeft = 0.55;
    }
    if (reeling && !this.guarding) return;
    if (this.guarding) {
      if (me.state !== 'guard') v.guard();
      if (this.blocked >= 2 && foe.state !== 'attack') {
        // Two blocked in a row: his turn.
        this.blocked = 0;
        this.guardLeft = 0;
        this.start(v, 'thugSwing', false);
      }
      return;
    }
    this.blocked = 0;
    if (me.state === 'guard') me.free();
    if (!foe.standing) {
      // Give a fallen opponent room to stand up.
      this.wait = Math.max(this.wait, 0.7);
      if (distance < 2.6) this.step(intent, angle + Math.PI, 0.7);
      return;
    }

    if (v.empty) v.drop();
    if (v.armed && this.gunman(v, angle, distance)) return;

    if (distance > 3) {
      this.step(intent, angle, distance > 4.5 ? 1 : 0.85);
      if (distance > 4.5) delete intent.face;
      return;
    }
    if (this.wait <= 0 && distance < 2.9) {
      const roll = this.random();
      this.sinceKick++;
      const guarding = foe.state === 'guard';
      const kick = this.sinceKick >= 5 || roll < (guarding ? 0.5 : 0.18);
      if (kick) {
        this.sinceKick = 0;
        this.start(v, 'thugKick', false);
      } else if (roll < 0.72) this.start(v, 'thugStraight', this.random() < 0.55);
      else this.start(v, 'thugSwing', false);
      return;
    }

    // Circle at arm's length, drifting in as the next attack gets close.
    if (this.sideTime <= 0) {
      this.side = this.random() < 0.5 ? -1 : 1;
      this.sideTime = 0.8 + this.random() * 1.4;
    }
    const want = this.wait < 0.35 ? 1.6 : 2.15;
    const inward = clamp((distance - want) * 1.6, -1, 1);
    const around = angle + (Math.PI / 2) * this.side;
    intent.x = Math.sin(angle) * inward + Math.sin(around) * 0.5;
    intent.z = Math.cos(angle) * inward + Math.cos(around) * 0.5;
  }

  /** With a gun he keeps his distance and takes his time to aim. Up close he may still try to shoot. */
  private gunman(v: ThugView, angle: number, distance: number) {
    const { intent } = v.me;
    if (this.wait <= 0 && v.sight && distance < 11 && (distance > 2.1 || this.random() < 0.6)) {
      this.start(v, 'thugShoot', false);
      return true;
    }
    if (distance < 2.1 && this.wait <= 0) return false;
    if (this.sideTime <= 0) {
      this.side = this.random() < 0.5 ? -1 : 1;
      this.sideTime = 0.9 + this.random() * 1.6;
    }
    const inward = !v.sight ? 1 : distance > 6 ? 0.9 : distance < 3.4 ? -0.9 : 0;
    const around = angle + (Math.PI / 2) * this.side;
    intent.x = Math.sin(angle) * inward + Math.sin(around) * 0.45;
    intent.z = Math.cos(angle) * inward + Math.cos(around) * 0.45;
    return true;
  }

  private start(v: ThugView, move: MoveName, follow: boolean) {
    this.follow = follow;
    this.wait = 0.9 + this.random() * 1.1;
    v.attack(move);
  }

  private step(intent: { x: number; z: number }, angle: number, amount: number) {
    intent.x = Math.sin(angle) * amount;
    intent.z = Math.cos(angle) * amount;
  }
}
