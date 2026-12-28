import { angleDelta, clamp, DEG } from '../core/math';
import type { World } from '../physics/physics';
import { Armoury, shotMove } from './armoury';
import type { Command, Fight, GrabKind, Spot } from './fight';
import type { Fighter } from './fighter';
import type { Item, ItemSpawn } from './items';
import { COMBAT, MOVES, type Move } from './moves';
import type { WeaponKind } from './weapons';

const CHEST = 1.18;

/**
 * Guns, pickups, throws and disarms. Shooting is not a state of its own: it runs alongside
 * everything else, which is what lets a punch flow into a shot and back.
 */
export class Gunplay {
  readonly armoury: Armoury;
  /** Seconds until the pulled trigger fires, while the arm comes up. */
  private trigger = -1;
  private round = 0;
  /** She is locked onto him rather than aiming where the camera looks. */
  locked = false;

  constructor(
    private readonly fight: Fight,
    world: World,
    spawns: readonly ItemSpawn[],
    private readonly rounds: readonly (WeaponKind | null)[],
  ) {
    this.armoury = new Armoury(world, spawns);
    this.world = world;
    this.arm();
  }
  private readonly world: World;

  reset() {
    this.trigger = -1;
    this.round = 0;
    this.armoury.reset();
    this.arm();
  }

  /** The thug got up for another round, with something new in his hand. */
  nextRound() {
    this.round++;
    this.armoury.restock();
    this.arm();
  }
  private arm() {
    if (this.fight.take) return;
    const kind = this.rounds.length ? this.rounds[this.round % this.rounds.length] : null;
    if (kind) this.armoury.give(kind, this.fight.thug);
  }

  // ---- shooting

  /** Points her gun: at him when he is roughly where she looks, otherwise straight ahead. */
  private point(c: Command) {
    const { mara, thug, active } = this.fight;
    const to = mara.toward(thug);
    const look = c.lookYaw ?? mara.body.facing;
    const near = this.fight.engaged || (to.distance < 16 && Math.abs(angleDelta(look, to.angle)) < COMBAT.aimCone * DEG);
    this.locked = active && thug.standing && near && !!mara.held && this.armoury.clear(mara, thug);
    mara.gunYaw = this.locked ? to.angle : look;
    mara.gunPitch = this.locked ? Math.atan2(thug.y + CHEST - (mara.y + 1.38), Math.max(to.distance, 0.4)) : (c.lookPitch ?? 0) + 0.04;
  }

  canShoot() {
    const { mara } = this.fight;
    if (!mara.held || this.trigger >= 0 || mara.held.join < 1 || (mara.held.ammo > 0 && mara.shotWait > 0)) return false;
    const t = mara.time;
    switch (mara.state) {
      case 'free':
      case 'parry':
        return true;
      case 'parkour':
        return this.fight.parkour.handFree;
      case 'guard':
      case 'dodge':
        return t > 0.07;
      // Any strike can go off into a shot the moment it has landed.
      case 'attack':
        return t > mara.moment('hit') + 0.05;
      default:
        return false;
    }
  }

  /** Alternates between throwing across and back. */
  private across = false;

  /** Pulls the trigger, or throws what cannot fire. Keeps the current string alive either way. */
  shoot() {
    const { mara } = this.fight;
    const shot = mara.held?.weapon.shot;
    if (shot?.recharge && mara.held!.ammo <= 0) {
      this.fight.emit({ type: 'dry', who: mara, ...this.fight.spot(mara, 1.3) });
      return;
    }
    if (!shot || mara.held!.ammo <= 0) return mara.state === 'parkour' || !mara.body.grounded ? undefined : this.toss();
    // Dodging goes on underneath. Everything else gives way at once.
    if (!['dodge', 'free', 'parkour'].includes(mara.state)) this.fight.endAttack(0.75);
    if (shot.charge) mara.cell ??= 0;
    else this.trigger = mara.aiming > 0 ? 0 : COMBAT.raiseTime;
    mara.aiming = COMBAT.aimHold;
  }

  toss() {
    const { mara } = this.fight;
    this.trigger = -1;
    if (mara.held?.weapon.stack) {
      this.across = !this.across;
      mara.attack(this.across ? 'flick' : 'flickBack', mara.gunYaw);
    } else mara.attack('toss', mara.gunYaw);
  }

