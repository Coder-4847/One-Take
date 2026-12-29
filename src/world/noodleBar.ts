import type { Breakable, Piece, StageData, Vec3 } from './stageTypes';

const C = {
  wood: 0x6b3d26, woodDark: 0x3a2119, woodLight: 0x96603a, tile: 0x7d2f26, tileDark: 0x54211d,
  steel: 0x707b80, steelDark: 0x343b40, black: 0x17181b, cream: 0xd8c39a, teal: 0x23565a, red: 0xa62c20,
};
/** Half the width and depth of the room between the walls you see. The alcoves behind the doors lie outside it. */
export const ROOM = { x: 8, z: 6.5, height: 3.9 };
const COUNTER = { front: -3.35, back: -4.05, right: 2.6, height: 1.06 };

const counter: Piece[] = [
  { kind: 'box', at: [-2.7, 0, -3.72], size: [10.6, COUNTER.height - 0.06, 0.56], color: C.tile, surface: 'tile' },
  { kind: 'box', at: [-2.7, COUNTER.height - 0.06, -3.7], size: [10.75, 0.06, 0.78], color: C.woodLight, surface: 'wood' },
  { kind: 'box', at: [2.32, 0, -5.28], size: [0.56, COUNTER.height - 0.06, 2.6], color: C.tile, surface: 'tile' },
  { kind: 'box', at: [2.32, COUNTER.height - 0.06, -5.28], size: [0.78, 0.06, 2.6], color: C.woodLight, surface: 'wood' },
  { kind: 'box', at: [-2.7, 0.12, -3.42], size: [10.4, 0.05, 0.05], color: C.steel, surface: 'metal', ghost: true },
  // Nobody climbs into the kitchen.
  { kind: 'box', at: [-2.7, COUNTER.height, -3.95], size: [10.6, 3, 0.1], color: 0, hidden: true },
  { kind: 'box', at: [2.2, COUNTER.height, -5.28], size: [0.1, 3, 2.6], color: 0, hidden: true },
  // Beam over the counter that the menu boards hang from.
  { kind: 'box', at: [-2.7, 3.05, -3.75], size: [10.6, 0.16, 0.14], color: C.woodDark, surface: 'wood', ghost: true },
  { kind: 'box', at: [2.55, 0, -3.42], size: [0.16, 3.9, 0.16], color: C.woodDark, surface: 'wood' },
];

const kitchen: Piece[] = [
  { kind: 'box', at: [-2.7, 0, -6.1], size: [10.4, 0.9, 0.7], color: C.steel, surface: 'metal' },
  { kind: 'box', at: [-2.7, 0.9, -6.12], size: [10.4, 0.05, 0.74], color: C.steelDark, surface: 'metal' },
  // Hood and duct.
  { kind: 'box', at: [-4.6, 2.05, -5.95], size: [3.4, 0.4, 1.0], color: C.steel, surface: 'metal', ghost: true },
  { kind: 'box', at: [-4.6, 2.45, -6.1], size: [1.0, 1.5, 0.6], color: C.steelDark, surface: 'metal', ghost: true },
  ...[-5.7, -4.6, -3.5].map((x): Piece => ({ kind: 'pillar', at: [x, 0.95, -6.0], radius: 0.24, height: 0.42, color: C.steelDark, sides: 12 })),
  ...[1.55, 1.95, 2.35].map((y): Piece => ({ kind: 'box', at: [-0.2, y, -6.35], size: [4.2, 0.04, 0.26], color: C.woodDark, surface: 'wood', ghost: true })),
];

/** A bench against a side wall. */
const bench = (side: 1 | -1, z: number, length: number): Piece[] => [
  { kind: 'box', at: [side * 7.62, 0, z], size: [0.62, 0.46, length], color: C.red },
  { kind: 'box', at: [side * 7.9, 0.46, z], size: [0.16, 0.62, length], color: C.tileDark },
];

