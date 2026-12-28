import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { clamp, damp, lerp, saturate, Spring } from '../core/math';
import { updateJoint, type Rig } from './skeleton';
import type { Pose } from './pose';
import { HILT } from './solver';

export interface HoldInput {
  /** Held with both hands. */
  long: boolean;
  /** Distance from the grip to the other hand. */
  fore: number;
  /** Has a barrel to point. Bottles do not. */
  gun: boolean;
  /** A sword: carried low at the right hip, point back and out. */
  low?: boolean;
  /** A shield: carried upright in front of the body. */
  shield?: boolean;
  aiming: boolean;
  /** At point-blank range the gun stays at the ribs, out of his reach. */
  close: boolean;
  /** Direction of the barrel relative to the body: positive is to the left and up. */
  yaw: number;
  pitch: number;
}

const dir = new Vector3(), up = new Vector3(), side = new Vector3(), aimAt = new Vector3(), rest = new Vector3(), restDir = new Vector3(), v = new Vector3(), fore = new Vector3(), across = new Vector3(), inside = new Vector3();
const m = new Matrix4();
const q = new Quaternion(), inv = new Quaternion(), extra = new Quaternion();
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);

/** Arms and wrists for whatever is in the right hand, laid over any other movement. */
export class HoldLayer {
  /** 0 to 1: how far the gun is up. */
  aim = 0;
  private carry = 0;
  private near = 0;
  private yaw = 0;
  private pitch = 0;
  private weight = 0;
  /** How firmly the left hand holds a long gun. */
  private support = 0;
  private hip = 0;
  private upright = false;
  private readonly kick = new Spring(7, 0.55);
  private readonly direction = new Vector3(0, 0, 1);

  reset() {
    this.aim = this.carry = this.near = this.weight = this.hip = this.support = 0;
    this.kick.value = this.kick.velocity = 0;
  }

  recoil(strength: number) {
    this.kick.velocity += strength * 30;
  }

  shape(dt: number, h: HoldInput | null, pose: Pose, rig: Rig, on: { moving: number; guard: number; busy: number; bob: number; phase: number }) {
    const aiming = !!h?.gun && h.aiming;
    this.aim = damp(this.aim, aiming ? 1 : 0, aiming ? 0.016 : 0.085, dt);
    // Between shots a long gun stays in both hands, a pistol only comes up in a fighting stance.
    const carry = h?.gun ? (h.long ? 1 : on.guard * (1 - on.moving * 0.85)) * (1 - saturate(on.busy * 1.4)) : 0;
    this.carry = damp(this.carry, carry, 0.045, dt);
    const kick = clamp(this.kick.update(0, dt), -0.4, 1.6);
    if (h) pose.v.gripR[0] = 1;
    this.hip = damp(this.hip, h?.low || h?.shield ? (1 - saturate(on.busy * 1.4)) * (1 - on.guard * (1 - on.moving)) : 0, 0.05, dt);
    this.upright = !!h?.shield;
    if (!h?.gun) {
      this.weight = this.support = 0;
      const k = this.hip;
      if (k > 0.002) {
        // Standing, the point is near the floor in front. On the run it trails.
        const m = on.moving, swing = Math.sin(on.phase * Math.PI * 2) * m;
        rest.set(-0.27 - 0.06 * m, 0.93 + pose.v.move[1] + 0.05 * m + on.bob * 0.018, 0.12 - 0.12 * m + swing * 0.07);
        if (this.upright) rest.set(-0.17, 1.06 + pose.v.move[1] + on.bob * 0.014, 0.3 + swing * 0.03);
        reach(pose.v.reachR, rest, k, this.upright ? 46 : lerp(12, 34, m));
        restDir.set(lerp(-0.22, -0.8, m), lerp(-0.62, -0.3, m) + on.bob * 0.04, lerp(0.75, -0.42, m) + swing * 0.1).normalize();
        if (this.upright) restDir.set(0.06 + on.bob * 0.02, 1, -0.08 + swing * 0.05).normalize();
        reach(pose.v.blade, restDir, k, 0);
        pose.v.both[0] *= 1 - k;
      }
      return;
    }
    this.near = damp(this.near, h.close ? 1 : 0, 0.03, dt);
    this.yaw = this.aim < 0.05 ? h.yaw : damp(this.yaw, h.yaw, 0.02, dt);
    this.pitch = damp(this.pitch, h.pitch, 0.02, dt);
    const a = this.aim, w = (this.weight = Math.max(a, this.carry));
    if (w < 0.002) return;

    // The chest turns with the gun, so she can fire sideways on the run.
    const yaw = clamp(this.yaw, -1.75, 1.75), cp = Math.cos(this.pitch);
    turn(pose, 'spine', Y, yaw * 0.3 * a);
    turn(pose, 'chest', Y, yaw * 0.36 * a);
    turn(pose, 'chest', X, (-this.pitch * 0.35 - kick * 0.05) * a);
    turn(pose, 'neck', Y, yaw * 0.12 * a);
    turn(pose, 'head', Y, yaw * 0.16 * a);

    dir.set(Math.sin(yaw) * cp, Math.sin(this.pitch), Math.cos(yaw) * cp);
    const shoulder = rig.joints.armR.p, chest = rig.joints.chest.p;
    const steady = (1 - on.moving) * (1 - this.near);
    if (h.long) {
      // Stock against the shoulder, or against the hip up close.
      side.set(-dir.z, 0, dir.x).normalize();
      aimAt.copy(shoulder).addScaledVector(dir, lerp(0.17, 0.05, this.near)).addScaledVector(side, lerp(-0.035, 0.05, this.near));
      aimAt.y -= lerp(0.075, 0.27, this.near);
      rest.set(-0.16, 1.03 + pose.v.move[1] + on.bob * 0.012, 0.13).lerp(v.set(-0.17, 1.0 + pose.v.move[1] + on.bob * 0.02, 0.16), on.moving);
      restDir.set(0.55 + on.bob * 0.05, lerp(0.02, 0.32, on.moving), 0.8).normalize();
    } else {
      aimAt.copy(shoulder).lerp(v.set(chest.x, shoulder.y, chest.z), 0.42 * steady).addScaledVector(dir, lerp(0.47, 0.13, this.near));
      aimAt.y += lerp(0.02, -0.2, this.near);
      aimAt.x -= 0.06 * this.near;
      rest.set(-0.07, 1.2 + pose.v.move[1], 0.3);
      restDir.set(0.28, -0.12, 1).normalize();
    }
    const back = Math.max(0, kick) * a;
    aimAt.addScaledVector(dir, -0.05 * back);
    aimAt.y += 0.022 * back;
    dir.y += 0.2 * back;
    dir.normalize();

    const k = saturate(a / Math.max(w, 1e-4));
    rest.lerp(aimAt, k);
    this.direction.copy(restDir).lerp(dir, k).normalize();
    reach(pose.v.reachR, rest, w, lerp(h.long ? 34 : 24, h.long ? 58 : 20, k * (1 - this.near)));

    const support = h.long ? w : a * steady;
    this.support = h.long ? support : 0;
    if (support > 0.01) {
      // The palm lies under the fore-end, fingers pointing across it.
      if (h.long) {
        this.cradle();
        fore.copy(rest).addScaledVector(this.direction, h.fore + PALM_REACH).addScaledVector(across, -PALM_REACH).addScaledVector(up, -0.03);
      }
      else fore.copy(rest).add(v.set(0.045, -0.035, 0.0));
      reach(pose.v.reachL, fore, support, h.long ? 22 : 18);
      pose.v.gripL[0] = lerp(pose.v.gripL[0], h.long ? 0.7 : 0.85, support);
    }
  }