  tick(dt: number, c: Command) {
    const { mara, thug, active } = this.fight;
    if (mara.state !== 'duet') this.point(c);
    if (this.trigger >= 0) {
      // Being hit, or choosing to strike, takes the finger off the trigger.
      if (!mara.held || !['free', 'dodge', 'parry', 'parkour'].includes(mara.state)) this.trigger = -1;
      else if ((this.trigger -= dt) < 0) {
        this.trigger = -1;
        this.fire(mara, thug);
      }
    }
    if (mara.cell !== null) this.fill(dt, c);
    for (const item of this.armoury.items) {
      item.tick(dt, this.world, (it, speed) => this.knock(it, speed));
      const cell = item.weapon.shot?.recharge;
      if (cell && item.ammo < item.weapon.ammo && (item.refill -= dt) <= 0) {
        item.ammo++;
        item.refill = cell;
      }
      if (item.thrower && active) this.hitWithItem(item);
    }
    if (thug.held && thug.state === 'attack' && thug.move!.effect === 'shoot') {
      if (thug.time > 0.14) thug.aiming = 0.2;
      if (thug.time < thug.moment('hit') - COMBAT.aimLock) thug.gunPitch = Math.atan2(mara.y + CHEST - (thug.y + 1.38), Math.max(thug.toward(mara).distance, 0.4));
      thug.gunYaw = thug.aim;
    }
  }

  /** The cell fills while the trigger is held. Letting go fires what is in it. */
  private fill(dt: number, c: Command) {
    const { mara, thug } = this.fight;
    const full = mara.held?.weapon.shot?.charge;
    if (!full || !['free', 'dodge', 'parry', 'parkour'].includes(mara.state)) {
      mara.cell = null;
      return;
    }
    mara.cell = Math.min(1, mara.cell! + dt / full);
    mara.aiming = COMBAT.aimHold;
    if (c.shootHeld || mara.cell < 0.1) return;
    const power = 0.28 + 0.72 * mara.cell;
    mara.cell = null;
    this.fire(mara, thug, power);
  }

  /** One pull of the trigger. */
  fire(f: Fighter, foe: Fighter, power = 1) {
    const item = f.held;
    if (!item?.weapon.shot || item.ammo <= 0) return;
    const byThug = f === this.fight.thug;
    const { shot, thug } = item.weapon;
    item.ammo--;
    if (shot.recharge) item.refill = shot.recharge + 0.5;
    f.fired++;
    f.shotWait = byThug ? thug!.interval : shot.interval;
    f.aiming = Math.max(f.aiming, COMBAT.aimHold);
    const { angle, distance } = f.toward(foe);
    const close = distance < COMBAT.pointBlank;
    const from = { x: f.x + Math.sin(f.gunYaw) * 0.25, y: f.y + 1.38, z: f.z + Math.cos(f.gunYaw) * 0.25 };
    const wall = this.armoury.trace(from, f.gunYaw, f.gunPitch, shot.pellets > 1 ? 5 : 2);

    // He can be sidestepped, because his aim stops following a moment before the shot.
    const off = Math.abs(Math.sin(angleDelta(f.gunYaw, angle))) * distance;
    const ahead = Math.abs(angleDelta(f.gunYaw, angle)) < 80 * DEG;
    const onLine = byThug ? off < COMBAT.bodyRadius + (shot.pellets > 1 ? 0.12 : 0) && ahead : this.locked || (off < COMBAT.bodyRadius && ahead);
    const reaches = this.fight.active && foe.standing && onLine && wall.distance > distance - 0.45 && Math.abs(f.y - foe.y) < 6;

    const ends = [wall];
    for (let i = 1; i < shot.pellets; i++) {
      const a = (i / (shot.pellets - 1)) * Math.PI * 2, r = shot.spread * DEG * (i % 2 ? 1 : 0.55);
      ends.push(this.armoury.trace(from, f.gunYaw + Math.sin(a) * r, f.gunPitch + Math.cos(a) * r, 1));
    }
    this.fight.emit({ type: 'shot', who: f, item, ends, close, reaches, power, ...from });
    if (!reaches) return;

    const at = { x: foe.x - Math.sin(angle) * 0.16, y: foe.y + CHEST, z: foe.z - Math.cos(angle) * 0.16 };
    if (foe.state === 'dodge' && foe.time > COMBAT.dodgeSafeFrom && foe.time < COMBAT.dodgeSafeTo) {
      foe.counter = COMBAT.counterTime;
      this.fight.emit({ type: 'evade', who: foe, strength: 0, ...at });
      return;
    }
    const move = shotMove(item.kind, distance, byThug, power);
    if (byThug) {
      const facing = Math.abs(angleDelta(foe.body.facing, angle + Math.PI)) < 100 * DEG;
      if (facing && this.turnsAway(foe)) {
        const back = foe.parryLeft > 0 && foe.melee!.bullets === 'parry';
        if (foe.parryLeft > 0) {
          foe.enter('parry', foe.defence('parry'), { fade: 0.02 });
          // One good parry is enough for a whole burst.
          foe.parryLeft = 0.16;
          foe.counter = COMBAT.counterTime;
        }
        this.fight.emit({ type: 'deflect', who: foe, by: f, item, angle: angle + Math.PI, back, ...at });
        if (back) {
          const again = shotMove(item.kind, distance, false);
          this.fight.hurt(foe, f, null, { ...again, damage: again.damage * COMBAT.returned }, angle + Math.PI, { ...this.fight.spot(f, CHEST) });
        } else this.fight.strain(foe, 6);
        return;
      }
      // Close enough to touch the gun: a parry knocks it up and out of his hand.
      if (foe.state === 'guard' && foe.parryLeft > 0 && facing && distance < COMBAT.disarmReach) return this.fight.parried(f, foe, move, angle, at);
    } else if (!close && this.canSlip(foe) && this.fight.brain.readsShot(foe.streak)) return this.slip(foe, angle);
    this.fight.hurt(f, foe, null, move, angle, at);
  }

