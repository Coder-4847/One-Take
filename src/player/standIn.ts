import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { angleDelta, clamp, damp, lerp, remap, saturate, smooth, Spring, TAU } from '../core/math';
import { loft } from './standInGeometry';
import { MOVEMENT } from './movementConfig';
import type { Locomotion } from './playerController';

/**
 * Temporary body for Phase 1. It shows speed, weight and foot contact well enough to judge
 * movement. Phase 2 replaces it with the real skeleton and animation system, so nothing else
 * should depend on its internals.
 */
export interface StandInInput {
  x: number;
  y: number;
  z: number;
  facing: number;
  speed: number;
  verticalSpeed: number;
  turnSpeed: number;
  grounded: boolean;
  state: Locomotion;
}

const SKIN = 0xb9805f, HAIR = 0x1d1a1c, JACKET = 0xb4482a, SHIRT = 0x23272c, TROUSERS = 0x343c47, SHOE = 0xe6dfd1, SOLE = 0x2a2c30;
const THIGH = 0.43, SHIN = 0.42, ANKLE = 0.085, HIP_X = 0.092, HIP_Y = 0.93;
const UPPER_ARM = 0.27, FOREARM = 0.25;

interface Leg {
  thigh: THREE.Object3D;
  shin: THREE.Object3D;
  foot: THREE.Object3D;
  side: number;
  phase: number;
}

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const hip = new THREE.Vector3(), knee = new THREE.Vector3(), ankle = new THREE.Vector3(), pole = new THREE.Vector3();
const basis = new THREE.Matrix4();

/** Points an object's -y axis from `from` to `to`, keeping its +z side toward `forward`. */
function aim(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, forward: THREE.Vector3) {
  v2.subVectors(from, to).normalize();
  v1.crossVectors(v2, forward).normalize();
  v3.crossVectors(v1, v2);
  o.quaternion.setFromRotationMatrix(basis.makeBasis(v1, v2, v3));
  o.position.copy(from);
}

export class StandIn {
  readonly root = new THREE.Group();
  private readonly tilt = new THREE.Group();
  private readonly pelvis = new THREE.Group();
  private readonly chest = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly legs: Leg[];
  private readonly arms: { upper: THREE.Group; fore: THREE.Group; side: number }[];
  private readonly tail: THREE.Group[] = [];
  private readonly tailPitch = new Spring(2.2, 0.35);
  private readonly tailYaw = new Spring(2, 0.35);
  private readonly squash = new Spring(3.4, 0.62);
  private readonly lean = new Spring(3.2, 0.85);
  private readonly bank = new Spring(3, 0.9);
  private phase = 0;
  private time = 0;
  private air = 0;
  private pivot = 0;
  private moving = 0;
  private lastSpeed = 0;
  private lastFacing = 0;
  /** Hides small height jumps, such as a stair, from the eye. */
  private stepOffset = 0;
  private lastY = 0;

