import { GROUPS, RAPIER, type World } from '../physics/physics';
import { angleDelta, clamp, DEG, seededRandom } from '../core/math';
import type { Fighter } from './fighter';
import { COMBAT, MOVES, OPENERS, type Move, type MoveName } from './moves';
import { Ragdoll } from './ragdoll';
import { ThugBrain } from './thug';

/** What the player pressed since the last tick, with movement already in world space. */
export interface Command {
  x: number;
  z: number;
  sprint: boolean;
  walk: boolean;
  jumpHeld: boolean;
  light?: boolean;
  heavy?: boolean;
  dodge?: boolean;
  parry?: boolean;
  /** Parry is still held down. */
  guard?: boolean;
}

interface Spot { x: number; y: number; z: number }
export type FightEvent =
  | ({ type: 'warn'; who: Fighter; move: Move } & Spot)
  | ({ type: 'swing'; who: Fighter; move: Move } & Spot)
  /** `angle` is the direction the force travels in. */
  | ({ type: 'hit'; who: Fighter; by: Fighter; move: Move; angle: number; counter: boolean; ko: boolean } & Spot)
  | ({ type: 'block' | 'parry'; who: Fighter; by: Fighter; move: Move; angle: number } & Spot)
  | ({ type: 'evade' | 'break' | 'slam' | 'ko' | 'rise'; who: Fighter; strength: number } & Spot);

type Buffered = 'light' | 'heavy' | 'dodge' | 'parry';
const HEIGHT = { high: 1.5, mid: 1.1, low: 0.32 };

/**
 * The rules. Runs on the fixed simulation step and never touches the screen, so a whole fight can
 * be played out in a test.
 */
export class Fight {
  onEvent: (e: FightEvent) => void = () => {};
  knockouts = 0;
  /** False leaves the stage empty, for free running. */
  active = true;
  readonly brain: ThugBrain;
  /** The thug has noticed her. He keeps to his mark until she comes close. */
  alert = false;
  private buffered: { what: Buffered; left: number } | null = null;
  private combo: { from: MoveName; left: number } | null = null;
  private sinceParry = 9;
  private dodgeWait = 0;

  constructor(
    private readonly world: World,
    readonly mara: Fighter,
    readonly thug: Fighter,
    random = seededRandom(7),
  ) {
    this.brain = new ThugBrain(random);
  }

  reset() {
    this.mara.reset();
    this.thug.reset();
    this.brain.reset(1.6);
    this.knockouts = 0;
    this.alert = false;
    this.buffered = this.combo = null;
    this.dodgeWait = 0;
  }

  /** Someone to fight is close enough that Mara faces them. */
  get engaged() {
    return this.active && this.alert && this.thug.standing && this.mara.standing && this.mara.toward(this.thug).distance < COMBAT.engageDistance
      && Math.abs(this.mara.y - this.thug.y) < 1.2;
  }

  /** Starts one of the thug's attacks, with the warning that goes with it. */
  sendThug(name: MoveName) {
    const { mara, thug } = this;
    thug.attack(name, thug.toward(mara).angle);
    this.emit({ type: 'warn', who: thug, move: MOVES[name], ...this.spot(thug, 1.6) });
  }

  tick(dt: number, command: Command) {
    const { mara, thug } = this;
    mara.advance(dt);
    this.playMara(dt, command);
    if (this.active) {
      thug.advance(dt);
      const { distance } = thug.toward(mara);
      if (distance < 6 || thug.health < thug.maxHealth) this.alert = true;
      else if (distance > 13) this.alert = false;
      if (!this.alert) {
        Object.assign(thug.intent, { x: 0, z: 0 });
        delete thug.intent.face;
      } else if (!thug.limp && thug.state !== 'rise') {
        this.brain.tick(dt, {
          me: thug, foe: mara,
          attack: (m) => this.sendThug(m),
          guard: () => thug.enter('guard', 'block', { fade: 0.06 }),
        });
      }
    }
    for (const f of this.active ? [mara, thug] : [mara]) {
      this.progress(f);
      this.drive(f, f === mara ? thug : mara, dt);
      if (f.limp) this.fall(f, dt);
      else f.body.tick(dt, f.intent);
    }
    if (this.active) {
      this.separate();
      this.strike(mara, thug);
      this.strike(thug, mara);
    }
  }