  /** What she holds stops bullets right now. */
  private turnsAway(f: Fighter) {
    const how = f.melee?.bullets;
    return !!how && (f.state === 'guard' || f.state === 'parry') && (f.parryLeft > 0 || (how === 'block' && f.state === 'guard'));
  }

  private canSlip(f: Fighter) {
    return f.body.grounded && ['free', 'guard', 'hit'].includes(f.state);
  }
  /** He saw it coming and steps out of the line. */
  private slip(f: Fighter, angle: number) {
    const side = this.fight.random() < 0.5 ? 1 : -1;
    f.enter('dodge', 'dodge', { fade: 0.03 });
    f.time = 0.04;
    f.aim = angle + (Math.PI / 2) * side;
    f.tilt.x = side * 0.42;
    f.streak = 0;
    this.fight.emit({ type: 'evade', who: f, strength: 0, ...this.fight.spot(f, CHEST) });
  }

  /** The thug's trigger, which may fire a burst. Returns true once he is done. */
  thugFire() {
    const { thug, mara } = this.fight;
    const t = thug.held?.weapon.thug;
    if (!t || !thug.held!.ammo) return true;
    if (thug.time >= thug.moment('hit') + thug.fired * t.interval) this.fire(thug, mara);
    // A parry may have ended the attack already.
    return thug.state !== 'attack' || thug.fired >= t.burst || !thug.held?.ammo;
  }

  /** A shot inside a planned move: always lands, and never needs a last round. */
  showpiece(at: Spot) {
    const { mara, thug } = this.fight;
    const item = mara.held;
    if (!item?.weapon.shot) return;
    item.ammo = Math.max(0, item.ammo - 1);
    this.pointAt(at);
    mara.aiming = COMBAT.aimHold;
    this.fight.emit({ type: 'shot', who: mara, item, ends: [{ ...at, wall: false }], close: mara.toward(thug).distance < COMBAT.pointBlank, reaches: true, power: 1, x: mara.x, y: mara.y + 1.38, z: mara.z });
  }
  private pointAt(at: Spot) {
    const { mara } = this.fight;
    const x = at.x - mara.x, z = at.z - mara.z;
    mara.gunYaw = Math.atan2(x, z);
    mara.gunPitch = Math.atan2(at.y - (mara.y + 1.38), Math.max(Math.hypot(x, z), 0.35));
  }

  // ---- hands

