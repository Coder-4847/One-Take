import { Quaternion, Vector3 } from 'three/webgpu';
import { angleDelta, clamp, damp, dampAngle, DEG, lerp, lerpAngle, remap, saturate, smooth, Spring, wrapAngle } from '../core/math';
import { MOVEMENT } from '../player/movementConfig';
import type { Locomotion } from '../player/playerController';
import type { ActionView } from './actions';
import { gaitFoot, mixGait } from './clip';
import type { ClipLibrary } from './library';
import { Pose } from './pose';
import { applyPose, type FootGround } from './solver';
import { HoldLayer, type HoldInput } from './holdLayer';
import { Inertia } from './inertia';
import { applyContacts, type Contact } from './contact';
import { BONE_NAMES, updateJoint, type BoneName, type Rig } from './skeleton';

export interface AnimatorInput {
  x: number;
  y: number;
  z: number;
  facing: number;
  speed: number;
  verticalSpeed: number;
  turnSpeed: number;
  grounded: boolean;
  state: Locomotion;
  /** Where the camera looks, so her head can follow. */
  lookYaw: number;
  lookPitch: number;
  /** Acceleration in character space, in m/s². The body leans into it. */
  push?: { x: number; z: number };
  /** In a planned move for two, where both bodies strain against each other. */
  paired?: boolean;
  /** Direction of travel relative to where she faces, in radians. Zero is straight ahead. */
  moveAngle?: number;
  /** Fighting stance, held while an opponent is near. */
  guard?: boolean;
  /** Name of the clip for the fighting stance. */
  stance?: string;
  action?: ActionView | null;
  /** The clip owns every limb although she is off the ground: parkour. */
  owned?: boolean;
  /** Tilt of the whole body in radians, away from a wall. */
  roll?: number;
  /** Leans the body, in character space. Used by dodges. */
  tilt?: { x: number; z: number };
  /** What she carries and where it points. */
  hold?: HoldInput | null;
  /** What her hands and feet should really touch this frame. */
  contacts?: readonly Contact[];
  /** 0 to 1 while a running attack is being charged. */
  charge?: number;
}

/** Finds the floor near a point, for the feet. */
export type FloorProbe = (x: number, z: number, fromY: number) => { y: number; nx: number; ny: number; nz: number } | null;

/** A standing foot. It holds its place on the floor until it is too far from where it should be. */
interface Anchor {
  x: number;
  z: number;
  yaw: number;
  lift: number;
  pitch: number;
  step: number;
  fromX: number;
  fromZ: number;
  fromYaw: number;
  fromLift: number;
}
const newAnchor = (): Anchor => ({ x: 0, z: 0, yaw: 0, lift: 0, pitch: 0, step: -1, fromX: 0, fromZ: 0, fromYaw: 0, fromLift: 0 });

const newStance = () => ({ down: false, x: 0, z: 0, dx: 0, dz: 0 });

const STEP_TIME = 0.19;
/** How far a foot may be from its place in the middle of a move before it steps, in metres. */
const QUICK_STEP = 0.1;
/** Shortest way from one angle to another, in degrees. */
const turnDelta = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180;
const STEP_DISTANCE = 0.11;
const STEP_ANGLE = 24 * DEG;
const GUARD_HOLD = 1.5;
const UP = new Vector3(0, 1, 0);
/**
 * Blends toward `from` without changing its mind about which way round is shorter. The plain
 * version may do that halfway, and a leg then swaps sides in one frame.
 */
