import { GROUPS, RAPIER, type World } from '../physics/physics';
import { angleDelta, clamp, DEG, remap, seededRandom } from '../core/math';
import type { Fighter } from './fighter';
import type { Beat } from './duets';
import { Gunplay } from './gunplay';
import { Stunt } from './stunt';
import type { Item, ItemSpawn } from './items';
import type { WeaponKind } from './weapons';
import { ARMED_OPENERS, ARMED_RUN, COMBAT, MOVES, OPENERS, type Move, type MoveName } from './moves';
import { Ragdoll } from './ragdoll';
import { ThugBrain } from './thug';
import { Take, type Door, type Role } from './take';
import type { Breakables } from '../world/breakables';
import { Parkour, type ZipLine } from '../player/parkour';
import { Falls } from './falls';
import type { Post } from './take';

/** What the player pressed since the last tick, with movement already in world space. */
export interface Command {
  x: number;
  z: number;
  sprint: boolean;
  walk: boolean;
  jumpHeld: boolean;
  jump?: boolean;
  slide?: boolean;
  slideHeld?: boolean;
  light?: boolean;
  heavy?: boolean;
  dodge?: boolean;
  parry?: boolean;
  /** Parry is still held down. */
  guard?: boolean;
  /** F or the right trigger: fire, or throw what cannot fire. */
  shoot?: boolean;
  shootHeld?: boolean;
  /** E or RB: catch, disarm, throw a body, pick up. */
  grab?: boolean;
  /** Heavy is still held down, which charges a running attack. */
  heavyHeld?: boolean;
  /** Where the camera looks, for aiming without a target. */
  lookYaw?: number;
  lookPitch?: number;
}

export type GrabKind = 'finish' | 'catch' | 'disarm' | 'throw' | 'pick' | 'toss';

export interface Spot { x: number; y: number; z: number }
export type FightEvent =
  | ({ type: 'warn'; who: Fighter; move: Move } & Spot)
  | ({ type: 'swing'; who: Fighter; move: Move } & Spot)
  /** `angle` is the direction the force travels in. */
  | ({ type: 'hit'; who: Fighter; by: Fighter; move: Move; angle: number; counter: boolean; ko: boolean } & Spot)
  | ({ type: 'block' | 'parry'; who: Fighter; by: Fighter; move: Move; angle: number } & Spot)
  | ({ type: 'evade' | 'break' | 'slam' | 'ko' | 'rise' | 'leap' | 'enter'; who: Fighter; strength: number } & Spot)
  /** `ends` holds where each bullet stopped, and whether that was a surface. */
  | ({ type: 'shot'; who: Fighter; item: Item; ends: (Spot & { wall: boolean })[]; close: boolean; reaches: boolean; power: number } & Spot)
  | ({ type: 'take'; who: Fighter; item: Item; how: 'catch' | 'disarm' | 'kick' | 'scoop' } & Spot)
  | ({ type: 'toss' | 'pop'; who: Fighter; item: Item } & Spot)
  /** A moment inside a planned move for two. */
  | ({ type: 'beat'; who: Fighter; beat: Beat; ko: boolean; finisher: boolean } & Spot)
  | ({ type: 'clatter' | 'shatter' | 'stick' | 'snap'; who: Fighter; item: Item; strength: number } & Spot)
  /** A blade or a pan turns a bullet or a star away, in the direction of `angle`. */
  | ({ type: 'deflect'; who: Fighter; by: Fighter; item: Item; angle: number; back: boolean } & Spot)
  /** The trigger clicks on an empty cell. */
  | ({ type: 'dry'; who: Fighter } & Spot);

type Buffered = 'light' | 'heavy' | 'dodge' | 'parry' | 'shoot' | 'grab';
const dt120 = 1 / 120;
const HEIGHT = { high: 1.5, mid: 1.1, low: 0.32 };

/**
 * The rules. Runs on the fixed simulation step and never touches the screen, so a whole fight can
 * be played out in a test.
 */
export class Fight {
  onEvent: (e: FightEvent) => void = () => {};
  /** Vaults, slides, walls and lines. */
  readonly parkour: Parkour;
  /** What happens below the roofs, or null where there is nowhere to fall. */
  readonly falls: Falls | null;
  knockouts = 0;
  /** False leaves the stage empty, for free running. */
  active = true;
  readonly brain: ThugBrain;
  readonly guns: Gunplay;
  readonly stunt: Stunt;
  /** The thug has noticed her. He keeps to his mark until she comes close. */
  alert = false;
  /** A line of opponents, or null when one man keeps getting up. */
  readonly take: Take | null;
  /** Someone new comes in. The game gives him his body here. */
  onEntrance: (role: Role, index: number) => void = () => {};
  /** Bodies left on the floor by the ones before him. */
  readonly remains: Ragdoll[] = [];
  readonly breakables: Breakables | null;
  private entrance: { angle: number; left: number } | null = null;
  private way = 1;
  private buffered: { what: Buffered; left: number } | null = null;
  private combo: { from: MoveName; left: number } | null = null;
  private sinceParry = 9;
  private dodgeWait = 0;
  /** Seconds since each finisher button went down. */
  private sinceQ = 9;
  private sinceE = 9;
  private opener: { name: MoveName; ago: number } | null = null;

