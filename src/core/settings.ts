import { clamp } from './math';

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  mouseSensitivity: number;
  stickSensitivity: number;
  invertY: boolean;
  fieldOfView: number;
  cameraMotion: number;
  rumble: boolean;
  volume: number;
  quality: Quality;
}

export const DEFAULT_SETTINGS: Settings = {
  mouseSensitivity: 1,
  stickSensitivity: 1,
  invertY: false,
  fieldOfView: 55,
  cameraMotion: 1,
  rumble: true,
  volume: 0.7,
  quality: 'high',
};

const KEY = 'one-take/settings';
const num = (v: unknown, fallback: number, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;

/** Accepts anything found in storage and returns valid settings. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  return {
    mouseSensitivity: num(r.mouseSensitivity, d.mouseSensitivity, 0.2, 3),
    stickSensitivity: num(r.stickSensitivity, d.stickSensitivity, 0.2, 3),
    invertY: typeof r.invertY === 'boolean' ? r.invertY : d.invertY,
    fieldOfView: num(r.fieldOfView, d.fieldOfView, 45, 75),
    cameraMotion: num(r.cameraMotion, d.cameraMotion, 0, 1),
    rumble: typeof r.rumble === 'boolean' ? r.rumble : d.rumble,
    volume: num(r.volume, d.volume, 0, 1),
    quality: r.quality === 'low' || r.quality === 'medium' || r.quality === 'high' ? r.quality : d.quality,
  };
}

export function loadSettings(): Settings {
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage can be blocked. The game still works, settings just reset next visit.
  }
}
