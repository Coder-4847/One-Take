import { angleDelta, clamp, DEG } from '../core/math';
import type { World } from '../physics/physics';
import { Armoury, shotMove } from './armoury';
import type { Aim } from './focus';
import type { Command, Fight, GrabKind, Spot } from './fight';
import type { Fighter } from './fighter';
import type { Item, ItemSpawn } from './items';
import { aimedMove } from './focus';
import { COMBAT, MOVES, type Move } from './moves';
import { MISSILES, type WeaponKind } from './weapons';

const CHEST = 1.18;

/** Who stands beside the first man on the training stage: a sword, a shield, bare hands. */
const COMPANY: (WeaponKind | null)[] = ['katana', 'shield', null];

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
  nextRound(f: Fighter) {
    this.round++;
    this.armoury.restock();
    this.armTo(f);
  }
  /** The first man brings something new every round. The others always play the same part. */
  private armTo(f: Fighter) {
    const i = this.fight.foes.findIndex((o) => o.fighter === f);
    const kind = !this.rounds.length ? null : i > 0 ? COMPANY[(i - 1) % COMPANY.length] : this.rounds[this.round % this.rounds.length];
    if (kind && !f.held) this.armoury.give(kind, f);
  }
  private arm() {
    if (this.fight.take) return;
    this.fight.foes.forEach((f) => f.present && this.armTo(f.fighter));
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
    const { aim, on } = this.fight.focus;
    if (on && aim && mara.held) {
      this.locked = true;
      return this.pointAt(aim);
    }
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
    for (const { fighter: thug, present } of this.fight.foes) {
      if (!present || !thug.held || thug.state !== 'attack' || thug.move!.effect !== 'shoot') continue;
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
    const byThug = f !== this.fight.mara;
    const { shot, thug } = item.weapon;
    item.ammo--;
    if (shot.recharge) item.refill = shot.recharge + 0.5;
    f.fired++;
    f.shotWait = byThug ? thug!.interval : shot.interval;
    f.aiming = Math.max(f.aiming, COMBAT.aimHold);
    const aim = byThug ? null : this.fight.focus.shoot(!!shot.auto);
    if (shot.spray) return this.spray(f, shot.spray);
    if (shot.bolt) return this.loose(f, item, foe, aim);
    if (aim) return this.aimedShot(f, item, aim, power);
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
    // Whoever else stands in the line takes it instead. A full beam goes through all of them.
    const line = this.inLine(f, foe, wall.distance);
    const through = !byThug && shot.charge && power > 0.8;
    const first = line.find((x) => x.distance < (reaches ? distance : Infinity));
    if (first && !through) {
      this.fight.emit({ type: 'shot', who: f, item, ends, close: first.distance < COMBAT.pointBlank, reaches: true, power, at: first.f, ...from });
      const angle = f.toward(first.f).angle, m = shotMove(item.kind, first.distance, byThug, power);
      const at = { x: first.f.x - Math.sin(angle) * 0.16, y: first.f.y + CHEST, z: first.f.z - Math.cos(angle) * 0.16 };
      if (!byThug && this.fight.shieldStops(f, first.f, m, angle, at)) return;
      this.fight.hurt(f, first.f, null, m, angle, at);
      return;
    }
    this.fight.emit({ type: 'shot', who: f, item, ends, close, reaches, power, at: foe, ...from });
    if (through) for (const x of line) {
      const { angle: a } = f.toward(x.f);
      this.fight.hurt(f, x.f, null, shotMove(item.kind, x.distance, false, power), a, { x: x.f.x, y: x.f.y + CHEST, z: x.f.z });
    }
    if (!reaches) return;

    const at = { x: foe.x - Math.sin(angle) * 0.16, y: foe.y + CHEST, z: foe.z - Math.cos(angle) * 0.16 };
    if (!byThug && !through && this.fight.shieldStops(f, foe, shotMove(item.kind, distance, false, power), angle, at)) return;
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
    } else if (!close && this.canSlip(foe) && this.fight.mind(foe).readsShot(foe.streak)) return this.slip(foe, angle);
    this.fight.hurt(f, foe, null, move, angle, at);
  }

  private puffs = 0;
  /** A cone of powder: it pushes, takes the breath away and hides the hands behind it. */
  private spray(f: Fighter, reach: number) {
    const { fight } = this, mine = f === fight.mara, strong = ++this.puffs % 5 === 0;
    const from = { x: f.x + Math.sin(f.gunYaw) * 0.45, y: f.y + 1.25, z: f.z + Math.cos(f.gunYaw) * 0.45 };
    fight.emit({ type: 'spray', who: f, angle: f.gunYaw, strength: reach, ...from });
    if (!fight.active) return;
    for (const o of mine ? fight.foes.filter((x) => x.target).map((x) => x.fighter) : [fight.mara]) {
      const { angle, distance } = f.toward(o);
      if (distance > reach || Math.abs(o.y - f.y) > 1 || Math.abs(angleDelta(f.gunYaw, angle)) > 26 * DEG || !o.standing || o.state === 'dodge' || !this.armoury.clear(f, o)) continue;
      const k = 1 - distance / reach / 1.6;
      o.slide.x += Math.sin(angle) * k * 0.85;
      o.slide.z += Math.cos(angle) * k * 0.85;
      if (mine) fight.mind(o).shaken(0.35);
      if (strong && mine) fight.hurt(f, o, null, { ...MOVES.thugShoot, damage: 3, posture: 24 * k, push: 2.4, reaction: 'body', stop: 0, height: 'high' }, angle, fight.spot(o, 1.4));
      else if (!mine) fight.strain(o, 4.2 * k);
    }
  }

  /** One bolt. It takes a moment to arrive, so it can be dodged, or knocked back. */
  private loose(f: Fighter, item: Item, foe: Fighter, aim: Aim | null) {
    const bolt = this.armoury.single(item.weapon.shot!.missile ?? 'bolt'), from = { x: f.x + Math.sin(f.gunYaw) * 0.6, y: f.y + 1.4, z: f.z + Math.cos(f.gunYaw) * 0.6 };
    const to = aim ?? (f !== this.fight.mara || this.locked ? { x: foe.x, y: foe.y + 1.24, z: foe.z } : null);
    let d = to ? { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z } : { x: Math.sin(f.gunYaw) * Math.cos(f.gunPitch), y: Math.sin(f.gunPitch), z: Math.cos(f.gunYaw) * Math.cos(f.gunPitch) };
    // His aim stopped following her a moment ago.
    if (f !== this.fight.mara) d = { x: Math.sin(f.gunYaw) * Math.hypot(d.x, d.z), y: d.y, z: Math.cos(f.gunYaw) * Math.hypot(d.x, d.z) };
    const n = Math.hypot(d.x, d.y, d.z) || 1, v = item.weapon.shot!.bolt! * (f === this.fight.mara ? 1 : 0.62);
    bolt.release(from, { x: (d.x / n) * v, y: (d.y / n) * v + (n < 12 ? n * 0.02 : 0), z: (d.z / n) * v }, 0, f);
    bolt.point(bolt.v);
    bolt.lastQ.copy(bolt.q);
    bolt.aimed = aim?.part ?? null;
    this.fight.emit({ type: 'shot', who: f, item, ends: [], close: false, reaches: false, power: 1, ...from });
  }

  /** In Focus the bullet goes exactly where she looks. Only a shield can still be in the way. */
  private aimedShot(f: Fighter, item: Item, aim: Aim, power: number) {
    const foe = aim.foe.fighter, { angle, distance } = f.toward(foe), { part, x, y, z } = aim;
    this.pointAt(aim);
    this.fight.emit({ type: 'shot', who: f, item, ends: [{ x, y, z, wall: false }], close: distance < COMBAT.pointBlank, reaches: true, power, at: foe, aimed: true, x: f.x + Math.sin(f.gunYaw) * 0.25, y: f.y + 1.38, z: f.z + Math.cos(f.gunYaw) * 0.25 });
    const move = aimedMove(shotMove(item.kind, distance, false, power), part);
    if (this.fight.shieldStops(f, foe, move, angle, { x, y, z })) return;
    this.fight.hurt(f, foe, null, move, angle, { x, y, z });
  }

  /** Other men a straight shot meets on its way, nearest first. */
  private inLine(f: Fighter, foe: Fighter, limit: number) {
    if (!this.fight.active) return [];
    return this.fight.foes
      .filter((o) => o.target && o.fighter !== f && o.fighter !== foe)
      .map((o) => ({ f: o.fighter, ...f.toward(o.fighter) }))
      .filter((o) => {
        const off = angleDelta(f.gunYaw, o.angle);
        return o.distance < limit && Math.abs(off) < 80 * DEG && Math.abs(Math.sin(off)) * o.distance < 0.27 && Math.abs(f.y + 1.38 + Math.tan(f.gunPitch) * o.distance - (o.f.y + 1)) < 0.85 && o.f.state !== 'dodge';
      })
      .sort((a, b) => a.distance - b.distance);
  }

  /** One of his own stands between him and her. */
  blockedByFriend(f: Fighter) {
    const { mara } = this.fight, to = f.toward(mara);
    return this.fight.foes.some((o) => {
      if (!o.target || o.fighter === f) return false;
      const t = f.toward(o.fighter), off = angleDelta(to.angle, t.angle);
      return t.distance < to.distance && Math.abs(off) < 80 * DEG && Math.abs(Math.sin(off)) * t.distance < 0.42;
    });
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
  thugFire(thug: Fighter) {
    const { mara } = this.fight;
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
    const brain = this.fight.mind(foe);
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
    brain.shaken(0.9);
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
    this.fight.mind(foe).sawHit('grab');
    this.fight.mind(foe).deflected();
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
    if (f !== mara) {
      // He throws where she was a moment ago, unless she has hardly moved.
      const to = f.toward(mara), yaw = Math.abs(angleDelta(f.aim, to.angle)) < 14 * DEG ? to.angle : f.aim;
      const n = Math.hypot(to.distance, mara.y + CHEST - from.y) || 1;
      dir = { x: (Math.sin(yaw) * to.distance) / n, y: (mara.y + CHEST + 0.12 - from.y) / n, z: (Math.cos(yaw) * to.distance) / n };
    } else if (this.locked) {
      const aim = this.fight.focus.shoot(false);
      item.aimed = aim?.part ?? null;
      const d = aim ? { x: aim.x - from.x, y: aim.y - from.y, z: aim.z - from.z } : { x: thug.x - from.x, y: thug.y + 1.45 - from.y, z: thug.z - from.z };
      const n = Math.hypot(d.x, d.y, d.z) || 1;
      dir = { x: d.x / n, y: d.y / n + n * 0.006, z: d.z / n };
    }
    const v = (item.weapon.thrown.speed ?? COMBAT.throwSpeed) * (f !== mara ? 0.62 : 1);
    item.release(from, { x: dir.x * v, y: dir.y * v, z: dir.z * v }, 24, f);
    this.fight.emit({ type: 'toss', who: f, item, ...from });
    if (f === mara && item.weapon.thrown.light && this.locked && !item.aimed && this.canSlip(thug)) {
      const { angle, distance } = f.toward(thug);
      if (distance > COMBAT.pointBlank && this.fight.brain.readsShot(thug.streak)) this.slip(thug, angle);
    }
  }

  private blows = 0;
  /** Every blow costs the weapon something. In the end it breaks. */
  wear(f: Fighter) {
    const item = f.held;
    if (!item?.weapon.melee) return;
    const { grip } = this.fight.traits;
    if (f === this.fight.mara && grip && ++this.blows % grip === 0) return;
    if (--item.ammo > 0) return;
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
    // Her throws meet anyone. Theirs go past each other.
    if (f === this.fight.mara) {
      for (const o of this.fight.foes) if (o.target && item.thrower) this.touch(item, f, o.fighter);
    } else this.touch(item, f, this.fight.mara);
  }
  private touch(item: Item, f: Fighter, foe: Fighter) {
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
    const herself = foe === this.fight.mara;
    if (!herself && this.fight.shieldStops(f, foe, { ...MOVES.toss, damage: item.weapon.thrown.damage, posture: item.weapon.thrown.posture }, angle, { x: item.p.x, y: item.p.y, z: item.p.z })) {
      item.thrower = null;
      item.v.set(-item.v.x * 0.2, 3, -item.v.z * 0.2);
      return;
    }
    if (facing && (foe.state === 'guard' || foe.state === 'parry') && (herself || light) && (foe.parryLeft > 0 || foe.state === 'guard')) {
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
    const damage = f !== this.fight.mara ? item.weapon.thug?.damage ?? item.weapon.thrown.damage : item.weapon.thrown.damage;
    const at = { x: foe.x - Math.sin(angle) * 0.16, y: item.p.y, z: foe.z - Math.cos(angle) * 0.16 };
    if (breaks) this.shatter(item, f);
    else if (light) item.pinTo(foe.animator.rig.joints[y > 1.05 ? 'chest' : 'hips'].bone, item.v);
    else {
      // It bounces up off him, high enough to catch again.
      item.p.set(at.x, at.y, at.z);
      item.v.set(-Math.sin(angle) * 1.5, 4, -Math.cos(angle) * 1.5);
      item.spin.set(-13, 0, 0);
    }
    const blow: Move = { ...MOVES.toss, damage, posture, ...(MISSILES.has(item.kind) ? { heavy: true, reaction: 'stagger' as const, push: 5, stop: 0.1 } : light ? { reaction: 'body' as const, push: 1.4, stop: 0.035, height: 'mid' as const } : { heavy: true }) };
    this.fight.hurt(f, foe, light ? null : 'toss', item.aimed ? aimedMove(blow, item.aimed) : blow, angle, at);
    item.aimed = null;
  }

  private knock(item: Item, speed: number, thrower = item.thrower) {
    if (item.weapon.thrown.breaks && speed > (item.weapon.thrown.scalds ? 2 : 5)) return this.shatter(item, thrower);
    if (item.stuck) return this.fight.emit({ type: 'stick', who: this.fight.mara, item, strength: speed, x: item.p.x, y: item.p.y, z: item.p.z });
    this.fight.emit({ type: 'clatter', who: this.fight.mara, item, strength: speed, x: item.p.x, y: item.p.y, z: item.p.z });
  }
  /** A pot that is knocked over where it stands. */
  spill(item: Item, at: Spot) {
    item.p.set(at.x, at.y, at.z);
    this.shatter(item);
  }
  private shatter(item: Item, thrower: Fighter | null = null) {
    item.gone = true;
    item.state = 'rest';
    if (item.weapon.thrown.scalds) return this.fight.heat.splash(item, thrower);
    this.fight.emit({ type: 'shatter', who: this.fight.mara, item, strength: 1, x: item.p.x, y: item.p.y, z: item.p.z });
  }
}