  constructor() {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, flatShading: true });
    const part = (parent: THREE.Object3D, ...geometry: THREE.BufferGeometry[]) => {
      const m = new THREE.Mesh(mergeGeometries(geometry), material);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    this.root.add(this.tilt);
    this.tilt.add(this.pelvis);

    part(
      this.pelvis,
      loft([[-0.09, 0.1, 0.09], [-0.03, 0.165, 0.118, -0.008], [0.05, 0.16, 0.112, -0.006], [0.12, 0.13, 0.096]], 9, TROUSERS),
      loft([[0.095, 0.139, 0.104], [0.135, 0.135, 0.1]], 9, SOLE),
      loft([[0.12, 0.128, 0.093], [0.24, 0.122, 0.09, 0.005]], 9, SHIRT),
    );

    this.chest.position.y = 0.2;
    this.pelvis.add(this.chest);
    part(
      this.chest,
      loft([[-0.045, 0.145, 0.108, 0.004], [0.04, 0.142, 0.11, 0.006], [0.15, 0.166, 0.125, 0.012], [0.235, 0.18, 0.114, 0.002], [0.272, 0.165, 0.094, -0.004], [0.312, 0.095, 0.074, -0.008], [0.33, 0.066, 0.064, -0.008]], 10, JACKET),
      loft([[0.285, 0.086, 0.082, -0.004], [0.345, 0.076, 0.074, -0.01]], 8, 0x8b3620),
      loft([[0.26, 0.047, 0.05, 0], [0.4, 0.042, 0.047, 0.008]], 7, SKIN),
      // Open jacket front with the shirt showing.
      loft([[-0.04, 0.032, 0.012, 0.108], [0.14, 0.042, 0.012, 0.13], [0.26, 0.05, 0.02, 0.092]], 6, SHIRT),
    );

    this.head.position.set(0, 0.385, 0.006);
    this.chest.add(this.head);
    part(
      this.head,
      loft([[-0.005, 0.034, 0.036, 0.035], [0.03, 0.053, 0.063, 0.022], [0.085, 0.067, 0.083, 0.01], [0.145, 0.071, 0.087, 0.004], [0.2, 0.052, 0.066, -0.004]], 9, SKIN, 0.025),
      loft([[0.075, 0.012, 0.014, 0.098], [0.115, 0.008, 0.01, 0.09]], 4, SKIN, 0.02),
      loft([[0.06, 0.06, 0.05, -0.05], [0.12, 0.079, 0.082, -0.016], [0.17, 0.08, 0.094, -0.006], [0.215, 0.062, 0.076, -0.01], [0.24, 0.026, 0.034, -0.014]], 9, HAIR, 0.025),
      loft([[0.104, 0.05, 0.008, 0.088], [0.115, 0.05, 0.008, 0.088]], 4, HAIR, 0),
    );
    let parent: THREE.Object3D = this.head;
    for (const [i, [len, r]] of ([[0.1, 0.034], [0.1, 0.03], [0.1, 0.02]] as const).entries()) {
      const link = new THREE.Group();
      if (i === 0) link.position.set(0, 0.17, -0.095);
      else link.position.y = -0.095;
      parent.add(link);
      part(link, loft([[0.012, r * 0.7, r * 0.7], [-len * 0.4, r, r], [-len, r * 0.6, r * 0.6]], 6, HAIR, 0.025));
      this.tail.push(link);
      parent = link;
    }

    this.arms = [1, -1].map((side) => {
      const upper = new THREE.Group();
      upper.position.set(side * 0.166, 0.232, -0.002);
      this.chest.add(upper);
      part(upper, loft([[0.05, 0.02, 0.03], [0.03, 0.045, 0.05], [-0.01, 0.057, 0.061], [-0.09, 0.052, 0.055], [-UPPER_ARM + 0.01, 0.042, 0.045]], 8, JACKET));
      const fore = new THREE.Group();
      fore.position.y = -UPPER_ARM;
      upper.add(fore);
      part(
        fore,
        loft([[0.028, 0.034, 0.036], [-0.03, 0.045, 0.047], [-0.13, 0.043, 0.044]], 8, JACKET),
        loft([[-0.12, 0.037, 0.037], [-FOREARM, 0.024, 0.027]], 7, SKIN),
        // Loose fist.
        loft([[-FOREARM + 0.01, 0.02, 0.026], [-FOREARM - 0.035, 0.028, 0.041, 0.004], [-FOREARM - 0.08, 0.025, 0.036, 0.008], [-FOREARM - 0.1, 0.014, 0.022, 0.008]], 7, SKIN, 0.025),
      );
      return { upper, fore, side };
    });

    this.legs = [1, -1].map((side) => {
      const thigh = new THREE.Group(), shin = new THREE.Group(), foot = new THREE.Group();
      this.tilt.add(thigh, shin, foot);
      part(thigh, loft([[0.06, 0.058, 0.066], [-0.02, 0.086, 0.094], [-0.16, 0.08, 0.09, 0.006], [-0.33, 0.06, 0.066, 0.004], [-THIGH - 0.02, 0.052, 0.056]], 9, TROUSERS));
      part(
        shin,
        loft([[0.03, 0.045, 0.05], [-0.03, 0.054, 0.06], [-0.13, 0.054, 0.063, -0.012], [-0.3, 0.043, 0.047, -0.004], [-0.37, 0.047, 0.052]], 9, TROUSERS),
        loft([[-0.35, 0.034, 0.038], [-SHIN, 0.034, 0.04]], 7, SOLE),
      );
      part(
        foot,
        loft([[0.025, 0.038, 0.046, -0.004], [-0.02, 0.044, 0.09, 0.03], [-0.055, 0.049, 0.128, 0.052]], 9, SHOE, 0.02),
        loft([[-0.055, 0.052, 0.133, 0.052], [-0.083, 0.049, 0.13, 0.052]], 9, SOLE, 0.02),
      );
      return { thigh, shin, foot, side, phase: side > 0 ? 0 : 0.5 };
    });
  }

  /** Places the body without blending, for spawns. */
  snap(i: StandInInput) {
    this.lastY = i.y;
    this.stepOffset = 0;
    this.lastFacing = i.facing;
    this.lastSpeed = i.speed;
    for (const s of [this.squash, this.lean, this.bank, this.tailPitch, this.tailYaw]) s.value = s.velocity = 0;
  }

  land(speed: number) {
    this.squash.velocity -= clamp(speed * 0.14, 0.2, 1.7);
  }

  update(dt: number, i: StandInInput) {
    this.time += dt;
    const c = MOVEMENT;
    const speed = i.speed;

    if (i.grounded) {
      const jump = i.y - this.lastY;
      const limit = Math.max(speed, 1) * dt * 1.3 + 0.01;
      if (Math.abs(jump) > limit && Math.abs(jump) < 0.4) this.stepOffset = clamp(this.stepOffset - jump, -0.3, 0.3);
    }
    this.lastY = i.y;
    this.stepOffset = damp(this.stepOffset, 0, 0.045, dt);

    this.root.position.set(i.x, i.y + this.stepOffset, i.z);
    this.root.rotation.y = i.facing;

    const accel = dt > 0 ? clamp((speed - this.lastSpeed) / dt, -40, 40) : 0;
    this.lastSpeed = speed;
    this.air = damp(this.air, i.grounded ? 0 : 1, i.grounded ? 0.03 : 0.045, dt);
    this.pivot = damp(this.pivot, i.state === 'pivot' ? 1 : 0, 0.035, dt);
    this.moving = damp(this.moving, i.grounded ? saturate(speed / 1) : this.moving, 0.05, dt);

    const run = smooth(remap(speed, c.walkSpeed, c.runSpeed * 0.8));
    const sprint = smooth(remap(speed, c.runSpeed, c.sprintSpeed));
    // Metres per two steps, and the share of that time each foot is planted.
    const cycle = lerp(lerp(1.45, 2.75, run), 3.7, sprint);
    const duty = lerp(lerp(0.6, 0.33, run), 0.25, sprint);
    if (i.grounded) this.phase = (this.phase + (speed * dt) / cycle) % 1;
    else this.phase = (this.phase + dt * 0.35) % 1;

    const squash = clamp(this.squash.update(0, dt), -0.3, 0.06);
    const lean = this.lean.update(i.grounded ? speed * 0.026 + accel * 0.006 : 0.1, dt);
    const bank = this.bank.update(i.grounded ? clamp(-i.turnSpeed * speed * 0.011, -0.32, 0.32) : 0, dt);
    this.tilt.rotation.z = bank;

    const mv = this.moving * (1 - this.air);
    const mid = 2 * TAU * (this.phase - duty / 2);
    const bob = mv * (lerp(0.014, -0.034, run) * Math.cos(mid));
    const breath = Math.sin(this.time * 1.9) * (1 - mv);
    const swing = Math.cos(TAU * (this.phase - duty / 2 + 0.25));
    const rising = clamp(i.verticalSpeed / 7, -1, 1);

    const drop = lerp(-0.012, lerp(0.004, lerp(0.045, 0.072, sprint), run), mv) + this.pivot * 0.16;
    this.pelvis.position.set(
      0.022 * mv * (1 - run) * -Math.sin(TAU * (this.phase - duty / 2 + 0.25)),
      HIP_Y - drop + bob + squash + breath * 0.003,
      -lean * 0.05 - this.pivot * 0.13,
    );
    this.pelvis.rotation.set(lean * 0.5 - this.pivot * 0.25 - this.air * rising * 0.08, swing * mv * lerp(0.1, 0.2, run), swing * mv * -0.035);
    this.chest.rotation.set(
      lean * 0.75 - squash * 1.5 + breath * 0.008 + this.pivot * 0.45 + this.air * 0.1,
      -swing * mv * lerp(0.18, 0.44, run),
      -bank * 0.35,
    );
    const turnLook = clamp(i.turnSpeed * 0.06, -0.4, 0.4);
    this.head.rotation.set(-lean * 1.05 - this.pivot * 0.1 + squash * 0.8, swing * mv * lerp(0.08, 0.24, run) + turnLook, -bank * 0.5);

    this.poseLegs(i, { mv, cycle, duty, run, sprint, rising });
    this.poseArms({ mv, run, sprint, swing, breath, rising });

    const yawRate = dt > 0 ? clamp(angleDelta(this.lastFacing, i.facing) / dt, -14, 14) : 0;
    this.lastFacing = i.facing;
    const pitch = this.tailPitch.update(clamp(speed * 0.125 - i.verticalSpeed * 0.09, -0.5, 1.5), dt);
    const yaw = this.tailYaw.update(clamp(yawRate * 0.07, -0.8, 0.8) + swing * mv * 0.25, dt);
    this.tail.forEach((link, n) => link.rotation.set((n === 0 ? 0.22 : 0) + clamp(pitch, -0.3, 1.6) * (n === 0 ? 0.55 : 0.28), 0, yaw * 0.5));
  }

  private poseLegs(i: StandInInput, g: { mv: number; cycle: number; duty: number; run: number; sprint: number; rising: number }) {
    const stride = g.duty * g.cycle;
    const front = stride * lerp(0.46, 0.36, g.run), back = -(stride - front);
    for (const leg of this.legs) {
      // Standing: feet slightly apart, one a little ahead.
      let z = leg.side * 0.045 + 0.01, y = 0, pitch = 0;
      let x = leg.side * lerp(0.115, 0.06, g.run * g.mv);

      const p = (this.phase + leg.phase) % 1;
      let sz: number, sy: number, sp: number;
      const toe = lerp(0.075, 0.15, g.run);
      if (p < g.duty) {
        const u = p / g.duty;
        const off = smooth((u - 0.5) / 0.5);
        sz = lerp(front, back, u);
        sy = toe * off * off;
        sp = lerp(-0.28 * (1 - g.run * 0.6), 0, saturate(u / 0.18)) + off * off * lerp(0.6, 0.95, g.run);
      } else {
        const u = (p - g.duty) / (1 - g.duty);
        // Leaves and arrives at ground speed, so the foot never snaps.
        const t = -(1 - g.duty) * g.cycle * 0.55;
        const u2 = u * u, u3 = u2 * u;
        sz = (2 * u3 - 3 * u2 + 1) * back + (u3 - 2 * u2 + u) * t + (-2 * u3 + 3 * u2) * front + (u3 - u2) * t;
        const lift = lerp(0.07, lerp(0.34, 0.45, g.sprint), g.run);
        sy = toe * (1 - u) * (1 - u) + lift * Math.sin(Math.PI * Math.pow(u, 0.72));
        sp = lerp(lerp(0.6, 0.95, g.run), -0.28 * (1 - g.run * 0.6), smooth(u)) + Math.sin(Math.PI * u) * 0.35 * g.run;
      }
      z = lerp(z, sz, g.mv);
      y = lerp(y, sy, g.mv);
      pitch = lerp(pitch, sp, g.mv);

      if (this.air > 0.001) {
        // Lead leg drives up while rising, both reach for the floor while falling.
        const lead = leg.side > 0 ? 1 : 0;
        const fall = saturate(-g.rising);
        const fast = saturate(i.speed / 5);
        const az = lerp(lead ? 0.26 : -0.36 * fast - 0.05, lead ? 0.2 : -0.08, fall);
        const ay = lerp(lead ? 0.34 : 0.24, lead ? 0.1 : 0.16, fall);
        const ap = lerp(lead ? 0.25 : 0.95, 0.12, fall);
        z = lerp(z, az, this.air);
        y = lerp(y, ay, this.air);
        pitch = lerp(pitch, ap, this.air);
      }
      if (this.pivot > 0.001) {
        // Brace foot out ahead of the body while braking.
        const lead = leg.side > 0;
        z = lerp(z, lead ? 0.42 : -0.12, this.pivot);
        y = lerp(y, lead ? 0 : 0.04, this.pivot);
        x = lerp(x, leg.side * 0.15, this.pivot);
        pitch = lerp(pitch, lead ? -0.12 : 0.4, this.pivot);
      }

      hip.set(leg.side * HIP_X, -0.02, 0).applyEuler(this.pelvis.rotation).add(this.pelvis.position);
      ankle.set(x, y + ANKLE, z);
      const reach = THIGH + SHIN - 0.006;
      v1.subVectors(ankle, hip);
      const d = v1.length();
      if (d > reach) ankle.copy(hip).addScaledVector(v1, reach / d);
      const dist = Math.min(d, reach);
      const dir = v1.normalize();
      const along = (dist * dist + THIGH * THIGH - SHIN * SHIN) / (2 * dist);
      const height = Math.sqrt(Math.max(0, THIGH * THIGH - along * along));
      pole.set(leg.side * 0.1, 0, 1);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      knee.copy(hip).addScaledVector(dir, along).addScaledVector(pole, height);

      const forward = pole.clone();
      aim(leg.thigh, hip, knee, forward);
      aim(leg.shin, knee, ankle, forward);
      leg.foot.position.copy(ankle);
      leg.foot.rotation.set(pitch, leg.side * lerp(0.16, 0.04, g.mv), 0);
    }
  }

  private poseArms(g: { mv: number; run: number; sprint: number; swing: number; breath: number; rising: number }) {
    for (const arm of this.arms) {
      // Each arm swings against the leg on the same side.
      const s = -g.swing * arm.side * g.mv;
      const reach = lerp(0.36, lerp(0.72, 0.95, g.sprint), g.run);
      let pitch = -s * reach + 0.12 * g.run * g.mv - 0.03 + g.breath * 0.012;
      let out = lerp(0.13, 0.16, g.run) + g.breath * 0.01;
      let bend = lerp(0.24, lerp(1.45, 1.6, g.sprint), g.run * g.mv) + s * lerp(0.14, 0.35, g.run);
      if (this.air > 0.001) {
        const fall = saturate(-g.rising);
        pitch = lerp(pitch, arm.side > 0 ? lerp(0.5, 0.15, fall) : lerp(-1.0, -0.3, fall), this.air);
        out = lerp(out, lerp(0.4, 0.95, fall), this.air);
        bend = lerp(bend, lerp(1.1, 0.7, fall), this.air);
      }
      if (this.pivot > 0.001) {
        pitch = lerp(pitch, arm.side > 0 ? 0.35 : -0.55, this.pivot);
        out = lerp(out, 0.7, this.pivot);
        bend = lerp(bend, 0.8, this.pivot);
      }
      arm.upper.rotation.set(pitch, 0, arm.side * out);
      arm.fore.rotation.set(-Math.max(bend, 0.05), 0, arm.side * -0.12 * g.run);
    }
  }
}