  /** What the grab button would do right now. The screen shows this and the button does it. */
  choice(): { kind: GrabKind; item: Item | null } | null {
    const { mara, thug, active } = this.fight;
    const air = this.armoury.nearest(mara.body.current, 'air', COMBAT.catchReach, 0.35, 3.2);
    if (air) return { kind: 'catch', item: air };
    const { distance } = mara.toward(thug);
    const level = active && this.fight.alert && thug.standing && Math.abs(mara.y - thug.y) < 0.6;
    if (level && thug.held && distance < COMBAT.disarmReach && !['guard', 'dodge'].includes(thug.state)) return { kind: 'disarm', item: thug.held };
    if (level && !thug.held && distance < COMBAT.grabReach) return { kind: 'throw', item: null };
    const rest = this.armoury.nearest(mara.body.current, 'rest', COMBAT.pickupReach, -0.3, 1.6);
    if (rest) return { kind: 'pick', item: rest };
    // A sword is not thrown away by the button that picks things up.
    return mara.held && !mara.held.weapon.melee && !mara.held.weapon.stack ? { kind: 'toss', item: mara.held } : null;
  }

  canGrab() {
    const { mara } = this.fight;
    const t = mara.time;
    if (['free', 'parry'].includes(mara.state)) return true;
    if (mara.state === 'guard') return t > 0.05;
    if (mara.state === 'dodge') return t > 0.14;
    return mara.state === 'attack' && t > mara.moment('hit') + 0.05;
  }

  grab() {
    const { mara, thug } = this.fight;
    const pick = this.choice();
    if (!pick) return;
    this.trigger = -1;
    const { angle } = mara.toward(thug);
    switch (pick.kind) {
      case 'toss':
        return this.toss();
      case 'disarm':
        mara.attack('disarm', angle);
        // Her hand is on the gun, so it no longer points at her.
        if (thug.state === 'attack') thug.struck = true;
        return;
      case 'throw':
        this.takedown(angle);
        return;
      default: {
        const item = pick.item!;
        const more = mara.held?.weapon.stack && item.kind === mara.held.kind ? mara.held : null;
        if (more) {
          // More of the same go into the same hand.
          more.ammo = Math.min(more.weapon.ammo * 2, more.ammo + item.ammo);
          item.gone = true;
          item.state = 'rest';
          this.fight.emit({ type: 'take', who: mara, item: more, how: 'catch', ...this.fight.spot(mara, 1.2) });
          return;
        }
        this.drop(mara, 1.4);
        const low = item.p.y < mara.y + 0.4;
        const still = mara.body.speed < 1.3 && mara.state !== 'dodge';
        const how = pick.kind === 'catch' ? 'catch' : low && still ? 'kick' : 'scoop';
        item.take(mara, how === 'kick' ? 0.27 : how === 'catch' ? 0.1 : 0.16);
        if (mara.state !== 'dodge') {
          if (how === 'scoop') this.fight.endAttack(0.75);
          else {
            this.fight.keepCombo(0.75);
            mara.enter('parry', how === 'kick' ? 'kickup' : 'catch', { fade: 0.05 });
          }
        }
        this.fight.emit({ type: 'take', who: mara, item, how, ...this.fight.spot(mara, 1.2) });
      }
    }
  }

  /** The hand reaches the gun. */
  disarm(f: Fighter, foe: Fighter, move: Move) {
    const { angle, distance } = f.toward(foe);
    const item = foe.held;
    if (!item || !foe.standing || distance > COMBAT.disarmReach || foe.state === 'dodge') return;
    this.drop(f, 1.2);
    foe.held = null;
    item.take(f, 0.09);
    f.counter = COMBAT.counterTime;
    f.posture = Math.max(0, f.posture - 20);
    foe.slide.x = Math.sin(angle) * move.push;
    foe.slide.z = Math.cos(angle) * move.push;
    this.fight.brain.shaken(0.9);
    this.fight.emit({ type: 'take', who: f, item, how: 'disarm', ...this.fight.spot(foe, 1.35) });
    if (!this.fight.strain(foe, move.posture)) foe.enter('recoil', 'recoil', { fade: 0.03 });
  }

