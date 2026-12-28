import type { BoneName } from '../anim/skeleton';

/**
 * Moves for two bodies, planned together like a film stunt. Both clips share one clock. Positions
 * are metres from where he stood when it began: x to her left, z away from her at the start.
 */
export type Hand = 'handL' | 'handR';
export type StrikeLimb = Hand | 'footL' | 'footR' | 'elbowL' | 'elbowR' | 'kneeL' | 'kneeR';

/** Seconds, x, z, and facing in degrees, where 0 is the direction she looked at the start. */
export type TrackKey = [t: number, x: number, z: number, facing: number];

export interface Beat {
  t: number;
  /** hit: a blow. shot: fires her gun. release: he leaves her hands as a falling body. */
  kind: 'hit' | 'shot' | 'release';
  /** Where on him it lands. */
  at: BoneName;
  damage: number;
  /** Seconds of hit-stop, and slow motion after it. */
  stop: number;
  slow?: number;
  limb?: StrikeLimb;
  /** Flight on release in m/s: to her left at the start, up, and away from her. Then tumbling in radians per second. */
  fling?: [number, number, number];
  spin?: number;
}

/** Her hand holds on to a part of him, by her own bones, however the bodies move. */
export interface Grip {
  hand: Hand;
  on: BoneName;
  from: number;
  to: number;
  /** Offset from the joint in his space: his left, up, forward. */
  offset?: [number, number, number];
}

export interface Duet {
  label: string;
  mara: { clip: string; track: TrackKey[] };
  thug: { clip: string; track: TrackKey[] };
  beats: Beat[];
  grips: Grip[];
  finisher: boolean;
  /** Only with rounds left. */
  gun?: boolean;
  /** Made with what is in her right hand, so it is never mirrored. */
  armed?: boolean;
  /** Needs this next to him. The move is turned that way, with the thing `at` metres behind where he stood. */
  needs?: Place;
  at?: number;
  /** Seconds they take to get from where they are into the move. */
  join?: number;
}
/** What the surroundings offer for a finisher. */
export type Place = 'wall' | 'table' | 'edge';

export type DuetName = 'over' | 'hip' | 'knees' | 'finale' | 'lock' | 'gun' | 'exit' | 'cut' | 'club' | 'wall' | 'table' | 'ledge' | 'ram';

const OVER: Omit<Duet, 'finisher' | 'label'> = {
  mara: {
    clip: 'overMara',
    track: [[0, 0, -1, 0], [0.22, 0, -0.86, 0], [0.32, -0.02, -0.82, 0], [0.5, -0.6, -0.3, -88], [0.58, -0.5, -0.18, -90], [0.67, -0.22, -0.16, -90], [0.75, 0.06, -0.16, -90], [0.83, 0.32, -0.16, -90], [0.91, 0.54, -0.16, -90], [1.0, 0.68, -0.16, -90], [1.12, 0.7, -0.14, -88], [1.32, 0.68, -0.08, -40], [1.54, 0.66, -0.02, 66], [1.75, 0.68, 0.02, 86], [2.15, 0.7, 0.02, 90]],
  },
  thug: {
    clip: 'overThug',
    track: [[0, 0, 0, 180], [0.22, 0, 0, 180], [0.42, 0, 0.12, 180], [1.1, 0, 0.12, 182], [1.32, 0.24, 0.42, 220], [1.54, 1.24, 0.34, 330], [1.7, 1.7, 0.2, 350]],
  },
  beats: [
    { t: 0.22, kind: 'hit', at: 'hips', damage: 12, stop: 0.13, limb: 'footR' },
    { t: 0.74, kind: 'hit', at: 'spine', damage: 3, stop: 0.02 },
    { t: 1.54, kind: 'release', at: 'chest', damage: 16, stop: 0.03, slow: 0.2, fling: [5, 2.7, -0.9], spin: 7 },
  ],
  grips: [
    { hand: 'handL', on: 'neck', from: 1.04, to: 1.52, offset: [0, 0.02, -0.08] },
    { hand: 'handR', on: 'spine', from: 1.04, to: 1.54, offset: [0, 0, -0.12] },
  ],
};