  // ---- Mara's choices

  private playMara(dt: number, c: Command) {
    const { mara } = this;
    this.sinceParry += dt;
    this.dodgeWait -= dt;
    if (this.combo && (this.combo.left -= dt) <= 0) this.combo = null;
    const pressed: Buffered | null = c.dodge ? 'dodge' : c.parry ? 'parry' : c.heavy ? 'heavy' : c.light ? 'light' : null;
    if (pressed) this.buffered = { what: pressed, left: COMBAT.buffer };
    else if (this.buffered && (this.buffered.left -= dt) <= 0) this.buffered = null;

    const { intent } = mara;
    Object.assign(intent, { x: c.x, z: c.z, sprint: c.sprint, walk: c.walk, jumpHeld: c.jumpHeld });
    delete intent.face;
    if (this.engaged && !c.sprint) intent.face = mara.toward(this.thug).angle;

    if (mara.state === 'down' && mara.time > 0.55 && (pressed || mara.time > 1.15) && mara.ragdoll!.speed < 2.5) {
      mara.rise();
      this.emit({ type: 'rise', who: mara, strength: 0, ...this.spot(mara, 0.4) });
      return;
    }
    const want = this.buffered?.what;
    if (want && mara.body.grounded && this.canStart(want)) {
      this.buffered = null;
      this.start(want, c);
      return;
    }
    if (mara.state === 'guard' && !c.guard && mara.time > 0.26) mara.free();
    // Walking out of a finished punch feels better than waiting for it.
    const stick = Math.hypot(c.x, c.z) > 0.4;
    if (mara.state === 'attack' && stick && !want && mara.time > mara.moment('chain') + 0.08) this.endAttack();
    if (mara.state === 'parry' && stick && mara.time > 0.2) mara.free();
  }

  private canStart(what: Buffered) {
    const { mara } = this;
    const t = mara.time;
    if (what === 'dodge' && this.dodgeWait > 0) return false;
    switch (mara.state) {
      case 'free':
      case 'parry':
        return true;
      case 'guard':
        return what !== 'parry' && t > 0.1;
      case 'dodge':
        return what !== 'dodge' && t > 0.24;
      case 'attack': {
        // Defence can interrupt the start of a move and everything after the strike.
        if (what === 'dodge' || what === 'parry') return t < 0.07 || t > mara.moment('hit') + 0.07;
        return t >= mara.moment('chain') && (!!mara.move!.next[what] || t > mara.moment('chain') + 0.1);
      }
      case 'recoil':
        return (what === 'dodge' || what === 'parry') && t > 0.25;
      default:
        return false;
    }
  }

  private start(what: Buffered, c: Command) {
    const { mara, thug } = this;
    const amount = Math.hypot(c.x, c.z);
    const stick = Math.atan2(c.x, c.z);
    const to = mara.toward(thug);
    const near = this.active && thug.standing && to.distance < 4;

    if (what === 'dodge') {
      const away = near ? to.angle + Math.PI : mara.body.facing + Math.PI;
      mara.aim = amount > 0.3 ? stick : away;
      mara.enter('dodge', 'dodge', { fade: 0.05 });
      const local = angleDelta(mara.body.facing, mara.aim);
      mara.tilt.x = Math.sin(local) * 0.42;
      mara.tilt.z = Math.cos(local) * 0.3;
      this.dodgeWait = mara.duration + 0.1;
      this.combo = null;
      return;
    }
    if (what === 'parry') {
      mara.enter('guard', 'block', { fade: 0.045 });
      mara.parryLeft = this.sinceParry > 0.42 ? COMBAT.parryWindow : COMBAT.mashWindow;
      this.sinceParry = 0;
      this.combo = null;
      return;
    }
    const from = mara.moveName ?? this.combo?.from;
    const name = (from && MOVES[from].next[what]) || OPENERS[what];
    // Aim where the stick points, unless that is roughly at the opponent anyway.
    const aim = near && (amount < 0.3 || Math.abs(angleDelta(stick, to.angle)) < 75 * DEG) ? to.angle : amount > 0.3 ? stick : mara.body.facing;
    mara.attack(name, aim);
    this.combo = null;
  }

