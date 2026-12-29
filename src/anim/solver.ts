import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { clamp, DEG, lerp, lerpAngle, saturate } from '../core/math';
import { LENGTH, updateJoint, type BoneName, type Rig } from './skeleton';
import { ANGLES, type Pose } from './pose';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const a = new Vector3(), b = new Vector3(), c = new Vector3(), dir = new Vector3(), pole = new Vector3(), out = new Vector3(), mid = new Vector3(), end = new Vector3();
const ax = new Vector3(), ay = new Vector3(), az = new Vector3();
const m = new Matrix4();
const q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion(), inv = new Quaternion(), footQ = new Quaternion();

/** How the floor under a foot tilts it, in character space. */
export interface FootGround {
  L: Quaternion;
  R: Quaternion;
}
const LEVEL: FootGround = { L: new Quaternion(), R: new Quaternion() };

/** Rotation whose -y axis runs along `down` and whose +z axis leans toward `front`. */
function limbRotation(down: Vector3, front: Vector3, out: Quaternion) {
  ay.copy(down).negate();
  ax.crossVectors(ay, front).normalize();
  az.crossVectors(ax, ay);
  return out.setFromRotationMatrix(m.makeBasis(ax, ay, az));
}

/** Finds the middle joint of a two-bone limb. `end` is pulled in when it is out of reach. */
function bend(from: Vector3, to: Vector3, l1: number, l2: number, toward: Vector3) {
  dir.subVectors(to, from);
  const reach = l1 + l2 - 0.002;
  const d = clamp(dir.length(), Math.abs(l1 - l2) + 0.01, reach);
  dir.normalize();
  to.copy(from).addScaledVector(dir, d);
  const along = (d * d + l1 * l1 - l2 * l2) / (2 * d);
  toward.addScaledVector(dir, -toward.dot(dir)).normalize();
  mid.copy(from).addScaledVector(dir, along).addScaledVector(toward, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
}

const setLocal = (rig: Rig, name: BoneName, characterSpace: Quaternion) => {
  const j = rig.joints[name];
  j.bone.quaternion.copy(inv.copy(j.parent!.q).invert()).multiply(characterSpace);
  updateJoint(j);
};

function solveLeg(rig: Rig, side: 'L' | 'R', foot: number[], ground: Quaternion) {
  const s = side === 'L' ? 1 : -1;
  const hip = rig.joints[`thigh${side}`];
  updateJoint(hip);
  const [x, y, z, basePitch, yaw] = foot;
  q1.setFromAxisAngle(Y, yaw * DEG);
  footQ.copy(ground).multiply(q1);

  // The ankle comes from rolling over the heel or the ball, so the contact point stays put. When
  // the leg cannot reach, the heel lifts more, like a real push-off, instead of the foot dragging.
  const place = (pitch: number) => {
    const pivot = pitch >= 0 ? LENGTH.ball : -LENGTH.heel;
    end.set(0, LENGTH.ankle, -pivot).applyAxisAngle(X, pitch * DEG);
    end.z += pivot;
    end.applyQuaternion(footQ);
    end.x += x;
    end.y += y;
    end.z += z;
  };
  let pitch = basePitch;
  place(pitch);
  const reach = LENGTH.thigh + LENGTH.shin - 0.004;
  // A leg stretched out in front simply straightens and lands on its heel.
  if (y < 0.06 && end.z < hip.p.z) while (pitch < 78 && end.distanceTo(hip.p) > reach) place((pitch = Math.max(pitch, 0) + 2));

  // The knee points between where the hips and the toes point, a little outward.
  az.copy(Z).applyQuaternion(rig.joints.hips.q);
  const hipYaw = Math.atan2(az.x, az.z);
  const kneeYaw = lerpAngle(hipYaw, yaw * DEG, 0.6) + s * 0.07;
  pole.set(Math.sin(kneeYaw), 0.15, Math.cos(kneeYaw));
  bend(hip.p, end, LENGTH.thigh, LENGTH.shin, pole);
  c.copy(pole);
  setLocal(rig, `thigh${side}`, limbRotation(b.subVectors(mid, hip.p).normalize(), c, q2));
  setLocal(rig, `shin${side}`, limbRotation(b.subVectors(end, mid).normalize(), c, q2));
  setLocal(rig, `foot${side}`, q2.copy(footQ).multiply(q3.setFromAxisAngle(X, pitch * DEG)));

  // Toes stay flat on the floor during push-off and relax once the foot is up.
  const toe = rig.joints[`toe${side}`];
  toe.bone.quaternion.setFromAxisAngle(X, -clamp(pitch, 0, 62) * saturate(1 - y / 0.07) * DEG);
  updateJoint(toe);
}

/** Direction a hand weapon has in the fist: along the thumb, tipped a little toward the knuckles. */
export const HILT = 0.42;
const HELD = new Vector3(0, -Math.sin(HILT), Math.cos(HILT));
/** Middle of the fist, from the wrist. */
export const PALM = new Vector3(0.018, -0.088, 0.004);
/** How far behind the right hand the left one holds on. */
const POMMEL = 0.135;
const want = new Vector3(), now = new Vector3();
const swing = new Quaternion();

/** Bends a wrist until what the fist holds points along `to`. */
function pointWrist(rig: Rig, side: 'L' | 'R', to: Vector3, roll: number, weight: number) {
  const hand = rig.joints[`hand${side}`];
  now.copy(HELD).applyQuaternion(hand.q);
  swing.setFromUnitVectors(now, to);
  q1.copy(swing).multiply(hand.q);
  if (roll) q1.premultiply(swing.setFromAxisAngle(to, roll * DEG));
  q1.premultiply(inv.copy(hand.parent!.q).invert());
  hand.bone.quaternion.slerp(q1, saturate(weight));
  updateJoint(hand);
  updateJoint(rig.joints[`fingers${side}`]);
  updateJoint(rig.joints[`tips${side}`]);
}

const held = [0, 0, 0, 0, 0];
/** Where the left wrist has to be to hold the handle behind the right hand. */
function handleReach(rig: Rig, pose: Pose) {
  const k = saturate(pose.v.both[0]), from = pose.v.reachL, hand = rig.joints.handR;
  for (let i = 0; i < 5; i++) held[i] = from[i];
  if (k < 0.002) return held;
  end.copy(PALM).addScaledVector(HELD, -POMMEL - Math.max(0, pose.v.both[0] - 1)).applyQuaternion(hand.q).add(hand.p);
  updateJoint(rig.joints.armL);
  const shoulder = rig.joints.armL.p;
  dir.subVectors(end, shoulder).normalize();
  end.addScaledVector(dir, -0.082);
  const share = k / Math.max(k, k + from[3] * (1 - k));
  held[0] = lerp(from[0], end.x, share);
  held[1] = lerp(from[1], end.y, share);
  held[2] = lerp(from[2], end.z, share);
  held[3] = lerp(from[3], 1, k);
  return held;
}

function solveArm(rig: Rig, side: 'L' | 'R', pose: Pose, target: readonly number[]) {
  const s = side === 'L' ? 1 : -1;
  const { joints } = rig;
  const arm = joints[`arm${side}`], elbow = joints[`elbow${side}`], hand = joints[`hand${side}`];
  updateJoint(arm);
  updateJoint(elbow);
  const [x, y, z, weight, swing] = target;
  if (weight > 0.001) {
    // Hand and elbow travel from where the free arm has them to the target. Blending the joint
    // angles instead could swing the arm round the wrong way within a single frame.
    const k = saturate(weight);
    updateJoint(hand);
    a.copy(arm.p);
    end.set(x, y, z).sub(hand.p).multiplyScalar(k).add(hand.p);
    // The elbow hangs down and slightly back, and lifts outward with `swing`.
    pole.set(s * Math.sin(swing * DEG), -Math.cos(swing * DEG), -0.25);
    if (k < 0.999) {
      out.subVectors(elbow.p, arm.p);
      dir.subVectors(hand.p, arm.p).normalize();
      out.addScaledVector(dir, -out.dot(dir));
      const bent = out.length();
      // An almost straight arm has no elbow direction of its own.
      if (bent > 0.004) pole.normalize().multiplyScalar(k).addScaledVector(out, ((1 - k) * saturate(bent / 0.03)) / bent);
      if (pole.lengthSq() < 1e-4) pole.set(s * 0.2, -1, -0.25);
    }
    bend(a, end, LENGTH.upperArm, LENGTH.foreArm, pole);
    c.copy(pole).negate();
    limbRotation(b.subVectors(mid, a).normalize(), c, q1);
    limbRotation(b.subVectors(end, mid).normalize(), c, q2);
    q3.copy(inv.copy(q1).invert()).multiply(q2);
    q1.premultiply(inv.copy(arm.parent!.q).invert());
    // Only the twist of the arm still differs at the start, so it is settled early.
    const twist = saturate(k / 0.4);
    arm.bone.quaternion.slerp(q1, twist);
    elbow.bone.quaternion.slerp(q3, twist);
    updateJoint(arm);
    updateJoint(elbow);
  }
  updateJoint(hand);
  // Fingers curl toward the palm, which faces the body at rest.
  const grip = saturate(pose.v[`grip${side}`][0]);
  joints[`fingers${side}`].bone.quaternion.setFromAxisAngle(Z, -s * lerp(6, 88, grip) * DEG);
  joints[`tips${side}`].bone.quaternion.setFromAxisAngle(Z, -s * lerp(10, 100, grip) * DEG);
  updateJoint(joints[`fingers${side}`]);
  updateJoint(joints[`tips${side}`]);
}

/** Puts a pose on the skeleton: angles first, then feet and hands by inverse kinematics. */
export function applyPose(rig: Rig, pose: Pose, ground: FootGround = LEVEL) {
  const { joints } = rig;
  for (const n of ANGLES) joints[n].bone.quaternion.copy(pose.q[n]);
  const [mx, my, mz] = pose.v.move;
  joints.hips.bone.position.copy(joints.hips.offset);
  joints.hips.bone.position.x += mx;
  joints.hips.bone.position.y += my;
  joints.hips.bone.position.z += mz;
  for (const n of ['hips', 'spine', 'chest', 'neck', 'head', 'claviL', 'claviR'] as const) updateJoint(joints[n]);
  solveArm(rig, 'R', pose, pose.v.reachR);
  const [bx, by, bz, armed, roll] = pose.v.blade;
  if (armed > 0.002 && bx * bx + by * by + bz * bz > 1e-4) pointWrist(rig, 'R', want.set(bx, by, bz).normalize(), roll, armed);
  solveArm(rig, 'L', pose, handleReach(rig, pose));
  if (pose.v.both[0] > 0.002) pointWrist(rig, 'L', want.copy(HELD).applyQuaternion(rig.joints.handR.q), 0, pose.v.both[0]);
  solveLeg(rig, 'L', pose.v.footL, ground.L);
  solveLeg(rig, 'R', pose.v.footR, ground.R);
}
