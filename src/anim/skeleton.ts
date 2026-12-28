import { Bone, Group, Quaternion, Vector3 } from 'three/webgpu';

/**
 * One skeleton for every fighter. In the rest pose the arms hang straight down and every bone's
 * axes match the character: +z forward, +y up, +x to the character's left. That keeps pose data
 * readable: x bends forward and back, y twists, z leans sideways.
 */
const BONES = {
  hips: [null, 0, 0.955, 0],
  spine: ['hips', 0, 0.1, 0],
  chest: ['spine', 0, 0.13, 0],
  neck: ['chest', 0, 0.25, -0.012],
  head: ['neck', 0, 0.085, 0.01],
  tail1: ['head', 0, 0.178, -0.1],
  tail2: ['tail1', 0, -0.095, 0],
  tail3: ['tail2', 0, -0.095, 0],
  claviL: ['chest', 0.03, 0.205, 0],
  claviR: ['chest', -0.03, 0.205, 0],
  armL: ['claviL', 0.132, 0, -0.006],
  armR: ['claviR', -0.132, 0, -0.006],
  elbowL: ['armL', 0, -0.27, 0],
  elbowR: ['armR', 0, -0.27, 0],
  handL: ['elbowL', 0, -0.245, 0],
  handR: ['elbowR', 0, -0.245, 0],
  fingersL: ['handL', 0, -0.078, 0.004],
  fingersR: ['handR', 0, -0.078, 0.004],
  tipsL: ['fingersL', 0, -0.04, 0],
  tipsR: ['fingersR', 0, -0.04, 0],
  thighL: ['hips', 0.092, -0.02, 0],
  thighR: ['hips', -0.092, -0.02, 0],
  shinL: ['thighL', 0, -0.43, 0],
  shinR: ['thighR', 0, -0.43, 0],
  footL: ['shinL', 0, -0.42, 0],
  footR: ['shinR', 0, -0.42, 0],
  toeL: ['footL', 0, -0.06, 0.12],
  toeR: ['footR', 0, -0.06, 0.12],
} as const satisfies Record<string, readonly [string | null, number, number, number]>;

export type BoneName = keyof typeof BONES;
export const BONE_NAMES = Object.keys(BONES) as BoneName[];
export const boneParent = (b: BoneName) => BONES[b][0] as BoneName | null;

export const LENGTH = { thigh: 0.43, shin: 0.42, upperArm: 0.27, foreArm: 0.245, ankle: 0.085, ball: 0.12, heel: 0.055 };

export interface Joint {
  bone: Bone;
  parent: Joint | null;
  offset: Vector3;
  /** Rotation and position in character space, refreshed by `updateJoint`. */
  q: Quaternion;
  p: Vector3;
}

export type Rig = { root: Group; joints: Record<BoneName, Joint> };

/** `shoulders` widens the frame in metres per side. Everything else is shared, so clips fit everyone. */
export function createRig(shoulders = 0): Rig {
  const root = new Group();
  root.rotation.order = 'YXZ';
  const joints = {} as Record<BoneName, Joint>;
  for (const name of BONE_NAMES) {
    const [parentName, baseX, y, z] = BONES[name];
    const x = baseX + (name === 'armL' ? shoulders : name === 'armR' ? -shoulders : 0);
    const parent = parentName ? joints[parentName] : null;
    const bone = new Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    (parent?.bone ?? root).add(bone);
    joints[name] = { bone, parent, offset: new Vector3(x, y, z), q: new Quaternion(), p: new Vector3() };
  }
  const rig = { root, joints };
  for (const name of BONE_NAMES) updateJoint(joints[name]);
  return rig;
}

/** Recomputes a joint in character space. Its parent must already be up to date. */
export function updateJoint(j: Joint) {
  if (j.parent) {
    j.q.multiplyQuaternions(j.parent.q, j.bone.quaternion);
    j.p.copy(j.bone.position).applyQuaternion(j.parent.q).add(j.parent.p);
  } else {
    j.q.copy(j.bone.quaternion);
    j.p.copy(j.bone.position);
  }
}
