import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { GROUPS, type World } from '../physics/physics';
import { clamp, lerp } from '../core/math';
import { BONE_NAMES, updateJoint, type BoneName, type Rig } from '../anim/skeleton';

export const POINTS = [
  'hips', 'chest', 'neck', 'crown', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR',
  'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR',
] as const;
export type PointName = (typeof POINTS)[number];

interface Point {
  p: Vector3;
  /** Position one tick ago. Together with `p` this is also the speed. */
  last: Vector3;
  radius: number;
  mass: number;
}
/** Keeps two points between `min` and `max` apart. */
interface Link { a: Point; b: Point; min: number; max: number }

const RADIUS: Record<PointName, number> = {
  hips: 0.11, chest: 0.12, neck: 0.07, crown: 0.09, armL: 0.08, armR: 0.08, elbowL: 0.05, elbowR: 0.05, handL: 0.045, handR: 0.045,
  thighL: 0.09, thighR: 0.09, shinL: 0.06, shinR: 0.06, footL: 0.06, footR: 0.06,
};
const HEAVY: Partial<Record<PointName, number>> = { hips: 4, chest: 4, neck: 2, thighL: 2.5, thighR: 2.5, armL: 1.6, armR: 1.6, crown: 1.4 };
/** Share of the throw each part gets at once. The joints pull the rest along. */
const TRAIL: Partial<Record<PointName, number>> = {
  hips: 1.12, chest: 1.12, neck: 1, crown: 0.72, thighL: 1.05, thighR: 1.05, armL: 1, armR: 1, elbowL: 0.72, elbowR: 0.72, handL: 0.5, handR: 0.5, shinL: 0.74, shinR: 0.74, footL: 0.42, footR: 0.42,
};
const GRAVITY = 19;
const ITERATIONS = 8;

const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
const m = new Matrix4();
const q = new Quaternion(), inv = new Quaternion();

/**
 * A limp body made of points held together by distances. It takes over from whatever pose the
 * skeleton is in, so a hit flows straight into a fall.
 */
export class Ragdoll {
  readonly points = {} as Record<PointName, Point>;
  /** Fastest downward speed at first contact with the floor, for the thud. */
  onSlam?: (speed: number, at: Vector3) => void;
  private readonly links: Link[] = [];
  private slammed = false;
  private time = 0;

  constructor(
    private readonly rig: Rig,
    private readonly world: World,
    velocity: { x: number; y: number; z: number },
    /** Speed every part had in the last moment of the animation, in m/s. It is carried into the fall. */
    momentum?: (name: PointName) => Vector3 | null,
  ) {
    rig.root.updateMatrixWorld(true);
    const { joints } = rig;
    for (const n of POINTS) {
      const p = n === 'crown' ? new Vector3(0, 0.16, 0) : new Vector3();
      joints[n === 'crown' ? 'head' : n].bone.localToWorld(p);
      this.points[n] = { p, last: p.clone(), radius: RADIUS[n], mass: HEAVY[n] ?? 1 };
    }
    this.connect();
    for (const n of POINTS) {
      const pt = this.points[n], v = momentum?.(n);
      if (v) pt.last.addScaledVector(v, -Math.min(1, 5 / (v.length() || 1)) * 0.6 / 120);
      // The middle of the body is thrown. Head, hands and feet trail behind it, so it folds.
      const k = TRAIL[n] ?? 1;
      pt.last.x -= (velocity.x * k) / 120;
      pt.last.y -= (velocity.y * lerp(1, k, 0.5)) / 120;
      pt.last.z -= (velocity.z * k) / 120;
    }
  }