  private endAttack() {
    const { mara } = this;
    if (mara.moveName) this.combo = { from: mara.moveName, left: 0.3 };
    mara.free();
  }

  // ---- shared by both

  /** Ends states whose clip has run out. */
  private progress(f: Fighter) {
    const t = f.time;
    switch (f.state) {
      case 'attack':
        if (t >= f.duration) f === this.mara ? this.endAttack() : f.free();
        break;
      case 'hit':
      case 'rise':
        if (t < f.moment('free')) break;
        if (f === this.thug && f.state === 'rise') this.brain.stoodUp();
        f.free();
        break;
      case 'dodge':
      case 'parry':
      case 'recoil':
        if (t >= f.duration) f.free();
        break;
      case 'stunned':
        if (t >= (f === this.mara ? COMBAT.playerStunSeconds : COMBAT.stunSeconds)) {
          f.posture = 0;
          f.free();
        }
        break;
    }
  }

  /** Turns the current action into movement. */
  private drive(f: Fighter, foe: Fighter, dt: number) {
    const { intent, slide } = f;
    delete intent.drive;
    intent.faceHalfLife = 0.06;
    const to = f.toward(foe);
    if (f.state === 'free') {
      if (Math.hypot(slide.x, slide.z) > 0.6) intent.drive = { ...slide };
      return;
    }
    intent.sprint = false;
    intent.drive = { ...slide };
    if (f.state === 'attack') {
      const move = f.move!, hit = f.moment('hit');
      const mine = f === this.mara;
      const aimed = this.active && foe.standing && Math.abs(angleDelta(f.aim, to.angle)) < 80 * DEG && to.distance < 4;
      // He stops tracking shortly before the strike, which is what makes sidestepping work.
      if (aimed && f.time < hit - (mine ? 0.02 : 0.13)) f.aim = to.angle;
      intent.face = f.aim;
      intent.faceHalfLife = mine ? 0.025 : 0.06;
      const from = mine ? 0.02 : hit * 0.5;
      if (f.time >= from && f.time < hit) {
        const left = Math.max(hit - f.time, dt);
        const need = aimed ? to.distance - move.range : 0.35 - f.lunged;
        const speed = clamp(clamp(need, 0, move.lunge - f.lunged) / left, 0, mine ? 9 : 7);
        f.lunged += speed * dt;
        intent.drive.x += Math.sin(f.aim) * speed;
        intent.drive.z += Math.cos(f.aim) * speed;
      }
    } else if (f.state === 'dodge') {
      const k = clamp(1 - f.time / 0.3, 0, 1);
      const speed = ((COMBAT.dodgeDistance * 2) / 0.3) * k * 0.98;
      intent.drive.x += Math.sin(f.aim) * speed;
      intent.drive.z += Math.cos(f.aim) * speed;
      if (this.engaged) intent.face = to.angle;
    } else if (f.state === 'rise') {
      delete intent.face;
      if (f.time > 0.45 && this.active) {
        intent.face = to.angle;
        intent.faceHalfLife = 0.12;
      }
    } else if (this.active && foe.standing) {
      intent.face = to.angle;
      intent.faceHalfLife = f.state === 'hit' ? 0.03 : 0.06;
    }
  }

  private separate() {
    const { mara, thug } = this;
    if (mara.limp || thug.limp || Math.abs(mara.y - thug.y) > 1.5) return;
    const { angle, distance } = mara.toward(thug);
    const gap = COMBAT.minDistance - distance;
    if (gap <= 0) return;
    const x = Math.sin(angle) * gap * 0.5, z = Math.cos(angle) * gap * 0.5;
    mara.body.nudge(-x, -z);
    thug.body.nudge(x, z);
  }

