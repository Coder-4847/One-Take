import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three/webgpu';
import { ClipSampler, gaitFoot, parseClip } from '../src/anim/clip';
import { ClipLibrary } from '../src/anim/library';
import { ANGLES, mirrorPose, Pose } from '../src/anim/pose';
import { applyPose } from '../src/anim/solver';
import { createRig, LENGTH } from '../src/anim/skeleton';
import { Animator, type AnimatorInput } from '../src/anim/animator';

const clips = new ClipLibrary();
const flat = () => ({ y: 0, nx: 0, ny: 1, nz: 0 });
const input = (o: Partial<AnimatorInput> = {}): AnimatorInput => ({
  x: 0, y: 0, z: 0, facing: 0, speed: 0, verticalSpeed: 0, turnSpeed: 0, grounded: true, state: 'idle', lookYaw: 0, lookPitch: 0, ...o,
});
/** The spot under the ball of the foot, in world space. */
const ball = (a: Animator, side: 'L' | 'R') => {
  a.rig.root.updateMatrixWorld(true);
  return a.rig.joints[`foot${side}`].bone.localToWorld(new Vector3(0, -LENGTH.ankle, LENGTH.ball));
};

describe('clips', () => {
  it('ships every clip the game uses, all valid', () => {
    expect(clips.names.sort()).toEqual([
      'aimHand', 'aimHead', 'aimLeg', 'axekick', 'backfist', 'batBack', 'batBlock', 'batGuard', 'batHome', 'batHomer', 'batKnees', 'batLow', 'batOver', 'batParry',
      'batReturn', 'batSlam', 'batSwing', 'batWide', 'block', 'blockHit', 'bodyhook', 'brawl', 'catch', 'clubBack', 'clubBlock', 'clubGuard', 'clubLow', 'clubMara',
      'clubOver', 'clubParry', 'clubSwing', 'clubThug', 'clubUp', 'copyAxe', 'copyBack', 'copyBody', 'copyCross', 'copyElbow', 'copyHook', 'copyJab', 'copyKnee',
      'copyRound', 'copySpin', 'copySweep', 'copyUpper', 'cross', 'cutMara', 'cutThug', 'disarm', 'divekick', 'dodge', 'duck', 'elbow', 'fall', 'finaleMara',
      'finaleThug', 'flick', 'flickBack', 'flyingkick', 'flyingknee', 'grab', 'grabledge', 'guard', 'gunMara', 'gunThug', 'hang', 'hipMara', 'hipThug', 'hitBody',
      'hitHead', 'hitLeg', 'hitTurn', 'hook', 'hurdle', 'idle', 'jab', 'katanaBack', 'katanaBlock', 'katanaCut', 'katanaDash', 'katanaGuard', 'katanaOver', 'katanaParry',
      'katanaRise', 'katanaSpin', 'katanaThrust', 'kickup', 'knee', 'kneesMara', 'kneesThug', 'knifeBack', 'knifeGuard', 'knifeLunge', 'knifeSlash', 'knifeSpin',
      'knifeStab', 'ledgeMara', 'ledgeThug', 'legkick', 'lockMara', 'lockThug', 'mount', 'overMara', 'overThug', 'parry', 'plant', 'poleBack', 'poleSlam', 'poleSweep',
      'poleSwing', 'poleThrust', 'pullup', 'pullup2', 'pushkick', 'ramMara', 'recoil', 'rise', 'riseBack', 'riseFront', 'roll', 'roundhouse', 'run', 'runup', 'runup2',
      'shieldBash', 'shieldBlock', 'shieldEdge', 'shieldGuard', 'shieldParry', 'shieldRush', 'shieldSlam', 'slide', 'spinkick', 'sprint', 'staffBack', 'staffBlock',
      'staffGuard', 'staffLow', 'staffOver', 'staffParry', 'staffSpin', 'staffSwing', 'staffThrust', 'staffVault', 'stagger', 'stunned', 'superman', 'sweep', 'tableMara',
      'tableThug', 'tauntCome', 'tauntPoint', 'tauntRoll', 'thugAim', 'thugBack', 'thugBackSlash', 'thugBash', 'thugBody', 'thugCharge', 'thugChop', 'thugElbow',
      'thugFlick', 'thugHook', 'thugKick', 'thugKnee', 'thugLeap', 'thugLow', 'thugPush', 'thugRound', 'thugSlash', 'thugStab', 'thugStraight', 'thugSweep', 'thugSwing',
      'thugUpper', 'toss', 'uppercut', 'vault', 'walk', 'wallMara', 'wallThug', 'walljump', 'wallrun', 'zip',
    ]);
  });

  it('loops without a jump and never makes a broken pose', () => {
    const rig = createRig();
    for (const name of clips.names) {
      const clip = clips.get(name);
      const s = new ClipSampler(clip);
      const span = clip.kind === 'steps' ? 1 : clip.duration;
      const pose = new Pose(), last = new Pose();
      const n = 600;
      for (let i = 0; i <= n; i++) {
        s.sample((i / n) * span, pose);
        for (const a of ANGLES) if (i > 0 && pose.q[a].angleTo(last.q[a]) > 0.2) throw new Error(`${name} jumps at ${a}, ${i / n}`);
        last.copy(pose);
        applyPose(rig, pose);
        for (const j of Object.values(rig.joints)) if (!Number.isFinite(j.p.x + j.p.y + j.p.z + j.q.w)) throw new Error(`${name} breaks at ${i / n}`);
      }
    }
  });

  it('mirrors a pose and back again', () => {
    const pose = clips.get('run').keys[0].pose;
    const twice = mirrorPose(mirrorPose(pose));
    for (const [k, v] of Object.entries(pose)) (v as number[]).forEach((n, i) => expect((twice as Record<string, number[]>)[k][i]).toBeCloseTo(n));
  });

  it('rejects broken clips with a reason', () => {
    const good = structuredClone(clips.get('jab'));
    expect(() => parseClip({ ...good, keys: [] })).toThrow('no keys');
    expect(() => parseClip({ ...good, keys: [{ t: 9, pose: {} }] })).toThrow('outside');
    expect(() => parseClip({ ...good, keys: [{ t: 0, pose: { tail: [1, 2, 3] } }] })).toThrow('unknown part');
    expect(() => parseClip({ ...good, keys: [{ t: 0, pose: { chest: [1, NaN, 3] } }] })).toThrow('bad numbers');
    expect(() => parseClip('hello')).toThrow('not a clip');
  });

  it('survives damaged saved edits', () => {
    const jab = structuredClone(clips.get('jab'));
    jab.duration = 1;
    const store = JSON.stringify({ jab, walk: { name: 'walk', broken: true } });
    const library = new ClipLibrary({ getItem: () => store, setItem: () => {} });
    expect(library.get('jab').duration).toBe(1);
    expect(library.isEdited('walk')).toBe(false);
    library.reset('jab');
    expect(library.get('jab').duration).toBe(clips.get('jab').duration);
  });
});