function steadySlerp(q: Quaternion, from: Quaternion, k: number, seen: Map<BoneName, Quaternion>, name: BoneName) {
  let last = seen.get(name);
  if (!last) seen.set(name, (last = from.clone()));
  if (last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  last.copy(q);
  const angle = Math.acos(clamp(q.dot(from), -1, 1)), sin = Math.sin(angle);
  if (sin < 1e-3) return;
  const a = Math.sin((1 - k) * angle) / sin, b = Math.sin(k * angle) / sin;
  q.set(q.x * a + from.x * b, q.y * a + from.y * b, q.z * a + from.z * b, q.w * a + from.w * b);
}

const SIDES = ['L', 'R'] as const;
const scratchPoint = new Vector3();
const TRACKED = ['hips', 'chest', 'neck', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'] as const;

/**
 * Turns what the player is doing into one pose per frame.
 * Order: standing or attack pose, steps, attack on the upper body, air and plant, then lean,
 * head and hair on top, then feet fitted to the real floor.
 */
export class Animator {
  /** 0 to 1, where 0 is the left foot landing. */
  phase = 0;
  onStep?: (side: 'L' | 'R', speed: number) => void;

  private readonly stand = new Pose();
  private readonly steps = new Pose();
  private readonly temp = new Pose();
  private readonly final = new Pose();
  private readonly anchors = { L: newAnchor(), R: newAnchor() };
  private readonly footOffset = { L: 0, R: 0 };
  private readonly ground: FootGround = { L: new Quaternion(), R: new Quaternion() };
  private readonly planted = { L: true, R: true };

  private readonly squash = new Spring(3.1, 0.6);
  private readonly lean = new Spring(3, 0.85);
  private readonly bank = new Spring(3, 0.9);
  private readonly sweep = new Spring(3.4, 0.85);
  private strain = 0;
  private tilted = 0;
  /** The spot each stepping foot stands on, and how far that is from where the stride wants it. */
  private readonly stance = { L: newStance(), R: newStance() };
  /** The foot that takes the weight in a reversal. */
  private brace: { side: 'L' | 'R'; x: number; z: number; yaw: number } | null = null;
  private readonly nod = new Spring(4.2, 0.42);
  private readonly twist = new Spring(4.2, 0.42);
  private readonly tiltX = new Spring(4, 0.9);
  private readonly tiltZ = new Spring(4, 0.9);
  readonly holding = new HoldLayer();
  private readonly inertia = new Inertia();
  /** Seconds the change of move on this frame should take to settle. Zero on every other frame. */
  private change = 0;
  private charge = 0;
  private readonly tailPitch = new Spring(2.2, 0.32);
  private readonly tailYaw = new Spring(2, 0.32);

  private time = 0;
  private moving = 0;
  private air = 0;
  private plant = 0;
  private guard = 0;
  private guardHold = 0;
  private action: ActionView | null = null;
  private actionWeight = 0;
  /** Time since the last action ended, while its last footwork settles. */
  private settle = 0;
  /** 1 at the start of a move, falling to 0 while a kicking foot is still on its way in. */
  private catchUp = 0;
  private carried: { q: Map<BoneName, Quaternion>; to: Map<BoneName, Quaternion>; hips: Vector3; weight: number; time: number } | null = null;
  private lastSpeed = 0;
  private lastFacing = 0;
  private lastY = 0;
  private travel = 0;
  private stepOffset = 0;
  private pelvisDrop = 0;
  private lookYaw = 0;
  private lookPitch = 0;

  constructor(
    readonly rig: Rig,
    readonly clips: ClipLibrary,
    private readonly floor: FloorProbe,
  ) {}

  /** Knocks the upper body around on top of any pose. x is toward her left, z is forward. */
  flinch(x: number, z: number, strength: number) {
    this.nod.velocity += z * strength * 9;
    this.twist.velocity += x * strength * 9;
  }

  /** Keeps the pose the skeleton has right now and lets it melt away, for getting up from a ragdoll. */
  carry(hips: Vector3, seconds: number) {
    const q = new Map<BoneName, Quaternion>();
    for (const n of BONE_NAMES) q.set(n, this.rig.joints[n].bone.quaternion.clone());
    this.carried = { q, to: new Map(), hips: hips.clone(), weight: 1, time: seconds };
  }

  land(speed: number) {
    this.squash.velocity -= clamp(speed * 0.15, 0.2, 1.9);
  }

  /** Jumps straight to a place without blending, for spawns. */
  snap(i: AnimatorInput) {
    this.lastY = i.y;
    this.lastFacing = i.facing;
    this.lastSpeed = i.speed;
    this.stepOffset = this.pelvisDrop = this.moving = this.air = this.plant = this.guard = this.guardHold = this.actionWeight = this.settle = this.change = this.charge = 0;
    this.action = this.carried = null;
    this.holding.reset();
    for (const s of [this.nod, this.twist, this.tiltX, this.tiltZ, this.squash, this.lean, this.bank, this.sweep, this.tailPitch, this.tailYaw]) s.value = s.velocity = 0;
    this.clips.sampler('idle').sample(0, this.stand);
    this.inertia.reset(this.stand);
    this.brace = null;
    this.strain = this.tilted = 0;
    for (const side of SIDES) {
      const a = this.anchors[side];
      Object.assign(a, newAnchor());
      this.toWorld(i, this.stand.v[`foot${side}`], a);
      this.footOffset[side] = 0;
      Object.assign(this.stance[side], newStance());
      this.ground[side].identity();
    }
  }

  update(dt: number, i: AnimatorInput) {
    this.time += dt;
    const { rig } = this;
    this.placeRoot(dt, i);
    this.updateWeights(dt, i);
    const mv = this.moving;

    const stance = i.stance ?? 'guard';

    // Standing: idle, fighting stance, and the action on top.
    this.clips.sampler('idle').sample(this.time, this.stand);
    if (this.guard > 0.001) this.stand.blend(this.clips.sampler(stance).sample(this.time, this.temp), smooth(this.guard));
    this.advanceAction(dt, i);
    this.layerActions(this.stand);

    // Steps: walk, run and sprint share one phase, so the feet always agree.
    const speed = i.speed;
    const c = MOVEMENT;
    const run = smooth(remap(speed, c.walkSpeed * 1.05, c.runSpeed * 0.82));
    const sprint = smooth(remap(speed, c.runSpeed, c.sprintSpeed));
    this.sampleSteps(dt, i, run, sprint);
    if (this.guard > 0.001) this.steps.blend(this.clips.sampler(stance).sample(this.time, this.temp), this.guard * (i.guard ? 1 : (1 - run) * 0.9), 0);
    // Out of a run, the feet leave their stride smoothly instead of jumping to the strike.
    this.layerActions(this.steps, false);

    this.updateFeet(dt, i, mv);
    const pose = this.final.copy(this.stand).blend(this.steps, smooth(mv));
    for (const side of SIDES) {
      const to = pose.v[`foot${side}`];
      const s = this.stand.v[`foot${side}`], g = this.steps.v[`foot${side}`];
      for (let k = 0; k < 5; k++) to[k] = lerp(s[k], g[k], smooth(mv));
    }

    if (this.plant > 0.001) pose.blend(this.clips.sampler('plant').sample(0, this.temp), smooth(this.plant) * 0.7, 0);
    this.braceFoot(i, pose);
    if (this.air > 0.001) {
      const rising = saturate((i.verticalSpeed + 2.5) / 6);
      const air = this.clips.sampler('fall').sample(0, this.temp);
      const jump = this.clips.sampler('rise').sample(0, this.steps);
      air.blend(jump, smooth(rising));
      // A standing jump keeps the legs closer together than a running one.
      const spread = lerp(0.35, 1, saturate(speed / 4.5));
      for (const side of SIDES) air.v[`foot${side}`][2] *= spread;
      pose.blend(air, this.air);
    }

    this.inertia.apply(pose, this.change, dt);
    this.addMotion(dt, i, pose, mv);
    this.fitToFloor(dt, i, pose);
    // Strikes need both arms, but a raised gun wins over any of them.
    const hold = i.hold ?? null;
    this.holding.shape(dt, hold, pose, rig, { moving: mv, guard: this.guard, busy: i.action ? this.actionWeight : 0, bob: Math.sin(this.phase * Math.PI * 4) * mv * saturate(speed / 6), phase: this.phase });
    if (i.contacts?.length) applyContacts(pose, rig, i.contacts, { x: rig.root.position.x, y: rig.root.position.y, z: rig.root.position.z, facing: i.facing });
    applyPose(rig, pose, this.ground);
    if (dt > 1e-5) this.inertia.observe(rig);
    this.trackMotion(dt);
    this.holding.wrist(rig, pose);
    this.blendCarried(dt);
    this.swingHair(dt, i);
  }

  /** An action owns the whole body. Getting in and out of it is the job of `inertia`. */
  private layerActions(pose: Pose, feet = true) {
    if (!this.action) return;
    const L = [...pose.v.footL], R = [...pose.v.footR];
    pose.blend(this.clips.sampler(this.action.clip, this.action.mirror).sample(this.action.time, this.temp), 1);
    if (feet) return;
    for (let k = 0; k < 5; k++) [pose.v.footL[k], pose.v.footR[k]] = [L[k], R[k]];
  }

  private advanceAction(dt: number, i: AnimatorInput) {
    const next = i.action ?? null;
    this.change = 0;
    if (next?.id !== this.action?.id) {
      if (next) {
        // The blow itself must be exact, so everything has settled by the time it lands.
        const hit = this.clips.get(next.clip).events?.hit;
        const seconds = next.fade * 2.8;
        this.change = Math.max(hit ? Math.min(seconds, hit * 0.92) : seconds, 0);
      } else this.change = 0.3;
      if (!next) this.settle = 0.16;
    }
    this.settle = Math.max(0, this.settle - dt);
    this.catchUp = this.change > 0 ? 1 : Math.max(0, this.catchUp - dt / 0.12);
    this.action = next ? { ...next } : null;
    this.actionWeight = next ? 1 : Math.max(0, this.actionWeight - dt / 0.2);
  }

  private readonly tracks = new Map<string, { p: Vector3; v: Vector3 }>();
  /** Notes where every joint is and how fast it moves, in world space. */
  private trackMotion(dt: number) {
    const { root, joints } = this.rig, sin = Math.sin(root.rotation.y), cos = Math.cos(root.rotation.y);
    for (const n of [...TRACKED, 'crown'] as const) {
      const j = joints[n === 'crown' ? 'head' : n];
      const p = n === 'crown' ? scratchPoint.set(0, 0.16, 0).applyQuaternion(j.q).add(j.p) : scratchPoint.copy(j.p);
      p.set(root.position.x + cos * p.x + sin * p.z, root.position.y + p.y, root.position.z - sin * p.x + cos * p.z);
      const t = this.tracks.get(n);
      if (!t) this.tracks.set(n, { p: p.clone(), v: new Vector3() });
      else if (dt > 1e-4) {
        t.v.subVectors(p, t.p).divideScalar(dt);
        t.p.copy(p);
      }
    }
  }
  /** Speed of a joint in m/s, for handing the body over to a ragdoll. */
  readonly momentum = (name: string) => this.tracks.get(name)?.v ?? null;

  private blendCarried(dt: number) {
    const c = this.carried;
    if (!c) return;
    c.weight -= dt / c.time;
    if (c.weight <= 0) {
      this.carried = null;
      return;
    }
    const k = smooth(c.weight);
    const { joints } = this.rig;
    joints.hips.bone.position.lerp(c.hips, k);
    for (const n of BONE_NAMES) {
      if (!n.startsWith('tail')) steadySlerp(joints[n].bone.quaternion, c.q.get(n)!, k, c.to, n);
      updateJoint(joints[n]);
    }
  }

  private placeRoot(dt: number, i: AnimatorInput) {
    if (i.grounded) {
      const jump = i.y - this.lastY;
      const limit = Math.max(i.speed, 1) * dt * 1.3 + 0.01;
      if (Math.abs(jump) > limit && Math.abs(jump) < 0.4) this.stepOffset = clamp(this.stepOffset - jump, -0.3, 0.3);
    }
    this.lastY = i.y;
    this.stepOffset = damp(this.stepOffset, 0, 0.05, dt);
    this.rig.root.position.set(i.x, i.y + this.stepOffset, i.z);
    this.rig.root.rotation.y = i.facing;
  }

  private updateWeights(dt: number, i: AnimatorInput) {
    const wasStill = this.moving < 0.05;
    // Actions own the whole body, legs included, so the steps stop while one plays.
    const wantMove = i.action || i.owned ? 0 : i.grounded ? saturate((i.speed - 0.15) / 0.7) : this.moving;
    this.moving = damp(this.moving, wantMove, i.action ? 0.028 : wantMove > this.moving ? 0.045 : 0.07, dt);
    // Start with the right foot swinging, so the first step is immediate.
    if (wasStill && this.moving >= 0.05) this.phase = 0.12;
    this.air = i.owned ? damp(this.air, 0, 0.02, dt) : damp(this.air, i.grounded ? 0 : 1, i.grounded ? 0.034 : 0.06, dt);
    this.plant = damp(this.plant, i.state === 'pivot' ? 1 : 0, i.state === 'pivot' ? 0.04 : 0.075, dt);
    this.guardHold = i.guard || i.action ? GUARD_HOLD : Math.max(0, this.guardHold - dt);
    this.guard = damp(this.guard, this.guardHold > 0 && i.speed < 4 ? 1 : 0, this.guardHold > 0 ? 0.05 : 0.16, dt);
  }

  private sampleSteps(dt: number, i: AnimatorInput, run: number, sprint: number) {
    let gait = mixGait(this.clips.get('walk').gait!, this.clips.get('run').gait!, run);
    gait = mixGait(gait, this.clips.get('sprint').gait!, sprint);
    // Below walking pace, take shorter and flatter steps.
    const slow = saturate(i.speed / MOVEMENT.walkSpeed);
    if (slow < 1) {
      gait.cycle *= lerp(0.55, 1, slow);
      gait.toeOff *= lerp(0.4, 1, slow);
      gait.heelStrike *= slow;
    }
    const angle = (this.travel = i.speed > 0.3 && !i.action ? dampAngle(this.travel, i.moveAngle ?? 0, 0.05, dt) : this.travel);
    const across = Math.abs(Math.sin(angle)), back = Math.max(0, -Math.cos(angle));
    // Side and back steps are shorter and flatter.
    gait.cycle *= 1 - 0.42 * across - 0.25 * back;
    gait.lift *= 1 - 0.45 * across;
    // Late in a jump the legs line up for a landing on the left foot.
    if (i.grounded) this.phase = (this.phase + (i.speed * dt) / gait.cycle) % 1;
    else if (this.air > 0.95) this.phase = damp(this.phase, 0.95, 0.12, dt);
    this.clips.sampler('walk').sample(this.phase, this.steps);
    if (run > 0) this.steps.blend(this.clips.sampler('run').sample(this.phase, this.temp), run);
    if (sprint > 0) this.steps.blend(this.clips.sampler('sprint').sample(this.phase, this.temp), sprint);

    for (const side of SIDES) {
      const p = side === 'L' ? this.phase : (this.phase + 0.5) % 1;
      const f = this.steps.v[`foot${side}`];
      const down = gaitFoot(gait, p, side === 'L' ? 1 : -1, f);
      if (across > 0.01 || back > 0) {
        const along = f[2];
        f[0] += Math.sin(angle) * along + (side === 'L' ? 1 : -1) * 0.07 * across;
        f[2] = Math.cos(angle) * along + (side === 'L' ? 0.1 : -0.1) * across;
        f[3] *= Math.max(0.25, Math.cos(angle));
      }
      if (down && !this.planted[side] && i.grounded && this.moving > 0.5) this.onStep?.(side, i.speed);
      this.planted[side] = down;
    }
  }

  /**
   * A foot that has landed in a stride stays on that spot, also while she turns, speeds up or
   * brakes. What that costs is made up in the air on the way to the next step.
   */
  private holdSteps(dt: number, i: AnimatorInput) {
    for (const side of SIDES) {
      const s = this.stance[side], f = this.steps.v[`foot${side}`];
      this.toWorld(i, f, scratchAnchor);
      if (this.planted[side] && i.grounded) {
        if (!s.down) {
          s.x = scratchAnchor.x + s.dx;
          s.z = scratchAnchor.z + s.dz;
          s.down = true;
        }
        s.dx = s.x - scratchAnchor.x;
        s.dz = s.z - scratchAnchor.z;
        const far = Math.hypot(s.dx, s.dz);
        if (far > 0.26) {
          s.dx *= 0.26 / far;
          s.dz *= 0.26 / far;
          s.x = scratchAnchor.x + s.dx;
          s.z = scratchAnchor.z + s.dz;
        }
      } else {
        s.down = false;
        s.dx = damp(s.dx, 0, 0.045, dt);
        s.dz = damp(s.dz, 0, 0.045, dt);
      }
      const sin = Math.sin(i.facing), cos = Math.cos(i.facing);
      f[0] += cos * s.dx - sin * s.dz;
      f[2] += sin * s.dx + cos * s.dz;
    }
  }

  /** In a reversal the leading foot is thrown out ahead, stays there, and she turns over it. */
  private braceFoot(i: AnimatorInput, pose: Pose) {
    if (this.plant < 0.02 || !i.grounded || i.action) {
      this.brace = null;
      return;
    }
    const angle = i.facing + (i.moveAngle ?? 0);
    if (!this.brace) {
      if (i.state !== 'pivot') return;
      const along = (side: 'L' | 'R') => pose.v[`foot${side}`][0] * Math.sin(i.moveAngle ?? 0) + pose.v[`foot${side}`][2] * Math.cos(i.moveAngle ?? 0);
      const side = along('L') > along('R') ? 'L' : 'R', out = side === 'L' ? 0.12 : -0.12;
      const reach = 0.3 + Math.min(i.speed, 8) * 0.035;
      this.brace = {
        side, yaw: i.facing + (side === 'L' ? 0.5 : -0.5),
        x: i.x + Math.sin(angle) * reach + Math.cos(i.facing) * out, z: i.z + Math.cos(angle) * reach - Math.sin(i.facing) * out,
      };
    }
    const b = this.brace, k = smooth(this.plant), f = pose.v[`foot${b.side}`];
    const dx = b.x - i.x, dz = b.z - i.z, sin = Math.sin(i.facing), cos = Math.cos(i.facing);
    const far = Math.hypot(dx, dz), hold = far > 0.62 ? 0.62 / far : 1;
    f[0] = lerp(f[0], (cos * dx - sin * dz) * hold, k);
    f[2] = lerp(f[2], (sin * dx + cos * dz) * hold, k);
    f[1] = lerp(f[1], 0, k);
    f[3] = lerp(f[3], 0, k);
    f[4] = lerp(f[4], clamp(angleDelta(i.facing, b.yaw) / DEG, -70, 70), k);
  }

  /** Keeps standing feet fixed to the floor, stepping one at a time when she turns or shifts. */
  private updateFeet(dt: number, i: AnimatorInput, mv: number) {
    if (i.owned) {
      // Hands and feet are where the clip has them. The standing feet only follow along.
      for (const side of SIDES) {
        const a = this.anchors[side], f = this.stand.v[`foot${side}`];
        this.toWorld(i, f, a);
        a.lift = f[1];
        a.pitch = f[3];
        a.step = -1;
        this.stance[side].down = false;
        this.steps.v[`foot${side}`].splice(0, 5, ...f);
      }
      return;
    }
    const walking = mv > 0.5 || !i.grounded;
    const striking = !!this.action || this.settle > 0;
    if (walking && !this.action) this.holdSteps(dt, i);
    else for (const side of SIDES) this.stance[side].down = false;
    for (const side of SIDES) {
      const a = this.anchors[side], other = this.anchors[side === 'L' ? 'R' : 'L'];
      if (walking) {
        // Follow the walking foot, so stopping starts from exactly where it was.
        const g = this.steps.v[`foot${side}`];
        this.toWorld(i, g, a);
        a.lift = g[1];
        a.pitch = g[3];
        a.step = -1;
        // The strike takes over from where the stride left the foot.
        if (this.action) for (let k = 0; k < 5; k++) this.stand.v[`foot${side}`][k] = g[k];
        continue;
      }
      const wish = this.stand.v[`foot${side}`];
      this.toWorld(i, wish, scratchAnchor);
      const far = Math.hypot(scratchAnchor.x - a.x, scratchAnchor.z - a.z);
      const twist = Math.abs(angleDelta(a.yaw, scratchAnchor.yaw));
      if (striking) {
        const kicking = wish[1] > 0.04, quick = 0.004 + this.catchUp * 0.03;
        const slip = Math.hypot(scratchAnchor.x - a.x, scratchAnchor.z - a.z);
        if (kicking) {
          // Kicking feet follow exactly, so the leg is straight when the hit lands.
          a.step = -1;
          a.x = damp(a.x, scratchAnchor.x, quick, dt);
          a.z = damp(a.z, scratchAnchor.z, quick, dt);
          a.lift = damp(a.lift, wish[1], quick, dt);
          a.pitch += damp(0, turnDelta(a.pitch, wish[3]), quick, dt);
        } else {
          // A standing foot stays put and pivots. When the body has moved on, it takes a quick step.
          if (a.step < 0 && slip > QUICK_STEP && (other.step < 0 || other.step > 0.55 || slip > 0.42)) {
            a.step = 0;
            a.fromX = a.x;
            a.fromZ = a.z;
            a.fromLift = a.lift;
          }
          if (a.step >= 0) {
            a.step = Math.min(1, a.step + dt / 0.105);
            const k = smooth(a.step), arc = Math.sin(Math.PI * a.step);
            a.x = lerp(a.fromX, scratchAnchor.x, k);
            a.z = lerp(a.fromZ, scratchAnchor.z, k);
            a.lift = lerp(a.fromLift, wish[1], k) + arc * (0.03 + Math.min(slip, 0.4) * 0.12);
            a.pitch += damp(0, turnDelta(a.pitch, wish[3] + arc * 14), 0.01, dt);
            if (a.step >= 1) {
              a.step = -1;
              this.onStep?.(side, 3);
            }
          } else {
            a.lift = damp(a.lift, wish[1], 0.012, dt);
            a.pitch += damp(0, turnDelta(a.pitch, wish[3]), 0.012, dt);
          }
        }
        a.yaw = wrapAngle(a.yaw + damp(0, angleDelta(a.yaw, scratchAnchor.yaw), kicking ? quick : 0.018, dt));
      } else {
        const limit = a.lift > 0.02 ? 0 : STEP_DISTANCE;
        const early = far > 0.035 && this.guardChanging;
        if (a.step < 0 && (other.step < 0 || other.step > 0.75) && (far > limit || twist > STEP_ANGLE || early)) {
          a.step = 0;
          a.fromX = a.x;
          a.fromZ = a.z;
          a.fromYaw = a.yaw;
          a.fromLift = a.lift;
        }
        if (a.step >= 0) {
          a.step += dt / STEP_TIME;
          const k = smooth(a.step);
          a.x = lerp(a.fromX, scratchAnchor.x, k);
          a.z = lerp(a.fromZ, scratchAnchor.z, k);
          a.yaw = lerpAngle(a.fromYaw, scratchAnchor.yaw, k);
          const height = 0.035 + Math.min(far, 0.4) * 0.12;
          a.lift = lerp(a.fromLift, wish[1], k) + Math.sin(Math.PI * saturate(a.step)) * height;
          a.pitch += damp(0, turnDelta(a.pitch, wish[3] + Math.sin(Math.PI * saturate(a.step)) * 16), 0.02, dt);
          if (a.step >= 1) {
            a.step = -1;
            a.lift = wish[1];
          }
        } else {
          a.pitch += damp(0, turnDelta(a.pitch, wish[3]), 0.04, dt);
          a.lift = damp(a.lift, wish[1], 0.03, dt);
        }
      }
      // Back into character space for the solver.
      const dx = a.x - i.x, dz = a.z - i.z;
      const sin = Math.sin(i.facing), cos = Math.cos(i.facing);
      wish[0] = cos * dx - sin * dz;
      wish[2] = sin * dx + cos * dz;
      wish[1] = a.lift;
      wish[3] = a.pitch;
      wish[4] = angleDelta(i.facing, a.yaw) / DEG;
    }
  }

  /** Entering or leaving guard should resettle the feet even though the distance is small. */
  private get guardChanging() {
    return (this.guardHold > 0 && this.guard > 0.5) || (this.guardHold <= 0 && this.guard < 0.4);
  }

  private toWorld(i: AnimatorInput, foot: number[], out: { x: number; z: number; yaw: number }) {
    const sin = Math.sin(i.facing), cos = Math.cos(i.facing);
    out.x = i.x + cos * foot[0] + sin * foot[2];
    out.z = i.z - sin * foot[0] + cos * foot[2];
    out.yaw = wrapAngle(i.facing + foot[4] * DEG);
  }

  /** Weight, lean and gaze, layered on top of the authored pose. */
  private addMotion(dt: number, i: AnimatorInput, pose: Pose, mv: number) {
    const accel = dt > 0 ? clamp((i.speed - this.lastSpeed) / dt, -40, 40) : 0;
    this.lastSpeed = i.speed;
    const push = i.push && !i.action ? i.push : null;
    const lean = this.lean.update(!i.grounded ? 0 : push ? clamp(push.z * 0.0085, -0.3, 0.3) : accel * 0.0075, dt);
    const bank = this.bank.update(!i.grounded ? 0 : push ? clamp(-push.x * 0.0095, -0.32, 0.32) : clamp(-i.turnSpeed * i.speed * 0.0115, -0.34, 0.34), dt);
    // Eyes, then shoulders, then hips: the turn runs down the body.
    const sweep = this.sweep.update(i.action ? 0 : clamp(i.turnSpeed * 0.05, -0.55, 0.55), dt);
    rotate(pose, 'head', 0, sweep * 0.55, 0);
    rotate(pose, 'neck', 0, sweep * 0.3, 0);
    rotate(pose, 'chest', 0, sweep * 0.34, 0);
    rotate(pose, 'spine', 0, sweep * 0.16, 0);
    // Hard pushes bend the knees.
    if (push) pose.v.move[1] -= Math.min(Math.hypot(push.x, push.z) / 48, 1) * 0.045 * saturate(i.speed / 3) * mv;

    this.strain = damp(this.strain, i.paired ? 1 : 0, 0.09, dt);
    if (this.strain > 0.01) {
      // Two people pulling at each other are never quite still.
      const t = this.time, k = this.strain * 0.026;
      const a = Math.sin(t * 13.1) + Math.sin(t * 21.7 + 1.3) * 0.6, b = Math.sin(t * 16.3 + 0.7) + Math.sin(t * 9.2 + 2.1) * 0.7;
      rotate(pose, 'spine', a * k, b * k, 0);
      rotate(pose, 'chest', -b * k * 0.7, a * k * 0.8, b * k * 0.5);
      rotate(pose, 'head', b * k, -a * k, a * k * 0.6);
      pose.v.move[1] += a * k * 0.16;
    }
    const squash = clamp(this.squash.update(0, dt), -0.34, 0.05);
    this.tilted = damp(this.tilted, i.roll ?? 0, 0.03, dt);
    this.rig.root.rotation.z = bank + this.tilted;
    pose.v.move[1] += squash;
    pose.v.move[2] -= lean * 0.1 - squash * 0.25;
    rotate(pose, 'hips', lean * 0.6 - squash * 0.7, 0, 0);
    rotate(pose, 'spine', lean * 0.5 - squash * 0.9, 0, -bank * 0.2);
    rotate(pose, 'chest', -squash * 0.5, 0, -bank * 0.25);

    // Winding up on the run: low, head down, the right side drawn back like a spring.
    this.charge = damp(this.charge, i.charge ?? 0, 0.05, dt);
    if (this.charge > 0.01) {
      const c = this.charge;
      pose.v.move[1] -= 0.07 * c;
      rotate(pose, 'hips', 0.16 * c, 0, 0);
      rotate(pose, 'spine', 0.14 * c, -0.2 * c, 0);
      rotate(pose, 'chest', 0.05 * c, -0.3 * c, 0);
      rotate(pose, 'head', -0.3 * c, 0.4 * c, 0);
    }

    // Dodges lean into their direction. Hits rattle the chest and head.
    const tx = this.tiltX.update(i.tilt?.x ?? 0, dt), tz = this.tiltZ.update(i.tilt?.z ?? 0, dt);
    rotate(pose, 'hips', tz * 0.55, 0, -tx * 0.55);
    rotate(pose, 'spine', tz * 0.45, 0, -tx * 0.45);
    const nod = clamp(this.nod.update(0, dt), -0.5, 0.5), twist = clamp(this.twist.update(0, dt), -0.5, 0.5);
    rotate(pose, 'chest', nod * 0.6, twist * 0.5, -twist * 0.3);
    rotate(pose, 'head', nod, twist * 0.7, -twist * 0.6);

    // Eyes lead: the head turns toward where the player is looking, less while sprinting.
    const off = angleDelta(i.facing, i.lookYaw);
    const interest = (Math.abs(off) > 2.2 ? 0 : 1) * (1 - this.plant) * (1 - this.actionWeight) * (1 - this.holding.aim) * lerp(1, 0.55, smooth(remap(i.speed, 5, 7.5)));
    this.lookYaw = damp(this.lookYaw, clamp(off, -1.15, 1.15) * interest * 0.75, 0.11, dt);
    this.lookPitch = damp(this.lookPitch, clamp(i.lookPitch + 0.12, -0.45, 0.5) * interest * 0.55, 0.11, dt);
    const still = 1 - mv * 0.5;
    rotate(pose, 'chest', 0, this.lookYaw * 0.15 * still, 0);
    rotate(pose, 'neck', -this.lookPitch * 0.35 - lean * 0.5, this.lookYaw * 0.35, -bank * 0.2);
    rotate(pose, 'head', -this.lookPitch * 0.65 - lean * 0.6 + squash * 0.9, this.lookYaw * 0.5, -bank * 0.3);
  }

  /** Lifts and tilts each foot onto the floor below it and lowers the hips to match. */
  private fitToFloor(dt: number, i: AnimatorInput, pose: Pose) {
    const root = this.rig.root.position;
    const active = i.grounded ? 1 : 0;
    const sin = Math.sin(i.facing), cos = Math.cos(i.facing);
    let lowest = 0;
    for (const side of SIDES) {
      const f = pose.v[`foot${side}`];
      const wx = root.x + cos * f[0] + sin * f[2], wz = root.z - sin * f[0] + cos * f[2];
      let height = 0;
      target.copy(UP);
      if (active) {
        const hit = this.floor(wx, wz, i.y + 0.42);
        if (hit && hit.y > i.y - 0.42) {
          height = hit.y - root.y;
          // Floor direction, turned into character space.
          target.set(cos * hit.nx - sin * hit.nz, hit.ny, sin * hit.nx + cos * hit.nz);
          if (target.y < 0.7) target.copy(UP);
        }
      }
      // Rising floors are matched sooner than falling ones, so feet do not sink into stairs.
      const current = this.footOffset[side];
      this.footOffset[side] = damp(current, height, height > current ? 0.022 : 0.045, dt);
      tilt.setFromUnitVectors(UP, target);
      this.ground[side].slerp(tilt, 1 - Math.pow(2, -dt / 0.05));
      f[1] += this.footOffset[side];
      lowest = Math.min(lowest, this.footOffset[side]);
    }
    this.pelvisDrop = damp(this.pelvisDrop, lowest * 0.85, 0.06, dt);
    pose.v.move[1] += this.pelvisDrop;
  }

  private swingHair(dt: number, i: AnimatorInput) {
    const turn = dt > 0 ? clamp(angleDelta(this.lastFacing, i.facing) / dt, -14, 14) : 0;
    this.lastFacing = i.facing;
    const bounce = Math.sin(this.phase * Math.PI * 4) * 0.12 * this.moving * saturate(i.speed / 5);
    const pitch = clamp(this.tailPitch.update(clamp(i.speed * 0.12 - i.verticalSpeed * 0.09, -0.5, 1.4) + bounce, dt), -0.25, 1.7);
    const yaw = this.tailYaw.update(clamp(turn * 0.07, -0.8, 0.8) + Math.sin(this.phase * Math.PI * 2) * 0.16 * this.moving, dt);
    const { joints } = this.rig;
    joints.tail1.bone.rotation.set(0.2 + pitch * 0.55, 0, yaw * 0.5);
    joints.tail2.bone.rotation.set(pitch * 0.28, 0, yaw * 0.5);
    joints.tail3.bone.rotation.set(pitch * 0.22, 0, yaw * 0.6);
  }

  /** Current clip weights, for the readout in the tuning panel. */
  describe() {
    const parts: [string, number][] = [['move', this.moving], ['guard', this.guard], ['air', this.air], ['plant', this.plant]];
    if (this.action) parts.push([this.action.clip, this.actionWeight]);
    return parts.filter(([, w]) => w > 0.05).map(([n, w]) => `${n} ${w.toFixed(1)}`).join('  ') || 'idle 1.0';
  }
}

const scratchAnchor = { x: 0, z: 0, yaw: 0 };
const target = new Vector3();
const tilt = new Quaternion();
const extra = new Quaternion();
const axis = new Vector3();

/** Adds a small rotation in the parent's space. */
function rotate(pose: Pose, name: 'hips' | 'spine' | 'chest' | 'neck' | 'head', x: number, y: number, z: number) {
  const angle = Math.hypot(x, y, z);
  if (angle < 1e-6) return;
  pose.q[name].premultiply(extra.setFromAxisAngle(axis.set(x / angle, y / angle, z / angle), angle));
}