  /** Judges a strike on the tick it lands. */
  private strike(f: Fighter, foe: Fighter) {
    if (f.state !== 'attack' || f.struck || f.time < f.moment('hit')) return;
    f.struck = true;
    const move = f.move!;
    const name = f.moveName!;
    const { angle, distance } = f.toward(foe);
    const y = HEIGHT[move.height];
    this.emit({ type: 'swing', who: f, move, ...this.spot(f, y) });
    if (!foe.standing || distance > move.reach || Math.abs(angleDelta(f.body.facing, angle)) > (move.arc / 2) * DEG || Math.abs(f.y - foe.y) > 0.9) return;
    if (move.height === 'low' && !foe.body.grounded) return;

    const at = { x: foe.x - Math.sin(angle) * 0.16, y: foe.y + y, z: foe.z - Math.cos(angle) * 0.16 };
    const facing = Math.abs(angleDelta(foe.body.facing, angle + Math.PI)) < 100 * DEG;
    if (foe.state === 'dodge' && foe.time > COMBAT.dodgeSafeFrom && foe.time < COMBAT.dodgeSafeTo) {
      foe.counter = COMBAT.counterTime;
      this.emit({ type: 'evade', who: foe, strength: 0, ...at });
      return;
    }
    if (foe.state === 'guard' && facing && !move.unblockable) {
      if (foe === this.thug && this.brain.ready(!!move.heavy)) return this.deflected(f, foe, move, angle, at);
      if (foe.parryLeft > 0) return this.parried(f, foe, move, angle, at);
      return this.blocked(f, foe, name, angle, at);
    }
    this.hurt(f, foe, name, angle, at);
  }

  private parried(f: Fighter, foe: Fighter, move: Move, angle: number, at: Spot) {
    foe.enter('parry', 'parry', { mirror: move.side > 0, fade: 0.02 });
    foe.counter = COMBAT.counterTime;
    foe.posture = Math.max(0, foe.posture - 25);
    f.slide.x -= Math.sin(angle) * 2.4;
    f.slide.z -= Math.cos(angle) * 2.4;
    this.emit({ type: 'parry', who: foe, by: f, move, angle: angle + Math.PI, ...at });
    this.brain.shaken(0.8);
    if (!this.strain(f, COMBAT.parryPosture)) f.enter('recoil', 'recoil', { mirror: move.clip === 'thugSwing', fade: 0.02 });
  }

  /** The thug has read her and knocks the strike aside. She is open, but can defend before his answer lands. */
  private deflected(f: Fighter, foe: Fighter, move: Move, angle: number, at: Spot) {
    foe.enter('parry', 'parry', { mirror: move.side > 0, fade: 0.02 });
    f.enter('recoil', 'recoil', { fade: 0.02 });
    f.slide.x -= Math.sin(angle) * 1.6;
    f.slide.z -= Math.cos(angle) * 1.6;
    this.brain.deflected();
    this.emit({ type: 'parry', who: foe, by: f, move, angle: angle + Math.PI, ...at });
  }

  private blocked(f: Fighter, foe: Fighter, name: MoveName, angle: number, at: Spot) {
    const move = MOVES[name];
    foe.slide.x += Math.sin(angle) * move.push * 0.7;
    foe.slide.z += Math.cos(angle) * move.push * 0.7;
    this.emit({ type: 'block', who: foe, by: f, move, angle, ...at });
    if (foe === this.thug) this.brain.blockedHit(name);
    foe.animator.flinch(0, -0.3, move.heavy ? 1 : 0.5);
    // Heavy blows go through a guard that has been worn down.
    if (!this.strain(foe, move.posture * (move.heavy ? 1.3 : 1)) && foe.action) {
      const held = foe.time;
      foe.enter('guard', 'blockHit', { fade: 0.02 });
      foe.time = Math.min(held, 0.05);
      foe.action!.time = 0;
    }
  }

  private hurt(f: Fighter, foe: Fighter, name: MoveName, angle: number, at: Spot) {
    const move = MOVES[name];
    const counter = f.counter > 0;
    f.counter = 0;
    const stunned = foe.state === 'stunned';
    const damage = move.damage * (counter ? COMBAT.counterDamage : 1) * (stunned ? COMBAT.stunDamage : 1);
    foe.health = Math.max(0, foe.health - damage);
    foe.streak++;
    const ko = foe.health <= 0;
    // A committed kick shrugs off light hits.
    const armoured = !ko && foe.state === 'attack' && !!foe.move!.unblockable && !move.heavy;
    this.emit({ type: 'hit', who: foe, by: f, move, angle, counter, ko, ...at });
    const local = angleDelta(foe.body.facing, angle);
    foe.animator.flinch(Math.sin(local) * 0.5 + move.side * 0.5, Math.cos(local), armoured ? 0.5 : move.heavy ? 0.9 : 0.6);
    if (foe === this.thug) {
      this.brain.sawHit(name);
      this.brain.shaken(0.45);
    }
    if (armoured) return;
    if (ko) return this.knockout(f, foe, move, angle);

    foe.slide.x = Math.sin(angle) * move.push;
    foe.slide.z = Math.cos(angle) * move.push;
    if (move.reaction === 'down' || (stunned && move.heavy)) return this.throwDown(foe, move, angle);
    if (this.strain(foe, move.posture * (counter ? 1.5 : 1))) return;
    const clip = move.reaction === 'head' ? 'hitHead' : move.reaction === 'body' ? 'hitBody' : 'stagger';
    foe.enter('hit', clip, { mirror: move.side < 0, fade: 0.012 });
    // Skip the first instant of the clip, so hit-stop freezes on the impact and not before it.
    foe.time = 0.03;
  }

