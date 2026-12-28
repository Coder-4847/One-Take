import type { Piece, StageData, Vec3 } from './stageTypes';

/** One house: x and z from, x and z to, and the height of its roof. */
export interface Building {
  id: string;
  box: [number, number, number, number];
  height: number;
  wall: 'brick' | 'plaster' | 'concrete';
  color: number;
  /** Rows and columns are worked out from the size. `lit` is the share of windows with someone home. */
  lit: number;
  /** Height the windows start at, for towers that stand over a roof. */
  roof: 'tar' | 'concrete';
}

export const BUILDINGS: Building[] = [
  { id: 'A', box: [-17, 24, -6, 43], height: 8, wall: 'brick', color: 0x7a4034, lit: 0.42, roof: 'tar' },
  { id: 'B', box: [-17, 6, -6, 20.4], height: 7.2, wall: 'plaster', color: 0x3f6a6b, lit: 0.36, roof: 'concrete' },
  { id: 'C', box: [-17, -8, -6, 6], height: 9.5, wall: 'concrete', color: 0x6b6660, lit: 0.45, roof: 'tar' },
  { id: 'D', box: [-17, -31, -6, -16], height: 8.6, wall: 'brick', color: 0x6d4a38, lit: 0.4, roof: 'concrete' },
  { id: 'E', box: [6, 0, 17, 10], height: 4.6, wall: 'plaster', color: 0x8a5a3c, lit: 0.5, roof: 'concrete' },
  { id: 'F', box: [6, 10, 17, 21], height: 8.3, wall: 'brick', color: 0x7d3f35, lit: 0.42, roof: 'tar' },
  { id: 'G', box: [5, 28, 15.6, 43], height: 8.6, wall: 'concrete', color: 0x5f6468, lit: 0.45, roof: 'concrete' },
  // Towers: walls to run along.
  { id: 'T1', box: [-23, -19, -17, 10], height: 19, wall: 'concrete', color: 0x565c63, lit: 0.34, roof: 'tar' },
  { id: 'T2', box: [15.6, 21, 23, 43], height: 18, wall: 'plaster', color: 0x47555f, lit: 0.36, roof: 'tar' },
  // Behind the route.
  { id: 'U1', box: [-23, 10, -17.2, 43], height: 14, wall: 'plaster', color: 0x5c4a4e, lit: 0.36, roof: 'tar' },
  { id: 'U2', box: [-23, -44, -6, -33.5], height: 15, wall: 'concrete', color: 0x4c5358, lit: 0.36, roof: 'tar' },
  { id: 'U3', box: [6, -44, 23, -9.5], height: 13, wall: 'brick', color: 0x5d3a33, lit: 0.42, roof: 'tar' },
  { id: 'U4', box: [17.2, -9.5, 23, 21], height: 15.5, wall: 'concrete', color: 0x50565c, lit: 0.36, roof: 'tar' },
];
const roof = (id: string) => BUILDINGS.find((b) => b.id === id)!.height;
const [A, B, C, D, E, F, G] = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map(roof);

const K = { brick: 0x6e3a30, cap: 0x8b8780, steel: 0x707b80, dark: 0x363d42, rust: 0x7a4b34, green: 0x3e6058, red: 0x9a3226, wood: 0x6b4a32, cream: 0xb9aa8c };

/** A raised edge. Low enough to step over, high enough to read as the end of the roof. */
const edge = (x0: number, z0: number, x1: number, z1: number, y: number): Piece => ({
  kind: 'box', at: [(x0 + x1) / 2, y, (z0 + z1) / 2], size: [Math.max(Math.abs(x1 - x0), 0.28), 0.26, Math.max(Math.abs(z1 - z0), 0.28)], color: K.cap, surface: 'concrete',
});
const box = (at: Vec3, size: Vec3, color: number, surface: 'metal' | 'concrete' | 'brick' | 'wood' | 'plaster' = 'metal', more: object = {}): Piece => ({ kind: 'box', at, size, color, surface, ...more });

/** An air conditioner on feet. */
const unit = (x: number, y: number, z: number, w = 1.5, l = 1.1, h = 1.05): Piece[] => [
  box([x, y + 0.12, z], [w, h - 0.12, l], K.steel),
  box([x, y, z], [w * 0.8, 0.12, l * 0.7], K.dark, 'metal', { ghost: true }),
];
/** The little house around a stairway. */
const hut = (x: number, y: number, z: number, w: number, l: number, h: number, color: number): Piece[] => [
  box([x, y, z], [w, h, l], color, 'brick'),
  box([x, y + h, z], [w + 0.3, 0.12, l + 0.3], K.cap, 'concrete'),
];
/** A big duct across the whole roof with room for a slide below. */
const duct = (x0: number, x1: number, y: number, z: number): Piece[] => [
  box([(x0 + x1) / 2, y + 1.08, z], [x1 - x0, 1.35, 1.15], K.steel, 'metal', { slender: true }),
  ...[0.02, 0.34, 0.66, 0.98].map((t) => box([x0 + (x1 - x0) * t, y + 1.05, z], [0.09, 1.42, 1.22], K.dark, 'metal', { ghost: true })),
  ...[0.02, 0.24, 0.98].map((t) => box([x0 + (x1 - x0) * t, y, z], [0.14, 1.08, 0.7], K.dark, 'metal', { slender: true })),
];