  /** Up from the gun, and where the fingers of the supporting hand point: forward and across. */
  private cradle() {
    const d = this.direction;
    up.set(0, 1, 0).addScaledVector(d, -d.y).normalize();
    across.crossVectors(d, up).multiplyScalar(0.8).addScaledVector(d, 0.6).normalize();
  }

  /** Turns a shield about its long axis until its face looks ahead, or down when it is held flat. */
  private face(rig: Rig, weight: number) {
    const hand = rig.joints.handR;
    // In the fist: along the weapon, and away from the knuckles.
    dir.set(0, -Math.sin(HILT), Math.cos(HILT)).applyQuaternion(hand.q);
    up.set(0, -Math.cos(HILT), -Math.sin(HILT)).applyQuaternion(hand.q);
    v.set(0, -0.4, 1);
    v.addScaledVector(dir, -v.dot(dir)).normalize();
    const angle = Math.atan2(side.crossVectors(up, v).dot(dir), up.dot(v));
    q.setFromAxisAngle(dir, angle * weight).multiply(hand.q).premultiply(inv.copy(hand.parent!.q).invert());
    hand.bone.quaternion.copy(q);
    updateJoint(hand);
    updateJoint(rig.joints.fingersR);
    updateJoint(rig.joints.tipsR);
  }

  /** Turns the wrist so the barrel points exactly where it should. */
  wrist(rig: Rig, pose: Pose) {
    if (this.upright) return this.face(rig, saturate(pose.v.blade[3]));
    if (this.weight < 0.002) return;
    const hand = rig.joints.handR;
    const y = this.direction;
    up.set(0, 1, 0).addScaledVector(y, -y.y).normalize();
    side.crossVectors(v.copy(y).negate(), up);
    q.setFromRotationMatrix(m.makeBasis(side, v.copy(y).negate(), up));
    q.premultiply(inv.copy(hand.parent!.q).invert());
    hand.bone.quaternion.slerp(q, this.weight);
    updateJoint(hand);
    updateJoint(rig.joints.fingersR);
    updateJoint(rig.joints.tipsR);
    if (this.support < 0.002) return;
    const left = rig.joints.handL;
    this.cradle();
    // The left palm faces -x and its fingers point along -y.
    q.setFromRotationMatrix(m.makeBasis(v.copy(up).negate(), side.copy(across).negate(), inside.crossVectors(up, across)));
    q.premultiply(inv.copy(left.parent!.q).invert());
    left.bone.quaternion.slerp(q, this.support);
    updateJoint(left);
    updateJoint(rig.joints.fingersL);
    updateJoint(rig.joints.tipsL);
  }
}

/** From the wrist to the middle of the palm. */
const PALM_REACH = 0.088;

function reach(to: number[], p: Vector3, weight: number, swing: number) {
  // An arm that was swinging freely goes straight to the target. One already reaching moves over.
  const share = weight / Math.max(weight, weight + to[3] * (1 - weight));
  to[0] = lerp(to[0], p.x, share);
  to[1] = lerp(to[1], p.y, share);
  to[2] = lerp(to[2], p.z, share);
  to[4] = lerp(to[4], swing, share);
  to[3] = lerp(to[3], 1, weight);
}

function turn(pose: Pose, name: 'spine' | 'chest' | 'neck' | 'head', axis: Vector3, angle: number) {
  if (Math.abs(angle) > 1e-5) pose.q[name].premultiply(extra.setFromAxisAngle(axis, angle));
}