  constructor(
    private readonly world: World,
    readonly mara: Fighter,
    readonly thug: Fighter,
    readonly random = seededRandom(7),
    stage: { items?: readonly ItemSpawn[]; rounds?: readonly (WeaponKind | null)[]; doors?: readonly Door[]; breakables?: Breakables; shuffle?: () => number; zips?: readonly ZipLine[]; posts?: readonly Post[]; pit?: number } = {},
  ) {
    this.brain = new ThugBrain(random);
    this.parkour = new Parkour(world, mara, stage.zips);
    mara.body.onLand = (speed) => this.landed(speed);
    this.falls = stage.pit === undefined ? null : new Falls(world, this, stage.pit);
    this.take = stage.doors?.length || stage.posts?.length ? new Take(stage.doors ?? [], stage.shuffle ?? random, stage.posts) : null;
    this.breakables = stage.breakables ?? null;
    this.stunt = new Stunt(this, world);
    this.guns = new Gunplay(this, world, stage.items ?? [], stage.rounds ?? []);
  }

  reset() {
    this.mara.reset();
    this.thug.reset();
    this.guns.reset();
    this.stunt.reset();
    this.parkour.reset();
    this.falls?.reset();
    this.opener = null;
    this.sinceQ = this.sinceE = 9;
    this.brain.reset(1.6);
    this.knockouts = 0;
    this.alert = false;
    this.buffered = this.combo = null;
    this.dodgeWait = 0;
    this.remains.length = 0;
    this.entrance = null;
    this.breakables?.reset();
    if (this.take) {
      this.take.reset();
      this.cast(null);
    }
  }

  /** Puts the next man of the take in place: on his mark, or coming in through a door. */
  private cast(door: Door | null) {
    const { thug, brain, take } = this, { role, index } = take!;
    if (thug.ragdoll) this.remains.push(thug.ragdoll);
    thug.reset();
    this.onEntrance(role, index);
    thug.maxHealth = thug.health = role.health;
    brain.reset(door ? 0.25 : 1.4);
    brain.temper = role.temper;
    if (role.hold) this.guns.armoury.give(role.hold, thug);
    if (role.post) {
      this.alert = false;
      this.entrance = null;
      for (let i = 0; i < 2; i++) thug.body.place(...role.post.at, role.post.facing * DEG);
      return;
    }
    if (!door) return;
    const angle = door.facing * DEG;
    // Twice, so he is not drawn sliding over from where the last one fell.
    for (let i = 0; i < 2; i++) thug.body.place(...door.at, angle);
    this.entrance = { angle, left: 0.62 };
    this.alert = true;
    this.emit({ type: 'enter', who: thug, strength: 1, ...this.spot(thug, 1.2) });
  }

  /** Someone to fight is close enough that Mara faces them. */
  get engaged() {
    return this.active && this.alert && this.thug.standing && this.mara.standing && this.mara.toward(this.thug).distance < COMBAT.engageDistance
      && Math.abs(this.mara.y - this.thug.y) < 1.2;
  }

  /** Close, or in the sights of a gun. She can dodge instead of only sprinting. */
  get threatened() {
    return !!this.stunt.name || this.engaged || (this.active && this.alert && this.thug.standing && this.thug.ranged && this.mara.toward(this.thug).distance < 13);
  }

  /** He is nearly done and within reach: both hands end it. */
  get finishable() {
    const { mara, thug } = this;
    const left = thug.health / thug.maxHealth;
    return this.active && this.alert && thug.standing && mara.standing && thug.body.grounded && mara.body.grounded && thug.state !== 'dodge'
      && Math.abs(mara.y - thug.y) < 0.4 && mara.toward(thug).distance < COMBAT.finishReach
      && (left <= COMBAT.finishHealth || (thug.state === 'stunned' && left <= COMBAT.finishStunned));
  }
  private canFinish() {
    return this.finishable && (this.guns.canGrab() || this.mara.state === 'guard' || (this.mara.state === 'attack' && this.mara.time < 0.1));
  }
  private finish() {
    this.clearInput();
    const { mara, stunt } = this;
    const own = mara.armed ? 'gun' : mara.melee ? (mara.melee.style === 'club' ? 'club' : 'cut') : null;
    const pick = own && this.random() < 0.8 ? stunt.pick([own]) : stunt.pick(['finale', 'lock', 'exit']);
    stunt.start(pick.name, pick.mirror);
  }
  clearInput() {
    this.buffered = this.combo = null;
  }

  /** Starts one of the thug's attacks, with the warning that goes with it. */
  sendThug(name: MoveName, lead = 0) {
    const { mara, thug } = this;
    thug.attack(name, thug.toward(mara).angle);
    thug.time = lead;
    if (thug.action) thug.action.time = lead;
    this.emit({ type: 'warn', who: thug, move: MOVES[name], ...this.spot(thug, 1.6) });
  }