  private connect() {
    const P = this.points;
    // Lengths come from the skeleton itself, so any build works.
    const { joints } = this.rig;
    const len = (n: BoneName) => joints[n].offset.length();
    const link = (x: PointName, y: PointName, min: number, max = min) => this.links.push({ a: P[x], b: P[y], min, max });
    const half = Math.abs(joints.claviL.offset.x) + Math.abs(joints.armL.offset.x);
    const drop = joints.neck.offset.y - joints.claviL.offset.y;
    link('hips', 'chest', 0.215, 0.232);
    link('chest', 'neck', len('neck'));
    link('neck', 'crown', 0.23, 0.25);
    link('armL', 'armR', half * 2);
    for (const s of ['L', 'R'] as const) {
      const o = s === 'L' ? 'R' : 'L';
      link('chest', `arm${s}`, Math.hypot(half, joints.claviL.offset.y));
      link('neck', `arm${s}`, Math.hypot(half, drop));
      link('crown', `arm${s}`, 0.2, 0.42);
      link(`arm${s}`, `elbow${s}`, len('elbowL'));
      link(`elbow${s}`, `hand${s}`, len('handL'));
      link(`arm${s}`, `hand${s}`, 0.22, 0.6);
      link('chest', `hand${s}`, 0.2, 2);
      link('hips', `thigh${s}`, len('thighL'));
      link('chest', `thigh${s}`, 0.2, 0.275);
      link(`arm${s}`, `thigh${s}`, 0.36, 0.52);
      link(`arm${s}`, `thigh${o}`, 0.4, 0.62);
      link(`thigh${s}`, `shin${s}`, len('shinL'));
      link(`shin${s}`, `foot${s}`, len('footL'));
      link(`thigh${s}`, `foot${s}`, 0.4, 0.845);
      // Knees come up to the chest but never fold behind the back.
      link('chest', `shin${s}`, 0.3, 0.69);
    }
    link('thighL', 'thighR', len('thighL') * 1.97);
    link('shinL', 'shinR', 0.14, 0.85);
    link('footL', 'footR', 0.14, 1.3);
  }

  /** Adds speed to the body, optionally only near one part. */
  push(v: { x: number; y: number; z: number }, at?: PointName, radius = 0.5) {
    for (const n of POINTS) {
      const pt = this.points[n];
      const k = at ? clamp(1 - pt.p.distanceTo(this.points[at].p) / radius, 0, 1) : 1;
      pt.last.x -= (v.x * k) / 120;
      pt.last.y -= (v.y * k) / 120;
      pt.last.z -= (v.z * k) / 120;
    }
  }

  /** Tumbles the whole body forward along a direction, in radians per second. */
  spin(x: number, z: number, rate: number) {
    const c = this.points.hips.p;
    for (const n of POINTS) {
      const { p, last } = this.points[n];
      const along = (p.x - c.x) * x + (p.z - c.z) * z, up = p.y - c.y;
      last.x -= (x * up * rate) / 120;
      last.y += (along * rate) / 120;
      last.z -= (z * up * rate) / 120;
    }
  }

  get speed() {
    let s = 0;
    for (const n of ['hips', 'chest', 'crown'] as const) s = Math.max(s, this.points[n].p.distanceTo(this.points[n].last) * 120);
    return s;
  }

  tick(dt: number) {
    this.time += dt;
    for (const n of POINTS) {
      const pt = this.points[n];
      a.subVectors(pt.p, pt.last).multiplyScalar(0.996);
      const step = a.length();
      if (step > 0.13) a.multiplyScalar(0.13 / step);
      pt.last.copy(pt.p);
      pt.p.add(a);
      pt.p.y -= GRAVITY * dt * dt;
    }
    for (let i = 0; i < ITERATIONS; i++) {
      for (const l of this.links) {
        a.subVectors(l.b.p, l.a.p);
        const len = a.length() || 1e-6;
        const want = clamp(len, l.min, l.max);
        if (want === len) continue;
        const total = l.a.mass + l.b.mass;
        a.multiplyScalar((len - want) / len);
        l.a.p.addScaledVector(a, l.b.mass / total);
        l.b.p.addScaledVector(a, -l.a.mass / total);
      }
      this.bendForward();
      // Collisions cost more than links, so they run on every other pass and always last.
      if (i % 2 === 1) this.collide();
    }
  }

  /** Knees bend forward only. */
  private bendForward() {
    const P = this.points;
    this.forward(c);
    for (const s of ['L', 'R'] as const) {
      const hip = P[`thigh${s}`].p, knee = P[`shin${s}`].p, foot = P[`foot${s}`].p;
      a.addVectors(hip, foot).multiplyScalar(0.5);
      const behind = b.subVectors(knee, a).dot(c);
      if (behind < 0) {
        knee.addScaledVector(c, -behind * 0.5);
        foot.addScaledVector(c, behind * 0.25);
      }
    }
  }

  private collide() {
    for (const n of POINTS) {
      const pt = this.points[n];
      const hit = this.world.projectPoint(pt.p, false, undefined, GROUPS.ragdollQuery);
      if (!hit) continue;
      a.set(pt.p.x - hit.point.x, pt.p.y - hit.point.y, pt.p.z - hit.point.z);
      const dist = a.length();
      if (!hit.isInside && dist >= pt.radius) continue;
      if (dist < 1e-6) a.set(0, 1, 0);
      else a.multiplyScalar((hit.isInside ? -1 : 1) / dist);
      const depth = hit.isInside ? pt.radius + dist : pt.radius - dist;
      b.subVectors(pt.p, pt.last);
      const into = b.dot(a);
      if (!this.slammed && a.y > 0.7 && into < -0.012 && (n === 'hips' || n === 'chest' || n === 'crown')) {
        this.slammed = true;
        this.onSlam?.(-into * 120, pt.p);
      }
      pt.p.addScaledVector(a, depth);
      // Rubbing against the surface takes the sideways speed out.
      b.addScaledVector(a, -into);
      pt.last.addScaledVector(b, 0.085);
      // No bounce: forget the speed into the surface.
      const back = c.subVectors(pt.p, pt.last).dot(a);
      if (back > 0) pt.last.addScaledVector(a, back * 0.9);
    }
  }

