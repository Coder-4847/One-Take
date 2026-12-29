import type { Mood } from '../world/stageTypes';

/** The light of a place, without its own lamps. One mood per chapter keeps a chapter in one colour. */
export type MoodName = 'neon' | 'lantern' | 'cold' | 'moon' | 'dusk' | 'fog' | 'golden' | 'parlor' | 'underground' | 'express' | 'pines' | 'cabin' | 'storm' | 'hold';
type Light = Omit<Mood, 'lamps' | 'roaming'> & { label: string };
const NIGHT = { low: [0.115, 0.075, 0.125], high: [0.012, 0.02, 0.048], cloudLow: [0.3, 0.125, 0.15], cloudHigh: [0.035, 0.045, 0.085], moon: { at: [-0.42, 0.62, -0.66], size: 0.045, hue: [0.85, 0.92, 1] } } satisfies Mood['sky'];

export const MOODS: Record<MoodName, Light> = {
  neon: {
    label: 'Neon night', background: 0x0b1020, fog: { color: 0x231f38, near: 14, far: 90 },
    hemi: { sky: 0x7f93c8, ground: 0xb0583a, intensity: 1.35 }, key: { color: 0xa9c0ff, intensity: 2.5, from: [-9, 20, 8], area: 15, depth: 52 }, rim: { color: 0xff7f8e, intensity: 1.1, from: [16, 5, -10] },
    exposure: 1.18, shadows: [0.84, 0.94, 1.18], lights: [1.08, 0.99, 0.9], bloom: 0.48, sky: NIGHT,
  },
  lantern: {
    label: 'Lantern light', background: 0x07090d, fog: { color: 0x1a1418, near: 9, far: 46 },
    hemi: { sky: 0x7d93a8, ground: 0x8a4a32, intensity: 1.5 }, key: { color: 0xffb871, intensity: 3.4, from: [5, 15, 6], area: 15, depth: 40 }, rim: { color: 0x4fb6d8, intensity: 1.5, from: [-9, 5, -7] },
    exposure: 1.12, shadows: [0.86, 0.97, 1.14], lights: [1.08, 1, 0.88], bloom: 0.42, sky: NIGHT,
  },
  cold: {
    label: 'Cold light', background: 0x0a1114, fog: { color: 0x16242a, near: 10, far: 60 },
    hemi: { sky: 0xb4d4dc, ground: 0x46605c, intensity: 1.55 }, key: { color: 0xd6f0ff, intensity: 3, from: [-5, 17, 5], area: 15, depth: 44 }, rim: { color: 0xff9a5a, intensity: 1.2, from: [10, 5, -8] },
    exposure: 1.08, shadows: [0.8, 1, 1.12], lights: [0.96, 1.02, 1.02], bloom: 0.36, sky: { low: [0.07, 0.1, 0.13], high: [0.012, 0.022, 0.034], cloudLow: [0.13, 0.17, 0.2], cloudHigh: [0.03, 0.05, 0.07] },
  },
  moon: {
    label: 'Moonlight', background: 0x070c18, fog: { color: 0x141c30, near: 14, far: 84 },
    hemi: { sky: 0x6f8cc4, ground: 0x2c3a4c, intensity: 1.35 }, key: { color: 0xbcd2ff, intensity: 3.3, from: [-12, 18, -7], area: 16, depth: 54 }, rim: { color: 0xffa45e, intensity: 0.8, from: [12, 4, 8] },
    exposure: 1.16, shadows: [0.78, 0.92, 1.22], lights: [0.98, 1, 1.05], bloom: 0.4, sky: { low: [0.05, 0.075, 0.14], high: [0.008, 0.014, 0.04], cloudLow: [0.13, 0.16, 0.26], cloudHigh: [0.03, 0.045, 0.1], moon: { at: [-0.5, 0.75, -0.45], size: 0.06, hue: [0.9, 0.96, 1] } },
  },
  dusk: {
    label: 'Last sun', background: 0x3a2430, fog: { color: 0x6b4038, near: 18, far: 100 },
    hemi: { sky: 0x9a86b4, ground: 0x9c5a3a, intensity: 1.45 }, key: { color: 0xffa860, intensity: 4.4, from: [-17, 9, 9], area: 16, depth: 54 }, rim: { color: 0x7fa0ff, intensity: 1.2, from: [14, 7, -9] },
    exposure: 1.02, shadows: [0.92, 0.88, 1.16], lights: [1.1, 0.99, 0.84], bloom: 0.34, sky: { low: [0.95, 0.42, 0.18], high: [0.12, 0.14, 0.34], cloudLow: [1, 0.5, 0.3], cloudHigh: [0.42, 0.22, 0.32], moon: { at: [-0.85, 0.2, 0.45], size: 0.055, hue: [1.6, 0.75, 0.3] } },
  },
  fog: {
    label: 'Grey fog', background: 0x5c666b, fog: { color: 0x5c666b, near: 5, far: 34 },
    hemi: { sky: 0xc4d0d6, ground: 0x6b6a62, intensity: 1.75 }, key: { color: 0xe8ecec, intensity: 1.7, from: [-6, 19, 8], area: 15, depth: 48 }, rim: { color: 0x9fc4d8, intensity: 0.9, from: [12, 5, -9] },
    exposure: 0.98, shadows: [0.9, 0.99, 1.06], lights: [1.02, 1.01, 0.96], bloom: 0.3, sky: { low: [0.108, 0.133, 0.147], high: [0.12, 0.145, 0.16], cloudLow: [0.108, 0.133, 0.147], cloudHigh: [0.15, 0.175, 0.19] },
  },
  // Suburbia: a sun that will not go down, too sweet to be true. Teal in every shadow.
  golden: {
    label: 'Golden hour', background: 0xb98a5c, fog: { color: 0xb98d63, near: 26, far: 135 },
    hemi: { sky: 0x86aed0, ground: 0x8a7a3c, intensity: 1.6 }, key: { color: 0xffc27a, intensity: 5.2, from: [-16, 10.5, 10], area: 17, depth: 56 }, rim: { color: 0x7fd0e0, intensity: 1.1, from: [14, 7, -10] },
    exposure: 0.95, shadows: [0.84, 0.98, 1.12], lights: [1.1, 1.01, 0.82], bloom: 0.3, haze: 1.1, sky: { low: [0.62, 0.4, 0.22], high: [0.12, 0.22, 0.42], cloudLow: [1.05, 0.7, 0.42], cloudHigh: [0.55, 0.5, 0.52], moon: { at: [-0.8, 0.24, 0.5], size: 0.05, hue: [3.4, 2.1, 1] } },
  },
  parlor: {
    label: 'Behind closed blinds', background: 0x1c1712, fog: { color: 0x4a3a28, near: 14, far: 70 },
    hemi: { sky: 0xa7c4c8, ground: 0x9a7040, intensity: 1.35 }, key: { color: 0xffc684, intensity: 3.6, from: [-9, 13, 6], area: 14, depth: 44 }, rim: { color: 0x66c2d0, intensity: 1.3, from: [9, 5, -8] },
    exposure: 1.04, shadows: [0.86, 0.99, 1.08], lights: [1.09, 1.01, 0.85], bloom: 0.34, haze: 1.2, sky: { low: [0.62, 0.4, 0.22], high: [0.12, 0.22, 0.42], cloudLow: [1.05, 0.7, 0.42], cloudHigh: [0.55, 0.5, 0.52], moon: { at: [-0.8, 0.24, 0.5], size: 0.05, hue: [3.4, 2.1, 1] } },
  },
  // Last Stop: tubes that have hummed for forty years, and signals at red.
  underground: {
    label: 'Under the city', background: 0x070a08, fog: { color: 0x1c241a, near: 9, far: 58 },
    hemi: { sky: 0xc4d49a, ground: 0x4a5a44, intensity: 1.4 }, key: { color: 0xe6f0b4, intensity: 2.9, from: [4, 17, 5], area: 15, depth: 44 }, rim: { color: 0xff5038, intensity: 1.5, from: [-10, 4, -7] },
    exposure: 1.1, shadows: [0.84, 1.02, 0.98], lights: [1.04, 1.05, 0.84], bloom: 0.42, sky: { low: [0.03, 0.04, 0.035], high: [0.008, 0.012, 0.011], cloudLow: [0.05, 0.06, 0.05], cloudHigh: [0.015, 0.02, 0.018] },
  },
  express: {
    label: 'Night train', background: 0x05080a, fog: { color: 0x141c1a, near: 12, far: 80 },
    hemi: { sky: 0xb2c8a4, ground: 0x54463a, intensity: 1.3 }, key: { color: 0xf0eab2, intensity: 2.7, from: [-4, 15, 4], area: 13, depth: 44 }, rim: { color: 0xff5a3c, intensity: 1.4, from: [8, 4, -9] },
    exposure: 1.12, shadows: [0.82, 1, 1.04], lights: [1.06, 1.04, 0.84], bloom: 0.44, sky: { low: [0.05, 0.065, 0.06], high: [0.01, 0.016, 0.018], cloudLow: [0.08, 0.1, 0.09], cloudHigh: [0.025, 0.035, 0.035] },
  },
  // Deadwood: fog the colour of slate, and work lamps like embers in it.
  pines: {
    label: 'Forest fog', background: 0x56666c, fog: { color: 0x56666c, near: 4, far: 30 },
    hemi: { sky: 0xb4cad4, ground: 0x4f5646, intensity: 1.5 }, key: { color: 0xdfeef4, intensity: 2.1, from: [-8, 18, -9], area: 16, depth: 54 }, rim: { color: 0xff8f45, intensity: 1.1, from: [12, 4, 8] },
    exposure: 1, shadows: [0.84, 0.99, 1.1], lights: [1.03, 1.01, 0.95], bloom: 0.36, haze: 1.5, sky: { low: [0.094, 0.133, 0.15], high: [0.13, 0.17, 0.19], cloudLow: [0.094, 0.133, 0.15], cloudHigh: [0.16, 0.2, 0.22] },
  },
  cabin: {
    label: 'By the stove', background: 0x120d0a, fog: { color: 0x2c2622, near: 11, far: 56 },
    hemi: { sky: 0x92aebc, ground: 0x8a5230, intensity: 1.3 }, key: { color: 0xffa658, intensity: 3.3, from: [6, 14, 5], area: 14, depth: 42 }, rim: { color: 0x7fb6cc, intensity: 1.6, from: [-9, 5, -7] },
    exposure: 1.1, shadows: [0.86, 0.96, 1.12], lights: [1.1, 0.99, 0.84], bloom: 0.42, sky: { low: [0.094, 0.133, 0.15], high: [0.13, 0.17, 0.19], cloudLow: [0.094, 0.133, 0.15], cloudHigh: [0.16, 0.2, 0.22] },
  },
  // Freight: sodium lamps on wet steel, and a sky the colour of deep water.
  storm: {
    label: 'Port in a storm', background: 0x0c181d, fog: { color: 0x142a31, near: 10, far: 74 },
    hemi: { sky: 0x6fa6b4, ground: 0x9a5a28, intensity: 1.3 }, key: { color: 0xffab58, intensity: 4.1, from: [10, 17, 9], area: 16, depth: 54 }, rim: { color: 0x6fd0e8, intensity: 1.9, from: [-13, 7, -10] },
    exposure: 1.12, shadows: [0.78, 1, 1.12], lights: [1.12, 0.99, 0.84], bloom: 0.46, haze: 1.5, sky: { low: [0.05, 0.095, 0.11], high: [0.012, 0.028, 0.038], cloudLow: [0.115, 0.15, 0.155], cloudHigh: [0.03, 0.055, 0.068] },
  },
  hold: {
    label: 'Below deck', background: 0x070d0f, fog: { color: 0x15282c, near: 9, far: 52 },
    hemi: { sky: 0x8fc0c8, ground: 0x7a4a26, intensity: 1.25 }, key: { color: 0xffb468, intensity: 3.5, from: [6, 16, 5], area: 15, depth: 44 }, rim: { color: 0x58d2e6, intensity: 1.8, from: [-10, 5, -8] },
    exposure: 1.12, shadows: [0.78, 1, 1.1], lights: [1.1, 1, 0.86], bloom: 0.46, haze: 1.35, sky: { low: [0.05, 0.095, 0.11], high: [0.012, 0.028, 0.038], cloudLow: [0.115, 0.15, 0.155], cloudHigh: [0.03, 0.055, 0.068] },
  },
};
