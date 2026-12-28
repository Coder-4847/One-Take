import { Quaternion, Vector3 } from 'three/webgpu';
import { ANGLES, VALUE_NAMES, type AngleName, type Pose, type ValueName } from './pose';
import { Pose as PoseClass } from './pose';
import type { Rig } from './skeleton';

/** A leftover that starts at `x` moving at `v` and reaches zero, at rest, after `T` seconds. */
class Decay {
  private x = 0;
  private v = 0;
  private T = 0;
  private A = 0;
  private B = 0;
  private C = 0;
  private a = 0;

  start(x: number, v: number, seconds: number) {
    if (x < 0) {
      this.start(-x, -v, seconds);
      this.x = -this.x; this.v = -this.v; this.a = -this.a; this.A = -this.A; this.B = -this.B; this.C = -this.C;
      return;
    }
    // Moving away from the goal is dropped. Moving toward it too fast would overshoot, so finish sooner.
    v = Math.min(v, 0);
    const T = v < 0 ? Math.min(seconds, (-5 * x) / v) : seconds;
    if (T < 1e-4 || x < 1e-6) {
      this.T = 0;
      return;
    }
    const a = Math.max(0, (-8 * v * T - 20 * x) / (T * T));
    this.x = x; this.v = v; this.a = a; this.T = T;
    this.A = -(a * T * T + 6 * v * T + 12 * x) / (2 * T ** 5);
    this.B = (3 * a * T * T + 16 * v * T + 30 * x) / (2 * T ** 4);
    this.C = -(3 * a * T * T + 12 * v * T + 20 * x) / (2 * T ** 3);
  }
  stop() {
    this.T = 0;
  }
  at(t: number) {
    if (t >= this.T) return 0;
    return ((((this.A * t + this.B) * t + this.C) * t + this.a / 2) * t + this.v) * t + this.x;
  }
}

const ARMS = ['armL', 'armR', 'elbowL', 'elbowR'] as const;
type Arm = (typeof ARMS)[number];
const SHIFTED: ValueName[] = VALUE_NAMES.filter((n) => !n.startsWith('foot'));
const off = new Quaternion(), old = new Quaternion(), axis = new Vector3(), other = new Vector3();

function toVector(q: Quaternion, out: Vector3) {
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const s = Math.hypot(q.x, q.y, q.z);
  return s < 1e-7 ? out.set(0, 0, 0) : out.set(q.x, q.y, q.z).multiplyScalar((2 * Math.atan2(s, q.w)) / s);
}

/**
 * Lets momentum carry from one move into the next. Instead of cross-fading two poses, the new
 * move plays at once and the difference, with its speed, dies away on top of it.
 * Feet are left out: they are held to the floor separately.
 */
export class Inertia {
  private readonly last = new PoseClass();
  private readonly before = new PoseClass();
  private gap = 1 / 60;
  private known = 0;
  private time = 1;
  private readonly turns = {} as Record<AngleName, { axis: Vector3; d: Decay }>;
  /** Arm angles as they really ended up, after the hand target pulled them, now and one frame ago. */
  private readonly arms = Object.fromEntries(ARMS.map((a) => [a, [new Quaternion(), new Quaternion()]])) as Record<Arm, [Quaternion, Quaternion]>;
  private readonly slides = {} as Record<string, Decay[]>;

  constructor() {
    for (const a of ANGLES) this.turns[a] = { axis: new Vector3(1, 0, 0), d: new Decay() };
    for (const n of SHIFTED) this.slides[n] = this.last.v[n].map(() => new Decay());
  }

  /** Forgets everything. The body counts as standing still in `pose`. */
  reset(pose: Pose) {
    this.last.copy(pose);
    this.before.copy(pose);
    this.known = 1;
    this.time = 9;
  }

  /** Call once per frame. `seconds` is above zero on the frame where a new move begins. */
  apply(pose: Pose, seconds: number, dt: number) {
    this.time += dt;
    if (seconds > 0 && this.known > 0) this.begin(pose, seconds);
    if (this.time < 1) {
      for (const a of ANGLES) {
        const { axis: k, d } = this.turns[a];
        const angle = d.at(this.time);
        if (angle) pose.q[a].premultiply(off.setFromAxisAngle(k, angle));
      }
      for (const n of SHIFTED) {
        const v = pose.v[n];
        this.slides[n].forEach((d, i) => (v[i] += d.at(this.time)));
      }
    }
    if (dt < 1e-5) return;
    this.before.copy(this.last);
    this.last.copy(pose);
    this.gap = dt;
    this.known = Math.min(2, this.known + 1);
  }

  /** Call after the pose was put on the rig. */
  observe(rig: Rig) {
    for (const a of ARMS) {
      const [now, then] = this.arms[a];
      then.copy(now);
      now.copy(rig.joints[a].bone.quaternion);
    }
  }

  /** A hand target that ends leaves its arm where it was, and the arm swings on from there. */
  private letsGo(side: string, goalWeight: number) {
    return (side === 'L' || side === 'R') && this.last.v[`reach${side}`][3] >= 0.05 && goalWeight < 0.15;
  }

  private begin(pose: Pose, seconds: number) {
    this.time = 0;
    const still = this.known < 2;
    for (const a of ANGLES) {
      const goal = pose.q[a];
      const solved = (ARMS as readonly string[]).includes(a) && this.letsGo(a.slice(-1), pose.v[`reach${a.slice(-1) as 'L' | 'R'}`][3]) ? this.arms[a as Arm] : null;
      const v = toVector(off.copy(goal).invert().premultiply(solved ? solved[0] : this.last.q[a]), axis);
      const x = v.length();
      const { axis: k, d } = this.turns[a];
      if (x < 1e-4) {
        d.stop();
        continue;
      }
      k.copy(v).divideScalar(x);
      const was = still ? x : toVector(old.copy(goal).invert().premultiply(solved ? solved[1] : this.before.q[a]), other).dot(k);
      d.start(x, (x - was) / this.gap, seconds);
    }
    for (const n of SHIFTED) {
      const now = this.last.v[n], then = this.before.v[n], goal = pose.v[n];
      // A hand target nobody was using has no place to come from.
      const hand = n.startsWith('reach') || n === 'blade', unused = hand && now[3] < 0.05;
      const ends = hand && this.letsGo(n.slice(-1), goal[3]);
      this.slides[n].forEach((d, i) => {
        if (ends || (unused && i !== 3)) d.stop();
        else d.start(now[i] - goal[i], still ? 0 : (now[i] - then[i]) / this.gap, seconds);
      });
    }
  }
}
