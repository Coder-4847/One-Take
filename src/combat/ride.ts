import type { World } from '../physics/physics';
import type { Ride as RideData } from '../world/stageTypes';
import type { Fight } from './fight';
import type { Fighter } from './fighter';
import { MOVES } from './moves';

export const RIDE = {
  /** Seconds between two brakings or bends: at least, and how much more at most. */
  pause: [11, 9],
  /** So long before it happens it can be heard. */
  notice: 1.2,
  /** How hard it pushes, in m/s. */
  push: 5.2,
  /** Seconds between two beams. */
  beams: [8.5, 5],
  /** How far ahead a beam begins, in metres. */
  far: 52,
  /** Heads above this are in its way. */
  low: 1.18,
  damage: 20,
  theirs: 46,
};

/**
 * A moving train, a ship in a storm, or only the storm. It sways, it brakes, and on its roof low beams come along the line. All of it
 * can be heard before it happens, and all of it hits her opponents as well.
 */
export class Ride {
  clock = 0;
  /** -1 to 1: how far the floor leans right now. */
  lean = 0;
  /** Where the next beam is, or null. It comes from -z. */
  beam: number | null = null;
  /** Faster in the last part of a boss fight. */
  haste = 1;
  /** How much a gust still rocks what hangs or floats, from 1 down to 0. */
  swell = 0;
  private wait = 0;
  private beamWait = 0;
  private side = 0;
  private warned = false;
  private readonly ducked = new Set<Fighter>();

  constructor(private readonly world: World, private readonly fight: Fight, readonly data: RideData) {
    this.reset();
  }
  reset() {
    this.clock = this.lean = 0;
    this.beam = null;
    this.haste = 1;
    this.swell = 0;
    this.wait = RIDE.pause[0] * 0.8;
    this.beamWait = 6;
    this.warned = false;
  }
  /** 0 to 1 while a beam is about to reach her. */
  get danger() {
    if (this.beam === null) return 0;
    const left = (this.fight.mara.z - this.beam) / this.data.speed;
    return left > 0 && left < 1.7 ? 1 - left / 1.7 : 0;
  }

  tick(dt: number) {
    const { fight } = this;
    this.clock += dt;
    this.swell = Math.max(0, this.swell - dt * 0.4);
    this.lean = this.data.wind ? (this.data.sway ?? 0) * (Math.sin(this.clock * 0.62) * 0.75 + Math.sin(this.clock * 1.37) * 0.25) + Math.sin(this.clock * 1.9) * this.swell * (this.data.sway ? 1.1 : 0.25) : Math.sin(this.clock * 0.9) * 0.5 + Math.sin(this.clock * 2.3) * 0.2;
    // Not while somebody is held in a planned move, and only once it has begun.
    if (!fight.active || (fight.take && !fight.take.seconds)) return;
    if (!this.data.beams) this.brake(dt);
    else this.sweep(dt);
  }

  private get men() {
    return [this.fight.mara, ...this.fight.foes.filter((f) => f.present).map((f) => f.fighter)];
  }

  private brake(dt: number) {
    const { fight } = this;
    this.wait -= dt * this.haste;
    if (!this.warned && this.wait <= RIDE.notice) {
      this.warned = true;
      // Braking throws everyone forward, a bend to one side.
      this.side = !this.data.wind && fight.random() < 0.55 ? 0 : fight.random() < 0.5 ? 1 : -1;
      fight.emit({ type: 'brake', who: fight.mara, strength: 0, side: this.side, ...fight.spot(fight.mara, 1) });
    }
    if (this.wait > 0) return;
    if (fight.stunt.name) return void (this.wait = 0.05);
    this.warned = false;
    this.wait = RIDE.pause[0] + fight.random() * RIDE.pause[1];
    const x = this.side * (this.data.wind ? 0.72 : 0.85), z = this.side ? 0 : -1;
    this.swell = 1;
    fight.emit({ type: 'brake', who: fight.mara, strength: 1, side: this.side, ...fight.spot(fight.mara, 1) });
    for (const f of this.men) {
      if (f.limp) {
        f.ragdoll!.push({ x: x * 2.6, y: 0.6, z: z * 2.6 });
        continue;
      }
      // Whoever is ready for it stands.
      const ready = f === fight.mara ? ['guard', 'dodge', 'parry', 'parkour'].includes(f.state) || !f.body.grounded : f.state === 'guard' || fight.random() < 0.35;
      if (ready || f.state === 'duet' || f.state === 'dead') continue;
      f.slide.x += x * RIDE.push;
      f.slide.z += z * RIDE.push;
      if (f.state === 'free' || f.state === 'attack') {
        f.enter('hit', 'stagger', { fade: 0.08, mirror: this.side < 0 });
        f.time = 0.03;
        fight.strain(f, 22);
      }
    }
    this.world.forEachRigidBody((b) => {
      if (b.isDynamic()) b.applyImpulse({ x: x * b.mass() * 1.7, y: b.mass() * 0.4, z: z * b.mass() * 1.7 }, true);
    });
  }

