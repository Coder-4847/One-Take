import { beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from 'three/webgpu';
import { createWorld, GROUPS, initPhysics, RAPIER, TICK } from '../src/physics/physics';
import { PlayerController } from '../src/player/playerController';
import { MOVEMENT } from '../src/player/movementConfig';
import { TimeFlow } from '../src/core/timeFlow';
import { angleDelta } from '../src/core/math';
import { ClipLibrary } from '../src/anim/library';
import { Pose } from '../src/anim/pose';
import { applyPose } from '../src/anim/solver';
import { createRig } from '../src/anim/skeleton';
import { DUETS } from '../src/combat/duets';

beforeAll(() => initPhysics());

/** Numbers behind "fluid". Each one was well over its limit before phase 6. */
describe('moving', () => {
  const runner = () => {
    const world = createWorld();
    world.createCollider(RAPIER.ColliderDesc.cuboid(60, 0.5, 60).setTranslation(0, -0.5, 0).setCollisionGroups(GROUPS.static));
    const p = new PlayerController(world, { ...MOVEMENT }, { x: 0, y: 0, z: 0, facing: 0 });
    world.step();
    return { p, step: (x: number, z: number, sprint = false) => {
      p.tick(TICK, { x, z, sprint, walk: false, jumpHeld: false });
      world.step();
    } };
  };
  it('never spins or jerks when the direction changes', () => {
    for (const sprint of [false, true]) for (const turn of [45, 90, 135, 180]) {
      const { p, step } = runner();
      for (let i = 0; i < 120; i++) step(0, 1, sprint);
      let turning = 0, push = 0, old = p.facing, vx = p.velocity.x, vz = p.velocity.z;
      for (let i = 0; i < 120; i++) {
        step(Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180), sprint);
        turning = Math.max(turning, Math.abs(angleDelta(old, p.facing)) / TICK);
        push = Math.max(push, Math.hypot(p.velocity.x - vx, p.velocity.z - vz) / TICK);
        [old, vx, vz] = [p.facing, p.velocity.x, p.velocity.z];
      }
      expect(turning, `turn ${turn} ${sprint}`).toBeLessThan(13.5);
      expect(push, `push ${turn} ${sprint}`).toBeLessThan(56);
      expect(p.speed).toBeGreaterThan(4.4);
    }
  });
});

describe('moves for two', () => {
  it('keep both bodies in motion from start to end', () => {
    const clips = new ClipLibrary(), rig = createRig(), pose = new Pose();
    const parts = ['head', 'chest', 'handL', 'handR', 'footL', 'footR', 'hips'] as const;
    for (const [name, duet] of Object.entries(DUETS)) {
      const sampler = clips.sampler(duet.mara.clip), last = parts.map(() => new Vector3()), p = new Vector3();
      let still = 0, frames = 0;
      for (let t = 0; t < sampler.clip.duration; t += 1 / 60) {
        sampler.sample(t, pose);
        applyPose(rig, pose);
        rig.root.updateMatrixWorld(true);
        let moved = 0;
        parts.forEach((n, i) => {
          rig.joints[n].bone.getWorldPosition(p);
          moved = Math.max(moved, p.distanceTo(last[i]) * 60);
          last[i].copy(p);
        });
        if (t === 0) continue;
        frames++;
        if (moved < 0.12) still++;
      }
      expect(still / frames, name).toBeLessThan(0.3);
    }
  });
});

describe('hit-stop', () => {
  it('slows to almost nothing and eases back instead of snapping', () => {
    const f = new TimeFlow();
    f.hit(0.1);
    const s = Array.from({ length: 60 }, () => f.update(1 / 120));
    expect(Math.min(...s)).toBeLessThan(0.1);
    expect(s[59]).toBeCloseTo(1);
    for (let i = 13; i < 60; i++) expect(s[i] - s[i - 1]).toBeLessThan(0.2);
  });
});