describe('punches', () => {
  for (const [name, side] of [['jab', 'L'], ['cross', 'R']] as const) {
    it(`${name} lands with a straight arm at chin height and the other hand up`, () => {
      const rig = createRig();
      const pose = new ClipSampler(clips.get(name)).sample(clips.get(name).events!.hit, new Pose());
      applyPose(rig, pose);
      const fist = rig.joints[`tips${side}`].p, shoulder = rig.joints[`arm${side}`].p, elbow = rig.joints[`elbow${side}`].p, wrist = rig.joints[`hand${side}`].p;
      const straight = elbow.clone().sub(shoulder).angleTo(wrist.clone().sub(elbow));
      expect(straight).toBeLessThan(0.35);
      expect(fist.y).toBeGreaterThan(1.32);
      expect(fist.y).toBeLessThan(1.52);
      expect(fist.z).toBeGreaterThan(0.72);
      expect(Math.abs(fist.x)).toBeLessThan(0.12);
      const guard = rig.joints[side === 'L' ? 'handR' : 'handL'].p;
      expect(guard.distanceTo(rig.joints.head.p)).toBeLessThan(0.34);
    });
  }
});

describe('feet', () => {
  it('hold their spot on the floor at every speed', () => {
    for (const speed of [1.2, 1.9, 3.5, 5.4, 7.8]) {
      const a = new Animator(createRig(), clips, flat);
      const i = input({ speed, state: 'run' });
      a.snap(i);
      const step = () => {
        i.z += speed / 240;
        a.update(1 / 240, i);
      };
      for (let k = 0; k < 480; k++) step();
      let worst = 0;
      for (let k = 0; k < 480; k++) {
        const before = ball(a, 'L'), p = a.phase;
        step();
        // From flat foot to just before leaving the floor.
        const duty = speed < 2 ? 0.61 : speed < 7 ? 0.33 : 0.245;
        if (p > 0.15 * (speed < 7 ? 1 : 0.5) && p < duty * 0.95) worst = Math.max(worst, ball(a, 'L').distanceTo(before) * 240);
      }
      expect(worst, `at ${speed} m/s`).toBeLessThan(0.12);
    }
  });

  it('land heel first, never toe first, when walking', () => {
    const rig = createRig(), pose = new Pose();
    const clip = clips.get('walk');
    const sampler = new ClipSampler(clip);
    for (let p = 0.93; p < 1.02; p += 0.01) {
      sampler.sample(p, pose);
      gaitFoot(clip.gait!, p % 1, 1, pose.v.footL);
      gaitFoot(clip.gait!, (p + 0.5) % 1, -1, pose.v.footR);
      applyPose(rig, pose);
      const f = rig.joints.footL;
      const toe = new Vector3(0, 0, 1).applyQuaternion(f.q);
      expect(toe.y, `phase ${p.toFixed(2)}`).toBeGreaterThan(0.05);
    }
  });

  it('stay put while she turns a little, and step when she turns a lot', () => {
    const a = new Animator(createRig(), clips, flat);
    const i = input();
    a.snap(i);
    for (let k = 0; k < 60; k++) a.update(1 / 60, i);
    const before = ball(a, 'L');
    i.facing = 0.2;
    for (let k = 0; k < 60; k++) a.update(1 / 60, i);
    expect(ball(a, 'L').distanceTo(before)).toBeLessThan(0.02);
    i.facing = 1.8;
    let highest = 0;
    for (let k = 0; k < 90; k++) {
      a.update(1 / 60, i);
      highest = Math.max(highest, ball(a, 'L').y);
    }
    expect(highest).toBeGreaterThan(0.02);
    expect(ball(a, 'L').distanceTo(before)).toBeGreaterThan(0.08);
  });

  it('rest on different heights without floating or sinking', () => {
    const a = new Animator(createRig(), clips, (x) => ({ y: x > 0 ? 0 : -0.18, nx: 0, ny: 1, nz: 0 }));
    const i = input();
    a.snap(i);
    for (let k = 0; k < 120; k++) a.update(1 / 60, i);
    expect(ball(a, 'L').y).toBeCloseTo(0, 1);
    expect(Math.abs(ball(a, 'R').y + 0.18)).toBeLessThan(0.02);
  });
});

