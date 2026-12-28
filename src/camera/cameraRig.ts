import { GROUPS, RAPIER, type World } from '../physics/physics';
import { angleDelta, clamp, damp, dampAngle, DEG, lerp, lerpAngle, remap, smooth, Spring, wrapAngle } from '../core/math';
import type { CameraConfig } from './cameraConfig';

export interface CameraTarget {
  x: number;
  y: number;
  z: number;
  facing: number;
  speed: number;
}

export interface LookInput {
  mouseX: number;
  mouseY: number;
  stickX: number;
  stickY: number;
  mouseSensitivity: number;
  stickSensitivity: number;
  invertY: boolean;
  usingStick: boolean;
}

interface P {
  x: number;
  y: number;
  z: number;
}

const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

/** Third-person camera on a spring arm. Plain numbers only, so it can be tested without a GPU. */
export class CameraRig {
  yaw: number;
  pitch: number;
  readonly position: P = { x: 0, y: 0, z: 0 };
  readonly lookAt: P = { x: 0, y: 0, z: 0 };
  fov = 55;
  roll = 0;
  /** How far she leans in a wall run, and how much further back the view should be. */
  lean = 0;
  /** She is down in a slide: the view drops with her and levels out. */
  low = false;
  far = 0;
  /** Distance from the shoulder to the camera after walls are considered. */
  armLength: number;

  private readonly pivot: P = { x: 0, y: 0, z: 0 };
  private readonly dip = new Spring(3.2, 0.7);
  private readonly probe: RAPIER.Ball;
  private zoom: number;
  /** Focus: close over the shoulder, a longer lens, and a slower hand. */
  aiming = false;
  private aim = 0;
  private reachOut = 0;
  private ducked = 0;
  private idleLook = 0;
  private recentering = false;
  private fovKick = 0;
  /** Opponent to keep in frame, or null. */
  focus: P | null = null;
  private fight = 0;
  /** A staged view for finishers: a slow orbit from the side, or null. */
  scene: { x: number; y: number; z: number; yaw: number; distance: number } | null = null;
  private readonly set = { x: 0, y: 0, z: 0, yaw: 0, distance: 2.6 };
  private staged = 0;
  /** 0 to 1 while a running attack is charged: the view stretches. */
  charge = 0;
  private readonly mid: P = { x: 0, y: 0, z: 0 };
  private readonly kickX = new Spring(9, 0.34);
  private readonly kickY = new Spring(10, 0.32);
  private readonly kickZ = new Spring(6, 0.6);

  constructor(
    private readonly world: World,
    private readonly config: CameraConfig,
    target: CameraTarget,
  ) {
    this.yaw = target.facing;
    this.pitch = config.startPitch * DEG;
    this.zoom = this.armLength = config.distance;
    this.probe = new RAPIER.Ball(config.probeRadius);
    this.reset(target);
  }

  /** Snaps behind the target, for spawns and respawns. */
  reset(t: CameraTarget) {
    this.yaw = t.facing;
    this.pitch = this.config.startPitch * DEG;
    this.pivot.x = t.x;
    this.pivot.y = t.y + this.config.height;
    this.pivot.z = t.z;
    this.focus = null;
    this.scene = null;
    this.staged = this.charge = this.ducked = this.aim = 0;
    this.aiming = false;
    this.fight = this.mid.x = this.mid.z = 0;
    for (const s of [this.dip, this.kickX, this.kickY, this.kickZ]) s.value = s.velocity = 0;
    this.zoom = this.armLength = this.config.distance;
  }

  look(input: LookInput, dt: number) {
    const c = this.config;
    const invert = input.invertY ? -1 : 1;
    const calm = lerp(1, c.aimLook, this.aim);
    const dx = calm * (input.mouseX * c.mouseSpeed * input.mouseSensitivity + input.stickX * c.stickYawSpeed * input.stickSensitivity * dt);
    const dy = calm * (input.mouseY * c.mouseSpeed * input.mouseSensitivity + input.stickY * c.stickPitchSpeed * input.stickSensitivity * dt);
    if (dx || dy) {
      this.idleLook = 0;
      this.recentering = false;
    } else this.idleLook += dt;
    this.yaw = wrapAngle(this.yaw - dx * DEG);
    this.pitch = clamp(this.pitch - dy * invert * DEG, c.minPitch * DEG, c.maxPitch * DEG);
    this.usingStick = input.usingStick;
  }
  private usingStick = false;

  recenter() {
    this.recentering = true;
  }

  land(speed: number) {
    if (speed > 5) this.dip.velocity -= clamp((speed - 4) * 0.13, 0, 1.4);
  }

  /** Jolts the view. x is to the right, y up and z toward the scene. */
  kick(x: number, y: number, z = 0) {
    this.kickX.velocity += x;
    this.kickY.velocity += y;
    this.kickZ.velocity += z;
  }

