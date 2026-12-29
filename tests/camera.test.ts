import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld, initPhysics } from '../src/physics/physics';
import { buildColliders } from '../src/world/stageGeometry';
import { SOUNDSTAGE } from '../src/world/soundstage';
import { CameraRig, type LookInput } from '../src/camera/cameraRig';
import { CAMERA } from '../src/camera/cameraConfig';
import { shapeStick } from '../src/input/stick';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../src/core/settings';

const look = (o: Partial<LookInput> = {}): LookInput => ({
  mouseX: 0, mouseY: 0, stickX: 0, stickY: 0, mouseSensitivity: 1, stickSensitivity: 1, invertY: false, usingStick: false, ...o,
});

function rigAt(x: number, y: number, z: number, facing: number) {
  const world = createWorld();
  buildColliders(world, SOUNDSTAGE);
  world.step();
  const target = { x, y, z, facing, speed: 0 };
  const rig = new CameraRig(world, CAMERA, target);
  const settle = (s = 1) => {
    for (let i = 0; i < s * 60; i++) rig.update(target, 55, 1, 1 / 60);
  };
  settle();
  return { rig, target, settle };
}

beforeAll(initPhysics);

describe('camera', () => {
  it('sits behind and to the right of the player', () => {
    const { rig } = rigAt(0, 0, 0, Math.PI);
    expect(rig.position.z).toBeGreaterThan(3);
    expect(rig.position.x).toBeGreaterThan(0.3);
  });

  it('turns right with the mouse and looks up when it moves up', () => {
    const { rig, settle } = rigAt(0, 0, 0, Math.PI);
    const pitch = rig.pitch;
    rig.look(look({ mouseX: 200, mouseY: -100 }), 1 / 60);
    settle(0.1);
    expect(rig.lookAt.x - rig.position.x).toBeGreaterThan(0.5);
    expect(rig.pitch).toBeGreaterThan(pitch);
  });

  it('stays inside the stage at every angle in tight spots', () => {
    for (const [x, y, z] of [[21.6, 0, 15.6], [17.75, 0, 6], [0, 0, -15.6], [15, 2.16, -13.6]]) {
      const { rig, settle } = rigAt(x, y, z, 0);
      for (let a = 0; a < 24; a++) {
        rig.look(look({ mouseX: 15 / CAMERA.mouseSpeed, mouseY: a % 2 ? 300 : -300 }), 1 / 60);
        settle(0.2);
        expect(Math.abs(rig.position.x)).toBeLessThan(21.95);
        expect(Math.abs(rig.position.z)).toBeLessThan(15.95);
        expect(rig.position.y).toBeGreaterThan(0.1);
      }
    }
  });

  it('gives the same result at 30 and 144 frames per second', () => {
    const end = [30, 144].map((fps) => {
      const { rig, target } = rigAt(0, 0, 5, Math.PI);
      for (let i = 0; i < fps; i++) {
        target.z -= 5.4 / fps;
        target.speed = 5.4;
        rig.update(target, 55, 1, 1 / fps);
      }
      return rig.position.z;
    });
    expect(Math.abs(end[0] - end[1])).toBeLessThan(0.1);
  });
});

describe('input shaping and settings', () => {
  it('ignores drift, reaches full tilt early and keeps direction', () => {
    expect(shapeStick(0.1, 0.05, 0.16, 0.94, 1.15)).toEqual({ x: 0, y: 0 });
    const full = shapeStick(0.7, 0.7, 0.16, 0.94, 1.15);
    expect(Math.hypot(full.x, full.y)).toBeCloseTo(1);
    const s = shapeStick(0.3, 0.4, 0.16, 0.94, 1.15);
    expect(s.x / s.y).toBeCloseTo(0.75);
  });

  it('repairs damaged saved settings', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ mouseSensitivity: 99, fieldOfView: 'wide', difficulty: 'toString', quality: 'best' })).toEqual({ ...DEFAULT_SETTINGS, mouseSensitivity: 3 });
    // Older saves only had one word for the picture.
    expect(sanitizeSettings({ quality: 'low' }).graphics.preset).toBe('low');
  });
});