export const DUETS: Record<DuetName, Duet> = {
  over: { label: 'Over the top', finisher: false, ...OVER },
  exit: { label: 'Big exit', finisher: true, ...OVER },
  hip: {
    label: 'Hip throw', finisher: false,
    mara: { clip: 'hipMara', track: [[0, 0, -0.95, 0], [0.13, 0, -0.68, 0], [0.26, 0.08, -0.5, 80], [0.42, 0, -0.36, 176], [0.7, 0, -0.38, 184], [1.36, 0, -0.42, 184]] },
    thug: { clip: 'hipThug', track: [[0, 0, 0, 180], [0.26, 0, -0.02, 180], [0.42, 0, -0.12, 180], [0.56, 0, -0.32, 180], [0.74, 0, -0.78, 180], [0.9, 0, -0.95, 180]] },
    beats: [{ t: 0.74, kind: 'release', at: 'chest', damage: 26, stop: 0.03, fling: [0, -3.4, -2.6], spin: 5 }],
    grips: [
      { hand: 'handL', on: 'handR', from: 0.12, to: 0.7 },
      { hand: 'handR', on: 'neck', from: 0.12, to: 0.66, offset: [0, 0, -0.07] },
    ],
  },
  knees: {
    label: 'Clinch', finisher: false,
    mara: { clip: 'kneesMara', track: [[0, 0, -0.95, 0], [0.12, 0, -0.66, 0], [0.36, 0, -0.56, 0], [0.75, 0, -0.52, 0], [0.92, 0, -0.74, 0], [1.02, 0, -0.84, 0], [1.6, 0, -0.86, 0]] },
    thug: { clip: 'kneesThug', track: [[0, 0, 0, 180], [0.38, 0, 0, 180], [0.44, 0, 0.08, 180], [0.68, 0, 0.06, 180], [0.76, 0, 0.14, 180], [1.02, 0, 0.18, 180], [1.25, 0, 0.18, 180]] },
    beats: [
      { t: 0.36, kind: 'hit', at: 'spine', damage: 9, stop: 0.09, limb: 'kneeR' },
      { t: 0.68, kind: 'hit', at: 'head', damage: 11, stop: 0.12, limb: 'kneeR' },
      { t: 1.01, kind: 'release', at: 'chest', damage: 10, stop: 0.1, limb: 'footR', fling: [0, 2.4, 5.2], spin: -3 },
    ],
    grips: [
      { hand: 'handL', on: 'head', from: 0.1, to: 0.7, offset: [-0.09, 0.02, -0.08] },
      { hand: 'handR', on: 'head', from: 0.1, to: 0.7, offset: [0.09, 0.02, -0.08] },
    ],
  },
  finale: {
    label: 'Last word', finisher: true,
    mara: { clip: 'finaleMara', track: [[0, 0, -0.95, 0], [0.12, 0, -0.72, 0], [0.23, 0, -0.54, 0], [0.42, 0, -0.56, 0], [0.53, 0, -0.58, 0], [0.72, 0, -0.66, 0], [0.84, 0, -0.62, 0], [1.06, 0, -0.68, 0], [1.27, 0, -0.66, 0], [1.88, 0, -0.68, 0]] },
    thug: { clip: 'finaleThug', track: [[0, 0, 0, 180], [0.23, 0, 0, 180], [0.3, 0.02, 0.06, 180], [0.53, 0, 0.05, 180], [0.6, 0, 0.13, 180], [0.84, 0, 0.1, 180], [0.94, 0, 0.18, 180], [1.27, 0, 0.2, 180], [1.5, 0, 0.2, 180]] },
    beats: [
      { t: 0.23, kind: 'hit', at: 'head', damage: 10, stop: 0.09, limb: 'elbowR' },
      { t: 0.53, kind: 'hit', at: 'spine', damage: 10, stop: 0.09, limb: 'kneeR' },
      { t: 0.84, kind: 'hit', at: 'head', damage: 12, stop: 0.12, limb: 'handR' },
      { t: 1.27, kind: 'release', at: 'chest', damage: 99, stop: 0.2, slow: 0.9, limb: 'footR', fling: [0.6, 3.4, 6.4], spin: -7 },
    ],
    grips: [{ hand: 'handL', on: 'handR', from: 0.09, to: 0.4 }],
  },
  lock: {
    label: 'Broken wing', finisher: true,
    mara: { clip: 'lockMara', track: [[0, 0, -0.95, 0], [0.13, 0, -0.8, 0], [0.31, 0.06, -0.82, 0], [0.53, 0.06, -0.86, 0], [0.9, 0.02, -0.86, 0], [1.08, 0, -1, 0], [1.31, 0, -0.92, 0], [2.05, 0, -0.98, 0]] },
    thug: { clip: 'lockThug', track: [[0, 0, 0, 180], [0.31, 0, 0, 180], [0.53, 0, 0, 180], [0.78, 0.02, 0.04, 180], [1.55, 0.02, 0.04, 180]] },
    beats: [
      { t: 0.3, kind: 'hit', at: 'elbowR', damage: 8, stop: 0.07 },
      { t: 0.53, kind: 'hit', at: 'shinL', damage: 10, stop: 0.1, limb: 'footR' },
      { t: 1.31, kind: 'release', at: 'head', damage: 99, stop: 0.2, slow: 0.75, limb: 'footR', fling: [0, -2.6, -1], spin: 5 },
    ],
    grips: [
      { hand: 'handL', on: 'handR', from: 0.09, to: 0.92 },
      { hand: 'handR', on: 'elbowR', from: 0.12, to: 0.44, offset: [0, -0.05, 0] },
    ],
  },
  cut: {
    label: 'One cut', finisher: true, armed: true,
    mara: { clip: 'cutMara', track: [[0, 0, -1.15, 0], [0.14, 0.02, -1.24, 0], [0.32, 0.1, -1.2, 0], [0.42, 0.34, -0.42, 0], [0.5, 0.42, 0.42, 0], [0.62, 0.4, 0.98, 0], [0.9, 0.36, 1.2, 0], [1.5, 0.34, 1.28, 0], [2.0, 0.34, 1.3, -40], [2.5, 0.32, 1.3, -120]] },
    thug: { clip: 'cutThug', track: [[0, 0, 0, 180], [0.42, 0, 0, 180], [0.52, -0.04, -0.03, 186], [1.2, -0.05, -0.03, 188], [1.6, -0.05, -0.05, 188], [2.0, -0.05, -0.08, 188]] },
    beats: [
      { t: 0.43, kind: 'hit', at: 'spine', damage: 40, stop: 0.2, slow: 0.45 },
      { t: 1.62, kind: 'release', at: 'chest', damage: 99, stop: 0.02, fling: [-0.3, 0.1, -0.9], spin: 1.2 },
    ],
    grips: [],
  },
  club: {
    label: 'Home run', finisher: true, armed: true,
    mara: { clip: 'clubMara', track: [[0, 0, -1.1, 0], [0.12, 0, -1.08, 0], [0.22, 0, -0.92, 0], [0.42, 0.04, -0.94, 0], [0.54, 0.08, -0.9, 0], [0.86, 0.02, -1.12, 0], [1.04, 0, -1.16, 0], [1.17, 0, -0.94, 0], [1.5, 0, -0.92, 0], [2.1, 0, -0.98, 0]] },
    thug: { clip: 'clubThug', track: [[0, 0, 0, 180], [0.22, 0, 0, 180], [0.32, 0, 0.1, 180], [0.54, 0, 0.08, 180], [0.62, 0.04, 0.06, 174], [1.17, 0.02, 0.06, 180], [1.6, 0, 0.08, 180]] },
    beats: [
      { t: 0.22, kind: 'hit', at: 'spine', damage: 12, stop: 0.1 },
      { t: 0.54, kind: 'hit', at: 'shinL', damage: 10, stop: 0.1 },
      { t: 1.17, kind: 'release', at: 'head', damage: 99, stop: 0.22, slow: 0.95, fling: [3.6, 3.4, 5.4], spin: -8 },
    ],
    grips: [],
  },
  wall: {
    label: 'Into the wall', finisher: true, needs: 'wall', at: 1.18, join: 0.3,
    mara: { clip: 'wallMara', track: [[0, 0, -0.95, 0], [0.16, 0, -0.64, 0], [0.32, 0, -0.42, 0], [0.54, 0, 0.18, 0], [0.7, 0, 0.16, 0], [0.86, 0, 0.26, 0], [1.02, 0, 0.12, 0], [1.2, 0.02, 0.24, 0], [1.5, 0.08, 0.16, 0], [2.1, 0.14, -0.06, 14]] },
    thug: { clip: 'wallThug', track: [[0, 0, 0, 180], [0.16, 0, 0.02, 180], [0.32, 0, 0.2, 180], [0.54, 0, 0.84, 180], [0.86, 0, 0.82, 180], [1.2, 0, 0.84, 180], [1.5, 0, 0.84, 180]] },
    beats: [
      { t: 0.54, kind: 'hit', at: 'chest', damage: 14, stop: 0.13 },
      { t: 0.86, kind: 'hit', at: 'spine', damage: 10, stop: 0.1, limb: 'kneeR' },
      { t: 1.2, kind: 'release', at: 'head', damage: 99, stop: 0.2, slow: 0.9, limb: 'elbowR', fling: [0.5, 0.4, -0.9], spin: 1.5 },
    ],
    grips: [
      { hand: 'handL', on: 'chest', from: 0.14, to: 0.98, offset: [-0.09, 0.1, 0.12] },
      { hand: 'handR', on: 'chest', from: 0.14, to: 0.92, offset: [0.09, 0.1, 0.12] },
    ],
  },
  table: {
    label: 'Through the table', finisher: true, needs: 'table', at: 0.85, join: 0.3,
    mara: { clip: 'tableMara', track: [[0, 0, -0.95, 0], [0.2, 0, -0.5, 0], [0.38, 0, -0.38, 0], [0.62, 0, -0.22, 0], [0.86, 0, 0.12, 0], [1.1, 0, 0.2, 0], [1.4, 0, 0.14, 0], [2.0, 0, 0.02, 0]] },
    thug: { clip: 'tableThug', track: [[0, 0, 0, 180], [0.2, 0, 0.02, 180], [0.38, 0, 0.04, 180], [0.62, 0, 0.16, 180], [0.86, 0, 0.5, 180], [1.2, 0, 0.5, 180]] },
    beats: [
      { t: 0.2, kind: 'hit', at: 'spine', damage: 8, stop: 0.07 },
      { t: 0.86, kind: 'release', at: 'chest', damage: 99, stop: 0.16, slow: 0.95, fling: [0, -4.6, 3.2], spin: 0 },
    ],
    grips: [
      { hand: 'handL', on: 'chest', from: 0.12, to: 0.88, offset: [-0.08, 0.08, 0.1] },
      { hand: 'handR', on: 'hips', from: 0.2, to: 0.86, offset: [0.02, -0.05, 0.12] },
    ],
  },
  ledge: {
    label: 'Mind the gap', finisher: true, needs: 'edge', at: 1.5, join: 0.3,
    mara: { clip: 'ledgeMara', track: [[0, 0, -0.95, 0], [0.14, 0, -0.86, 0], [0.26, 0, -0.8, 0], [0.42, 0, -0.62, 0], [0.58, 0, -0.4, 0], [0.9, 0, -0.34, 0], [1.16, 0, -0.16, 0], [1.5, 0, -0.18, 0], [2.1, 0, -0.3, 0]] },
    thug: { clip: 'ledgeThug', track: [[0, 0, 0, 180], [0.26, 0, 0, 180], [0.42, 0, 0.04, 180], [0.58, 0, 0.16, 180], [0.76, 0, 0.6, 180], [1.16, 0, 0.72, 180], [1.5, 0, 0.72, 180]] },
    beats: [
      { t: 0.26, kind: 'hit', at: 'shinL', damage: 9, stop: 0.09, limb: 'footR' },
      { t: 0.58, kind: 'hit', at: 'head', damage: 11, stop: 0.12, limb: 'handR' },
      { t: 1.16, kind: 'release', at: 'chest', damage: 99, stop: 0.2, slow: 1.05, limb: 'footR', fling: [0, 3, 6.6], spin: -3 },
    ],
    grips: [],
  },
  ram: {
    label: 'Riot act', finisher: true, armed: true,
    mara: { clip: 'ramMara', track: [[0, 0, -1.05, 0], [0.12, 0, -1.04, 0], [0.22, 0, -0.8, 0], [0.42, 0, -0.84, 0], [0.54, 0, -0.76, 0], [0.86, 0, -0.98, 0], [1.17, 0, -0.74, 0], [1.5, 0, -0.76, 0], [2.1, 0, -0.86, 0]] },
    thug: { clip: 'clubThug', track: [[0, 0, 0, 180], [0.22, 0, 0, 180], [0.32, 0, 0.12, 180], [0.54, 0, 0.1, 180], [0.62, 0.02, 0.08, 176], [1.17, 0, 0.08, 180], [1.6, 0, 0.1, 180]] },
    beats: [
      { t: 0.22, kind: 'hit', at: 'spine', damage: 12, stop: 0.11 },
      { t: 0.54, kind: 'hit', at: 'shinL', damage: 12, stop: 0.11 },
      { t: 1.17, kind: 'release', at: 'head', damage: 99, stop: 0.22, slow: 0.95, fling: [-1.4, 4, 4.8], spin: -7 },
    ],
    grips: [],
  },
  gun: {
    label: 'Close-up', finisher: true, gun: true,
    mara: { clip: 'gunMara', track: [[0, 0, -0.95, 0], [0.14, 0, -0.72, 0], [0.42, 0, -0.72, 0], [0.6, -0.56, -0.5, 48], [0.76, -0.78, -0.06, 92], [1.0, -0.8, 0.02, 90], [1.22, -0.92, 0.02, 90], [1.44, -1.2, 0.02, 90], [2.1, -1.25, 0.02, 90]] },
    thug: { clip: 'gunThug', track: [[0, 0, 0, 180], [0.27, 0, 0, 180], [0.36, 0, 0.1, 180], [0.62, 0, 0.08, 200], [0.98, 0, 0.04, 262], [1.22, 0, 0.04, 270], [1.34, 0.32, 0.04, 270], [1.6, 0.6, 0.04, 270]] },
    beats: [
      { t: 0.28, kind: 'shot', at: 'spine', damage: 14, stop: 0.07 },
      { t: 0.76, kind: 'shot', at: 'shinL', damage: 12, stop: 0.07 },
      { t: 1.22, kind: 'hit', at: 'chest', damage: 10, stop: 0.1, limb: 'footR' },
      { t: 1.56, kind: 'shot', at: 'chest', damage: 0, stop: 0.05 },
      { t: 1.57, kind: 'release', at: 'chest', damage: 99, stop: 0.12, slow: 0.8, fling: [4.6, 2.2, 0], spin: -6 },
    ],
    grips: [{ hand: 'handL', on: 'neck', from: 0.12, to: 1.02, offset: [0, 0, -0.07] }],
  },
};

