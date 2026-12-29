import { Euler, Quaternion } from 'three/webgpu';
import { clamp, DEG, lerp } from '../core/math';

/** Bones posed by angles. Legs always follow the feet, so they are not listed. */
export const ANGLES = [
  'hips', 'spine', 'chest', 'neck', 'head', 'claviL', 'claviR', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR',
] as const;
export type AngleName = (typeof ANGLES)[number];

/**
 * Other channels.
 * - move: hips offset from standing height, metres.
 * - footL/R: x, y, z of the spot under the ankle when flat, then pitch (heel up is positive) and yaw.
 * - reachL/R: x, y, z of the wrist, weight 0 to 1, and how far the elbow lifts outward in degrees.
 * - gripL/R: 0 open hand, 1 fist.
 * - blade: x, y, z direction in which a hand weapon points out of the right fist, weight, and roll in degrees.
 * - both: 0 to 1, how much the left hand holds the handle too. What is above 1 is how much further back it holds, in metres, as on a pole.
 */
export const VALUES = {
  move: [0, 0, 0],
  footL: [0.1, 0, 0, 0, 6],
  footR: [-0.1, 0, 0, 0, -6],
  reachL: [0.2, 1.1, 0.25, 0, 0],
  reachR: [-0.2, 1.1, 0.25, 0, 0],
  gripL: [0.35],
  gripR: [0.35],
  blade: [0, 0.4, 1, 0, 0],
  both: [0],
} as const;
export type ValueName = keyof typeof VALUES;
export const VALUE_NAMES = Object.keys(VALUES) as ValueName[];
export type ChannelName = AngleName | ValueName;
export const CHANNELS: ChannelName[] = [...ANGLES, ...VALUE_NAMES];
export const channelDefault = (c: ChannelName): readonly number[] => (c in VALUES ? VALUES[c as ValueName] : [0, 0, 0]);

/** A pose as stored in clip files. Missing channels are at their default. Angles are degrees. */
export type PoseData = { [K in ChannelName]?: number[] };

const euler = new Euler();
const swapSide = (c: string) => (c.endsWith('L') ? `${c.slice(0, -1)}R` : c.endsWith('R') ? `${c.slice(0, -1)}L` : c) as ChannelName;

/** The same pose seen in a mirror. */
export function mirrorPose(data: PoseData): PoseData {
  const out: PoseData = {};
  for (const [name, v] of Object.entries(data) as [ChannelName, number[]][]) {
    const to = swapSide(name);
    if (name.startsWith('grip')) out[to] = [v[0]];
    else if (name === 'both') out.both = [v[0]];
    else if (name === 'blade') out.blade = [-v[0], v[1], v[2], v[3], -v[4]];
    else if (name === 'move') out[to] = [-v[0], v[1], v[2]];
    else if (name.startsWith('foot')) out[to] = [-v[0], v[1], v[2], v[3], -v[4]];
    else if (name.startsWith('reach')) out[to] = [-v[0], v[1], v[2], v[3], v[4]];
    else out[to] = [v[0], -v[1], -v[2]];
  }
  return out;
}

const blendTurn = (from: number, to: number, t: number) => from + ((((to - from + 180) % 360) + 360) % 360 - 180) * t;

/** A pose ready for blending: angles as quaternions, everything else as plain numbers. */
export class Pose {
  readonly q = {} as Record<AngleName, Quaternion>;
  readonly v = {} as Record<ValueName, number[]>;

  constructor() {
    for (const a of ANGLES) this.q[a] = new Quaternion();
    for (const n of VALUE_NAMES) this.v[n] = [...VALUES[n]];
  }

  setChannel(name: ChannelName, values: ArrayLike<number>) {
    if (name in this.v) {
      const to = this.v[name as ValueName];
      for (let i = 0; i < to.length; i++) to[i] = values[i];
    } else {
      this.q[name as AngleName].setFromEuler(euler.set(values[0] * DEG, values[1] * DEG, values[2] * DEG, 'YXZ'));
    }
  }

  setData(data: PoseData) {
    for (const c of CHANNELS) this.setChannel(c, data[c] ?? channelDefault(c));
    return this;
  }

  copy(from: Pose) {
    for (const a of ANGLES) this.q[a].copy(from.q[a]);
    for (const n of VALUE_NAMES) for (let i = 0; i < this.v[n].length; i++) this.v[n][i] = from.v[n][i];
    return this;
  }

  /** Moves this pose toward `to`. The lower body can use its own amount, so she can punch while running. */
  blend(to: Pose, upper: number, lower = upper) {
    const amount = (name: string) => (name === 'hips' || name === 'move' || name.startsWith('foot') ? lower : upper);
    for (const a of ANGLES) {
      const t = amount(a);
      if (t > 0) this.q[a].slerp(to.q[a], Math.min(t, 1));
    }
    for (const n of VALUE_NAMES) {
      const t = clamp(amount(n), 0, 1);
      if (t <= 0) continue;
      const x = this.v[n], y = to.v[n];
      const before = x[4];
      if (n.startsWith('reach') || n === 'blade') {
        // A hand target only counts as much as its weight, so unused targets never drag the hand.
        const wx = x[3] * (1 - t), wy = y[3] * t, sum = wx + wy;
        if (sum > 1e-5) for (const i of [0, 1, 2, 4]) x[i] = (x[i] * wx + y[i] * wy) / sum;
        x[3] = sum;
      } else {
        for (let i = 0; i < x.length; i++) x[i] = lerp(x[i], y[i], t);
        // Feet turn the short way round, which matters after a full spin.
        if (n.startsWith('foot')) x[4] = blendTurn(before, y[4], t);
      }
    }
    return this;
  }
}
