import { clamp } from './math';

export type Preset = 'low' | 'medium' | 'high' | 'ultra';
export type Level = 0 | 1 | 2 | 3;

/** Everything the graphics page can change. `preset` is 'custom' as soon as one thing differs from a preset. */
export interface Graphics {
  preset: Preset | 'custom';
  /** Size of the picture before it is stretched to the window, where 1 is one point for each point of the screen. */
  scale: number;
  /** Lowers the picture size by itself when the frame rate drops. */
  steady: boolean;
  /** Off, small steps smoothed, or smoothed over several frames. */
  smoothing: 'off' | 'edges' | 'full';
  shadows: Level;
  occlusion: 0 | 1 | 2;
  reflections: Level;
  /** Light of the surroundings on metal, glass, skin and wet ground. */
  surroundings: boolean;
  /** 0 flat, 1 relief, 2 with depth and fine grain. */
  surfaces: 0 | 1 | 2;
  /** Light that goes through skin, weave of cloth. */
  skin: boolean;
  volume: 0 | 1 | 2;
  particles: 0 | 1 | 2;
  bloom: boolean;
  /** 0 to 1. */
  motionBlur: number;
  /** 0 to 1. */
  grain: number;
  showRate: boolean;
}

type Look = Omit<Graphics, 'preset' | 'steady' | 'grain' | 'showRate'>;
export const PRESETS: Record<Preset, Look> = {
  low: { scale: 0.75, smoothing: 'off', shadows: 1, occlusion: 0, reflections: 0, surroundings: false, surfaces: 0, skin: false, volume: 0, particles: 0, bloom: false, motionBlur: 0 },
  medium: { scale: 1, smoothing: 'edges', shadows: 2, occlusion: 0, reflections: 1, surroundings: true, surfaces: 1, skin: false, volume: 0, particles: 1, bloom: true, motionBlur: 0 },
  high: { scale: 1, smoothing: 'full', shadows: 2, occlusion: 1, reflections: 2, surroundings: true, surfaces: 2, skin: true, volume: 1, particles: 1, bloom: true, motionBlur: 0.4 },
  ultra: { scale: 1.5, smoothing: 'full', shadows: 3, occlusion: 2, reflections: 3, surroundings: true, surfaces: 2, skin: true, volume: 2, particles: 2, bloom: true, motionBlur: 0.4 },
};
export const PRESET_NAMES = Object.keys(PRESETS) as Preset[];
const LOOK_KEYS = Object.keys(PRESETS.low) as (keyof Look)[];

export const graphicsOf = (preset: Preset): Graphics => ({ preset, steady: true, grain: 0.5, showRate: false, ...PRESETS[preset] });
export const usePreset = (g: Graphics, preset: Preset) => Object.assign(g, PRESETS[preset], { preset });
/** The preset these choices add up to. */
export const presetOf = (g: Graphics): Graphics['preset'] => PRESET_NAMES.find((p) => LOOK_KEYS.every((k) => PRESETS[p][k] === g[k])) ?? 'custom';

/** Accepts anything found in storage. */
export function sanitizeGraphics(raw: unknown, fallback: Graphics): Graphics {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out = { ...fallback } as unknown as Record<string, unknown>;
  const top: Partial<Record<keyof Graphics, number>> = { shadows: 3, occlusion: 2, reflections: 3, surfaces: 2, volume: 2, particles: 2 };
  for (const [key, d] of Object.entries(fallback)) {
    const v = r[key], most = top[key as keyof Graphics];
    if (key === 'preset' || typeof v !== typeof d) continue;
    if (key === 'smoothing') out[key] = ['off', 'edges', 'full'].includes(v as string) ? v : d;
    else if (typeof v !== 'number') out[key] = v;
    else if (Number.isFinite(v)) out[key] = most ? clamp(Math.round(v), 0, most) : key === 'scale' ? clamp(v, 0.5, 2) : clamp(v, 0, 1);
  }
  const g = out as unknown as Graphics;
  g.preset = presetOf(g);
  return g;
}

/** A first guess from the name of the graphics card. The player can change it, and `steady` corrects small mistakes. */
export function guessPreset(card: string, touch = false): Preset {
  const c = card.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(c)) return 'low';
  if (touch || /adreno|mali|powervr|xclipse|apple gpu/.test(c)) return /adreno.*(7[4-9]\d|8\d\d)|xclipse 9/.test(c) ? 'medium' : 'low';
  const rtx = c.match(/rtx\s*(?:a|pro\s*)?(\d{4})/), gtx = c.match(/gtx\s*(\d{3,4})/), rx = c.match(/rx\s*(\d{4})/), arc = c.match(/arc.*?[ab](\d{3})/);
  if (rtx) return Number(rtx[1]) % 100 >= (Number(rtx[1]) >= 4000 ? 70 : 80) && Number(rtx[1]) >= 3000 ? 'ultra' : 'high';
  if (rx) return /^[679][6-9]/.test(rx[1]) || Number(rx[1]) >= 6700 ? (Number(rx[1]) % 1000 >= 700 ? 'ultra' : 'high') : 'medium';
  if (gtx) return Number(gtx[1]) >= 1070 && Number(gtx[1]) % 100 >= 70 ? 'high' : 'medium';
  if (arc) return Number(arc[1]) >= 500 ? 'high' : 'medium';
  if (/apple m\d+ (max|ultra)/.test(c)) return 'ultra';
  if (/apple m\d/.test(c)) return 'high';
  if (/geforce|nvidia|quadro/.test(c)) return 'high';
  if (/iris|radeon/.test(c)) return 'medium';
  return /intel|uhd|hd graphics/.test(c) ? 'low' : 'medium';
}

/** Makes a card's own name readable: browsers wrap it in the name of the driver layer. */
export function cardName(raw: string) {
  const inner = raw.match(/^ANGLE \([^,]*,\s*([^,]+)/)?.[1] ?? raw;
  return inner.replace(/\s*\(0x[0-9a-f]+\)|\s*Direct3D.*|\s*OpenGL.*|\/PCIe.*|\(R\)|\(TM\)|ANGLE Metal Renderer:\s*/gi, '').replace(/\s+/g, ' ').trim();
}

/**
 * Keeps the frame rate by drawing a smaller picture when frames take too long, and a bigger one again
 * when there is room. Slow to react on purpose, so the picture does not pump.
 */
export class SteadyRate {
  /** Multiplies the chosen picture size. */
  share = 1;
  private time = 0;
  private frames = 0;
  private calm = 0;
  /** The rate that failed last time at a bigger size, so it is not tried again and again. */
  private ceiling = 1;

  /** Returns true when the size changed. `seconds` is the real time since the last frame. */
  update(seconds: number) {
    // A hidden tab or a loading pause says nothing about the graphics card.
    if (seconds > 0.25) return false;
    this.time += seconds;
    this.frames++;
    if (this.time < 1) return false;
    const rate = this.frames / this.time;
    this.time = this.frames = 0;
    const before = this.share;
    if (rate < 52) {
      this.ceiling = Math.max(0.5, this.share - 0.05);
      // Aims at the right size at once instead of creeping there.
      this.share = Math.max(0.5, Math.round(this.share * clamp(Math.sqrt(rate / 60), 0.75, 0.95) * 20) / 20);
      this.calm = 0;
    } else if (rate > 57 && ++this.calm >= 6 && this.share < this.ceiling) {
      this.share = Math.min(this.ceiling, this.share + 0.05);
      this.calm = 0;
    }
    return this.share !== before;
  }
  reset() {
    this.share = this.ceiling = 1;
    this.time = this.frames = this.calm = 0;
  }
}
