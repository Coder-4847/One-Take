import { Vector3 } from 'three/webgpu';
import { DEG, lerp, saturate } from '../core/math';
import type { Pose } from './pose';
import type { Rig } from './skeleton';
import { LENGTH } from './skeleton';

/** A place in the world that a hand or foot should really touch. */
export interface Contact {
  limb: 'handL' | 'handR' | 'footL' | 'footR';
  x: number;
  y: number;
  z: number;
  weight: number;
  /** Holds on, however far that moves the hand. A blow is only nudged. */
  grip: boolean;
}

const target = new Vector3(), dir = new Vector3(), move = new Vector3();
/** Furthest a blow is corrected, in metres. */
const NUDGE = 0.3;

/** Bends the pose so blows land on the body and hands close on what they hold. */
export function applyContacts(pose: Pose, rig: Rig, contacts: readonly Contact[], root: { x: number; y: number; z: number; facing: number }) {
  const sin = Math.sin(root.facing), cos = Math.cos(root.facing);
  for (const c of contacts) {
    const w = saturate(c.weight);
    if (w < 0.002) continue;
    const dx = c.x - root.x, dz = c.z - root.z;
    target.set(cos * dx - sin * dz, c.y - root.y, sin * dx + cos * dz);
    const side = c.limb.slice(-1) as 'L' | 'R';
    if (c.limb.startsWith('foot')) {
      const f = pose.v[`foot${side}`];
      const pivot = f[3] >= 0 ? LENGTH.ball : -LENGTH.heel, yaw = f[4] * DEG;
      move.set(target.x - f[0] - Math.sin(yaw) * pivot, target.y - f[1], target.z - f[2] - Math.cos(yaw) * pivot).clampLength(0, NUDGE);
      for (const [i, v] of [move.x, move.y, move.z].entries()) f[i] += v * w;
      continue;
    }
    const r = pose.v[`reach${side}`];
    const shoulder = rig.joints[`arm${side}`].p;
    if (c.grip) {
      dir.subVectors(target, shoulder).normalize();
      target.addScaledVector(dir, -0.075);
      r[0] = lerp(r[0], target.x, w);
      r[1] = lerp(r[1], target.y, w);
      r[2] = lerp(r[2], target.z, w);
      r[3] = Math.max(r[3], w);
      pose.v[`grip${side}`][0] = lerp(pose.v[`grip${side}`][0], 0.8, w);
    } else {
      dir.set(r[0], r[1], r[2]).sub(shoulder).normalize();
      move.set(target.x - r[0] - dir.x * 0.085, target.y - r[1] - dir.y * 0.085, target.z - r[2] - dir.z * 0.085).clampLength(0, NUDGE);
      r[0] += move.x * w;
      r[1] += move.y * w;
      r[2] += move.z * w;
    }
  }
}