  /** A planned move for two, unless he is quicker or has seen it coming. */
  private takedown(angle: number) {
    const { mara, thug, brain, stunt } = this.fight;
    const open = !['attack', 'dodge'].includes(thug.state) && !(thug.state !== 'stunned' && brain.readsGrab(['free', 'guard'].includes(thug.state) && thug.posture < 35 && thug.health > thug.maxHealth * 0.6));
    if (!open || !thug.body.grounded) return mara.attack('grab', angle);
    brain.sawHit('grab');
    const { name, mirror } = stunt.pick(['over', 'knees', 'hip']);
    this.fight.clearInput();
    stunt.start(name, mirror);
  }

  /** She reaches for someone who was ready for it. */
  grabBody(f: Fighter, foe: Fighter, move: Move) {
    const { angle, distance } = f.toward(foe);
    if (!foe.standing || distance > move.reach || ['attack', 'dodge'].includes(foe.state)) return;
    f.enter('recoil', 'recoil', { fade: 0.03 });
    f.slide.x -= Math.sin(angle) * 2;
    f.slide.z -= Math.cos(angle) * 2;
    this.fight.brain.sawHit('grab');
    this.fight.brain.deflected();
    this.fight.emit({ type: 'block', who: foe, by: f, move, angle, ...this.fight.spot(foe, 1.3) });
    foe.free();
  }

  // ---- loose weapons

  private hand(f: Fighter): Spot {
    const a = f.body.facing - 0.35;
    return { x: f.x + Math.sin(a) * 0.45, y: f.y + 1.35, z: f.z + Math.cos(a) * 0.45 };
  }

  /** The throw leaves her hand. */
  release(f: Fighter) {
    const whole = f.held;
    if (!whole) return;
    const from = this.hand(f);
    from.y += 0.2;
    const { mara, thug } = this.fight;
    let item = whole;
    if (whole.weapon.stack) {
      item = this.armoury.single(whole.kind);
      if (--whole.ammo <= 0) {
        whole.gone = true;
        whole.state = 'rest';
        whole.owner = f.held = null;
      }
    }
    let dir = { x: Math.sin(f.gunYaw) * Math.cos(f.gunPitch), y: Math.sin(f.gunPitch) + 0.03, z: Math.cos(f.gunYaw) * Math.cos(f.gunPitch) };
    if (f === thug) {
      // He throws where she was a moment ago, unless she has hardly moved.
      const to = f.toward(mara), yaw = Math.abs(angleDelta(f.aim, to.angle)) < 14 * DEG ? to.angle : f.aim;
      const n = Math.hypot(to.distance, mara.y + CHEST - from.y) || 1;
      dir = { x: (Math.sin(yaw) * to.distance) / n, y: (mara.y + CHEST + 0.12 - from.y) / n, z: (Math.cos(yaw) * to.distance) / n };
    } else if (this.locked) {
      const d = { x: thug.x - from.x, y: thug.y + 1.45 - from.y, z: thug.z - from.z };
      const n = Math.hypot(d.x, d.y, d.z) || 1;
      dir = { x: d.x / n, y: d.y / n + n * 0.006, z: d.z / n };
    }
    const v = (item.weapon.thrown.speed ?? COMBAT.throwSpeed) * (f === thug ? 0.62 : 1);
    item.release(from, { x: dir.x * v, y: dir.y * v, z: dir.z * v }, 24, f);
    this.fight.emit({ type: 'toss', who: f, item, ...from });
    if (f === mara && item.weapon.thrown.light && this.locked && this.canSlip(thug)) {
      const { angle, distance } = f.toward(thug);
      if (distance > COMBAT.pointBlank && this.fight.brain.readsShot(thug.streak)) this.slip(thug, angle);
    }
  }

  /** Every blow costs the weapon something. In the end it breaks. */
  wear(f: Fighter) {
    const item = f.held;
    if (!item?.weapon.melee || --item.ammo > 0) return;
    item.gone = true;
    item.state = 'rest';
    item.owner = f.held = null;
    this.fight.emit({ type: 'snap', who: f, item, strength: 1, ...this.hand(f) });
  }

  /** Lets go of a weapon without aiming it at anyone. */
  drop(f: Fighter, up: number, toward = f.body.facing + Math.PI * 0.6) {
    const item = f.held;
    if (!item) return;
    item.release(this.hand(f), { x: Math.sin(toward) * 1.1, y: up, z: Math.cos(toward) * 1.1 }, up > 3 ? 11 : 5);
  }

