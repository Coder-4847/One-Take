import type { Piece, StageData, Vec3 } from './stageTypes';

const C = {
  deck: 0x6f665c,
  deckAlt: 0x7d7165,
  crate: 0x8d6a45,
  steel: 0x4a5560,
  steelDark: 0x2c333b,
  flat: 0xa58d6b,
  brace: 0x7a6142,
  rust: 0xa8492c,
  teal: 0x2f6f73,
  black: 0x17191c,
  warm: 0xffc27a,
  cool: 0x9fd0ff,
};

const DECK = 2.16;

/** A studio lamp on a stand. The lamp faces local +z. */
const lamp = (x: number, z: number, turn: number, color: number): Piece[] => {
  const r = (turn * Math.PI) / 180;
  const f = (d: number): [number, number] => [x + Math.sin(r) * d, z + Math.cos(r) * d];
  const [gx, gz] = f(0.24);
  return [
    { kind: 'pillar', at: [x, 0, z], radius: 0.05, height: 2.5, color: C.steelDark, sides: 6 },
    { kind: 'box', at: [x, 0, z], size: [0.95, 0.06, 0.1], color: C.steelDark, turn, ghost: true },
    { kind: 'box', at: [x, 0, z], size: [0.1, 0.06, 0.95], color: C.steelDark, turn, ghost: true },
    { kind: 'box', at: [x, 2.35, z], size: [0.95, 0.7, 0.44], color: C.black, turn, ghost: true },
    { kind: 'box', at: [gx, 2.41, gz], size: [0.8, 0.58, 0.06], color, turn, ghost: true, glow: true, noShadow: true },
  ];
};

/** The back of a fake set wall: a plain panel held up by timber braces. */
const setWall = (x: number, z: number, width: number, height: number, turn: number, color: number): Piece[] => {
  const r = (turn * Math.PI) / 180;
  const place = (side: number, back: number): [number, number] => [
    x + Math.cos(r) * side - Math.sin(r) * back,
    z - Math.sin(r) * side - Math.cos(r) * back,
  ];
  const out: Piece[] = [{ kind: 'box', at: [x, 0, z], size: [width, height, 0.12], color, turn }];
  for (let s = -width / 2 + 0.1; s <= width / 2; s += (width - 0.2) / 2) {
    const [bx, bz] = place(s, 0.12);
    out.push({ kind: 'box', at: [bx, 0, bz], size: [0.1, height, 0.12], color: C.brace, turn, ghost: true });
  }
  for (const y of [0.05, height * 0.5, height - 0.15]) {
    const [bx, bz] = place(0, 0.11);
    out.push({ kind: 'box', at: [bx, y, bz], size: [width, 0.1, 0.1], color: C.brace, turn, ghost: true });
  }
  return out;
};

const cartons: { at: Vec3; size: Vec3; turn: number }[] = [
  { at: [4.0, 0, -5.6], size: [0.8, 0.6, 0.7], turn: 6 },
  { at: [5.0, 0, -5.7], size: [0.75, 0.6, 0.75], turn: -8 },
  { at: [5.95, 0, -5.5], size: [0.8, 0.6, 0.7], turn: 14 },
  { at: [4.5, 0.6, -5.65], size: [0.7, 0.5, 0.6], turn: 22 },
  { at: [5.45, 0.6, -5.6], size: [0.75, 0.55, 0.65], turn: -4 },
  { at: [4.95, 1.15, -5.6], size: [0.6, 0.45, 0.55], turn: 11 },
  { at: [3.1, 0, -4.4], size: [0.6, 0.45, 0.55], turn: 40 },
];

const slalom: Piece[] = Array.from({ length: 5 }, (_, i) => ({
  kind: 'pillar',
  at: [7.5 + (i % 2 ? 0.5 : -0.5), 0, 1.5 + i * 2.7],
  radius: 0.28,
  height: 3.2,
  color: i % 2 ? C.teal : C.rust,
  sides: 8,
}));

// Four blocks with gaps of 2, 3 and 4 metres. Each block is 2.6 m long.
const jumpBlocks: Piece[] = [12.9, 8.3, 2.7, -3.9].map((z, i) => ({
  kind: 'box',
  at: [-19.2, 0, z],
  size: [2.8, 0.9, 2.6],
  color: i % 2 ? C.deckAlt : C.deck,
}));