/** Wall with a doorway, and the dark passage behind it. */
const doorway = (side: 1 | -1, z: number): Piece[] => {
  const x = side * (ROOM.x + 0.1), half = 0.68, near = z - half, far = z + half;
  return [
    { kind: 'box', at: [x, 0, (-ROOM.z + near) / 2], size: [0.2, ROOM.height, near + ROOM.z], color: 0, hidden: true },
    { kind: 'box', at: [x, 0, (ROOM.z + far) / 2], size: [0.2, ROOM.height, ROOM.z - far], color: 0, hidden: true },
    { kind: 'box', at: [x, 2.2, z], size: [0.2, ROOM.height - 2.2, half * 2], color: 0, hidden: true },
    // Frame.
    { kind: 'box', at: [side * 7.99, 0, near - 0.06], size: [0.26, 2.3, 0.12], color: C.woodDark, surface: 'wood' },
    { kind: 'box', at: [side * 7.99, 0, far + 0.06], size: [0.26, 2.3, 0.12], color: C.woodDark, surface: 'wood' },
    { kind: 'box', at: [side * 7.99, 2.18, z], size: [0.28, 0.14, half * 2 + 0.24], color: C.woodDark, surface: 'wood', ghost: true },
    // Passage.
    { kind: 'box', at: [side * 8.8, 0, near - 0.1], size: [1.6, 2.6, 0.2], color: C.black },
    { kind: 'box', at: [side * 8.8, 0, far + 0.1], size: [1.6, 2.6, 0.2], color: C.black },
    { kind: 'box', at: [side * 8.8, 2.3, z], size: [1.6, 0.2, half * 2], color: C.black },
  ];
};
export const DOORS = { left: 0.6, right: -1.9 };

const tables: Vec3[] = [[-6.55, 0, 3.6], [6.55, 0, 1.0], [6.55, 0, 3.9], [-6.55, 0, -1.7]];
const TABLE: Vec3 = [0.86, 0.74, 1.3];
const on = (t: Vec3, x: number, z: number): Vec3 => [t[0] + x, TABLE[1], t[2] + z];

const breakables: Breakable[] = [
  ...tables.map((at): Breakable => ({ kind: 'table', at, size: TABLE, color: C.wood })),
  ...tables.flatMap((t, i): Breakable[] => [
    { kind: 'bowl', at: on(t, 0.12, -0.32), color: i % 2 ? 0xe9e0cf : 0x2d6d78 },
    { kind: 'bowl', at: on(t, -0.14, 0.3), color: i % 2 ? 0xb33a28 : 0xe9e0cf },
    { kind: 'jar', at: on(t, -0.25, 0.02), color: i % 2 ? 0xc4452b : 0x8a5a2b },
    ...(i < 3 ? [{ kind: 'bottle', at: on(t, 0.22, 0.16), color: 0x4f8a5c } as Breakable] : []),
  ]),
  // Along the counter.
  ...[-7.3, -5.9, -4.3, -2.9, -1.3, 0.2, 1.7].flatMap((x, i): Breakable[] => [
    { kind: 'bowl', at: [x, COUNTER.height, -3.62], color: [0xe9e0cf, 0x2d6d78, 0xb33a28][i % 3] },
    { kind: i % 2 ? 'bottle' : 'jar', at: [x + 0.34, COUNTER.height, -3.78], color: i % 2 ? 0x8a4a24 : 0xc4452b },
  ]),
  // Shelves in the kitchen.
  ...[1.59, 1.99, 2.39].flatMap((y, r) => Array.from({ length: 13 }, (_, i): Breakable => ({
    kind: (i + r) % 4 === 0 ? 'bowl' : (i + r) % 3 === 0 ? 'jar' : 'bottle',
    at: [-2.05 + i * 0.31, y, -6.35],
    color: [0x4f8a5c, 0x8a4a24, 0x3f7f93, 0xc99a3c, 0xb33a28][(i * 3 + r) % 5],
  }))),
];