  /** Takes balance away. Returns true when that breaks the fighter's stance. */
  private strain(f: Fighter, amount: number) {
    f.posture = Math.min(COMBAT.posture, f.posture + amount);
    f.postureWait = COMBAT.postureDelay;
    if (f.posture < COMBAT.posture || f.state === 'stunned') return false;
    f.enter('stunned', 'stunned', { fade: 0.12 });
    this.emit({ type: 'break', who: f, strength: 1, ...this.spot(f, 1.5) });
    return true;
  }

  private throwDown(f: Fighter, move: Move, angle: number) {
    const push = Math.max(move.push, 2.4), lift = Math.max(move.lift, 1.2);
    const x = Math.sin(angle), z = Math.cos(angle);
    f.enter('down', null);
    const r = (f.ragdoll = new Ragdoll(f.animator.rig, this.world, { x: x * push * 0.62, y: lift, z: z * push * 0.62 }));
    r.onSlam = (speed, at) => this.emit({ type: 'slam', who: f, strength: speed, x: at.x, y: at.y, z: at.z });
    if (move.height === 'low') {
      // Legs go one way, shoulders the other.
      const sx = Math.cos(angle), sz = -Math.sin(angle);
      r.push({ x: sx * 5.5, y: 1.6, z: sz * 5.5 }, 'footL', 0.9);
      r.push({ x: -sx * 2.6 + x, y: 0, z: -sz * 2.6 + z }, 'neck', 0.8);
    } else if (move.height === 'mid') r.push({ x: x * push * 0.35, y: 0.5, z: z * push * 0.35 }, 'chest', 0.6);
    else r.push({ x: x * push * 0.9, y: lift * 0.4, z: z * push * 0.9 }, 'crown', 0.6);
  }

  private knockout(f: Fighter, foe: Fighter, move: Move, angle: number) {
    this.throwDown(foe, move, angle);
    foe.state = 'dead';
    if (f === this.mara) {
      this.knockouts++;
      f.health = Math.min(f.maxHealth, f.health + COMBAT.knockoutHeal);
      f.posture = 0;
    }
    this.emit({ type: 'ko', who: foe, strength: 1, ...this.spot(foe, 1) });
  }

  /** Moves a limp body, and lets the thug get up again. */
  private fall(f: Fighter, dt: number) {
    const r = f.ragdoll!;
    r.tick(dt);
    const { x, y, z } = r.points.hips.p;
    const ray = new RAPIER.Ray({ x, y: y + 0.25, z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, 3, true, undefined, GROUPS.ragdollQuery);
    f.body.place(x, hit ? y + 0.25 - hit.timeOfImpact : f.y, z);
    if (f !== this.thug) return;
    const wait = f.state === 'dead' ? 3.4 : 1.3;
    if (f.time < wait || (r.speed > 0.6 && f.time < wait + 1.5)) return;
    if (f.state === 'dead') {
      f.health = f.maxHealth;
      this.brain.reset(1.8);
    } else this.brain.shaken(1.5);
    f.posture = f.streak = 0;
    f.rise();
    this.emit({ type: 'rise', who: f, strength: 0, ...this.spot(f, 0.4) });
  }

  private spot(f: Fighter, height: number): Spot {
    return { x: f.x, y: f.y + height, z: f.z };
  }
  private emit(e: FightEvent) {
    this.onEvent(e);
  }
}