export const SOUNDSTAGE: StageData = {
  name: 'Stage 01',
  spawn: { at: [0, 0, 9], facing: 180 },
  opponent: { at: [0, 0, 0], facing: 0 },
  bounds: { halfX: 22, halfZ: 16, height: 9 },
  pieces: [
    // Upper route: stairs, deck, catwalk with a gap, deck, ramp.
    { kind: 'stairs', at: [15, 0, -5.4], width: 3, steps: 12, rise: DECK / 12, run: 0.3, color: C.deckAlt },
    { kind: 'box', at: [15, 0, -11.5], size: [6, DECK, 5], color: C.deck },
    { kind: 'box', at: [6.75, DECK - 0.2, -12.9], size: [10.5, 0.2, 2.2], color: C.steel },
    { kind: 'box', at: [-6.75, DECK - 0.2, -12.9], size: [10.5, 0.2, 2.2], color: C.steel },
    ...[2, 6.5, 11, -2, -6.5, -11].map(
      (x): Piece => ({ kind: 'box', at: [x, 0, -12.9], size: [0.22, DECK - 0.2, 1.9], color: C.steelDark }),
    ),
    { kind: 'box', at: [-15, 0, -11.5], size: [6, DECK, 5], color: C.deck },
    { kind: 'wedge', at: [-15, 0, -6], size: [3, DECK, 6], color: C.deckAlt },

    ...jumpBlocks,
    { kind: 'box', at: [-19.2, 0, 14.75], size: [2.8, 0.45, 1.1], color: C.crate },

    ...slalom,

    // Slopes: one you can run up, one you should slide off.
    { kind: 'wedge', at: [12, 0, 3.5], size: [2.6, 2.1, 3], color: C.deckAlt },
    { kind: 'box', at: [12, 0, 1.2], size: [2.6, 2.1, 1.6], color: C.deck },
    { kind: 'wedge', at: [12, 0, 10.5], size: [2.6, 3.2, 2], color: C.rust },
    { kind: 'box', at: [12, 0, 8.9], size: [2.6, 3.2, 1.2], color: C.steelDark },

    // Low corridor for testing the camera in tight spaces.
    { kind: 'box', at: [16.1, 0, 6], size: [0.2, 2.5, 10], color: C.teal },
    { kind: 'box', at: [19.4, 0, 6], size: [0.2, 2.5, 10], color: C.teal },
    { kind: 'box', at: [17.75, 2.5, 6], size: [3.5, 0.16, 10], color: C.steelDark },

    // Low obstacles: step up the first, jump the second, climb onto the third.
    { kind: 'box', at: [-7, 0, 4], size: [3, 0.3, 0.5], color: C.crate },
    { kind: 'box', at: [-7, 0, 0.5], size: [3, 0.7, 0.5], color: C.crate },
    { kind: 'box', at: [-7, 0, -3.4], size: [3, 1.1, 1.4], color: C.crate },

    // The props table, with everything the armourer laid out.
    { kind: 'box', at: [4, 0.74, 5.85], size: [1.1, 0.06, 2], color: C.brace },
    ...[[3.55, 4.95], [4.45, 4.95], [3.55, 6.75], [4.45, 6.75]].map(([x, z]): Piece => ({ kind: 'box', at: [x, 0, z], size: [0.08, 0.74, 0.08], color: C.steelDark })),
    { kind: 'box', at: [4, 0.2, 5.85], size: [0.9, 0.04, 1.8], color: C.steelDark },

    // The long table opposite: blades, clubs, and what the prop master says is not real yet.
    { kind: 'box', at: [-4, 0.74, 6.3], size: [1.15, 0.06, 4.3], color: C.brace },
    ...[[-4.48, 4.3], [-3.52, 4.3], [-4.48, 8.3], [-3.52, 8.3]].map(([x, z]): Piece => ({ kind: 'box', at: [x, 0, z], size: [0.08, 0.74, 0.08], color: C.steelDark })),
    { kind: 'box', at: [-4, 0.2, 6.3], size: [0.95, 0.04, 4.1], color: C.steelDark },

    // Set dressing.
    ...setWall(-12.2, 5.5, 4.4, 3.4, 90, C.flat),
    ...setWall(-12.9, 11.6, 3.6, 3.4, 40, C.flat),
    ...setWall(20.6, -3, 3.4, 3.4, -90, C.flat),
    ...lamp(-3.6, -9.6, 20, C.warm),
    ...lamp(8.6, -8.7, -35, C.warm),
    ...lamp(-14, 1.8, 120, C.cool),
    ...lamp(10, 14.2, 205, C.cool),
    ...lamp(-9.5, 14, 160, C.warm),
    // Camera dolly on its track.
    { kind: 'box', at: [1, 0, 14.1], size: [8, 0.05, 0.07], color: C.steel, ghost: true },
    { kind: 'box', at: [1, 0, 13.3], size: [8, 0.05, 0.07], color: C.steel, ghost: true },
    { kind: 'box', at: [2.6, 0.05, 13.7], size: [1.5, 0.18, 1], color: C.steelDark },
    { kind: 'pillar', at: [2.6, 0.2, 13.7], radius: 0.09, height: 1.05, color: C.steel, sides: 6 },
    { kind: 'box', at: [2.6, 1.25, 13.7], size: [0.32, 0.36, 0.7], color: C.black, ghost: true },
    { kind: 'box', at: [2.6, 1.32, 13.25], size: [0.2, 0.2, 0.25], color: C.steel, ghost: true },
    { kind: 'box', at: [2.6, 1.6, 13.8], size: [0.12, 0.26, 0.46], color: C.black, ghost: true },
  ],
  props: cartons,
  items: [
    { kind: 'pistol', at: [3.75, 0.8, 6.55], turn: 70 },
    { kind: 'shotgun', at: [4.2, 0.8, 5.85], turn: 12 },
    { kind: 'smg', at: [3.7, 0.8, 5.35], turn: 105 },
    { kind: 'bottle', at: [4.35, 0.8, 5.1], turn: 30 },
    { kind: 'bottle', at: [-5.9, 0.7, 0.5], turn: -40 },
    { kind: 'bottle', at: [-6.6, 0.7, 0.5], turn: 60 },
    { kind: 'pistol', at: [-1.2, 0, -6.4], turn: 200 },
    { kind: 'katana', at: [-4.35, 0.8, 4.45], turn: 90 },
    { kind: 'knife', at: [-4.05, 0.8, 4.8], turn: 70 },
    { kind: 'shuriken', at: [-3.72, 0.8, 5.15], turn: 20 },
    { kind: 'shuriken', at: [-4.2, 0.8, 5.25], turn: 50 },
    { kind: 'baton', at: [-4.2, 0.8, 5.65], turn: 82 },
    { kind: 'wok', at: [-4.2, 0.8, 6.15], turn: 95 },
    { kind: 'revolver', at: [-4.05, 0.8, 6.65], turn: 80 },
    { kind: 'laserpistol', at: [-4.05, 0.8, 7.1], turn: 96 },
    { kind: 'rifle', at: [-4.1, 0.8, 7.55], turn: 86 },
    { kind: 'laserrifle', at: [-4.1, 0.8, 8.1], turn: 93 },
  ],
  labels: [
    { text: 'ONE TAKE', at: [0, 5.6, -15.9], height: 2.7, color: '#e9dfcb', on: 'wall' },
    { text: 'STAGE 01', at: [21.9, 5.4, 5], height: 1.5, color: '#c9bfae', on: 'wall', turn: -90 },
    { text: 'QUIET ON SET', at: [-21.9, 5.4, 3], height: 1.4, color: '#c9bfae', on: 'wall', turn: 90 },
    { text: '2 M', at: [-19.2, 0, 10.6], height: 0.8, color: '#f2c14e', on: 'floor' },
    { text: '3 M', at: [-19.2, 0, 5.5], height: 0.8, color: '#f2c14e', on: 'floor' },
    { text: '4 M', at: [-19.2, 0, -0.6], height: 0.8, color: '#f2c14e', on: 'floor' },
    { text: '20°', at: [-15, 0, -2.3], height: 0.7, color: '#f2c14e', on: 'floor' },
    { text: '35°', at: [12, 0, 5.6], height: 0.7, color: '#f2c14e', on: 'floor' },
    { text: '58°', at: [12, 0, 12.1], height: 0.7, color: '#f2c14e', on: 'floor' },
  ],
  tape: [
    // Start mark: the T an actor stands on.
    { from: [-0.5, 8.6], to: [0.5, 8.6], color: 0xf2c14e, width: 0.09 },
    { from: [0, 8.6], to: [0, 9.5], color: 0xf2c14e, width: 0.09 },
    // The opponent's mark.
    { from: [-0.4, -0.25], to: [0.4, 0.25], color: 0xf2c14e, width: 0.09 },
    { from: [-0.4, 0.25], to: [0.4, -0.25], color: 0xf2c14e, width: 0.09 },
    // Sprint lane.
    { from: [-2.4, 7.4], to: [-2.4, -9.5], color: 0xd9d2c4 },
    { from: [2.2, 7.4], to: [2.2, -9.5], color: 0xd9d2c4 },
    { from: [-2.4, 7.4], to: [2.2, 7.4], color: 0xa8492c },
    { from: [-2.4, -9.5], to: [2.2, -9.5], color: 0xa8492c },
    // Slalom.
    { from: [5.9, 0.2], to: [9.1, 0.2], color: 0x2f8f93 },
    { from: [5.9, 13.6], to: [9.1, 13.6], color: 0x2f8f93 },
  ],
};
