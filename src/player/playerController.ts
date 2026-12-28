import { GROUPS, RAPIER, type World } from '../physics/physics';
import { angleDelta, clamp, DEG, dampAngle, lerp, moveTowards, remap } from '../core/math';
import { BODY, type MovementConfig } from './movementConfig';

/** What the player wants, already turned into world space. */
export interface MoveIntent {
  x: number;
  z: number;
  sprint: boolean;
  walk: boolean;
  jumpHeld: boolean;
  /** Face this way and step in any direction instead of turning to run. */
  face?: number;
  /** Half-life of turning toward `face`. */
  faceHalfLife?: number;
  /** An exact ground speed, for lunges, dodges and knockback. Overrides x and z. */
  drive?: { x: number; z: number };
}

export type Locomotion = 'idle' | 'walk' | 'run' | 'sprint' | 'pivot' | 'jump' | 'fall';

export interface PlayerSnapshot {
  x: number;
  y: number;
  z: number;
  facing: number;
}

/**
 * The capsule floats: it starts one step height above the feet, so it only ever meets walls and
 * tall obstacles. A separate probe finds the floor and places the feet. That gives smooth stairs,
 * constant speed on slopes and no catching on small edges.
 */
const SKIN = 0.02;
const LIFT = 0.36;
const HALF_SEGMENT = (BODY.height - LIFT) / 2 - BODY.radius;
const CENTER_Y = LIFT + (BODY.height - LIFT) / 2;
/** Height of the lower sphere's centre above the feet. All ground probes start here. */
const PROBE_Y = LIFT + BODY.radius;
const PROBE_RADIUS = BODY.radius - 0.02;
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

export class PlayerController {
  readonly collider: RAPIER.Collider;
  readonly velocity = { x: 0, y: 0, z: 0 };
  grounded = true;
  state: Locomotion = 'idle';
  facing: number;
  /** Signed turning speed of the travel direction, rad/s. Drives the body lean. */
  turnSpeed = 0;
  /** Downward speed of the most recent landing. */
  landingSpeed = 0;
  onJump?: () => void;
  onLand?: (speed: number) => void;

  previous: PlayerSnapshot;
  current: PlayerSnapshot;

  private readonly body: RAPIER.RigidBody;
  private readonly mover: RAPIER.KinematicCharacterController;
  private readonly probe = new RAPIER.Ball(PROBE_RADIUS);
  private airTime = 0;
  private jumpBuffer = 0;
  private jumping = false;
  private landingLock = 0;
  private pivoting = false;
  /** Time spent falling without moving, for example between two leaning boxes. */
  private wedgedTime = 0;

