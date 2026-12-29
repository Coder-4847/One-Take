import { Euler, Quaternion, Vector3, type Matrix4, type Object3D } from 'three/webgpu';
import { clamp } from '../core/math';
import { GROUPS, RAPIER, type World } from '../physics/physics';
import type { Fighter } from './fighter';
import type { Part } from './focus';
import { WEAPONS, type WeaponKind } from './weapons';

export interface ItemSpawn { kind: WeaponKind; at: [number, number, number]; turn: number }

const GRAVITY = 12;
/** Height of the grip above what it lies on. */
const LIE: Partial<Record<WeaponKind, number>> = { bottle: 0.036, extinguisher: 0.08, bat: 0.035, wok: 0.055, shuriken: 0.006, pot: 0.32 };
const euler = new Euler();
const step = new Vector3();
const spinQ = new Quaternion();

/** A weapon lying around, in someone's hand, or in the air. */
export class Item {
  state: 'rest' | 'air' | 'held' = 'rest';
  ammo: number;
  owner: Fighter | null = null;
  /** Who threw it, while it can still hit someone. */
  thrower: Fighter | null = null;
  readonly p = new Vector3();
  readonly last = new Vector3();
  readonly v = new Vector3();
  readonly q = new Quaternion();
  readonly lastQ = new Quaternion();
  /** Turning speed around its own axes, rad/s. */
  readonly spin = new Vector3();
  /** Where it was when it was taken. It travels from there to the hand while `join` runs from 0 to 1. */
  readonly fromP = new Vector3();
  readonly fromQ = new Quaternion();
  join = 1;
  joinTime = 0.14;
  /** Seconds in the current state. */
  time = 0;
  gone = false;
  /** Thrown at a certain place in Focus. */
  aimed: Part | null = null;
  /** Its point is in a wall or a floor. */
  stuck = false;
  /** The body it is stuck in, and where. The picture follows that bone. */
  pin: { bone: Object3D; offset: Matrix4 | null } | null = null;
  /** Seconds until a spent cell is full again. */
  refill = 0;
  private check = 0;

  constructor(readonly kind: WeaponKind, readonly home: ItemSpawn | null, ammo?: number) {
    this.ammo = ammo ?? WEAPONS[kind].ammo;
    if (home) this.goHome();
  }

  get weapon() {
    return WEAPONS[this.kind];
  }

  goHome() {
    const h = this.home!;
    this.state = 'rest';
    this.owner = this.thrower = null;
    this.gone = this.stuck = false;
    this.pin = null;
    this.refill = 0;
    this.ammo = this.weapon.ammo;
    this.time = 0;
    this.p.set(...h.at);
    this.lie((h.turn * Math.PI) / 180);
    this.settleHeight(h.at[1]);
    this.last.copy(this.p);
    this.lastQ.copy(this.q);
  }

  /** Flat on its side. Bottles roll onto theirs too. */
  lie(turn: number) {
    // A star and a pan lie flat as they are.
    this.q.setFromEuler(euler.set(0, turn, this.flat ? 0 : Math.PI / 2, 'YXZ'));
  }
  private get flat() {
    return this.kind === 'shuriken' || this.kind === 'wok' || this.kind === 'pot';
  }
  settleHeight(floor: number) {
    this.p.y = floor + (LIE[this.kind] ?? 0.022);
  }

  /** Turns the point toward where it flies. */
  point(v: Vector3) {
    this.q.setFromEuler(euler.set(-Math.atan2(v.y, Math.hypot(v.x, v.z)), Math.atan2(v.x, v.z), 0, 'YXZ'));
  }
  /** Stays in a body, wherever that goes. */
  pinTo(bone: Object3D, v: Vector3) {
    this.point(v);
    this.lastQ.copy(this.q);
    this.last.copy(this.p);
    this.pin = { bone, offset: null };
    this.state = 'rest';
    this.thrower = null;
    this.time = 0;
  }

  /** Someone takes it. `at` is where the hand should pull it from. */
  take(owner: Fighter, seconds: number) {
    this.fromP.copy(this.p);
    this.fromQ.copy(this.q);
    this.state = 'held';
    this.stuck = false;
    this.owner = owner;
    this.thrower = null;
    this.join = 0;
    this.joinTime = seconds;
    this.time = 0;
    owner.held = this;
  }