  tick(dt: number, command: Command) {
    const { mara, thug } = this;
    mara.advance(dt);
    const steered = this.move(dt, command);
    this.playMara(dt, command);
    if (this.active && this.take?.role.post) this.passBy();
    if (this.active) {
      thug.advance(dt);
      const { distance } = thug.toward(mara);
      if (distance < (thug.ranged ? 8 : 6) || thug.health < thug.maxHealth) this.alert = true;
      else if (distance > 13) this.alert = false;
      if (!this.alert) {
        Object.assign(thug.intent, { x: 0, z: 0 });
        delete thug.intent.face;
      } else if (this.entrance) {
        // Straight through the door before he starts to think.
        this.entrance.left -= dt;
        const { angle, left } = this.entrance;
        Object.assign(thug.intent, { x: Math.sin(angle), z: Math.cos(angle), sprint: false });
        delete thug.intent.face;
        if (left <= 0 || thug.state !== 'free') this.entrance = null;
      } else if (!thug.limp && thug.state !== 'rise' && thug.state !== 'duet') {
        this.brain.tick(dt, {
          me: thug, foe: mara,
          attack: (m, lead) => this.sendThug(m, lead),
          guard: () => thug.enter('guard', thug.defence('block'), { fade: 0.06 }),
          parry: () => {
            thug.enter('guard', thug.defence('block'), { fade: 0.045 });
            thug.parryLeft = COMBAT.parryWindow;
          },
          dodge: (angle) => this.sidestep(thug, angle),
          armed: thug.ranged,
          star: !!thug.held?.weapon.stack,
          blade: !!thug.melee,
          sight: thug.ranged && this.guns.armoury.clear(thug, mara),
          empty: !!thug.held && !thug.ranged && !thug.melee,
          drop: () => this.guns.drop(thug, 1.2),
        });
        this.steer(thug);
        this.leash(thug);
      }
    }
    this.guns.tick(dt, command);
    this.stunt.tick(dt);
    for (const r of this.remains) if (r.speed > 0.02) r.tick(dt);
    for (const f of this.active ? [mara, thug] : [mara]) {
      this.progress(f);
      this.drive(f, f === mara ? thug : mara, dt);
      if (f === thug) this.brink(f);
      if (f.limp) this.fall(f, dt);
      else if (f !== mara || !steered) f.body.tick(dt, f.intent);
    }
    if (this.active) {
      this.separate();
      this.strike(mara, thug);
      this.strike(thug, mara);
      this.wreck();
    }
    this.take?.tick(dt, this);
    this.falls?.tick(dt);
  }

  private readonly stick = { x: 0, z: 0 };
  /** Parkour goes first. While it moves her, nothing else does. */
  private move(dt: number, c: Command) {
    const { mara, thug, parkour } = this;
    this.stick.x = c.x;
    this.stick.z = c.z;
    const wasGrab = !!c.grab && !mara.body.grounded || (!!c.grab && !this.engaged);
    const took = parkour.tick(dt, { x: c.x, z: c.z, sprint: c.sprint, jump: c.jump, slide: c.slide, slideHeld: c.slideHeld, grab: wasGrab, busy: this.engaged && mara.toward(thug).distance < 2.2 });
    // The press that caught the line is used up.
    if (parkour.kind === 'zip' && c.grab) c.grab = false;
    if (parkour.kind === 'slide' && this.active && thug.standing && Math.abs(mara.y - thug.y) < 0.5) {
      const { angle, distance } = mara.toward(thug);
      if (distance < MOVES.slidekick.reach && Math.abs(angleDelta(mara.body.facing, angle)) < 70 * DEG && !['dodge'].includes(thug.state)) {
        const at = { x: thug.x, y: thug.y + 0.3, z: thug.z };
        this.alert = true;
        this.emit({ type: 'swing', who: mara, move: MOVES.slidekick, ...at });
        this.hurt(mara, thug, 'slidekick', MOVES.slidekick, angle, at);
      }
    }
    return took;
  }

  /** Told when her feet meet the ground again, before the game hears of it. */
  onLand?: (speed: number, rolled: boolean) => void;
  private landed(speed: number) {
    const rolled = this.parkour.landed(speed, this.stick);
    if (rolled) this.mara.body.landSoftly();
    this.onLand?.(speed, rolled);
  }

  /** A man who was left behind on another roof is out of the picture. */
  private passBy() {
    const { mara, thug, take } = this, next = take!.cast[take!.index + 1]?.post;
    if (!next || thug.limp || this.stunt.name || this.alert) return;
    const near = Math.hypot(next.at[0] - mara.x, next.at[2] - mara.z);
    if (near > 13 || Math.abs(next.at[1] - mara.y) > 3 || mara.toward(thug).distance < 15) return;
    take!.index++;
    take!.passed++;
    this.cast(null);
  }

