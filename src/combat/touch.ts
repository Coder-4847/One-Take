import { Vector3 } from 'three/webgpu';
import type { Contact } from '../anim/contact';
import type { BoneName } from '../anim/skeleton';
import { clamp, smooth } from '../core/math';
import type { Fight } from './fight';
import type { Fighter } from './fighter';

const p = new Vector3();
/** How far a body part sticks out from its joint, toward whoever hits it. */
const THICK: Partial<Record<BoneName, number>> = { head: 0.1, chest: 0.13, spine: 0.13, hips: 0.12 };
const SWAP = (n: string, mirror: boolean) => (!mirror ? n : n.endsWith('L') ? `${n.slice(0, -1)}R` : n.endsWith('R') ? `${n.slice(0, -1)}L` : n);
const rise = (t: number, from: number, to: number) => smooth(clamp((t - from) / (to - from), 0, 1));

function surface(foe: Fighter, bone: BoneName, from: Fighter, out: Vector3) {
  foe.animator.rig.joints[bone].bone.getWorldPosition(out);
  const dx = from.x - out.x, dz = from.z - out.z, d = Math.hypot(dx, dz) || 1, t = THICK[bone] ?? 0.05;
  out.x += (dx / d) * t;
  out.z += (dz / d) * t;
  if (bone === 'head') out.y += 0.05;
  return out;
}

/** What the hands and feet of `f` should touch right now, so blows land and grips hold. */
export function touches(fight: Fight, f: Fighter, foe: Fighter): Contact[] {
  const out: Contact[] = [];
  const add = (limb: string, weight: number, grip: boolean) => {
    if (weight > 0.002 && /^(hand|foot)/.test(limb)) out.push({ limb: limb as Contact['limb'], x: p.x, y: p.y, z: p.z, weight, grip });
  };
  const { stunt } = fight;
  if (f.state === 'duet' && stunt.duet && f.name === 'mara') {
    const { mirror, time: t } = stunt;
    for (const g of stunt.duet.grips) {
      const w = Math.min(rise(t, g.from - 0.07, g.from + 0.02), 1 - rise(t, g.to, g.to + 0.09));
      if (w <= 0) continue;
      const bone = foe.animator.rig.joints[SWAP(g.on, mirror) as BoneName].bone;
      const [x, y, z] = g.offset ?? [0, 0, 0];
      bone.updateWorldMatrix(true, false);
      bone.localToWorld(p.set(mirror ? -x : x, y, z));
      add(SWAP(g.hand, mirror), w, true);
    }
    for (const b of stunt.duet.beats) {
      if (!b.limb || foe.ragdoll) continue;
      surface(foe, SWAP(b.at, mirror) as BoneName, f, p);
      add(SWAP(b.limb, mirror), Math.min(rise(t, b.t - 0.07, b.t - 0.01), 1 - rise(t, b.t + 0.03, b.t + 0.11)), false);
    }
    return out;
  }
  const move = f.state === 'attack' ? f.move : null;
  if (!move || !foe.standing) return out;
  const hit = f.moment('hit'), t = f.time, { distance } = f.toward(foe);
  if (move.effect === 'disarm' && distance < 1.6) {
    const w = Math.min(rise(t, hit - 0.08, hit - 0.01), 1 - rise(t, hit + 0.02, hit + 0.09));
    foe.animator.rig.joints.handR.bone.getWorldPosition(p);
    add('handL', w, true);
    add('handR', w * 0.9, true);
  }
  if (move.limb && distance < move.reach) {
    surface(foe, move.height === 'high' ? 'head' : move.height === 'mid' ? 'spine' : 'shinL', f, p);
    if (move.clip === 'legkick') foe.animator.rig.joints.shinL.bone.getWorldPosition(p).setY(p.y + 0.06);
    if (move.height === 'low' && move.clip !== 'legkick') return out;
    add(move.limb, Math.min(rise(t, hit - 0.06, hit - 0.005), 1 - rise(t, hit + 0.03, hit + 0.12)), false);
  }
  return out;
}
