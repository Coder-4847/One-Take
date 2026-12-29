import { graphicsOf, PRESET_NAMES, sanitizeGraphics, type Graphics, type Preset } from './graphics';
import { clamp } from './math';
import { DIFFICULTY, type Difficulty } from '../story/progress';

export interface Settings {
  mouseSensitivity: number;
  stickSensitivity: number;
  invertY: boolean;
  fieldOfView: number;
  cameraMotion: number;
  rumble: boolean;
  volume: number;
  difficulty: Difficulty;
  graphics: Graphics;
}

export const DEFAULT_SETTINGS: Settings = {
  mouseSensitivity: 1,
  stickSensitivity: 1,
  invertY: false,
  fieldOfView: 55,
  cameraMotion: 1,
  rumble: true,
  volume: 0.7,
  difficulty: 'normal',
  graphics: graphicsOf('high'),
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
    difficulty: typeof r.difficulty === 'string' && Object.hasOwn(DIFFICULTY, r.difficulty) ? (r.difficulty as Difficulty) : d.difficulty,
    volume: num(r.volume, d.volume, 0, 1),
    // Older saves only knew one word for all of it.
    graphics: sanitizeGraphics(r.graphics, graphicsOf(PRESET_NAMES.includes(r.quality as Preset) ? (r.quality as Preset) : d.graphics.preset as Preset)),
  };
}

/** `chosen` is false until the player, or a first look at the graphics card, has decided how much to draw. */
export function loadSettings(): Settings & { chosen: boolean } {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...sanitizeSettings(raw), chosen: !!(raw?.graphics || raw?.quality) };
  } catch {
    return { ...sanitizeSettings({}), chosen: false };
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage can be blocked. The game still works, settings just reset next visit.
  }
}