/** Position and facing along a track, moving through its keys without stopping at them. */
export function sampleTrack(track: TrackKey[], t: number) {
  const n = track.length;
  let i = 0;
  while (i < n - 2 && track[i + 1][0] <= t) i++;
  const a = track[i], b = track[i + 1];
  const h = b[0] - a[0], s = Math.min(Math.max((t - a[0]) / h, 0), 1);
  const slope = (k: number, c: 1 | 2 | 3) => {
    if (k <= 0 || k >= n - 1) return 0;
    const p = (track[k][c] - track[k - 1][c]) / (track[k][0] - track[k - 1][0]);
    const q = (track[k + 1][c] - track[k][c]) / (track[k + 1][0] - track[k][0]);
    // No overshoot: a turning point is a standstill, otherwise the gentler of the two wins.
    return p * q <= 0 ? 0 : (2 * p * q) / (p + q);
  };
  const s2 = s * s, s3 = s2 * s;
  const at = (c: 1 | 2 | 3) =>
    (2 * s3 - 3 * s2 + 1) * a[c] + (s3 - 2 * s2 + s) * h * slope(i, c) + (3 * s2 - 2 * s3) * b[c] + (s3 - s2) * h * slope(i + 1, c);
  return { x: at(1), z: at(2), facing: (at(3) * Math.PI) / 180 };
}