/** Rows of laundry, tanks and vents sit beside the line, never in it. */
const pieces: Piece[] = [
  ...BUILDINGS.map((b): Piece => ({ kind: 'box', at: [(b.box[0] + b.box[2]) / 2, 0, (b.box[1] + b.box[3]) / 2], size: [b.box[2] - b.box[0], b.height, b.box[3] - b.box[1]], color: 0, hidden: true })),

  // A: warm-up. A wall to vault, a duct to slide under, a jump.
  edge(-6.14, 24.3, -6.14, 43, A), edge(-17, 24.14, -13.6, 24.14, A), edge(-9.4, 24.14, -6, 24.14, A),
  box([-11.5, A, 36.2], [11, 0.98, 0.42], K.brick, 'brick', { slender: true }),
  box([-11.5, A + 0.98, 36.2], [11, 0.07, 0.54], K.cap, 'concrete', { slender: true }),
  ...duct(-17, -6, A, 30.6),
  ...unit(-15.8, A, 40.6), ...unit(-15.8, A, 38.7),
  ...hut(-7.9, A, 40.9, 2.6, 2.8, 2.4, K.brick),
  ...unit(-7.4, A, 33.6, 1.1, 1.1, 0.9),

  // B: the first fight, with the wall of C behind it.
  edge(-6.14, 6, -6.14, 20.4, B), edge(-17, 20.26, -14.4, 20.26, B), edge(-8.6, 20.26, -6, 20.26, B),
  ...unit(-15.9, B, 17.6), ...unit(-15.9, B, 15.8),
  box([-7.2, B, 18.6], [1.4, 0.9, 1.4], K.wood, 'wood'),
  { kind: 'pillar', at: [-7.3, B + 0.5, 8], radius: 0.8, height: 1.7, color: K.rust, sides: 14, surface: 'metal' },
  ...[-0.55, 0.55].flatMap((x) => [-0.55, 0.55].map((z): Piece => box([-7.3 + x, B, 8 + z], [0.1, 0.5, 0.1], K.dark))),

  // C: pipes to clear at speed, then the run along the tower.
  edge(-6.14, -8, -6.14, 6, C), edge(-13.4, -7.86, -6, -7.86, C),
  box([-10.8, C + 0.28, 1.4], [9.4, 0.34, 0.34], K.rust),
  box([-10.8, C + 0.5, 1.4], [9.4, 0.3, 0.3], K.green),
  ...[-15, -12.2, -9.4, -6.6].map((x) => box([x, C, 1.4], [0.12, 0.8, 0.5], K.dark)),
  ...hut(-7.8, C, -2.6, 2.6, 3, 2.5, 0x5f5a54),
  ...unit(-7.4, C, 4.6, 1.3, 1.1, 0.95),

  // D: the second fight, and the line down to the market.
  edge(-17, -30.86, -6, -30.86, D), edge(-6.14, -31, -6.14, -24.4, D), edge(-6.14, -20, -6.14, -16, D), edge(-12.6, -16.14, -6, -16.14, D),
  ...unit(-15.9, D, -28.6), ...unit(-14, D, -29.5, 1.1, 1.5), ...hut(-7.7, D, -28.8, 2.6, 2.6, 2.4, K.brick),
  box([-6.5, D, -22.9], [0.18, 2.5, 0.18], K.dark, 'metal', { slender: true }), box([-6.5, D, -21.1], [0.18, 2.5, 0.18], K.dark, 'metal', { slender: true }), box([-6.5, D + 2.42, -22], [0.2, 0.18, 2], K.dark, 'metal', { ghost: true }),

  // E: landing.
  edge(6.14, 0, 6.14, 10, E), edge(16.86, 0, 16.86, 10, E),
  ...unit(15.5, E, 1.6), ...unit(15.5, E, 3.4), box([7.3, E, 8.9], [1.5, 1.05, 1.3], K.wood, 'wood'),
  box([8.6, 0, 1.4], [0.1, E + 2.75, 0.1], K.dark, 'metal', { ghost: true }),

  // F: the third fight.
  edge(6.14, 10, 6.14, 21, F), edge(6, 20.86, 12.4, 20.86, F), edge(16.86, 10, 16.86, 21, F),
  ...unit(7.4, F, 19, 1.3, 1.3), box([15.9, F, 11.4], [1.3, 0.95, 1.3], K.wood, 'wood'),

  // G: the last one, under the water tower.
  edge(5.14, 28, 5.14, 43, G), edge(5, 42.86, 15.6, 42.86, G), edge(5, 28.14, 11.2, 28.14, G),
  ...unit(6.4, G, 41.4), ...unit(14.5, G, 41.6, 1.4, 1.4),
  ...[[6, 30.2], [8, 30.2], [6, 32.2], [8, 32.2]].map(([x, z]) => box([x, G, z], [0.16, 2.6, 0.16], K.dark, 'metal', { slender: true })),
  { kind: 'pillar', at: [7, G + 2.6, 31.2], radius: 1.45, height: 2.5, color: K.wood, sides: 18, surface: 'wood' },
];