  release(p: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }, spin: number, thrower: Fighter | null = null) {
    if (this.owner) this.owner.held = null;
    this.owner = null;
    this.thrower = thrower;
    this.state = 'air';
    this.time = this.check = 0;
    this.p.set(p.x, p.y, p.z);
    this.last.copy(this.p);
    this.v.set(v.x, v.y, v.z);
    this.q.setFromEuler(euler.set(0, Math.atan2(v.x, v.z), 0, 'YXZ'));
    this.lastQ.copy(this.q);
    // A star spins flat, everything else end over end.
    this.spin.set(this.kind === 'shuriken' ? 0 : spin, this.kind === 'shuriken' ? 42 : 0, 0);
    this.stuck = false;
  }

  tick(dt: number, world: World, onKnock: (item: Item, speed: number) => void) {
    if (this.gone) return;
    this.time += dt;
    this.last.copy(this.p);
    this.lastQ.copy(this.q);
    if (this.state === 'held') {
      this.join = Math.min(1, this.join + dt / this.joinTime);
      return;
    }
    if (this.state === 'rest') {
      // Whatever it lies on may be pushed away.
      if (this.pin) {
        if (this.time > 7) this.gone = true;
        return;
      }
      if ((this.check += dt) < 0.2) return;
      this.check = 0;
      if (this.stuck) {
        // What it was stuck in may be gone.
        step.set(0, 0, 1).applyQuaternion(this.q);
        if (world.castRay(new RAPIER.Ray(this.p, step), this.weapon.muzzle + 0.12, true, undefined, GROUPS.groundQuery)) return;
        this.stuck = false;
      }
      const down = world.castRay(new RAPIER.Ray({ x: this.p.x, y: this.p.y + 0.05, z: this.p.z }, { x: 0, y: -1, z: 0 }), this.kind === 'pot' ? 0.56 : 0.14, true, undefined, GROUPS.groundQuery);
      if (!down) {
        this.state = 'air';
        this.v.set(0, 0, 0);
        this.spin.set(0, 0, 0);
      }
      return;
    }
    this.v.y -= (this.thrower ? GRAVITY * (this.weapon.thrown.light ? 0.1 : 0.3) : GRAVITY) * dt;
    step.copy(this.v).multiplyScalar(dt);
    const length = step.length();
    if (length > 1e-6) {
      const dir = { x: step.x / length, y: step.y / length, z: step.z / length };
      const hit = world.castRayAndGetNormal(new RAPIER.Ray(this.p, dir), length + 0.04, true, undefined, GROUPS.groundQuery);
      if (hit) {
        const n = hit.normal;
        const into = this.v.x * n.x + this.v.y * n.y + this.v.z * n.z;
        const speed = -into;
        this.p.addScaledVector(step, Math.max(0, (hit.timeOfImpact - 0.04) / length));
        if (this.thrower && this.weapon.thrown.sticks && speed > 5) {
          this.point(this.v);
          this.p.addScaledVector(step.normalize(), 0.09 - this.weapon.muzzle);
          this.stuck = true;
          this.state = 'rest';
          this.thrower = null;
          this.time = this.check = 0;
          this.spin.set(0, 0, 0);
          onKnock(this, speed);
          this.v.set(0, 0, 0);
          return;
        }
        if (speed > 0.6) onKnock(this, speed);
        this.thrower = null;
        if (this.gone) return;
        this.v.x -= n.x * into * 1.34;
        this.v.y -= n.y * into * 1.34;
        this.v.z -= n.z * into * 1.34;
        this.v.multiplyScalar(0.62);
        this.spin.multiplyScalar(0.55);
        if (n.y > 0.7 && this.v.length() < 0.9) {
          const forward = step.set(0, 0, 1).applyQuaternion(this.q);
          this.state = 'rest';
          this.time = this.check = 0;
          this.v.set(0, 0, 0);
          const floor = this.p.y - 0.04;
          this.lie(Math.atan2(forward.x, forward.z));
          this.settleHeight(clamp(floor, this.p.y - 0.05, this.p.y));
        }
        return;
      }
    }
    this.p.add(step);
    spinQ.setFromEuler(euler.set(this.spin.x * dt, this.spin.y * dt, this.spin.z * dt, 'YXZ'));
    this.q.multiply(spinQ);
    // Fell off the stage.
    if (this.p.y < -6) this.gone = true;
  }
}