describe('animator', () => {
  it('never snaps a joint through a rough mix of actions', () => {
    const a = new Animator(createRig(), clips, flat);
    const i = input();
    a.snap(i);
    const names = ['chest', 'head', 'handL', 'handR', 'footL', 'footR'] as const;
    let last = names.map((n) => a.rig.joints[n].p.clone());
    for (let k = 0; k < 1200; k++) {
      const t = k / 120;
      i.speed = t < 2 ? 0 : t < 4 ? Math.min((t - 2) * 30, 7.8) : t < 5 ? Math.max(7.8 - (t - 4) * 38, 0) : t < 8 ? 1.9 : 0;
      i.state = i.speed > 6 ? 'sprint' : i.speed > 0 ? 'run' : 'idle';
      i.grounded = !(t > 3 && t < 3.5);
      i.verticalSpeed = i.grounded ? 0 : 7 - (t - 3) * 28;
      i.z += i.speed / 120;
      if (k % 37 === 0 && (t < 2 || t > 6)) i.action = { id: k, clip: k % 2 ? 'jab' : 'cross', mirror: false, time: 0, fade: 0.07 };
      if (i.action) i.action.time += 1 / 120;
      if (i.action && i.action.time > 0.44) i.action = null;
      a.update(1 / 120, i);
      const now = names.map((n) => a.rig.joints[n].p.clone());
      now.forEach((p, n) => expect(p.distanceTo(last[n]) * 120, `${names[n]} at ${t.toFixed(2)} s`).toBeLessThan(22));
      last = now;
    }
  });

  it('follows an action from start to end and returns to the stance', () => {
    const a = new Animator(createRig(), clips, flat);
    const i = input({ guard: true });
    a.snap(i);
    for (let k = 0; k < 120; k++) a.update(1 / 120, i);
    const rest = a.rig.joints.handL.p.clone();
    let far = 0;
    for (let k = 0; k < 160; k++) {
      i.action = k < 52 ? { id: 1, clip: 'jab', mirror: false, time: k / 120, fade: 0.07 } : null;
      a.update(1 / 120, i);
      far = Math.max(far, a.rig.joints.handL.p.z);
    }
    expect(far).toBeGreaterThan(0.75);
    expect(a.rig.joints.handL.p.distanceTo(rest)).toBeLessThan(0.05);
  });
});