  update(t: CameraTarget, baseFov: number, motion: number, dt: number) {
    const c = this.config;
    if (this.recentering) {
      this.yaw = dampAngle(this.yaw, t.facing, 0.07, dt);
      this.pitch = damp(this.pitch, c.startPitch * DEG, 0.07, dt);
      if (Math.abs(angleDelta(this.yaw, t.facing)) < 0.01) this.recentering = false;
    } else if (this.usingStick && this.idleLook > c.autoFollowDelay && t.speed > 2) {
      // Strongest when running across the view, zero when running straight at the camera.
      const off = angleDelta(this.yaw, t.facing);
      const ease = smooth(remap(this.idleLook, c.autoFollowDelay, c.autoFollowDelay + 0.8));
      this.yaw = wrapAngle(this.yaw + Math.sin(off) * c.autoFollowRate * ease * remap(t.speed, 2, 5) * dt);
    }

    this.aim = damp(this.aim, this.aiming ? 1 : 0, 0.07, dt);
    this.fight = damp(this.fight, this.focus ? 1 : 0, 0.22, dt);
    if (this.focus) {
      this.mid.x = damp(this.mid.x, this.focus.x - t.x, 0.08, dt);
      this.mid.z = damp(this.mid.z, this.focus.z - t.z, 0.08, dt);
      // Left alone, the view swings round until the opponent is comfortably in frame.
      if (this.idleLook > c.fightDelay && !this.recentering && !this.aiming) {
        const off = angleDelta(this.yaw, Math.atan2(this.focus.x - t.x, this.focus.z - t.z)) + c.fightSide * DEG;
        const outside = Math.sign(off) * Math.max(0, Math.abs(off) - c.fightSideSlack * DEG);
        this.yaw = wrapAngle(this.yaw + clamp(outside * c.fightTurnRate, -2.8, 2.8) * dt);
      }
    }
    const lean = c.fightLean * this.fight * (1 - this.aim);
    const { pivot } = this;
    pivot.x = damp(pivot.x, t.x + this.mid.x * lean, c.followHalfLife, dt);
    pivot.z = damp(pivot.z, t.z + this.mid.z * lean, c.followHalfLife, dt);
    // Follow slowly for small hops, tightly when far off, so long falls stay in frame.
    const gap = Math.abs(t.y + c.height - pivot.y);
    pivot.y = damp(pivot.y, t.y + c.height, lerp(c.heightHalfLife, 0.03, remap(gap, 0.6, 1.8)), dt);

    const rush = smooth(remap(t.speed, 5.8, 7.6));
    this.zoom = damp(this.zoom, lerp(lerp(c.distance, c.fightDistance, this.fight), c.sprintDistance, rush), c.zoomHalfLife, dt);
    this.reachOut = damp(this.reachOut, this.far, 0.2, dt);
    this.roll = damp(this.roll, clamp(this.lean, -0.5, 0.5) * -0.2 * motion, 0.09, dt);
    this.fovKick = damp(this.fovKick, (rush * c.sprintFov + this.charge * 9) * motion, 0.13, dt);
    this.fov = baseFov + this.fovKick - this.aim * c.aimZoom;

    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.ducked = damp(this.ducked, this.low ? 1 : 0, this.low ? 0.07 : 0.2, dt);
    const pitch = lerp(this.pitch, clamp(this.pitch, -0.03, 0.2), this.ducked);
    const sp = Math.sin(pitch), cp = Math.cos(pitch);
    const forward = { x: sy * cp, y: sp, z: cy * cp };
    const right = { x: -cy, y: 0, z: sy };
    const dip = this.dip.update(0, dt) * motion;

    // First slide out to the shoulder, then back along the arm. Each leg stops at walls.
    const head = { x: pivot.x, y: pivot.y - this.ducked * 0.82, z: pivot.z };
    const side = this.sweep(head, right, lerp(lerp(c.shoulder, c.fightShoulder, this.fight), c.aimShoulder, this.aim));
    const shoulder = { x: head.x + right.x * side, y: head.y, z: head.z + right.z * side };
    const back = { x: -forward.x, y: -forward.y, z: -forward.z };
    const free = this.sweep(shoulder, back, lerp(this.zoom + this.reachOut, c.aimDistance, this.aim));
    this.armLength = damp(this.armLength, free, free < this.armLength ? c.pullInHalfLife : c.pushOutHalfLife, dt);
    // Never sit further out than the wall allows, even while easing.
    const arm = Math.min(this.armLength, free + 0.12);

    this.position.x = shoulder.x + back.x * arm;
    this.position.y = Math.max(shoulder.y + back.y * arm + dip, 0.12);
    this.position.z = shoulder.z + back.z * arm;
    this.lookAt.x = shoulder.x + forward.x * 4;
    this.lookAt.y = shoulder.y + forward.y * 4 + dip;
    this.lookAt.z = shoulder.z + forward.z * 4;
    const kx = this.kickX.update(0, dt) * motion, ky = this.kickY.update(0, dt) * motion, kz = this.kickZ.update(0, dt) * motion;
    this.lookAt.x += right.x * kx * 2.2;
    this.lookAt.y += ky * 2.2;
    this.lookAt.z += right.z * kx * 2.2;
    this.position.x += right.x * kx * 0.4;
    this.position.y += ky * 0.4;
    this.position.z += right.z * kx * 0.4;
    this.fov -= clamp(kz, 0, 1) * 9;
    this.stage(dt, right, kx, ky);
  }