  private sweep(dt: number) {
    const { fight } = this, { mara } = fight, speed = this.data.speed;
    if (this.beam === null) {
      this.beamWait -= dt * this.haste;
      if (this.beamWait > 0 || fight.stunt.name) return;
      this.beam = mara.z - RIDE.far;
      this.ducked.clear();
      this.warned = false;
      return;
    }
    const from = this.beam, to = (this.beam = from + speed * dt), men = this.men;
    if (!this.warned && mara.z - to < speed * 1.7) {
      this.warned = true;
      fight.emit({ type: 'beam', who: mara, strength: 0, ...fight.spot(mara, 1) });
    }
    for (const f of men) {
      const left = (f.z - to) / speed;
      // They have worked here for years, but not all of them listen.
      if (f !== mara && left > 0 && left < 0.24 && !this.ducked.has(f)) {
        this.ducked.add(f);
        const foe = fight.foes.find((o) => o.fighter === f)!, sure = !!foe.role?.phases || !foe.alert;
        if ((f.state === 'free' || f.state === 'guard') && (sure || fight.random() < 0.6)) this.duck(f);
      }
      if (f.z <= from || f.z > to) continue;
      const head = f.ragdoll ? f.ragdoll.points.crown.p.y : f.y + 1.6, roof = f.y;
      if (f.state === 'duet') continue;
      if (f.ragdoll) {
        if (head > RIDE.low) f.ragdoll.push({ x: 0, y: 1, z: speed * 0.4 });
        continue;
      }
      const low = f.ducks || f.state === 'dodge' || (f === mara && (fight.parkour.kind === 'slide' || fight.parkour.kind === 'roll' || fight.parkour.kind === 'hang'));
      if (low && roof < 0.3) {
        if (f === mara) fight.emit({ type: 'beam', who: mara, strength: -1, ...fight.spot(mara, 1.2) });
        continue;
      }
      if (f.state === 'dead') continue;
      fight.hurt(f === mara ? fight.thug : mara, f, null, { ...MOVES.pushkick, clip: 'beam', damage: f === mara ? RIDE.damage : RIDE.theirs, posture: 60, reaction: 'down', push: 7, lift: 2.4, height: 'high', stop: 0.09, heavy: true, limb: undefined }, 0, fight.spot(f, 1.4));
    }
    if (to > mara.z + 24) {
      this.beam = null;
      this.beamWait = RIDE.beams[0] + fight.random() * RIDE.beams[1];
      return;
    }
    if (Math.floor(from / 6) !== Math.floor(to / 6)) fight.emit({ type: 'beam', who: mara, strength: 1, x: 0, y: 1.6, z: to });
  }

  /** Close enough to a beam that a dodge goes down instead of sideways. */
  get near() {
    if (this.beam === null) return false;
    const left = (this.fight.mara.z - this.beam) / this.data.speed;
    return left > -0.05 && left < 0.75;
  }
  duck(f: Fighter) {
    f.enter('dodge', 'duck', { fade: 0.05 });
    f.ducks = true;
    f.aim = f.body.facing;
    f.streak = 0;
  }

}