  /** His own steps, lunges and dodges stop at the edge. Being hit over it does not. */
  private brink(f: Fighter) {
    const area = this.take?.role.post?.area, { drive } = f.intent;
    if (!area || !drive || ['hit', 'stunned', 'recoil', 'duet'].includes(f.state)) return;
    for (const [axis, from, to] of [['x', area[0], area[2]], ['z', area[1], area[3]]] as const) {
      const at = f[axis] + drive[axis] * 0.05;
      if ((at > to && drive[axis] > 0) || (at < from && drive[axis] < 0)) drive[axis] = 0;
    }
  }

  /** He knows where his roof ends. */
  private leash(f: Fighter) {
    const area = this.take?.role.post?.area;
    if (!area) return;
    const { intent } = f, ahead = 0.7;
    for (const [axis, from, to] of [['x', area[0], area[2]], ['z', area[1], area[3]]] as const) {
      const at = f[axis];
      if ((at + ahead > to && intent[axis] > 0) || (at - ahead < from && intent[axis] < 0)) intent[axis] = 0;
    }
  }

  /** Leads him round furniture instead of into it. */
  private steer(f: Fighter) {
    const { intent } = f, amount = Math.hypot(intent.x, intent.z);
    if (f.state !== 'free' || amount < 0.2) return;
    const want = Math.atan2(intent.x, intent.z);
    const open = (angle: number) => !this.world.castRay(new RAPIER.Ray({ x: f.x, y: f.y + 0.42, z: f.z }, { x: Math.sin(angle), y: 0, z: Math.cos(angle) }), 1.05, true, undefined, GROUPS.cameraQuery);
    if (open(want)) return;
    for (const off of [35, 65, 95, 125]) for (const side of [this.way, -this.way]) {
      const angle = want + side * off * DEG;
      if (!open(angle)) continue;
      this.way = side;
      intent.x = Math.sin(angle) * amount;
      intent.z = Math.cos(angle) * amount;
      return;
    }
  }

  /** Bodies that fly, fall or stumble take the set with them. */
  private wreck() {
    const { breakables } = this;
    if (!breakables) return;
    for (const f of [this.mara, this.thug]) {
      const speed = Math.hypot(f.slide.x, f.slide.z);
      if (f.ragdoll && f.ragdoll.speed > 1.6) for (const n of ['chest', 'crown', 'footL', 'footR'] as const) {
        const { p, last } = f.ragdoll.points[n], v = p.distanceTo(last) / dt120;
        if (v <= 1.6) continue;
        breakables.impact(p, v, Math.atan2(p.x - last.x, p.z - last.z));
        // Loose things in the way are knocked aside.
        const near = this.world.projectPoint(p, true, undefined, GROUPS.propQuery), body = near?.collider.parent();
        if (body && Math.hypot(near!.point.x - p.x, near!.point.y - p.y, near!.point.z - p.z) < 0.16) {
          body.applyImpulseAtPoint({ x: (p.x - last.x) * 28, y: 0.12, z: (p.z - last.z) * 28 }, near!.point, true);
        }
      } else if (speed > 3 && (f.state === 'hit' || f.state === 'stunned')) {
        const angle = Math.atan2(f.slide.x, f.slide.z);
        // Into a table hard enough and he goes over with it.
        if (breakables.shove(f, speed, angle) && f.state === 'hit') this.throwDown(f, { ...MOVES.pushkick, push: speed, lift: 1.6 }, angle);
      }
    }
  }

  // ---- Mara's choices