  /** Which side of a pair has room for the camera: 1 is to the left of `heading`. */
  openSide(x: number, y: number, z: number, heading: number) {
    const room = (s: number) => this.sweep({ x, y, z }, { x: Math.sin(heading + s * 1.25), y: 0, z: Math.cos(heading + s * 1.25) }, 3);
    const left = room(1), right = room(-1);
    // With room on both sides, stay on the one the view already comes from.
    const near = Math.cos(angleDelta(heading + 1.25, this.yaw + Math.PI)) > 0 ? 1 : -1;
    return Math.abs(left - right) < 0.4 ? near : left > right ? 1 : -1;
  }

  private stage(dt: number, right: P, kx: number, ky: number) {
    const { scene, set } = this;
    if (scene) {
      const k = this.staged < 0.02 ? 1 : 1 - Math.pow(2, -dt / 0.09);
      set.x = lerp(set.x, scene.x, k);
      set.y = lerp(set.y, scene.y, k);
      set.z = lerp(set.z, scene.z, k);
      set.yaw = this.staged < 0.02 ? scene.yaw : lerpAngle(set.yaw, scene.yaw, k);
      set.distance = scene.distance;
    }
    this.staged = damp(this.staged, scene ? 1 : 0, scene ? 0.055 : 0.13, dt);
    if (this.staged < 0.004) {
      this.staged = 0;
      return;
    }
    const k = smooth(this.staged);
    const out = { x: Math.sin(set.yaw), y: 0.04, z: Math.cos(set.yaw) };
    const far = this.sweep(set, out, set.distance);
    const p = this.position, l = this.lookAt;
    p.x = lerp(p.x, set.x + out.x * far + right.x * kx * 0.3, k);
    p.y = lerp(p.y, set.y + out.y * far + ky * 0.3, k);
    p.z = lerp(p.z, set.z + out.z * far + right.z * kx * 0.3, k);
    l.x = lerp(l.x, set.x + right.x * kx, k);
    l.y = lerp(l.y, set.y - 0.02 + ky, k);
    l.z = lerp(l.z, set.z + right.z * kx, k);
    this.fov = lerp(this.fov, 47, k);
    this.armLength = Math.max(this.armLength, 0.7);
  }

  private sweep(from: P, dir: P, distance: number) {
    const hit = this.world.castShape(from, UPRIGHT, dir, this.probe, 0, distance, true, undefined, GROUPS.chaseQuery);
    return hit ? Math.max(hit.time_of_impact - 0.01, 0) : distance;
  }
}

export interface Shot {
  position: P;
  lookAt: P;
  fov: number;
}

/** The slow title shot, circling low in front of Mara. */
export function titleShot(t: CameraTarget, time: number, side = -0.62): Shot {
  const a = t.facing + side + Math.sin(time * 0.13) * 0.16;
  return {
    position: { x: t.x + Math.sin(a) * 2.7, y: t.y + 1.02, z: t.z + Math.cos(a) * 2.7 },
    lookAt: { x: t.x - Math.cos(a) * 0.62, y: t.y + 1.16, z: t.z + Math.sin(a) * 0.62 },
    fov: 40,
  };
}

/** Blends two shots by swinging around the target, so the camera never cuts through the body. */
export function blendShots(a: Shot, b: Shot, t: CameraTarget, k: number): Shot {
  const mix = (p: P, q: P): P => ({ x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k), z: lerp(p.z, q.z, k) });
  const polar = (p: P) => ({ r: Math.hypot(p.x - t.x, p.z - t.z), a: Math.atan2(p.x - t.x, p.z - t.z) });
  const pa = polar(a.position), pb = polar(b.position);
  const r = lerp(pa.r, pb.r, k), ang = lerpAngle(pa.a, pb.a, k);
  return {
    position: { x: t.x + Math.sin(ang) * r, y: lerp(a.position.y, b.position.y, k), z: t.z + Math.cos(ang) * r },
    lookAt: mix(a.lookAt, b.lookAt),
    fov: lerp(a.fov, b.fov, k),
  };
}
