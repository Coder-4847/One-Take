import { clamp, damp } from '../core/math';
import type { Shot } from '../camera/cameraRig';

interface P { x: number; y: number; z: number }
export const PHOTO = { reach: 11, speed: 3.4, wide: 95, long: 14, tilt: Math.PI / 4 };
/** What the hands do in one frame. All of them from -1 to 1, but the look in radians. */
export interface Hands { x: number; y: number; up: number; zoom: number; roll: number; yaw: number; pitch: number; fast: boolean }

/** A camera in somebody's hand while time stands still. It goes round walls, never through them. */
export class PhotoCamera implements Shot {
  readonly position: P;
  readonly lookAt: P = { x: 0, y: 0, z: 0 };
  fov: number;
  yaw: number;
  pitch: number;
  roll = 0;
  /** What is not at her distance goes soft. */
  soft = false;
  private readonly speed: P = { x: 0, y: 0, z: 0 };

  /** `probe` says how much of the way from one place to another is free, 0 to 1. */
  constructor(from: Shot, private readonly subject: P, private readonly probe: (a: P, b: P) => number) {
    this.position = { ...from.position };
    this.fov = from.fov;
    const dx = from.lookAt.x - from.position.x, dy = from.lookAt.y - from.position.y, dz = from.lookAt.z - from.position.z;
    this.yaw = Math.atan2(dx, dz);
    this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    this.aim();
  }
  get distance() {
    const { position: p, subject: s } = this;
    return Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z);
  }

  update(h: Hands, dt: number) {
    const { position: p, subject: s, speed: v } = this;
    // Zoomed in, the same hand moves the picture just as far.
    const fine = Math.tan((this.fov * Math.PI) / 360);
    this.yaw -= h.yaw * fine * 1.6;
    this.pitch = clamp(this.pitch - h.pitch * fine * 1.6, -1.45, 1.45);
    this.roll = clamp(this.roll + h.roll * dt * 0.7, -PHOTO.tilt, PHOTO.tilt);
    this.fov = clamp(this.fov * Math.exp(-h.zoom * dt * 1.1), PHOTO.long, PHOTO.wide);
    const top = PHOTO.speed * (h.fast ? 2.4 : 1), c = Math.cos(this.yaw), n = Math.sin(this.yaw);
    v.x = damp(v.x, (n * h.y - c * h.x) * top, 0.08, dt);
    v.z = damp(v.z, (c * h.y + n * h.x) * top, 0.08, dt);
    v.y = damp(v.y, h.up * top * 0.7, 0.08, dt);
    const to = { x: p.x + v.x * dt, y: Math.max(s.y - 1.1, p.y + v.y * dt), z: p.z + v.z * dt };
    // Never further away than this, or the place comes to an end.
    const d = Math.hypot(to.x - s.x, to.y - s.y, to.z - s.z), k = Math.min(1, PHOTO.reach / Math.max(d, 1e-3));
    const goal = { x: s.x + (to.x - s.x) * k, y: s.y + (to.y - s.y) * k, z: s.z + (to.z - s.z) * k };
    if (Math.hypot(goal.x - p.x, goal.y - p.y, goal.z - p.z) > 1e-5 && this.probe(p, goal) > 0.98) Object.assign(p, goal);
    else v.x = v.y = v.z = 0;
    this.aim();
  }
  private aim() {
    const { position: p, lookAt: l } = this, c = Math.cos(this.pitch);
    l.x = p.x + Math.sin(this.yaw) * c;
    l.y = p.y + Math.sin(this.pitch);
    l.z = p.z + Math.cos(this.yaw) * c;
  }
}

/** Gives the picture to the browser to keep. Has to be called right after it was drawn. */
export function savePicture(canvas: HTMLCanvasElement, name: string) {
  return new Promise<boolean>((done) => canvas.toBlob((blob) => {
    if (!blob) return done(false);
    const a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url;
    a.download = `${name}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 20_000);
    done(true);
  }, 'image/png'));
}