export const NOODLE_BAR: StageData = {
  name: 'Noodle bar',
  shell: 'bar',
  spawn: { at: [0.4, 0, 4.2], facing: 180 },
  opponent: { at: [-0.6, 0, -2.1], facing: 10 },
  bounds: { halfX: 9.5, halfZ: ROOM.z, height: ROOM.height },
  doors: [
    { at: [-8.75, 0, DOORS.left], facing: 90 },
    { at: [8.75, 0, DOORS.right], facing: -90 },
  ],
  pieces: [
    ...counter,
    ...kitchen,
    ...doorway(-1, DOORS.left),
    ...doorway(1, DOORS.right),
    ...bench(-1, 3.6, 2.9),
    ...bench(1, 2.45, 5),
    ...bench(-1, -1.75, 2.1),
    // Ceiling. The camera stays under it.
    { kind: 'box', at: [0, ROOM.height, 0], size: [19, 0.3, 13], color: 0, hidden: true },
    // Fridge by the kitchen door, with bright cans behind glass.
    { kind: 'box', at: [4.1, 0, -6.05], size: [1.3, 2.1, 0.8], color: C.steelDark, surface: 'metal' },
    { kind: 'box', at: [4.1, 0.25, -5.64], size: [1.1, 1.65, 0.02], color: 0x2c4644, ghost: true, glow: true, noShadow: true },
    // Crates of bottles.
    { kind: 'box', at: [6.7, 0, -5.75], size: [1.5, 0.36, 0.9], color: C.red },
    { kind: 'box', at: [6.6, 0.37, -5.8], size: [1.4, 0.36, 0.8], color: 0x2b5f86 },
    { kind: 'box', at: [6.9, 0.74, -5.85], size: [0.7, 0.36, 0.7], color: C.red },
  ],
  props: [
    ...[-6.6, -5.1, -3.6, -2.1, -0.6, 0.9].map((x, i) => ({ at: [x, 0, -2.72 + (i % 2) * 0.12] as Vec3, size: [0.38, 0.64, 0.38] as Vec3, turn: i * 23, look: 'stool' as const })),
    { at: [-5.7, 0, 3.0], size: [0.38, 0.5, 0.38], turn: 12, look: 'stool' },
    { at: [-5.65, 0, 4.2], size: [0.38, 0.5, 0.38], turn: 50, look: 'stool' },
    { at: [5.65, 0, 1.5], size: [0.38, 0.5, 0.38], turn: 33, look: 'stool' },
    { at: [5.7, 0, 4.4], size: [0.38, 0.5, 0.38], turn: 5, look: 'stool' },
    { at: [5.4, 0, -5.4], size: [0.6, 0.42, 0.5], turn: 24, look: 'carton' },
  ],
  breakables,
  items: [
    { kind: 'bottle', at: [-5.2, 1.06, -3.55], turn: 20 },
    { kind: 'bottle', at: [-0.4, 1.06, -3.5], turn: 100 },
    { kind: 'knife', at: [-3.55, 1.06, -3.5], turn: 75 },
    { kind: 'wok', at: [0.75, 1.06, -3.55], turn: 80 },
    { kind: 'bottle', at: [6.45, 0.74, 1.0], turn: 60 },
    { kind: 'bottle', at: [-6.4, 0.74, 3.6], turn: 10 },
  ],
  labels: [],
  tape: [],
  mood: {
    background: 0x07090d,
    haze: 0.6,
    fog: { color: 0x1a1418, near: 7, far: 34 },
    hemi: { sky: 0x7d93a8, ground: 0x8a4a32, intensity: 1.5 },
    key: { color: 0xffb871, intensity: 3.5, from: [4.5, 11, 4.5], area: 9.6, depth: 26 },
    rim: { color: 0x4fb6d8, intensity: 1.5, from: [-9, 5, -7] },
    lamps: [
      // Over the middle of the floor, where most of it happens.
      { at: [0.6, 3.1, 1.4], color: 0xffc48a, intensity: 11, distance: 7 },
      { at: [-5, 2.5, -2.6], color: 0xffa552, intensity: 13, distance: 6 },
      { at: [0, 2.5, -2.6], color: 0xffa552, intensity: 13, distance: 6 },
      { at: [-4.2, 2.3, 5.6], color: 0xff2d6f, intensity: 13, distance: 8 },
      { at: [4.2, 2.3, 5.6], color: 0x18c7d8, intensity: 12, distance: 8 },
      { at: [6.9, 2.1, -1.9], color: 0xff3a1c, intensity: 10, distance: 5.5 },
      { at: [-6.9, 2.1, 0.6], color: 0x35d08a, intensity: 8, distance: 5 },
      { at: [7.1, 2.6, 2.6], color: 0xff9a4a, intensity: 9, distance: 5 },
      { at: [-7.1, 2.6, 3.6], color: 0x35d8e6, intensity: 8, distance: 5 },
    ],
    exposure: 1.12,
    shadows: [0.86, 0.97, 1.14],
    lights: [1.08, 1, 0.88],
    bloom: 0.42,
  },
};
