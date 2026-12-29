import { angleDelta, clamp } from '../core/math';
import type { Temper } from './take';
import type { Fighter } from './fighter';
import { ARMED_STRINGS, BAT_STRINGS, COMBAT, COPY_STRINGS, POLE_STRINGS, SHIELD_STRINGS, GUNMAN_STRINGS, MOVES, THUG_STRINGS, type MoveName, type ThugMove, type ThugString } from './moves';

export interface ThugView {
  me: Fighter;
  foe: Fighter;
  /** `lead` skips that much of the wind-up, for strikes that follow straight on from another. */
  attack: (move: MoveName, lead?: number) => void;
  guard: () => void;
  /** A guard timed to knock the strike aside. */
  parry: () => void;
  /** A quick step out of the line, as a world direction. */
  dodge: (angle: number) => void;
  /** He has a loaded gun, a clear line to her, or an empty gun to drop. */
  armed: boolean;
  /** He throws stars instead of shooting, or swings something in his hand. */
  star?: boolean;
  blade?: boolean;
  /** Something long, that reaches further than an arm. */
  pole?: boolean;
  /** Both hands on something heavy. */
  bat?: boolean;
  /** A machine that fights the way she does. */
  copy?: boolean;
  /** Something that only reaches a few steps. */
  spray?: boolean;
  /** Behind a shield. */
  shield?: boolean;
  /** Others are attacking. He waits at this distance and drifts round her, -1 to 1. Null when it is his turn. */
  hold?: { range: number; drift: number } | null;
  /** Comes out of the fog at a run. */
  rush?: boolean;
  /** Hitting straight back is allowed. */
  mayAnswer?: boolean;
  sight: boolean;
  empty: boolean;
  drop: () => void;
}

/** What he has decided to do about a strike that is on its way, and the moment in it to do that. */
interface Reply { kind: 'dodge' | 'parry'; at: number; id: number }

/**
 * Decides for the thug. He circles, closes in and backs off, throws strings that never repeat
 * straight away, and slips, parries or blocks what comes at him. He learns: repeat the same move
 * and he reads it more and more. He never attacks faster than his wind-up shows.
 */
export class ThugBrain {
  /** Seconds until the next attack may start. */
  private wait = 1.2;
  private side = 1;
  private sideTime = 0;
  private guardLeft = 0;
  private blocked = 0;
  private seen: MoveName[] = [];
  /** The strikes still to come in this string. */
  private plan: ThugMove[] = [];
  private answer = false;
  private reply: Reply | null = null;
  /** 1 when fresh. Every strike he gets out of the way of costs some, so nobody is untouchable. */
  private nerve = 1;
  private lastStrings: ThugString[] = [];
  /** The man's character. */
  temper: Temper = { calm: 1, nimble: 1 };
  /** How far away he likes to stand right now, and until when. */
  private range = 2.2;
  /** Seconds left of making room after a string, and what follows. */
  private retreat = 0;
  private hop = false;
  private rush = false;
  private hurting = false;
  private watching = -1;

  constructor(private readonly random: () => number) {}

  reset(wait = 1.2) {
    this.wait = wait;
    this.guardLeft = this.blocked = 0;
    this.seen = [];
    this.shots = this.same = 0;
    this.button = '';
    this.answer = this.hop = this.rush = this.hurting = false;
    this.plan = [];
    this.reply = null;
    this.nerve = 1;
    this.retreat = 0;
    this.lastStrings = [];
  }

