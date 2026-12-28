import { GROUPS, RAPIER, type World } from '../physics/physics';
import { angleDelta, clamp, damp, dampAngle, DEG, lerp, wrapAngle } from '../core/math';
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
  /** Half-life of turning toward `face`. Left out, the body turns with its own weight. */
  faceHalfLife?: number;
  /** 0 to 1: how much of her running speed she may use toward whoever she faces. */
  pace?: number;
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
  /** Signed turning speed of the body, rad/s. */
  turnSpeed = 0;
  /** What the feet are pushing, in m/s². The body leans into it. */
  readonly push = { x: 0, z: 0 };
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
  private heldUp = 0;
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

  /** Multiplies her sprint while moves keep linking. */
  boost = 1;
  get gravity() {
    return this.config.gravityDown * 0.8;
  }
  /** A roll takes the weight out of a landing. */
  landSoftly() {
    this.landingLock = 0;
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
    this.crouch(false);
    this.settle();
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
    this.settle();
    this.grounded = true;
    this.jumping = this.pivoting = false;
    this.state = 'idle';
    this.body.setTranslation({ x, y: y + CENTER_Y, z }, true);
  }

  /** Leaves the ground with exactly this velocity. */
  launch(x: number, y: number, z: number) {
    Object.assign(this.velocity, { x, y, z });
    this.grounded = false;
    this.jumping = this.thrown = true;
    this.pivoting = false;
    this.airTime = 9;
    this.jumpBuffer = 0;
    this.push.x = this.push.z = 0;
    this.state = 'fall';
  }

  /** One tick along a planned path, without collision. */
  carry(dt: number, x: number, y: number, z: number, facing: number) {
    const c = this.current;
    this.previous = c;
    Object.assign(this.velocity, { x: (x - c.x) / dt, y: (y - c.y) / dt, z: (z - c.z) / dt });
    this.turnSpeed = clamp(angleDelta(this.facing, facing) / dt, -12, 12);
    this.facing = facing;
    this.current = { x, y, z, facing };
    this.push.x = this.push.z = 0;
    this.grounded = false;
    this.jumping = true;
    this.airTime = 9;
    this.jumpBuffer = 0;
    this.state = 'jump';
    this.body.setTranslation({ x, y: y + CENTER_Y, z }, true);
  }

  /** One tick at an exact velocity, stopped by walls and floors. Returns true when it lands. */
  glide(dt: number, x: number, y: number, z: number, facing: number) {
    this.previous = this.current;
    Object.assign(this.velocity, { x, y, z });
    this.turnSpeed = clamp(angleDelta(this.facing, facing) / dt, -12, 12);
    this.facing = facing;
    this.push.x = this.push.z = 0;
    this.jumping = true;
    this.airTime = 9;
    this.jumpBuffer = 0;
    this.grounded = false;
    this.move(dt);
    this.state = this.grounded ? 'run' : 'jump';
    return this.grounded;
  }

  /** A low profile for sliding under things. */
  crouch(on: boolean) {
    if (on === this.low) return;
    this.low = on;
    this.collider.setHalfHeight(on ? 0.02 : HALF_SEGMENT);
    this.collider.setTranslationWrtParent({ x: 0, y: on ? 0.5 - CENTER_Y : 0, z: 0 });
  }
  private low = false;
  /** In flight by a push instead of a jump: one even arc, whatever the jump button does. */
  private thrown = false;

  private settle() {
    this.turnSpeed = this.push.x = this.push.z = 0;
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
      this.pivoting = false;
      this.push.x = this.push.z = 0;
      if (amount < 0.01) return this.turn(dt, this.facing);
      // Air control can redirect, but never adds speed beyond the take-off speed.
      const limit = Math.max(speed, c.runSpeed * amount);
      v.x += intent.x * c.airAcceleration * dt;
      v.z += intent.z * c.airAcceleration * dt;
      const after = this.speed;
      if (after > limit) {
        v.x *= limit / after;
        v.z *= limit / after;
      }
      return this.turn(dt, Math.atan2(intent.x, intent.z), 0.5);
    }

    this.landingLock = Math.max(0, this.landingLock - dt);
    const wish = Math.atan2(intent.x, intent.z);
    const facing = intent.face !== undefined;
    let target = 0;
    if (amount > 0.01) {
      if (facing) {
        // Stepping round someone is slower than closing the distance to them.
        const ahead = Math.max(0, Math.cos(angleDelta(intent.face!, wish)));
        target = lerp(c.strafeSpeed, c.runSpeed, Math.max(ahead * (intent.pace ?? 0), intent.sprint ? 0.8 : 0)) * amount;
      } else if (intent.sprint && amount > 0.6) target = c.sprintSpeed * this.boost;
      else if (intent.walk) target = c.walkSpeed * amount;
      else target = Math.max(c.runSpeed * amount, 0.7);
      if (this.landingLock > 0) target *= c.hardLandingFactor;
    }

    if (intent.drive) {
      this.pivoting = false;
      this.push.x = this.push.z = 0;
      v.x = intent.drive.x;
      v.z = intent.drive.z;
    } else this.shiftWeight(dt, amount > 0.01 ? Math.sin(wish) * target : 0, amount > 0.01 ? Math.cos(wish) * target : 0, target);

    if (facing) {
      this.pivoting = false;
      if (intent.faceHalfLife !== undefined) {
        const before = this.facing;
        this.facing = dampAngle(before, intent.face!, intent.faceHalfLife, dt);
        this.turnSpeed = clamp(angleDelta(before, this.facing) / dt, -12, 12);
      } else this.turn(dt, intent.face!, 1.35);
    } else if (!intent.drive) this.turn(dt, amount > 0.01 ? wish : this.facing);
  }

  /**
   * Speed changes the way a body does it: the push builds up, has a limit, and eases off near the
   * goal. Corners cut themselves, and a reversal brakes, plants and pushes off in one motion.
   */
  private shiftWeight(dt: number, tx: number, tz: number, target: number) {
    const c = this.config, v = this.velocity, p = this.push;
    const gx = tx - v.x, gz = tz - v.z, gap = Math.hypot(gx, gz), speed = this.speed;
    const along = speed > 0.2 && target > 0 ? (v.x * tx + v.z * tz) / (speed * target) : 1;
    this.pivoting = target > 0 && (this.pivoting ? along < 0 : along < Math.cos(c.pivotAngle * DEG) && speed > c.runSpeed * 0.55);
    const limit = target <= 0 ? c.deceleration : along < 0 ? c.reversal : speed > target + 0.05 && along > 0.9 ? c.sprintRelease : c.acceleration;
    if (gap < 0.04) {
      v.x = tx;
      v.z = tz;
      p.x = p.z = 0;
      return;
    }
    const pull = Math.min(limit, gap * c.easing);
    p.x = damp(p.x, (gx / gap) * pull, c.pushHalfLife, dt);
    p.z = damp(p.z, (gz / gap) * pull, c.pushHalfLife, dt);
    v.x += p.x * dt;
    v.z += p.z * dt;
    // Something is in the way: put a shoulder into it, which moves boxes and does nothing to walls.
    this.heldUp = target > 3 && speed < 1.6 ? this.heldUp + dt : 0;
    if (this.heldUp > 0.1) {
      v.x = (tx / target) * 3;
      v.z = (tz / target) * 3;
    }
    // A push that is still dying away must not carry her past the goal.
    if ((tx - v.x) * gx + (tz - v.z) * gz < 0) {
      v.x = tx;
      v.z = tz;
    }
  }

  /** Turns the body like a weight on a spring: it gathers speed, sweeps round and settles. */
  private turn(dt: number, goal: number, rate = 1) {
    const w = this.config.turnRate * rate;
    let off = angleDelta(this.facing, goal);
    // Half-way round either way is as short. Keep going the way it already turns.
    if (Math.abs(off) > 2.4 && Math.abs(this.turnSpeed) > 1.5 && Math.sign(off) !== Math.sign(this.turnSpeed)) off += Math.sign(this.turnSpeed) * Math.PI * 2;
    this.turnSpeed += (off * w * w - 2 * w * this.turnSpeed) * dt;
    this.turnSpeed = clamp(this.turnSpeed, -this.config.maxTurn, this.config.maxTurn);
    this.facing = wrapAngle(this.facing + this.turnSpeed * dt);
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
    if (this.thrown) {
      v.y = Math.max(v.y - this.gravity * dt, -c.maxFallSpeed);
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
    this.jumping = this.thrown = false;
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