  private playMara(dt: number, c: Command) {
    const { mara } = this;
    mara.body.boost = this.parkour.boost;
    this.sinceParry += dt;
    this.dodgeWait -= dt;
    this.sinceQ = c.parry ? 0 : this.sinceQ + dt;
    this.sinceE = c.grab ? 0 : this.sinceE + dt;
    if (this.opener) this.opener.ago += dt;
    if (this.combo && (this.combo.left -= dt) <= 0) this.combo = null;
    const pressed: Buffered | null = c.dodge ? 'dodge' : c.parry ? 'parry' : c.grab ? 'grab' : c.shoot ? 'shoot' : c.heavy ? 'heavy' : c.light ? 'light' : null;
    if (pressed) this.buffered = { what: pressed, left: COMBAT.buffer };
    else if (this.buffered && (this.buffered.left -= dt) <= 0) this.buffered = null;

    // Both finisher buttons, in either order. The first one waits a moment for the second.
    if (this.finishable) {
      if (this.sinceQ <= COMBAT.chord && this.sinceE <= COMBAT.chord && this.canFinish()) return this.finish();
      if (this.buffered?.what === 'grab' && this.sinceE < COMBAT.chord) return;
    }

    const { intent } = mara;
    Object.assign(intent, { x: c.x, z: c.z, sprint: c.sprint, walk: c.walk, jumpHeld: c.jumpHeld });
    delete intent.face;
    if (this.runUp(dt, c)) return;
    if (this.engaged && !c.sprint) intent.face = mara.toward(this.thug).angle;
    else if (mara.aiming > 0 && mara.armed) {
      // On the run she twists and shoots. She only turns round for what is behind her.
      const moving = Math.hypot(c.x, c.z) > 0.3;
      if (!moving || Math.abs(angleDelta(Math.atan2(c.x, c.z), mara.gunYaw)) > 95 * DEG) intent.face = mara.gunYaw;
    }

    if (mara.state === 'down' && mara.time > 0.55 && (pressed || mara.time > 1.15) && mara.ragdoll!.speed < 2.5) {
      mara.rise();
      this.emit({ type: 'rise', who: mara, strength: 0, ...this.spot(mara, 0.4) });
      return;
    }
    // Automatic guns keep firing while the button is held.
    if (c.shootHeld && mara.armed && mara.held!.weapon.shot!.auto && mara.aiming > 0 && !this.buffered && this.guns.canShoot()) this.guns.shoot();
    const want = this.buffered?.what;
    const strikes = want === 'light' || want === 'heavy';
    if (strikes && (!mara.body.grounded || this.parkour.active) && this.dive()) return;
    if (want && (mara.body.grounded || want === 'shoot') && this.canStart(want)) {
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

  /** Out of the air, or out of any parkour move with him in front: down onto him, foot first. */
  private dive() {
    const { mara, thug, parkour } = this;
    if (!this.active || !thug.standing || !(mara.state === 'free' || (mara.state === 'parkour' && parkour.kind !== 'hang' && parkour.kind !== 'climb'))) return false;
    const { angle, distance } = mara.toward(thug), drop = mara.y - thug.y;
    if (distance > COMBAT.diveReach || distance < 0.9 || drop > COMBAT.diveDrop || drop < -0.7) return false;
    if (Math.abs(angleDelta(mara.body.facing, angle)) > 100 * DEG && !(mara.body.speed < 2)) return false;
    this.clearInput();
    parkour.cancel();
    this.alert = true;
    mara.attack('divekick', angle);
    const time = mara.moment('hit'), move = MOVES.divekick, g = mara.body.gravity;
    // The arc ends in front of his chest at the moment of the strike.
    const speed = clamp((distance - move.range) / time, 0, 15), rise = (0.25 - drop) / time + 0.5 * g * time;
    Object.assign(mara.intent, { x: 0, z: 0 });
    mara.body.facing = angle;
    mara.body.launch(Math.sin(angle) * speed, clamp(rise, -9, 8.5), Math.cos(angle) * speed);
    this.emit({ type: 'leap', who: mara, strength: 1.4, ...this.spot(mara, 0.6) });
    return true;
  }

  /** Attacks out of a sprint. Holding heavy winds up, letting go leaps. */
  private runUp(dt: number, c: Command) {
    const { mara } = this;
    const running = mara.state === 'free' && mara.body.grounded && c.sprint && mara.body.speed > 5.6;
    const leap = (name: MoveName, power = 1) => {
      const { angle, distance } = mara.toward(this.thug);
      const ahead = this.active && this.thug.standing && distance < MOVES[name].lunge * power + 1.6 && Math.abs(angleDelta(mara.body.facing, angle)) < 55 * DEG;
      this.clearInput();
      mara.attack(name, ahead ? angle : mara.body.facing, power);
      this.emit({ type: 'leap', who: mara, strength: power, ...this.spot(mara, 0.1) });
      return true;
    };
    if (mara.charge !== null) {
      mara.charge = Math.min(1, mara.charge + dt / COMBAT.chargeTime);
      if (!running) mara.charge = null;
      else if (!c.heavyHeld) return leap(mara.charge < COMBAT.chargeKick ? 'flyingknee' : 'flyingkick', 1 + mara.charge * COMBAT.chargePower);
      this.buffered = null;
      return false;
    }
    if (!running) return false;
    if (this.buffered?.what === 'light') return leap((mara.melee && ARMED_RUN[mara.melee.style]) || 'superman');
    if (this.buffered?.what === 'heavy') {
      this.buffered = null;
      mara.charge = 0;
    }
    return false;
  }

  /** A quick step in a world direction, with the body leaning into it. */
  private sidestep(f: Fighter, angle: number) {
    f.enter('dodge', 'dodge', { fade: 0.05 });
    f.aim = angle;
    f.streak = 0;
    const local = angleDelta(f.body.facing, angle);
    f.tilt.x = Math.sin(local) * 0.42;
    f.tilt.z = Math.cos(local) * 0.3;
  }

  private canStart(what: Buffered) {
    const { mara } = this;
    const t = mara.time;
    if (what === 'shoot') return this.guns.canShoot();
    if (what === 'grab') return this.guns.canGrab();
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
      case 'duet':
        // Once he has left her hands she may move on.
        return this.stunt.released && t > mara.moment('free') - 0.3;
      case 'recoil':
        return (what === 'dodge' || what === 'parry') && t > 0.25;
      default:
        return false;
    }
  }

  private start(what: Buffered, c: Command) {
    if (what === 'light' || what === 'heavy') this.brain.pressed(what);
    if (what === 'shoot') return this.guns.shoot();
    if (what === 'grab') return this.guns.grab();
    const { mara, thug } = this;
    const amount = Math.hypot(c.x, c.z);
    const stick = Math.atan2(c.x, c.z);
    const to = mara.toward(thug);
    const near = this.active && thug.standing && to.distance < 4;

    if (what === 'dodge') {
      const away = near ? to.angle + Math.PI : mara.body.facing + Math.PI;
      this.sidestep(mara, amount > 0.3 ? stick : away);
      this.dodgeWait = mara.duration + 0.1;
      this.combo = null;
      return;
    }
    if (what === 'parry') {
      mara.enter('guard', mara.defence('block'), { fade: 0.045 });
      mara.parryLeft = this.sinceParry > 0.42 ? COMBAT.parryWindow : COMBAT.mashWindow;
      this.sinceParry = 0;
      this.combo = null;
      return;
    }
    const from = mara.moveName ?? this.combo?.from;
    // A string goes on only with the same thing in the hand it began with.
    const next = from && MOVES[from].next[what], chained = next && (!MOVES[next].armed || mara.melee) ? next : undefined;
    // Aim where the stick points, unless that is roughly at the opponent anyway.
    const aim = near && (amount < 0.3 || Math.abs(angleDelta(stick, to.angle)) < 75 * DEG) ? to.angle : amount > 0.3 ? stick : mara.body.facing;
    mara.attack(chained || this.open(what, near && amount > 0.4 ? Math.abs(angleDelta(stick, to.angle)) / DEG : null), aim);
    this.combo = null;
  }

  /** Picks how a new string begins. `off` is how far the stick points away from him, in degrees. */
  private open(what: 'light' | 'heavy', off: number | null) {
    const way = off === null ? 'none' : off < 50 ? 'toward' : off < 125 ? 'side' : 'away';
    const recent = this.opener && this.opener.ago < 3 ? this.opener.name : null;
    const { melee } = this.mara;
    const list = (melee ? ARMED_OPENERS[melee.style] : OPENERS)[what][way];
    const name = list.find((n) => n !== recent) ?? list[0];
    this.opener = { name, ago: 0 };
    return name;
  }

  /** Remembers the current string, so a shot or a catch in the middle does not break it. */
  keepCombo(seconds: number) {
    const from = this.mara.moveName ?? this.combo?.from;
    if (from) this.combo = { from, left: seconds };
  }

  endAttack(seconds = 0.3) {
    this.keepCombo(seconds);
    this.mara.free();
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
    if (f.state === 'duet') return this.stunt.drive(f, dt);
    const to = f.toward(foe);
    if (f.state === 'free') {
      delete intent.faceHalfLife;
      // Closing in is done at a run, circling at a step.
      intent.pace = remap(to.distance, 1.9, 3.2);
      if (Math.hypot(slide.x, slide.z) > 0.6) intent.drive = { ...slide };
      return;
    }
    intent.faceHalfLife = 0.06;
    intent.sprint = false;
    intent.drive = { ...slide };
    if (f.state === 'attack') {
      const move = f.move!, hit = f.moment('hit');
      const mine = f === this.mara;
      const aimed = this.active && foe.standing && Math.abs(angleDelta(f.aim, to.angle)) < 80 * DEG && to.distance < Math.max(4, move.lunge * f.power + 1.6);
      // He stops tracking shortly before the strike, which is what makes sidestepping work.
      if (aimed && f.time < hit - (mine ? 0.02 : move.effect === 'shoot' ? COMBAT.aimLock : 0.13)) f.aim = to.angle;
      intent.face = f.aim;
      intent.faceHalfLife = mine ? 0.025 : 0.06;
      const from = mine ? 0.02 : hit * 0.5;
      if (f.time >= from && f.time < hit) {
        const left = Math.max(hit - f.time, dt);
        const need = aimed ? to.distance - move.range - f.reachWith(move) : (move.leap ? move.lunge * 0.85 : 0.35) - f.lunged;
        const speed = clamp(clamp(need, 0, move.lunge * f.power - f.lunged) / left, 0, move.leap ? 15 : mine ? 9 : 7);
        f.lunged += speed * dt;
        intent.drive.x += Math.sin(f.aim) * speed;
        intent.drive.z += Math.cos(f.aim) * speed;
      }
    } else if (f.state === 'dodge') {
      const k = clamp(1 - f.time / 0.3, 0, 1);
      const speed = (((f === this.mara || f.ranged ? COMBAT.dodgeDistance : COMBAT.thugDodge) * 2) / 0.3) * k * 0.98;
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
    if (this.stunt.name || mara.limp || thug.limp || Math.abs(mara.y - thug.y) > 1.5) return;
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
    const move = f.move!;
    if (move.effect === 'shoot') {
      if (this.guns.thugFire()) f.struck = true;
      return;
    }
    f.struck = true;
    if (move.effect === 'toss') return this.guns.release(f);
    if (move.effect === 'disarm') return this.guns.disarm(f, foe, move);
    if (move.effect === 'grab') return this.guns.grabBody(f, foe, move);
    const name = f.moveName!;
    const { angle, distance } = f.toward(foe);
    const y = move.reaction === 'leg' ? 0.5 : HEIGHT[move.height];
    const level = move.clip === 'divekick' ? 1.6 : 0.9;
    this.emit({ type: 'swing', who: f, move, ...this.spot(f, y) });
    if (!foe.standing || distance > move.reach + f.reachWith(move) || Math.abs(angleDelta(f.body.facing, angle)) > (move.arc / 2) * DEG || Math.abs(f.y - foe.y) > level) return;
    if (foe === this.mara && this.parkour.safe) {
      this.emit({ type: 'evade', who: foe, strength: 0, ...this.spot(foe, 0.8) });
      return;
    }
    if (move.height === 'low' && !foe.body.grounded) return;

    const at = { x: foe.x - Math.sin(angle) * 0.16, y: foe.y + y, z: foe.z - Math.cos(angle) * 0.16 };
    const facing = Math.abs(angleDelta(foe.body.facing, angle + Math.PI)) < 100 * DEG;
    if (foe.state === 'dodge' && foe.time > COMBAT.dodgeSafeFrom && foe.time < COMBAT.dodgeSafeTo) {
      foe.counter = COMBAT.counterTime;
      this.emit({ type: 'evade', who: foe, strength: 0, ...at });
      return;
    }
    if (foe.state === 'guard' && facing && !move.unblockable) {
      if (foe === this.thug && (foe.parryLeft > 0 || this.brain.ready(!!move.heavy))) return this.deflected(f, foe, move, angle, at);
      if (foe.parryLeft > 0) return this.parried(f, foe, move, angle, at);
      return this.blocked(f, foe, name, angle, at);
    }
    const { melee } = f;
    if (!move.armed || !melee) return this.hurt(f, foe, name, move, angle, at);
    this.hurt(f, foe, name, { ...move, damage: move.damage * melee.force, posture: move.posture * melee.heft }, angle, at);
    if (f === this.mara) this.guns.wear(f);
  }

  parried(f: Fighter, foe: Fighter, move: Move, angle: number, at: Spot) {
    foe.enter('parry', foe.defence('parry'), { mirror: move.side > 0 && !foe.melee, fade: 0.02 });
    foe.counter = COMBAT.counterTime;
    foe.posture = Math.max(0, foe.posture - 25);
    f.slide.x -= Math.sin(angle) * 2.4;
    f.slide.z -= Math.cos(angle) * 2.4;
    this.emit({ type: 'parry', who: foe, by: f, move, angle: angle + Math.PI, ...at });
    this.brain.shaken(0.8);
    // A gun flies out of the hand at once. What he swings, he holds on to until he is half beaten.
    if (!f.melee || f.posture > 55) this.guns.pop(f);
    if (!this.strain(f, COMBAT.parryPosture)) f.enter('recoil', 'recoil', { mirror: !!move.limb?.endsWith('L'), fade: 0.02 });
  }

  /** The thug has read her and knocks the strike aside. She is open, but can defend before his answer lands. */
  private deflected(f: Fighter, foe: Fighter, move: Move, angle: number, at: Spot) {
    foe.enter('parry', foe.defence('parry'), { mirror: move.side > 0 && !foe.melee, fade: 0.02 });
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
    // Bare arms do not stop all of a blade.
    if (move.armed && !foe.melee) foe.health = Math.max(1, foe.health - move.damage * COMBAT.edgeThrough);
    // Heavy blows go through a guard that has been worn down.
    if (!this.strain(foe, move.posture * (move.heavy ? 1.3 : 1)) && foe.action) {
      const held = foe.time;
      foe.enter('guard', foe.defence('blockHit'), { fade: 0.02 });
      foe.time = Math.min(held, 0.05);
      foe.action!.time = 0;
    }
  }

  /** Takes health and balance, and picks the reaction. Shots pass no name, because fists are learned separately. */
  hurt(f: Fighter, foe: Fighter, name: MoveName | null, move: Move, angle: number, at: Spot) {
    const counter = f.counter > 0;
    f.counter = 0;
    const stunned = foe.state === 'stunned';
    const damage = move.damage * f.power * (f === this.thug ? this.brain.temper.force ?? 1 : 1) * (counter ? COMBAT.counterDamage : 1) * (stunned ? COMBAT.stunDamage : 1);
    foe.health = Math.max(0, foe.health - damage);
    foe.streak++;
    const ko = foe.health <= 0;
    // A committed kick shrugs off light hits.
    const armoured = !ko && foe.state === 'attack' && (!!foe.move!.unblockable || (foe === this.thug && !!this.brain.temper.tough)) && !move.heavy;
    this.emit({ type: 'hit', who: foe, by: f, move, angle, counter, ko, ...at });
    const local = angleDelta(foe.body.facing, angle);
    foe.animator.flinch(Math.sin(local) * 0.5 + move.side * 0.5, Math.cos(local), armoured ? 0.5 : move.heavy ? 0.9 : 0.6);
    if (foe === this.thug) {
      if (name) this.brain.sawHit(name);
      this.brain.shaken(0.45);
    }
    if (armoured) return;
    if (ko) return this.knockout(f, foe, move, angle);

    foe.slide.x = Math.sin(angle) * move.push * f.power;
    foe.slide.z = Math.cos(angle) * move.push * f.power;
    if (move.reaction === 'down' || (stunned && move.heavy)) return this.throwDown(foe, move, angle, f.power);
    if (this.strain(foe, move.posture * (counter ? 1.5 : 1)) || move.reaction === 'flinch') return;
    const clip = ({ head: 'hitHead', body: 'hitBody', turn: 'hitTurn', leg: 'hitLeg', stagger: 'stagger' } as const)[move.reaction as 'head'];
    foe.enter('hit', clip, { mirror: move.side < 0, fade: 0.012 });
    // Skip the first instant of the clip, so hit-stop freezes on the impact and not before it.
    foe.time = 0.03;
  }

  /** Takes balance away. Returns true when that breaks the fighter's stance. */
  strain(f: Fighter, amount: number) {
    f.posture = Math.min(COMBAT.posture, f.posture + amount);
    f.postureWait = COMBAT.postureDelay;
    if (f.posture < COMBAT.posture || f.state === 'stunned') return false;
    f.enter('stunned', 'stunned', { fade: 0.12 });
    this.emit({ type: 'break', who: f, strength: 1, ...this.spot(f, 1.5) });
    return true;
  }

  throwDown(f: Fighter, move: Move, angle: number, power = 1) {
    const push = Math.max(move.push, 2.4) * power, lift = Math.max(move.lift, 1.2);
    const x = Math.sin(angle), z = Math.cos(angle);
    f.enter('down', null);
    if (f === this.thug) this.guns.pop(f);
    const r = (f.ragdoll = new Ragdoll(f.animator.rig, this.world, { x: x * push * 0.62, y: lift, z: z * push * 0.62 }, f.animator.momentum));
    r.onSlam = (speed, at) => this.emit({ type: 'slam', who: f, strength: speed, x: at.x, y: at.y, z: at.z });
    if (move.height === 'low') {
      // Legs go one way, shoulders the other.
      const sx = Math.cos(angle), sz = -Math.sin(angle);
      r.push({ x: sx * 5.5, y: 1.6, z: sz * 5.5 }, 'footL', 0.9);
      r.push({ x: -sx * 2.6 + x, y: 0, z: -sz * 2.6 + z }, 'neck', 0.8);
    } else if (move.height === 'mid') r.push({ x: x * push * 0.35, y: 0.5, z: z * push * 0.35 }, 'chest', 0.6);
    else r.push({ x: x * push * 0.9, y: lift * 0.4, z: z * push * 0.9 }, 'crown', 0.6);
  }

  /** Over the edge and gone. */
  lost(f: Fighter) {
    if (f.state === 'dead') return;
    f.health = 0;
    if (!f.ragdoll) this.throwDown(f, { ...MOVES.pushkick, push: 2 }, f.body.facing);
    this.countKnockout(this.mara, f);
  }

  private knockout(f: Fighter, foe: Fighter, move: Move, angle: number) {
    this.throwDown(foe, move, angle, f.power);
    this.countKnockout(f, foe);
  }

  countKnockout(f: Fighter, foe: Fighter) {
    foe.state = 'dead';
    if (f === this.mara) {
      this.knockouts++;
      f.health = Math.min(f.maxHealth, f.health + (this.take ? COMBAT.takeHeal : COMBAT.knockoutHeal));
      f.posture = 0;
    }
    if (this.take && f === this.mara && this.take.last) this.take.won = true;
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
    if (this.take && f.state === 'dead') {
      const { take } = this;
      // The next one is through the door before the last has stopped moving.
      const wait = take.cast[take.index + 1]?.post ? 0.9 : 1.15;
      if (!take.won && f.time > wait && this.mara.state !== 'dead' && !this.stunt.name) {
        take.index++;
        this.cast(take.cast[take.index].post ? null : take.door(this.mara));
      }
      return;
    }
    const wait = f.state === 'dead' ? 3.4 : 1.3;
    if (f.time < wait || (r.speed > 0.6 && f.time < wait + 1.5)) return;
    if (f.state === 'dead') {
      f.health = f.maxHealth;
      this.brain.reset(1.8);
      this.guns.nextRound();
    } else this.brain.shaken(1.5);
    f.posture = f.streak = 0;
    f.rise();
    this.emit({ type: 'rise', who: f, strength: 0, ...this.spot(f, 0.4) });
  }

  spot(f: Fighter, height: number): Spot {
    return { x: f.x, y: f.y + height, z: f.z };
  }
  emit(e: FightEvent) {
    this.take?.note(e, this);
    if (this.breakables) {
      if (e.type === 'shot') for (const end of e.ends) this.breakables.line(e, end);
      else if (e.type === 'slam') this.breakables.impact(e, e.strength * 0.8, 0);
    }
    this.onEvent(e);
  }
}
