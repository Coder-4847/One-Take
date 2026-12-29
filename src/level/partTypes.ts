import type { Vec3 } from '../world/stageTypes';
import type { Kit } from './kit';

/** What a part is told: its size and the choices made for it. */
export interface Choice { size: Vec3; color: number; kind: string; text: string }
type Range = [normal: number, least: number, most: number];
export interface PartDef {
  label: string;
  group: 'Fight' | 'Building' | 'Room' | 'Street' | 'Light' | 'Garden' | 'Railway' | 'Forest' | 'Port';
  /** Width, height and depth, for parts that can be resized. */
  size?: [Range | null, Range | null, Range | null];
  color?: string;
  kinds?: Record<string, string>;
  text?: string;
  /** Hangs on a wall instead of standing on the floor. The number is its usual height. */
  wall?: number;
  /** Hangs from above, this high. */
  hangs?: number;
  /** Turned in steps of this many degrees. */
  step?: number;
  build: (k: Kit, c: Choice) => void;
}
export const define = <T extends Record<string, PartDef>>(parts: T) => parts as Record<keyof T, PartDef>;