  /** The gun flies up between them, for her to catch. */
  pop(f: Fighter) {
    if (!f.held) return;
    const item = f.held;
    this.drop(f, 5.2, f.toward(this.fight.mara).angle);
    this.fight.emit({ type: 'pop', who: f, item, ...this.fight.spot(f, 1.5) });
  }

  private hitWithItem(item: Item) {
    const f = item.thrower!;
    const foe = f === this.fight.mara ? this.fight.thug : this.fight.mara;
    if (!foe.standing) return;
    // Closest point of this tick's path to the middle of his body.
    const dx = item.p.x - item.last.x, dz = item.p.z - item.last.z;
    const len = dx * dx + dz * dz;
    const t = len > 0 ? clamp(((foe.x - item.last.x) * dx + (foe.z - item.last.z) * dz) / len, 0, 1) : 0;
    const x = item.last.x + dx * t, z = item.last.z + dz * t, y = item.p.y - foe.y;
    if (Math.hypot(foe.x - x, foe.z - z) > 0.34 || y < 0 || y > 1.95) return;
    const angle = Math.atan2(item.v.x, item.v.z);
    const facing = Math.abs(angleDelta(foe.body.facing, angle + Math.PI)) < 100 * DEG;
    const light = !!item.weapon.thrown.light;
    if (facing && (foe.state === 'guard' || foe.state === 'parry') && (foe !== this.fight.thug || light) && (foe.parryLeft > 0 || foe.state === 'guard')) {
      const back = foe.parryLeft > 0;
      this.fight.emit({ type: 'deflect', who: foe, by: f, item, angle: angle + Math.PI, back, x: item.p.x, y: item.p.y, z: item.p.z });
      if (back) {
        // Straight back to whoever threw it.
        foe.enter('parry', foe.defence('parry'), { fade: 0.02 });
        foe.counter = COMBAT.counterTime;
        const to = foe.toward(f), speed = item.v.length() * 1.5;
        item.p.y = foe.y + 1.35;
        item.v.set(Math.sin(to.angle) * speed, 0.4, Math.cos(to.angle) * speed);
        item.thrower = foe;
      } else {
        item.thrower = null;
        item.v.set(-item.v.x * 0.12, 2.4, -item.v.z * 0.12);
        this.fight.strain(foe, item.weapon.thrown.posture * 0.8);
      }
      return;
    }
    item.thrower = null;
    if (foe.state === 'dodge' && foe.time > COMBAT.dodgeSafeFrom && foe.time < COMBAT.dodgeSafeTo) return;
    const { posture, breaks } = item.weapon.thrown;
    const damage = f === this.fight.thug ? item.weapon.thug?.damage ?? item.weapon.thrown.damage : item.weapon.thrown.damage;
    const at = { x: foe.x - Math.sin(angle) * 0.16, y: item.p.y, z: foe.z - Math.cos(angle) * 0.16 };
    if (breaks) this.shatter(item);
    else if (light) item.pinTo(foe.animator.rig.joints[y > 1.05 ? 'chest' : 'hips'].bone, item.v);
    else {
      // It bounces up off him, high enough to catch again.
      item.p.set(at.x, at.y, at.z);
      item.v.set(-Math.sin(angle) * 1.5, 4, -Math.cos(angle) * 1.5);
      item.spin.set(-13, 0, 0);
    }
    this.fight.hurt(f, foe, light ? null : 'toss', { ...MOVES.toss, damage, posture, ...(light ? { reaction: 'body' as const, push: 1.4, stop: 0.035, height: 'mid' as const } : { heavy: true }) }, angle, at);
  }

  private knock(item: Item, speed: number) {
    if (item.weapon.thrown.breaks && speed > 5) return this.shatter(item);
    if (item.stuck) return this.fight.emit({ type: 'stick', who: this.fight.mara, item, strength: speed, x: item.p.x, y: item.p.y, z: item.p.z });
    this.fight.emit({ type: 'clatter', who: this.fight.mara, item, strength: speed, x: item.p.x, y: item.p.y, z: item.p.z });
  }
  private shatter(item: Item) {
    item.gone = true;
    item.state = 'rest';
    this.fight.emit({ type: 'shatter', who: this.fight.mara, item, strength: 1, x: item.p.x, y: item.p.y, z: item.p.z });
  }
}