  /** In the middle of a string. */
  get stringing() {
    return this.plan.length > 0;
  }
  /** It is his turn: he goes within this many seconds. */
  eager(seconds: number) {
    this.wait = Math.min(this.wait, seconds);
  }
  /** A friend went down next to him. He gets out of reach. */
  startled() {
    this.plan = [];
    this.hop = this.random() < 0.6;
    this.wait = Math.max(this.wait, 0.5);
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
  /** On the training mat he defends himself against nothing. */
  open = false;
  readsShot(streak: number) {
    if (this.open) return false;
    this.shots = Math.min(this.shots + 1, 5);
    return streak >= 4 || this.random() < (this.shots - 1) * 0.17;
  }
  /** Grabs are broken once he expects them. */
  readsGrab(fresh = false) {
    if (this.open) return false;
    return this.random() < Math.max(this.familiarity('grab') * 0.85, fresh ? COMBAT.grabBreak : 0);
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
    this.answer = this.hop = false;
    this.plan = [];
    this.reply = null;
  }

  /** Looks at a strike as it starts and makes up his mind. Being hit already leaves him few choices. */
  private consider(foe: Fighter, reeling: boolean, streak: number) {
    const known = this.familiarity(foe.moveName!), { nerve } = this;
    const hit = foe.moment('hit'), id = foe.action!.id, { unblockable, leap } = foe.move!;
    const chance = reeling
      ? { dodge: known * 0.3 + (streak >= 3 ? 0.42 : 0), parry: 0, guard: known * 0.6 + (streak >= 5 ? 1 : 0) }
      : { dodge: (0.2 + known * 0.26) * nerve, parry: (0.22 + known * 0.26) * nerve, guard: 0.1 + known * 0.42 };
    const nimble = this.open ? 0 : this.temper.nimble;
    chance.dodge *= nimble;
    chance.parry *= nimble;
    chance.guard *= nimble;
    let roll = this.random();
    this.reply = null;
    if ((roll -= unblockable || leap ? chance.dodge * 1.7 : chance.dodge) < 0) this.reply = { kind: 'dodge', at: Math.max(0.02, hit - 0.11), id };
    else if (!unblockable && (roll -= chance.parry) < 0) this.reply = { kind: 'parry', at: Math.max(0.02, hit - 0.12), id };
    else if (!unblockable && (roll -= chance.guard) < 0) this.guardLeft = 0.55;
  }

  /** Follows up on what he decided. Returns true when it takes over from everything else. */
  private react(v: ThugView, angle: number, distance: number) {
    const { reply } = this, { me, foe } = v;
    if (!reply) return false;
    if (foe.state !== 'attack' || foe.action?.id !== reply.id || distance > 3.4) {
      this.reply = null;
      return false;
    }
    if (foe.time < reply.at) return false;
    this.reply = null;
    this.nerve = Math.max(0.15, this.nerve - 0.36);
    if (me.state === 'guard') me.free();
    if (reply.kind === 'parry') {
      v.parry();
      return true;
    }
    // Back from what sweeps round, aside from what comes straight.
    const back = foe.move!.arc >= 110 || this.random() < 0.25;
    this.side = this.random() < 0.5 ? -1 : 1;
    v.dodge(angle + (back ? Math.PI + this.side * 0.35 : this.side * 1.75));
    if (this.random() < 0.55) this.answer = true;
    return true;
  }

  tick(dt: number, v: ThugView) {
    const { me, foe } = v;
    const { angle, distance } = me.toward(foe);
    this.wait -= dt;
    this.guardLeft = Math.max(0, this.guardLeft - dt);
    this.sideTime -= dt;
    this.retreat = Math.max(0, this.retreat - dt);
    this.nerve = Math.min(1, this.nerve + dt * 0.22);

    if (me.state === 'attack') {
      if (me.time < me.moment('chain') || !this.plan.length) return;
      const next = this.plan.shift()!;
      if (foe.standing && distance < MOVES[next].reach + MOVES[next].lunge - 0.5) v.attack(next, 0.08);
      else this.plan = [];
      return;
    }
    const { intent } = me;
    intent.x = intent.z = 0;
    intent.sprint = false;
    intent.face = angle;
    // Mid-combo he can only save himself from a string he has seen before.
    const reeling = me.state === 'hit' && me.time > 0.1;
    if (me.state === 'hit') this.hurting = true;
    if (me.state !== 'free' && me.state !== 'guard' && !reeling) return;
    if (this.hurting && me.state === 'free') {
      // Shakes it off and swings straight back, or gets out of reach first.
      this.hurting = false;
      const roll = this.random();
      if (roll < 0.34) this.answer = true;
      else if (roll < 0.54) this.hop = true;
    }

    // React once to each attack that starts near him.
    if (foe.state === 'attack' && foe.action && foe.action.id !== this.watching && !foe.move!.effect && distance < 1.5 + foe.move!.lunge * foe.power
      && Math.abs(angleDelta(foe.aim, angle + Math.PI)) < Math.max(0.8, foe.move!.arc * 0.0087)) {
      this.watching = foe.action.id;
      this.consider(foe, reeling, me.streak);
    }
    if (this.react(v, angle, distance)) return;
    if (this.answer && foe.standing && !reeling && !this.reply) {
      this.answer = false;
      if (distance < 2.8 && v.mayAnswer !== false) {
        const quick: ThugMove[][] = v.copy ? [['copyElbow', 'copyBody'], ['copyBack'], ['copyJab', 'copyCross']] : v.shield ? [['thugBash'], ['thugBash', 'thugLow']] : v.pole ? [['poleBack'], ['thugPush'], ['poleSwing']] : v.bat ? [['batReturn'], ['thugPush'], ['batWide']] : v.blade ? [['thugSlash', 'thugBackSlash'], ['thugBackSlash'], ['thugLow', 'thugSlash'], ['thugSlash']] : [['thugStraight', 'thugHook'], ['thugElbow'], ['thugBody', 'thugUpper'], ['thugLow'], ['thugStraight']];
        this.start(v, quick[Math.floor(this.random() * quick.length)]);
        return;
      }
    }
    if (reeling && !this.guarding) return;
    if (this.guarding) {
      if (me.state !== 'guard') v.guard();
      if (this.blocked >= 2 && foe.state !== 'attack') {
        // Two blocked in a row: his turn.
        this.blocked = 0;
        this.guardLeft = 0;
        this.start(v, v.copy ? ['copyBody', 'copyKnee'] : v.shield ? ['thugBash'] : v.pole ? ['thugPush', 'poleSweep'] : v.bat ? ['thugPush', 'batHomer'] : v.blade ? ['thugBackSlash', 'thugSlash'] : this.random() < 0.5 ? ['thugSwing'] : ['thugElbow', 'thugKnee']);
      }
      return;
    }
    // A parry that met nothing drops again by itself.
    if (me.state === 'guard' && me.parryLeft > 0) return;
    this.blocked = 0;
    if (me.state === 'guard') me.free();
    if (!foe.standing) {
      // Give a fallen opponent room to stand up.
      this.plan = [];
      this.wait = Math.max(this.wait, 0.7);
      if (distance < 2.6) this.step(intent, angle + Math.PI, 0.7);
      return;
    }

    if (this.hop) {
      // Out of the exchange in one step, before she can answer.
      this.hop = false;
      if (distance < 2.4) {
        v.dodge(angle + Math.PI + (this.random() - 0.5) * 0.9);
        // With a gun one step is rarely enough.
        if (v.armed && this.random() < 0.6) this.hop = true;
        return;
      }
    }
    if (v.empty) v.drop();
    if (v.hold) {
      this.wait = Math.max(this.wait, 0.06);
      if (!v.armed || v.hold.range > 6) return this.linger(v, angle, distance);
      if (distance > 2.4) this.retreat = Math.min(this.retreat, 0.3);
    }
    const strings = v.copy ? COPY_STRINGS : v.shield ? SHIELD_STRINGS : v.pole ? POLE_STRINGS : v.bat ? BAT_STRINGS : v.blade ? ARMED_STRINGS : THUG_STRINGS;
    if (v.armed && this.gunman(v, angle, distance)) return;

    if (distance > (v.pole ? 3.5 : 3.1)) {
      if (this.wait <= 0.1 && distance < 3.9 && this.random() < (v.pole ? 0.05 : 0.02)) return this.start(v, this.choose(strings, true));
      this.step(intent, angle, distance > 4.5 ? 1 : 0.85);
      if (distance > 4.5) delete intent.face;
      if (v.rush && distance > 4.5) intent.sprint = true;
      return;
    }
    if (this.wait <= 0 && distance < (v.pole ? 3.5 : 2.9)) {
      // Against someone who hides behind her guard, the unblockable ones.
      if (foe.state === 'guard' && !v.shield && this.random() < 0.45) return this.start(v, [v.copy ? (this.random() < 0.5 ? 'copyAxe' : 'copySweep') : this.random() < 0.6 ? 'thugKick' : 'thugSweep']);
      return this.start(v, this.choose(strings, distance > (v.pole ? 2.5 : 2.1)));
    }

    // Circle, in and out, drifting in as the next attack gets close.
    if (this.sideTime <= 0) {
      this.side = this.random() < 0.5 ? -1 : 1;
      this.sideTime = 0.5 + this.random() * 1.3;
      this.range = 1.85 + this.random() * 0.95;
    }
    // A pole is kept at its full length.
    const want = (this.wait < 0.35 ? 1.6 : this.range) + (v.pole ? 0.75 : 0);
    const inward = clamp((distance - want) * 1.7, -1, 1);
    const around = angle + (Math.PI / 2) * this.side;
    intent.x = Math.sin(angle) * inward + Math.sin(around) * 0.55;
    intent.z = Math.cos(angle) * inward + Math.cos(around) * 0.55;
  }

  /** Waits for his turn: on his toes, just out of reach, never quite still. */
  private linger(v: ThugView, angle: number, distance: number) {
    const { intent } = v.me, { range, drift } = v.hold!;
    if (this.sideTime <= 0) {
      this.side = this.random() < 0.5 ? -1 : 1;
      this.sideTime = 0.7 + this.random() * 1.6;
      // A step in, a step out: as if he were about to go.
      this.range = (this.random() - 0.4) * 0.8;
      this.lazy = this.random() < 0.4;
    }
    if (range > 6 && distance < range - 1.4) {
      // Back into the fog, as fast as he came.
      this.step(intent, angle + Math.PI + drift * 0.5, 1);
      intent.sprint = distance > 2.6;
      if (distance > 2.6) delete intent.face;
      return;
    }
    if (distance > range + 1.6) {
      this.step(intent, angle + drift * 0.4, distance > 6 ? 1 : 0.85);
      if (distance > 5) delete intent.face;
      return;
    }
    const inward = clamp((distance - range - this.range) * 1.2, -1, 1);
    const around = Math.abs(drift) > 0.08 ? drift * 0.75 : this.lazy ? 0 : this.side * 0.3;
    // `drift` counts the way angles do, seen from her, which is the other way round for him.
    const tangent = angle + Math.PI / 2;
    intent.x = Math.sin(angle) * inward - Math.sin(tangent) * around;
    intent.z = Math.cos(angle) * inward - Math.cos(tangent) * around;
    if (Math.hypot(intent.x, intent.z) < 0.18) intent.x = intent.z = 0;
  }
  private lazy = false;

  /**
   * With a gun he wants distance. Get close and he fights with hands and feet, makes room, and
   * shoots again. Now and then he rushes in by himself, or risks a shot at arm's length.
   */
  private gunman(v: ThugView, angle: number, distance: number) {
    const { intent } = v.me, shot: ThugMove = v.star ? 'thugFlick' : 'thugShoot';
    if (this.retreat > 0 && distance < 4.4) {
      this.step(intent, angle + Math.PI + Math.sin(this.retreat * 5) * 0.5 * this.side, 1);
      intent.sprint = true;
      if (this.retreat < 0.05) this.wait = Math.min(this.wait, 0.25);
      return true;
    }
    if (this.retreat > 0) {
      // Room enough. Shoot before she closes it again.
      this.retreat = 0;
      this.wait = Math.min(this.wait, 0.1 + this.random() * 0.3);
    }
    if (this.wait <= 0) {
      const roll = this.random();
      if (distance < 2.35) {
        if (roll < 0.16 && v.sight) this.start(v, [shot]);
        else if (roll < 0.3) {
          this.hop = true;
          this.retreat = 0.9 + this.random() * 0.5;
          this.wait = 0.3;
        } else {
          this.start(v, this.choose(GUNMAN_STRINGS, false));
          this.retreat = 1.6 + this.random() * 0.8;
          this.hop = this.random() < 0.6;
        }
        return true;
      }
      if (this.rush || (distance < 4.6 && roll < 0.2)) {
        this.rush = distance > 3.2;
        if (this.rush) this.step(intent, angle, 1);
        else {
          this.start(v, this.choose(GUNMAN_STRINGS, true));
          this.retreat = 1.4 + this.random() * 0.8;
          this.hop = true;
        }
        return true;
      }
      if (v.sight && distance < (v.spray ? 3.9 : 11)) {
        this.start(v, [shot]);
        // Sometimes two in quick succession.
        if (this.random() < 0.3) this.wait = 0.2;
        return true;
      }
    }
    if (this.sideTime <= 0) {
      this.side = this.random() < 0.5 ? -1 : 1;
      this.sideTime = 0.6 + this.random() * 1.4;
      this.range = v.spray ? 2.6 + this.random() * 1.1 : 3.6 + this.random() * 2.6;
    }
    const inward = !v.sight ? 1 : clamp((distance - this.range) * 0.8, -1, 1);
    const around = angle + (Math.PI / 2) * this.side;
    intent.x = Math.sin(angle) * inward + Math.sin(around) * 0.6;
    intent.z = Math.cos(angle) * inward + Math.cos(around) * 0.6;
    return true;
  }

  /** A string by weight, but none of the last three. */
  private choose(list: readonly ThugString[], far: boolean) {
    const open = list.filter((s) => !!s.far === far && !this.lastStrings.includes(s));
    const pool = open.length ? open : list.filter((s) => !!s.far === far);
    let roll = this.random() * pool.reduce((sum, s) => sum + (s.weight ?? 1), 0);
    const pick = pool.find((s) => (roll -= s.weight ?? 1) < 0) ?? pool[pool.length - 1];
    this.lastStrings.push(pick);
    if (this.lastStrings.length > 3) this.lastStrings.shift();
    return pick.moves;
  }

  private start(v: ThugView, moves: readonly ThugMove[]) {
    this.plan = moves.slice(1);
    // A pause between strings, short or long, so his rhythm cannot be learned.
    const calm = this.random();
    this.wait = (0.55 + calm * calm * 1.5) * this.temper.calm + (moves.length - 1) * 0.35;
    if (moves[0] !== 'thugShoot' && moves[0] !== 'thugFlick' && this.random() < 0.3) this.hop = true;
    v.attack(moves[0]);
  }

  private step(intent: { x: number; z: number }, angle: number, amount: number) {
    intent.x = Math.sin(angle) * amount;
    intent.z = Math.cos(angle) * amount;
  }
}