  constructor(
    private readonly world: World,
    private readonly config: MovementConfig,
    private readonly spawn: { x: number; y: number; z: number; facing: number },
  ) {
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + CENTER_Y, spawn.z),
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(HALF_SEGMENT, BODY.radius).setCollisionGroups(GROUPS.player),
      this.body,
    );
    this.mover = world.createCharacterController(SKIN);
    this.mover.setApplyImpulsesToDynamicBodies(true);
    this.mover.setCharacterMass(60);
    this.facing = spawn.facing;
    this.current = { ...spawn };
    this.previous = { ...spawn };
  }

  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  /** Remembers a jump press for a moment, so pressing just before landing still counts. */
  queueJump() {
    this.jumpBuffer = this.config.jumpBuffer;
  }

  respawn() {
    const { spawn } = this;
    this.velocity.x = this.velocity.y = this.velocity.z = 0;
    this.facing = spawn.facing;
    this.current = { ...spawn };
    this.previous = { ...spawn };
    this.jumpBuffer = this.airTime = this.landingLock = this.wedgedTime = 0;
    this.jumping = this.pivoting = false;
    this.grounded = true;
    this.body.setTranslation({ x: spawn.x, y: spawn.y + CENTER_Y, z: spawn.z }, true);
  }

  /** Pushes the body sideways, stopped by walls. Used to keep fighters from standing inside each other. */
  nudge(x: number, z: number) {
    this.mover.computeColliderMovement(this.collider, { x, y: 0, z }, undefined, GROUPS.player);
    const m = this.mover.computedMovement(), p = this.body.translation();
    this.body.setTranslation({ x: p.x + m.x, y: p.y, z: p.z + m.z }, true);
    this.current = { ...this.current, x: p.x + m.x, z: p.z + m.z };
  }

  /** Moves without any collision, for following a ragdoll. */
  place(x: number, y: number, z: number, facing = this.facing) {
    this.previous = this.current;
    this.facing = facing;
    this.current = { x, y, z, facing };
    this.velocity.x = this.velocity.y = this.velocity.z = 0;
    this.grounded = true;
    this.jumping = this.pivoting = false;
    this.state = 'idle';
    this.body.setTranslation({ x, y: y + CENTER_Y, z }, true);
  }

  tick(dt: number, intent: MoveIntent) {
    this.previous = this.current;
    this.steer(dt, intent);
    this.applyVertical(dt, intent);
    this.move(dt);
    this.updateState(intent);
  }

  private steer(dt: number, intent: MoveIntent) {
    const c = this.config;
    const v = this.velocity;
    const amount = Math.min(Math.hypot(intent.x, intent.z), 1);
    const speed = this.speed;

    if (!this.grounded) {
      this.turnSpeed = 0;
      this.pivoting = false;
      if (amount < 0.01) return;
      // Air control can redirect, but never adds speed beyond the take-off speed.
      const limit = Math.max(speed, c.runSpeed * amount);
      v.x += intent.x * c.airAcceleration * dt;
      v.z += intent.z * c.airAcceleration * dt;
      const after = this.speed;
      if (after > limit) {
        v.x *= limit / after;
        v.z *= limit / after;
      }
      this.facing = dampAngle(this.facing, Math.atan2(intent.x, intent.z), c.facingHalfLife * 3, dt);
      return;
    }

    this.landingLock = Math.max(0, this.landingLock - dt);
    let target = 0;
    if (amount > 0.01) {
      if (intent.sprint && amount > 0.6) target = c.sprintSpeed;
      else if (intent.walk) target = c.walkSpeed * amount;
      else target = Math.max(c.runSpeed * amount, 0.7);
      if (this.landingLock > 0) target *= c.hardLandingFactor;
    }

    if (intent.drive || intent.face !== undefined) {
      this.pivoting = false;
      this.turnSpeed = 0;
      if (intent.face !== undefined) this.facing = dampAngle(this.facing, intent.face, intent.faceHalfLife ?? 0.06, dt);
      if (intent.drive) {
        v.x = intent.drive.x;
        v.z = intent.drive.z;
      } else {
        const tx = intent.x * c.strafeSpeed - v.x, tz = intent.z * c.strafeSpeed - v.z;
        const gap = Math.hypot(tx, tz), step = Math.min(gap, (amount > 0.01 ? c.acceleration : c.deceleration) * dt);
        if (gap > 1e-6) {
          v.x += (tx / gap) * step;
          v.z += (tz / gap) * step;
        }
      }
      return;
    }

    const wish = Math.atan2(intent.x, intent.z);
    let heading = speed > 0.05 ? Math.atan2(v.x, v.z) : amount > 0.01 ? wish : this.facing;
    let next = speed;
    this.turnSpeed = 0;

    if (amount > 0.01) {
      const delta = angleDelta(heading, wish);
      const away = Math.abs(delta) > c.pivotAngle * DEG;
      if (away && speed > c.runSpeed * 0.6) this.pivoting = true;
      if (!away) this.pivoting = false;

      if (this.pivoting) {
        next = moveTowards(speed, 0, c.pivotBrake * dt);
        if (next <= 0.4) {
          // Weight has transferred: push off the planted foot in the new direction.
          heading = wish;
          next = 1.6;
          this.pivoting = false;
        }
      } else {
        const rate = lerp(c.turnRateRun, c.turnRateSprint, remap(speed, c.runSpeed, c.sprintSpeed)) * DEG;
        const turn = speed < 0.6 ? delta : clamp(delta, -rate * dt, rate * dt);
        heading += turn;
        if (speed >= 0.6) this.turnSpeed = turn / dt;
        const slowing = speed > target;
        const change = !slowing ? c.acceleration : target >= c.runSpeed * 0.95 ? c.sprintRelease : c.deceleration;
        next = moveTowards(speed, target, change * dt);
      }
      this.facing = dampAngle(this.facing, this.pivoting ? wish : heading, c.facingHalfLife, dt);
    } else {
      this.pivoting = false;
      next = moveTowards(speed, 0, c.deceleration * dt);
    }

    v.x = Math.sin(heading) * next;
    v.z = Math.cos(heading) * next;
  }

  private applyVertical(dt: number, intent: MoveIntent) {
    const c = this.config;
    const v = this.velocity;
    this.airTime = this.grounded ? 0 : this.airTime + dt;

    const canJump = !this.jumping && (this.grounded || this.airTime <= c.coyoteTime);
    if (this.jumpBuffer > 0 && canJump) {
      v.y = Math.sqrt(2 * c.gravityUp * c.jumpHeight);
      this.jumping = true;
      this.grounded = false;
      this.jumpBuffer = 0;
      this.onJump?.();
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    if (this.grounded) {
      v.y = 0;
      return;
    }
    let gravity = v.y > 0 ? c.gravityUp : c.gravityDown;
    if (v.y > 0 && this.jumping && !intent.jumpHeld) gravity *= c.jumpCut;
    v.y = Math.max(v.y - gravity * dt, -c.maxFallSpeed);
  }

  private move(dt: number) {
    const c = this.config;
    const v = this.velocity;
    const m = this.mover;
    m.setMaxSlopeClimbAngle(c.maxSlope * DEG);
    m.setMinSlopeSlideAngle(c.maxSlope * DEG);

    const wanted = { x: v.x * dt, y: v.y * dt, z: v.z * dt };
    m.computeColliderMovement(this.collider, wanted, undefined, GROUPS.player);
    const moved = m.computedMovement();

    // Drop only the part of our speed that ran into something, so walls slide instead of stick.
    for (let i = 0; i < m.numComputedCollisions(); i++) {
      const hit = m.computedCollision(i);
      if (!hit) continue;
      const n = hit.normal1;
      const flat = Math.hypot(n.x, n.z);
      if (flat < 0.7) continue;
      const nx = n.x / flat, nz = n.z / flat;
      const into = -(wanted.x * nx + wanted.z * nz);
      const got = -(moved.x * nx + moved.z * nz);
      if (into <= 1e-5 || got > into * 0.5) continue;
      const speedInto = v.x * nx + v.z * nz;
      if (speedInto < 0) {
        v.x -= nx * speedInto;
        v.z -= nz * speedInto;
      }
    }
    if (v.y > 0 && moved.y < wanted.y * 0.3) v.y = 0;

    const p = this.body.translation();
    const next = { x: p.x + moved.x, y: p.y + moved.y, z: p.z + moved.z };
    const feet = next.y - CENTER_Y;
    const wasGrounded = this.grounded;

    const blocked = !wasGrounded && v.y < -1 && moved.y > wanted.y * 0.1;
    this.wedgedTime = blocked ? this.wedgedTime + dt : 0;

    const floor = v.y <= 0 ? this.findFloor(next.x, feet, next.z) : null;
    if (floor !== null && feet - floor <= (wasGrounded ? c.snapDistance : 0.005)) {
      next.y = floor + CENTER_Y;
      this.grounded = true;
    } else {
      this.grounded = this.wedgedTime > 0.1;
    }
    this.body.setTranslation(next, true);

    if (this.grounded && !wasGrounded) this.land();
    this.current = { x: next.x, y: next.y - CENTER_Y, z: next.z, facing: this.facing };
  }

  /** Height of the walkable surface under the feet, or null over a drop or a steep slope. */
  private findFloor(x: number, feet: number, z: number): number | null {
    const limit = Math.cos((this.config.maxSlope + 1) * DEG);
    const origin = { x, y: feet + PROBE_Y, z };
    const reach = PROBE_Y + this.config.snapDistance + 0.05;
    let best: number | null = null;

    const ray = this.castDown(origin, reach);
    if (ray && ray.normal.y >= limit) {
      best = origin.y - ray.timeOfImpact;
    } else if (ray) {
      // The centre is over a steep slope. At its foot the real floor is just downhill of us.
      const flat = Math.hypot(ray.normal.x, ray.normal.z);
      const side = { x: x + (ray.normal.x / flat) * 0.15, y: origin.y, z: z + (ray.normal.z / flat) * 0.15 };
      const below = this.castDown(side, reach);
      if (below && below.normal.y >= limit) best = origin.y - below.timeOfImpact;
    }

    // The rounded base finds ledges and the next stair before the centre is over them.
    const hit = this.world.castShape(
      origin, UPRIGHT, { x: 0, y: -1, z: 0 }, this.probe, 0, reach - PROBE_RADIUS, true,
      undefined, GROUPS.groundQuery, this.collider,
    );
    if (hit && hit.time_of_impact > 0) {
      const up = Math.abs(hit.normal1.y);
      const height = origin.y - hit.time_of_impact - up * PROBE_RADIUS;
      if (up >= limit && (best === null || height > best)) best = height;
    }
    return best;
  }

  private castDown(from: { x: number; y: number; z: number }, reach: number) {
    const ray = new RAPIER.Ray(from, { x: 0, y: -1, z: 0 });
    return this.world.castRayAndGetNormal(ray, reach, true, undefined, GROUPS.groundQuery, this.collider);
  }

  private land() {
    this.landingSpeed = -this.velocity.y;
    this.jumping = false;
    if (this.landingSpeed > this.config.hardLandingSpeed) this.landingLock = this.config.hardLandingTime;
    this.velocity.y = 0;
    this.onLand?.(this.landingSpeed);
  }

  private updateState(intent: MoveIntent) {
    const c = this.config;
    const speed = this.speed;
    if (!this.grounded) this.state = this.jumping && this.velocity.y > 0 ? 'jump' : 'fall';
    else if (this.pivoting) this.state = 'pivot';
    else if (speed < 0.15) this.state = 'idle';
    else if (speed > c.runSpeed + 0.5) this.state = 'sprint';
    else if (speed > (c.walkSpeed + c.runSpeed) / 2 || (!intent.walk && speed > c.walkSpeed * 1.2)) this.state = 'run';
    else this.state = 'walk';
  }
}
