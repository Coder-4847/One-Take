import { graphicsOf, PRESET_NAMES, sanitizeGraphics, type Graphics, type Preset } from './graphics';
import { clamp } from './math';
import { sanitizeCustom, type Custom } from '../input/bindings';
import { DIFFICULTY, type Difficulty } from '../story/progress';

export interface Settings {
  mouseSensitivity: number;
  stickSensitivity: number;
  invertY: boolean;
  fieldOfView: number;
  cameraMotion: number;
  rumble: boolean;
  /** All sound together, and each kind on its own. */
  volume: number;
  effects: number;
  music: number;
  ambience: number;
  /** Size of what is said, and whether it stands on a dark ground. */
  captions: boolean;
  captionSize: number;
  captionGround: boolean;
  hudSize: number;
  /** Colours that can be told apart without red and green. */
  clearColours: boolean;
  /** Brightness of flashes, from 0 to 1. */
  flashes: number;
  /** Press once instead of holding. */
  toggleBlock: boolean;
  toggleSprint: boolean;
  toggleFocus: boolean;
  /** Speed of the whole game, and how much longer a parry counts. */
  gameSpeed: number;
  parryHelp: number;
  controls: Custom;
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
  effects: 1,
  music: 0.7,
  ambience: 0.8,
  captions: true,
  captionSize: 1,
  captionGround: false,
  hudSize: 1,
  clearColours: false,
  flashes: 1,
  toggleBlock: false,
  toggleSprint: false,
  toggleFocus: false,
  gameSpeed: 1,
  parryHelp: 1,
  controls: { keys: {}, pad: {} },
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
  const yes = (k: 'captions' | 'captionGround' | 'clearColours' | 'toggleBlock' | 'toggleSprint' | 'toggleFocus') => (typeof r[k] === 'boolean' ? (r[k] as boolean) : d[k]);
  return {
    mouseSensitivity: num(r.mouseSensitivity, d.mouseSensitivity, 0.2, 3),
    stickSensitivity: num(r.stickSensitivity, d.stickSensitivity, 0.2, 3),
    invertY: typeof r.invertY === 'boolean' ? r.invertY : d.invertY,
    fieldOfView: num(r.fieldOfView, d.fieldOfView, 45, 75),
    cameraMotion: num(r.cameraMotion, d.cameraMotion, 0, 1),
    rumble: typeof r.rumble === 'boolean' ? r.rumble : d.rumble,
    difficulty: typeof r.difficulty === 'string' && Object.hasOwn(DIFFICULTY, r.difficulty) ? (r.difficulty as Difficulty) : d.difficulty,
    volume: num(r.volume, d.volume, 0, 1),
    effects: num(r.effects, d.effects, 0, 1),
    music: num(r.music, d.music, 0, 1),
    ambience: num(r.ambience, d.ambience, 0, 1),
    captions: yes('captions'),
    captionSize: num(r.captionSize, d.captionSize, 0.8, 1.8),
    captionGround: yes('captionGround'),
    hudSize: num(r.hudSize, d.hudSize, 0.8, 1.6),
    clearColours: yes('clearColours'),
    flashes: num(r.flashes, d.flashes, 0, 1),
    toggleBlock: yes('toggleBlock'),
    toggleSprint: yes('toggleSprint'),
    toggleFocus: yes('toggleFocus'),
    gameSpeed: num(r.gameSpeed, d.gameSpeed, 0.5, 1),
    parryHelp: num(r.parryHelp, d.parryHelp, 1, 2.5),
    controls: sanitizeCustom(r.controls),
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