export const ROOFTOPS: StageData = {
  name: 'Market rooftops',
  shell: 'roofs',
  spawn: { at: [-11.5, A, 39], facing: 180 },
  titleSide: 1.02,
  opponent: { at: [-11.5, B, 10.6], facing: 0 },
  bounds: { halfX: 23.5, halfZ: 44.5, height: 30 },
  pit: 3.2,
  posts: [
    { at: [-11.5, B, 10.4], facing: 0, area: [-16.4, 7, -7, 16.6] },
    { at: [-11, D, -25.4], facing: 0, area: [-16.4, -29.8, -7, -17.2], men: 2 },
    { at: [11.2, F, 16.4], facing: 180, area: [6.8, 12, 16.2, 19.6], men: 2 },
    { at: [11, G, 37.6], facing: 180, area: [5.8, 30, 14.8, 42.2], men: 3 },
  ],
  zips: [{ from: [-6.5, D + 2.3, -22], to: [8.6, E + 2.7, 1.4] }],
  pieces,
  props: [
    { at: [-14.6, B, 12], size: [0.6, 0.45, 0.6], turn: 20, look: 'carton' }, { at: [-14.4, B, 13], size: [0.5, 0.4, 0.5], turn: 60, look: 'carton' },
    { at: [-9, D, -29.6], size: [0.6, 0.5, 0.5], turn: 12, look: 'carton' }, { at: [13.8, F, 12.6], size: [0.38, 0.5, 0.38], turn: 5, look: 'stool' },
    { at: [13, G, 40.6], size: [0.38, 0.5, 0.38], turn: 40, look: 'stool' }, { at: [11.6, G, 41.6], size: [0.38, 0.5, 0.38], turn: 10, look: 'stool' },
  ],
  items: [
    { kind: 'bottle', at: [-7.2, B + 0.9, 18.6], turn: 30 }, { kind: 'bottle', at: [-10.4, D, -28.6], turn: 80 },
    { kind: 'shuriken', at: [-11, A, 34.6], turn: 15 }, { kind: 'katana', at: [-9.6, D, -18.6], turn: 70 }, { kind: 'laserpistol', at: [15.7, F + 0.95, 11.7], turn: 200 },
    { kind: 'pistol', at: [7.3, E + 1.05, 8.9], turn: 40 }, { kind: 'bottle', at: [15.9, F + 0.95, 11.4], turn: 10 }, { kind: 'bottle', at: [13.4, G, 41.8], turn: 100 },
  ],
  labels: [],
  tape: [],
  mood: {
    background: 0x0b1020,
    fog: { color: 0x231f38, near: 16, far: 104 },
    hemi: { sky: 0x7f93c8, ground: 0xb0583a, intensity: 1.25 },
    key: { color: 0xa9c0ff, intensity: 2.6, from: [-13, 24, 15], area: 19, depth: 64 },
    rim: { color: 0xff7f8e, intensity: 1, from: [16, 5, -10] },
    lamps: [
      { at: [-7.9, A + 2.3, 38.9], color: 0xffb06a, intensity: 16, distance: 9 },
      { at: [-12, A + 3.1, 29.2], color: 0xff3d6e, intensity: 16, distance: 10 },
      { at: [-15.9, B + 3.2, 12.4], color: 0x2fe0e8, intensity: 20, distance: 11 },
      { at: [-8, B + 2.8, 8.6], color: 0xffa552, intensity: 14, distance: 9 },
      { at: [-7.8, C + 2.5, -0.6], color: 0xffb06a, intensity: 14, distance: 9 },
      { at: [-16.4, C + 2.6, -11.5], color: 0xff3d6e, intensity: 26, distance: 12 },
      { at: [-15.6, D + 3, -21], color: 0x7dffb0, intensity: 15, distance: 10 },
      { at: [-7.7, D + 2.7, -26.6], color: 0xffa552, intensity: 16, distance: 10 },
      { at: [0, 5.2, -12], color: 0xffa040, intensity: 26, distance: 15 },
      { at: [0, 5.2, 6], color: 0xff7a3a, intensity: 26, distance: 15 },
      { at: [15.9, E + 3, 5], color: 0xff9a3d, intensity: 17, distance: 10 },
      { at: [16, F + 3, 15.6], color: 0x2fe0e8, intensity: 20, distance: 11 },
      { at: [14.9, F + 3.4, 25], color: 0xff3d6e, intensity: 26, distance: 12 },
      { at: [14.8, G + 3.6, 35], color: 0xffb347, intensity: 24, distance: 13 },
      { at: [6.5, G + 2.2, 34.6], color: 0x6fa8ff, intensity: 12, distance: 9 },
    ],
    exposure: 1.2,
    shadows: [0.84, 0.94, 1.18],
    lights: [1.08, 0.99, 0.9],
    bloom: 0.5,
    roaming: true,
  },
};