  /** Which way the hips face. */
  private forward(out: Vector3) {
    const P = this.points;
    a.subVectors(P.thighL.p, P.thighR.p);
    b.subVectors(P.chest.p, P.hips.p);
    return out.crossVectors(a, b).normalize();
  }

  /** Lying on the back, or on the front. */
  get faceUp() {
    const P = this.points;
    a.subVectors(P.armL.p, P.armR.p);
    b.subVectors(P.neck.p, P.chest.p);
    return c.crossVectors(a, b).y >= 0;
  }

  /** Writes the points onto the skeleton. `alpha` blends between the last two ticks. */
  apply(alpha: number) {
    const { rig } = this;
    const { joints, root } = rig;
    const turn = q.setFromAxisAngle(new Vector3(0, 1, 0), -root.rotation.y).clone();
    const at = (n: PointName, out: Vector3) => {
      const pt = this.points[n];
      return out.lerpVectors(pt.last, pt.p, alpha).sub(root.position).applyQuaternion(turn);
    };
    const P = {} as Record<PointName, Vector3>;
    for (const n of POINTS) P[n] = at(n, new Vector3());
    const set = (n: BoneName, x: Quaternion) => {
      const j = joints[n];
      j.bone.quaternion.copy(j.parent ? inv.copy(j.parent.q).invert().multiply(x) : x);
      updateJoint(j);
    };
    /** Bone with its up axis along `up` and its left side near `left`. */
    const frame = (up: Vector3, left: Vector3) => {
      const y = a.copy(up).normalize(), z = b.crossVectors(left, y).normalize(), x = d.crossVectors(y, z);
      return new Quaternion().setFromRotationMatrix(m.makeBasis(x, y, z));
    };
    /** Bone hanging from its joint, with its front near `front`. */
    const hang = (from: Vector3, to: Vector3, front: Vector3) => {
      const y = a.subVectors(from, to).normalize(), x = b.crossVectors(y, front).normalize(), z = d.crossVectors(x, y);
      return new Quaternion().setFromRotationMatrix(m.makeBasis(x, y, z));
    };
    const sub = (x: Vector3, y: Vector3) => new Vector3().subVectors(x, y);

    joints.hips.bone.position.copy(P.hips);
    const hipsQ = frame(sub(P.chest, P.hips), sub(P.thighL, P.thighR));
    const chestQ = frame(sub(P.neck, P.chest), sub(P.armL, P.armR));
    set('hips', hipsQ);
    set('spine', hipsQ.clone().slerp(chestQ, 0.5));
    set('chest', chestQ);
    const headQ = frame(sub(P.crown, P.neck), sub(P.armL, P.armR));
    set('neck', chestQ.clone().slerp(headQ, 0.5));
    set('head', headQ);
    const hipFront = new Vector3(0, 0, 1).applyQuaternion(hipsQ), chestFront = new Vector3(0, 0, 1).applyQuaternion(chestQ);
    for (const s of ['L', 'R'] as const) {
      set(`clavi${s}`, chestQ);
      const upper = hang(P[`arm${s}`], P[`elbow${s}`], chestFront);
      set(`arm${s}`, upper);
      set(`elbow${s}`, hang(P[`elbow${s}`], P[`hand${s}`], new Vector3(0, 0, 1).applyQuaternion(upper)));
      joints[`hand${s}`].bone.quaternion.identity();
      updateJoint(joints[`hand${s}`]);
      const thigh = hang(P[`thigh${s}`], P[`shin${s}`], hipFront);
      set(`thigh${s}`, thigh);
      set(`shin${s}`, hang(P[`shin${s}`], P[`foot${s}`], new Vector3(0, 0, 1).applyQuaternion(thigh)));
      joints[`foot${s}`].bone.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), 0.45);
      joints[`toe${s}`].bone.quaternion.identity();
      updateJoint(joints[`foot${s}`]);
    }
    for (const n of BONE_NAMES) if (/^(fingers|tips|tail|toe)/.test(n)) updateJoint(joints[n]);
  }
}
