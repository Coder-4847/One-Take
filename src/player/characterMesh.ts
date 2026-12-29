import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BONE_NAMES, createRig, updateJoint, type BoneName, type Rig } from '../anim/skeleton';
import { lerp } from '../core/math';
import { paint } from '../render/stageMesh';

/**
 * One cross-section of a body part, in the space of the bone it belongs to.
 * `rf` and `rb` are the depth in front of and behind the centre. `with` shares the ring with a
 * second bone, which is what lets joints bend without tearing.
 */
interface Ring {
  bone: BoneName;
  y: number;
  rx: number;
  rf: number;
  rb?: number;
  x?: number;
  z?: number;
  with?: [BoneName, number];
}
/** Shoes run heel to toe instead: `y` is then the position along z, and depth is up and down. */
type Axis = 'y' | 'z';

export interface Palette {
  skin: number;
  hair: number;
  jacket: number;
  jacketDark: number;
  shirt: number;
  trousers: number;
  belt: number;
  shoe: number;
  sole: number;
  lips: number;
}

/** What makes one body read differently from another in silhouette. All bodies share the skeleton. */
export interface Build {
  /** Extra shoulder width in metres per side. */
  shoulders: number;
  /** Thickness, where 1 is Mara. */
  torso: number;
  arms: number;
  legs: number;
  neck: number;
  head: number;
  hair: 'ponytail' | 'beanie' | 'short' | 'bald' | 'headband' | 'helmet' | 'hood' | 'cap' | 'brim' | 'hardhat';
  beard?: boolean;
  /** Colour of whatever is on the head. */
  hat?: number;
  /** Colour of a plated vest, of shoulder and knee pads, and of a long coat. */
  vest?: number;
  pads?: number;
  coat?: number;
  /** An apron, a mask over nose and mouth, a strip of dark or glowing glass over the eyes. */
  apron?: number;
  mask?: number;
  visor?: number;
  /** Bright strips round chest and sleeves, straps over the shoulders. */
  strips?: number;
  braces?: number;
  /** A bottle on the back, and a cloak down to the knees. */
  tank?: number;
  cloak?: number;
  /** A welder's plate over the face. */
  plate?: number;
  /** No face at all: plates of this colour over a dark frame, and light where the eyes would be. */
  machine?: number;
}
import { bodyMaterial, MATTER } from '../render/cloth';
import type { LookName } from '../combat/take';
export interface Look { palette: Palette; build: Build }

const MARA_PALETTE: Palette = {
  skin: 0xc18a68, hair: 0x201b1d, jacket: 0xb8492a, jacketDark: 0x8c351f, shirt: 0x272b31,
  trousers: 0x39424e, belt: 0x23211f, shoe: 0xe8e1d3, sole: 0x2c2e32, lips: 0x9a5b4a,
};

export const MARA: Look = { palette: MARA_PALETTE, build: { shoulders: 0, torso: 1, arms: 1, legs: 1, neck: 1, head: 1, hair: 'ponytail' } };

export const THUG: Look = {
  palette: {
    skin: 0xa8755a, hair: 0x2a211d, jacket: 0xa9ab9c, jacketDark: 0x767a6f, shirt: 0x33383a,
    trousers: 0x2b2d30, belt: 0x1c1b1a, shoe: 0x5b4634, sole: 0x1d1c1b, lips: 0x7f5244,
  },
  build: { shoulders: 0.034, torso: 1.2, arms: 1.34, legs: 1.17, neck: 1.42, head: 1.05, hair: 'beanie', hat: 0x2f6f73 },
};

/** A head lamp that is on. */
const LAMP = 0xfff0c8;

/** The people of the noodle bar take. Each reads from across the room by shape and one strong colour. */
export const CREW: Record<LookName, Look> = {
  cook: {
    palette: { skin: 0xb98763, hair: 0x1d1a1b, jacket: 0xe0d8c6, jacketDark: 0xb9ae98, shirt: 0x8a2f24, trousers: 0x31343a, belt: 0xd6cdb8, shoe: 0x26262a, sole: 0x151517, lips: 0x8f5a48 },
    build: { shoulders: 0.02, torso: 1.26, arms: 1.2, legs: 1.12, neck: 1.25, head: 1.03, hair: 'headband', hat: 0xc23a26 },
  },
  runner: {
    palette: { skin: 0x8a5a41, hair: 0xc9a35a, jacket: 0xe39a1f, jacketDark: 0xa86a12, shirt: 0x1d1f24, trousers: 0x8d8a7c, belt: 0x17171a, shoe: 0x2b2c31, sole: 0xc4452b, lips: 0x6e4434 },
    build: { shoulders: 0.018, torso: 1.1, arms: 1.18, legs: 1.06, neck: 1.2, head: 1.0, hair: 'short' },
  },
  porter: {
    palette: { skin: 0x9a6b4c, hair: 0x241c18, jacket: 0x7c8f3a, jacketDark: 0x4f5d22, shirt: 0xd9cfb4, trousers: 0x4a4038, belt: 0x1b1916, shoe: 0x6b4a2c, sole: 0x1b1a18, lips: 0x754c3c },
    build: { shoulders: 0.03, torso: 1.18, arms: 1.36, legs: 1.14, neck: 1.35, head: 1.02, hair: 'beanie', hat: 0xd2662a, beard: false },
  },
  blade: {
    palette: { skin: 0xb98e74, hair: 0x15151a, jacket: 0x4b3a6b, jacketDark: 0x2d2244, shirt: 0x14141a, trousers: 0x1b1b22, belt: 0xa5182c, shoe: 0x17171c, sole: 0x0f0f12, lips: 0x7f5244 },
    build: { shoulders: 0.012, torso: 1.06, arms: 1.12, legs: 1.02, neck: 1.1, head: 1, hair: 'hood', hat: 0x3b2d57, coat: 0x4b3a6b },
  },
  spotter: {
    palette: { skin: 0xa77b5e, hair: 0x2b2420, jacket: 0x5f6b58, jacketDark: 0x3f4a3b, shirt: 0x23282a, trousers: 0x4b4a3e, belt: 0x1c1d1a, shoe: 0x3b352c, sole: 0x161614, lips: 0x7f5244 },
    build: { shoulders: 0.026, torso: 1.14, arms: 1.22, legs: 1.12, neck: 1.25, head: 1.02, hair: 'headband', hat: 0x1f2624, vest: 0x2b332f },
  },
  guard: {
    palette: { skin: 0x9c7258, hair: 0x1c1a1a, jacket: 0x2a3540, jacketDark: 0x1a222a, shirt: 0x12171c, trousers: 0x222b34, belt: 0x0f1215, shoe: 0x16191c, sole: 0x0d0e10, lips: 0x7f5244 },
    build: { shoulders: 0.046, torso: 1.3, arms: 1.42, legs: 1.28, neck: 1.35, head: 1.04, hair: 'helmet', hat: 0x33424f, vest: 0x3f5260, pads: 0x4d6272 },
  },
  catcher: {
    palette: { skin: 0xa87a5c, hair: 0x1b1918, jacket: 0x1d8a86, jacketDark: 0x115a5a, shirt: 0xd9d2bd, trousers: 0x2a2d33, belt: 0xd8b04a, shoe: 0x1b1c1f, sole: 0x0f0f11, lips: 0x7f5244 },
    build: { shoulders: 0.03, torso: 1.16, arms: 1.26, legs: 1.1, neck: 1.25, head: 1.01, hair: 'headband', hat: 0xe0b23c, coat: 0x1d8a86 },
  },
  collector: {
    palette: { skin: 0xb88a70, hair: 0xe9e4da, jacket: 0xe4d8bd, jacketDark: 0xb7a888, shirt: 0x8c1626, trousers: 0x2b2024, belt: 0xc99a3f, shoe: 0x3a1a16, sole: 0x151213, lips: 0x8d5a4a },
    build: { shoulders: 0.042, torso: 1.24, arms: 1.34, legs: 1.16, neck: 1.32, head: 1.05, hair: 'short', beard: true, coat: 0xe4d8bd, pads: 0xa9803a },
  },
  shooter: {
    palette: { skin: 0xc89a7a, hair: 0x5b4a3a, jacket: 0x2b4a63, jacketDark: 0x1c3245, shirt: 0xd8d4c8, trousers: 0x23262b, belt: 0x5a3b24, shoe: 0x3b2a1e, sole: 0x141313, lips: 0x9b6552 },
    build: { shoulders: 0.022, torso: 1.12, arms: 1.18, legs: 1.08, neck: 1.2, head: 1.02, hair: 'short', beard: true },
  },
  bruiser: {
    palette: { skin: 0xa9765a, hair: 0x2a211d, jacket: 0x5b2030, jacketDark: 0x3d1520, shirt: 0x8d8f88, trousers: 0x2a2c30, belt: 0x141312, shoe: 0x2f2a26, sole: 0x141313, lips: 0x7f5244 },
    build: { shoulders: 0.055, torso: 1.4, arms: 1.6, legs: 1.32, neck: 1.7, head: 1.06, hair: 'bald', beard: true },
  },
  boss: {
    palette: { skin: 0xbf8f72, hair: 0xb9b4aa, jacket: 0x17181c, jacketDark: 0x0e0f12, shirt: 0xb8202e, trousers: 0x17181c, belt: 0xb08a3c, shoe: 0x101012, sole: 0x3a3a3e, lips: 0x8d5a4a },
    build: { shoulders: 0.034, torso: 1.16, arms: 1.3, legs: 1.12, neck: 1.3, head: 1.03, hair: 'short', beard: true },
  },
  // ---- Chapter two
  dad: {
    palette: { skin: 0xc08d6c, hair: 0x6b4a30, jacket: 0x9cc0c4, jacketDark: 0x6f989e, shirt: 0xe9e2cf, trousers: 0xb59a6a, belt: 0x5a3b24, shoe: 0xe6e2d6, sole: 0x7a7a76, lips: 0x95604c },
    build: { shoulders: 0.022, torso: 1.36, arms: 1.24, legs: 1.14, neck: 1.35, head: 1.05, hair: 'short', beard: true, apron: 0xb8412c },
  },
  jogger: {
    palette: { skin: 0xa6714f, hair: 0x2a1e1a, jacket: 0xe4572e, jacketDark: 0x2b2f38, shirt: 0xf0ead8, trousers: 0x2b2f38, belt: 0xe4572e, shoe: 0xd8f04a, sole: 0xf0ead8, lips: 0x7f4a3a },
    build: { shoulders: 0.008, torso: 1.02, arms: 1.06, legs: 1.04, neck: 1.08, head: 1, hair: 'headband', hat: 0xd8f04a },
  },
  gardener: {
    palette: { skin: 0xb57d5a, hair: 0x8a8378, jacket: 0x6f8f4a, jacketDark: 0x4b6632, shirt: 0xd9cfae, trousers: 0x4a6076, belt: 0x6b4a2c, shoe: 0x3f5a34, sole: 0x22301c, lips: 0x85523f },
    build: { shoulders: 0.02, torso: 1.16, arms: 1.2, legs: 1.12, neck: 1.2, head: 1.02, hair: 'brim', hat: 0xd9bf7c, apron: 0x3f5c40 },
  },
  slugger: {
    palette: { skin: 0x8f5f45, hair: 0x1c1716, jacket: 0xe9e2cf, jacketDark: 0x9d2f2a, shirt: 0x9d2f2a, trousers: 0xdcd5c2, belt: 0x23211f, shoe: 0x1d1d20, sole: 0xe6e2d6, lips: 0x6f4334 },
    build: { shoulders: 0.04, torso: 1.24, arms: 1.42, legs: 1.2, neck: 1.35, head: 1.03, hair: 'cap', hat: 0x9d2f2a, pads: 0x9d2f2a },
  },
  agent: {
    palette: { skin: 0xc39a80, hair: 0x15161a, jacket: 0x50606a, jacketDark: 0x37444c, shirt: 0xe8ecec, trousers: 0x37444c, belt: 0x14181b, shoe: 0x14181b, sole: 0x0c0e10, lips: 0x8f6050 },
    build: { shoulders: 0.024, torso: 1.12, arms: 1.18, legs: 1.08, neck: 1.18, head: 1.01, hair: 'short', coat: 0x50606a, visor: 0x2fe0d0 },
  },
  neighbour: {
    palette: { skin: 0xc79a7c, hair: 0xa8a297, jacket: 0xd8a83c, jacketDark: 0xa87a22, shirt: 0xf0ead8, trousers: 0x4d5a4a, belt: 0x5a3b24, shoe: 0x5a3420, sole: 0x241c18, lips: 0x95604c },
    build: { shoulders: 0.036, torso: 1.2, arms: 1.34, legs: 1.14, neck: 1.3, head: 1.04, hair: 'short', beard: false, visor: 0x1b1d20 },
  },
  // ---- Chapter three
  commuter: {
    palette: { skin: 0xb0805f, hair: 0x3a2c22, jacket: 0x7b6a94, jacketDark: 0x564968, shirt: 0xdcd6c4, trousers: 0x3a3a44, belt: 0x1f1d1c, shoe: 0x2a211c, sole: 0x141211, lips: 0x85523f },
    build: { shoulders: 0.016, torso: 1.14, arms: 1.16, legs: 1.08, neck: 1.18, head: 1.01, hair: 'short', coat: 0x7b6a94 },
  },
  skater: {
    palette: { skin: 0x7f5239, hair: 0x201916, jacket: 0x3fb39a, jacketDark: 0x24786a, shirt: 0xe9d85a, trousers: 0x8a8578, belt: 0x201e1e, shoe: 0xe9d85a, sole: 0x201e1e, lips: 0x633c2e },
    build: { shoulders: 0.012, torso: 1.06, arms: 1.1, legs: 1.1, neck: 1.12, head: 1.01, hair: 'hood', hat: 0x3fb39a },
  },
  officer: {
    palette: { skin: 0xa8765a, hair: 0x241d1a, jacket: 0x27435c, jacketDark: 0x182c3e, shirt: 0xb8c4cc, trousers: 0x1c2833, belt: 0x0f1418, shoe: 0x12161a, sole: 0x0a0c0e, lips: 0x7f5244 },
    build: { shoulders: 0.04, torso: 1.3, arms: 1.36, legs: 1.22, neck: 1.4, head: 1.04, hair: 'cap', hat: 0x182c3e, vest: 0x1b2a36, strips: 0xe8e84a },
  },
  cleaner: {
    palette: { skin: 0xb08a6c, hair: 0x4a3a2c, jacket: 0xe07b1e, jacketDark: 0xa85612, shirt: 0x31363a, trousers: 0xe07b1e, belt: 0x24282a, shoe: 0x24282a, sole: 0x121415, lips: 0x85523f },
    build: { shoulders: 0.026, torso: 1.18, arms: 1.22, legs: 1.16, neck: 1.25, head: 1.03, hair: 'cap', hat: 0x31363a, mask: 0x9aa3a4, strips: 0xe8ecec, tank: 0xb8302a },
  },
  conductor: {
    palette: { skin: 0xb98a70, hair: 0xc9c2b2, jacket: 0x6e1f26, jacketDark: 0x431218, shirt: 0xe6dcc0, trousers: 0x231c22, belt: 0xc99a3f, shoe: 0x17120f, sole: 0x0c0a09, lips: 0x8d5a4a },
    build: { shoulders: 0.052, torso: 1.34, arms: 1.46, legs: 1.24, neck: 1.5, head: 1.07, hair: 'cap', hat: 0x431218, beard: true, coat: 0x6e1f26, strips: 0xc99a3f },
  },
  // ---- Chapter four
  logger: {
    palette: { skin: 0xb27f60, hair: 0x5a3320, jacket: 0xa8362a, jacketDark: 0x5e1d18, shirt: 0xd6ccb0, trousers: 0x3e4a58, belt: 0x5a3b24, shoe: 0x7a5230, sole: 0x2a1f18, lips: 0x85523f },
    build: { shoulders: 0.052, torso: 1.38, arms: 1.56, legs: 1.3, neck: 1.6, head: 1.06, hair: 'beanie', hat: 0x3a4a3a, beard: true, braces: 0x2c2822 },
  },
  trapper: {
    palette: { skin: 0xa0714f, hair: 0x3a2a20, jacket: 0x7a5c3c, jacketDark: 0xb8a684, shirt: 0x4f5a3c, trousers: 0x5a4d3a, belt: 0x2c2018, shoe: 0x4a3524, sole: 0x1f1813, lips: 0x754c3c },
    build: { shoulders: 0.026, torso: 1.22, arms: 1.26, legs: 1.14, neck: 1.3, head: 1.03, hair: 'brim', hat: 0x4a3524, mask: 0x8a2f24, coat: 0x7a5c3c },
  },
  stalker: {
    palette: { skin: 0x9a6f54, hair: 0x201a17, jacket: 0x4a5a44, jacketDark: 0x333f30, shirt: 0x2a322a, trousers: 0x3a4236, belt: 0x23281f, shoe: 0x2c261e, sole: 0x161310, lips: 0x754c3c },
    build: { shoulders: 0.016, torso: 1.1, arms: 1.12, legs: 1.06, neck: 1.1, head: 1, hair: 'hood', hat: 0x4a5a44, cloak: 0x4f6048 },
  },
  hunter: {
    palette: { skin: 0xa87c62, hair: 0xd8d2c6, jacket: 0x3d3a34, jacketDark: 0x24221f, shirt: 0x7a2f1c, trousers: 0x2f2c28, belt: 0x8a6238, shoe: 0x241d18, sole: 0x120f0d, lips: 0x7f5244 },
    build: { shoulders: 0.05, torso: 1.26, arms: 1.4, legs: 1.2, neck: 1.35, head: 1.05, hair: 'brim', hat: 0x24221f, beard: true, cloak: 0x5a5344, pads: 0x5a4028 },
  },
  // ---- Chapter five
  docker: {
    palette: { skin: 0xa87a5e, hair: 0x2b2320, jacket: 0xe8641e, jacketDark: 0x9c3f10, shirt: 0x2c3a44, trousers: 0x2f3b46, belt: 0x17191b, shoe: 0x4a3a28, sole: 0x141210, lips: 0x7f5244 },
    build: { shoulders: 0.046, torso: 1.34, arms: 1.48, legs: 1.24, neck: 1.5, head: 1.05, hair: 'hardhat', hat: 0xe8c22e, beard: true, strips: 0xdfe8ec },
  },
  lasher: {
    palette: { skin: 0x8a5d44, hair: 0x1c1816, jacket: 0x2a6a72, jacketDark: 0x17444c, shirt: 0xd9cfae, trousers: 0x24303a, belt: 0xe8641e, shoe: 0x1c1f22, sole: 0xe8641e, lips: 0x6a4434 },
    build: { shoulders: 0.014, torso: 1.08, arms: 1.16, legs: 1.06, neck: 1.12, head: 1, hair: 'hood', hat: 0x2a6a72, braces: 0xe8641e },
  },
  welder: {
    palette: { skin: 0xb08a70, hair: 0x4a3a30, jacket: 0x6a4a34, jacketDark: 0x46301f, shirt: 0x24282a, trousers: 0x39424a, belt: 0x1a1613, shoe: 0x241d18, sole: 0x100e0c, lips: 0x85523f },
    build: { shoulders: 0.034, torso: 1.26, arms: 1.34, legs: 1.18, neck: 1.35, head: 1.03, hair: 'cap', hat: 0x24282a, plate: 0x4d565c, apron: 0x7a5236, tank: 0x3f6a4a },
  },
  machine: {
    palette: { skin: 0x22282d, hair: 0x22282d, jacket: 0x2b3238, jacketDark: 0x20262b, shirt: 0x171b1f, trousers: 0x2b3238, belt: 0x171b1f, shoe: 0xc4ccd0, sole: 0x171b1f, lips: 0x22282d },
    build: { shoulders: 0.026, torso: 1.04, arms: 1.08, legs: 1.02, neck: 0.92, head: 1, hair: 'bald', machine: 0xc4ccd0, visor: 0xff5a2a, pads: 0xaab4b9 },
  },
  foreman: {
    palette: { skin: 0xb48468, hair: 0x8f8a80, jacket: 0xe0b41e, jacketDark: 0x9a7a10, shirt: 0x243440, trousers: 0x1f2a33, belt: 0x15120f, shoe: 0x1c1a18, sole: 0x0c0b0a, lips: 0x8d5a4a },
    build: { shoulders: 0.056, torso: 1.4, arms: 1.56, legs: 1.28, neck: 1.6, head: 1.08, hair: 'hardhat', hat: 0xe6e8e4, beard: true, coat: 0xe0b41e, strips: 0xdfe8ec },
  },
};

const v = new THREE.Vector3();

class BodyBuilder {
  private readonly parts: THREE.BufferGeometry[] = [];
  constructor(
    private readonly rig: Rig,
    private readonly build: Build,
    /** What a part is made of, by its colour. */
    private readonly matter: (color: number) => number = () => 0,
  ) {}

  private thickness(bone: BoneName) {
    const b = this.build;
    if (/^(arm|elbow|clavi)/.test(bone)) return b.arms;
    if (/^(hand|fingers|tips)/.test(bone)) return lerp(1, b.arms, 0.55);
    if (/^(thigh|shin)/.test(bone)) return b.legs;
    if (/^(foot|toe)/.test(bone)) return lerp(1, b.legs, 0.6);
    if (bone === 'neck') return b.neck;
    if (bone === 'head' || bone.startsWith('tail')) return b.head;
    return bone === 'hips' ? lerp(1, b.torso, 0.75) : b.torso;
  }

  /** Skins a stack of rings, listed from top to bottom (or toe to heel). */
  loft(rings: Ring[], sides: number, color: number, o: { axis?: Axis; variation?: number; turn?: number } = {}) {
    const { axis = 'y', variation = 0.04, turn = 0.5 } = o;
    const pos: number[] = [], index: number[] = [], weight: number[] = [];
    const push = (r: Ring, i: number | null) => {
      const a = i === null ? 0 : ((i + turn) / sides) * Math.PI * 2;
      const s = i === null ? 0 : Math.sin(a), c = i === null ? 0 : Math.cos(a);
      const depth = c * (c > 0 ? r.rf : (r.rb ?? r.rf));
      const k = this.thickness(r.bone);
      if (axis === 'y') v.set(((r.x ?? 0) + s * r.rx) * k, r.y, ((r.z ?? 0) + depth) * k);
      else v.set(((r.x ?? 0) + s * r.rx) * k, (r.z ?? 0) + depth, r.y);
      const j = this.rig.joints[r.bone];
      v.applyQuaternion(j.q).add(j.p);
      pos.push(v.x, v.y, v.z);
      const share = r.with?.[1] ?? 0;
      index.push(BONE_NAMES.indexOf(r.bone), r.with ? BONE_NAMES.indexOf(r.with[0]) : 0, 0, 0);
      weight.push(1 - share, share, 0, 0);
    };
    const n = rings.length;
    for (let r = 0; r < n - 1; r++) {
      for (let i = 0; i < sides; i++) {
        push(rings[r + 1], i); push(rings[r + 1], i + 1); push(rings[r], i + 1);
        push(rings[r + 1], i); push(rings[r], i + 1); push(rings[r], i);
      }
    }
    for (let i = 0; i < sides; i++) {
      push(rings[n - 1], null); push(rings[n - 1], i + 1); push(rings[n - 1], i);
      push(rings[0], null); push(rings[0], i); push(rings[0], i + 1);
    }
    // Different axes wind differently. The signed volume says which way the faces point.
    let volume = 0;
    for (let i = 0; i < pos.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9);
      volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    if (volume < 0) {
      const swap = (list: number[], size: number) => {
        for (let t = 0; t < list.length; t += size * 3) {
          for (let k = 0; k < size; k++) [list[t + size + k], list[t + size * 2 + k]] = [list[t + size * 2 + k], list[t + size + k]];
        }
      };
      swap(pos, 3);
      swap(index, 4);
      swap(weight, 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
    g.computeVertexNormals();
    g.setAttribute('matter', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(this.matter(color)), 1));
    this.parts.push(paint(g, color, variation, false));
  }

  merge() {
    return mergeGeometries(this.parts);
  }
}

function buildHead(b: BodyBuilder, p: Palette, build: Build) {
  if (build.machine !== undefined) return machineHead(b, build);
  const beanie = build.hair === 'beanie';
  buildFace(b, build);
  const bone = 'head' as const;
  b.loft([
    { bone, y: 0.226, rx: 0.036, rf: 0.032, rb: 0.052, z: -0.008 },
    { bone, y: 0.2, rx: 0.058, rf: 0.056, rb: 0.08, z: -0.002 },
    { bone, y: 0.165, rx: 0.068, rf: 0.076, rb: 0.092, z: 0.002 },
    { bone, y: 0.14, rx: 0.07, rf: 0.081, rb: 0.094, z: 0.004 },
    { bone, y: 0.121, rx: 0.068, rf: 0.072, rb: 0.092, z: 0.006 },
    { bone, y: 0.098, rx: 0.068, rf: 0.076, rb: 0.088, z: 0.007 },
    { bone, y: 0.072, rx: 0.062, rf: 0.075, rb: 0.08, z: 0.008 },
    { bone, y: 0.047, rx: 0.055, rf: 0.076, rb: 0.066, z: 0.01 },
    { bone, y: 0.022, rx: 0.046, rf: 0.07, rb: 0.05, z: 0.013 },
    { bone, y: 0.003, rx: 0.028, rf: 0.045, rb: 0.026, z: 0.034 },
  ], 12, p.skin, { variation: 0.022, turn: 0 });
  // Nose.
  b.loft([
    { bone, y: 0.131, rx: 0.007, rf: 0.008, rb: 0.012, z: 0.079 },
    { bone, y: 0.098, rx: 0.009, rf: 0.019, rb: 0.012, z: 0.081 },
    { bone, y: 0.084, rx: 0.0135, rf: 0.023, rb: 0.012, z: 0.08 },
    { bone, y: 0.075, rx: 0.011, rf: 0.013, rb: 0.01, z: 0.08 },
  ], 6, p.skin, { variation: 0.03, turn: 0 });
  // Lips.
  b.loft([
    { bone, y: 0.057, rx: 0.014, rf: 0.004, z: 0.0835 },
    { bone, y: 0.0505, rx: 0.021, rf: 0.0055, z: 0.0825 },
    { bone, y: 0.043, rx: 0.013, rf: 0.005, z: 0.0825 },
  ], 6, p.lips, { variation: 0.02, turn: 0 });
  for (const s of [1, -1]) {
    // Eye white, iris, upper lid and brow.
    const eye = (y: number, h: number, x: number, w: number, z: number, d: number, color: number) =>
      b.loft([
        { bone, y: y + h, rx: w * 0.55, rf: d, x: s * x, z },
        { bone, y, rx: w, rf: d, x: s * x, z },
        { bone, y: y - h, rx: w * 0.5, rf: d, x: s * x, z },
      ], 6, color, { variation: 0, turn: 0 });
    eye(0.1185, 0.0058, 0.0305, 0.0135, 0.0725, 0.005, 0xe9e2d8);
    eye(0.1188, 0.0062, 0.0292, 0.0058, 0.0755, 0.0045, 0x2a1c16);
    b.loft([
      { bone, y: 0.1275, rx: 0.0145, rf: 0.006, x: s * 0.0312, z: 0.0735 },
      { bone, y: 0.1235, rx: 0.0165, rf: 0.0075, x: s * 0.0312, z: 0.0725 },
    ], 6, p.hair, { variation: 0, turn: 0 });
    b.loft([
      { bone, y: 0.147, rx: 0.015, rf: 0.006, x: s * 0.034, z: 0.076 },
      { bone, y: 0.1405, rx: 0.018, rf: 0.006, x: s * 0.0325, z: 0.077 },
    ], 6, p.hair, { variation: 0, turn: 0 });
    // Ear.
    b.loft([
      { bone, y: 0.128, rx: 0.007, rf: 0.013, x: s * 0.071, z: -0.012 },
      { bone, y: 0.11, rx: 0.009, rf: 0.014, x: s * 0.072, z: -0.012 },
      { bone, y: 0.082, rx: 0.006, rf: 0.008, x: s * 0.067, z: -0.006 },
    ], 6, p.skin, { variation: 0.03 });
    // Loose strand framing the face.
    if (build.hair === 'ponytail') b.loft([
      { bone, y: 0.196, rx: 0.014, rf: 0.02, x: s * 0.05, z: 0.054 },
      { bone, y: 0.16, rx: 0.009, rf: 0.02, x: s * 0.067, z: 0.047 },
      { bone, y: 0.11, rx: 0.006, rf: 0.013, x: s * 0.072, z: 0.036 },
      { bone, y: 0.052, rx: 0.003, rf: 0.005, x: s * 0.064, z: 0.034 },
    ], 5, p.hair, { variation: 0.03 });
  }
  if (beanie) {
    b.loft([
      { bone, y: 0.262, rx: 0.02, rf: 0.02, rb: 0.026, z: -0.014 },
      { bone, y: 0.248, rx: 0.055, rf: 0.054, rb: 0.068, z: -0.01 },
      { bone, y: 0.212, rx: 0.079, rf: 0.08, rb: 0.1, z: -0.004 },
      { bone, y: 0.168, rx: 0.081, rf: 0.086, rb: 0.106, z: -0.002 },
    ], 11, build.hat ?? p.jacketDark, { variation: 0.04, turn: 0 });
    b.loft([
      { bone, y: 0.186, rx: 0.086, rf: 0.092, rb: 0.112, z: -0.002 },
      { bone, y: 0.15, rx: 0.085, rf: 0.09, rb: 0.111, z: -0.004 },
    ], 11, build.hat ?? p.jacketDark, { variation: 0.05, turn: 0 });
  }
  if (build.beard ?? beanie) {
    // Beard, wrapping the jaw.
    b.loft([
      { bone, y: 0.078, rx: 0.069, rf: 0.046, rb: 0.04, z: 0.012 },
      { bone, y: 0.044, rx: 0.062, rf: 0.076, rb: 0.03, z: 0.014 },
      { bone, y: 0.012, rx: 0.05, rf: 0.074, rb: 0.03, z: 0.016 },
      { bone, y: -0.014, rx: 0.03, rf: 0.045, rb: 0.02, z: 0.03 },
    ], 9, p.hair, { variation: 0.04, turn: 0 });
  }
  if (build.hair === 'helmet') {
    const shell = build.hat ?? p.jacketDark;
    b.loft([
      { bone, y: 0.274, rx: 0.03, rf: 0.036, rb: 0.04, z: -0.012 },
      { bone, y: 0.258, rx: 0.066, rf: 0.072, rb: 0.084, z: -0.008 },
      { bone, y: 0.216, rx: 0.092, rf: 0.096, rb: 0.116, z: -0.004 },
      { bone, y: 0.166, rx: 0.096, rf: 0.1, rb: 0.122, z: -0.003 },
      { bone, y: 0.15, rx: 0.099, rf: 0.104, rb: 0.124, z: -0.003 },
    ], 12, shell, { variation: 0.03, turn: 0 });
    // Down over the ears and the neck.
    b.loft([
      { bone, y: 0.16, rx: 0.095, rf: 0.012, rb: 0.12, z: -0.006 },
      { bone, y: 0.09, rx: 0.092, rf: 0.01, rb: 0.112, z: -0.01 },
      { bone, y: 0.03, rx: 0.076, rf: 0.006, rb: 0.092, z: -0.014 },
    ], 10, shell, { variation: 0.03 });
    // Visor: dark glass from brow to chin.
    b.loft([
      { bone, y: 0.165, rx: 0.09, rf: 0.088, rb: 0.01, z: 0.018 },
      { bone, y: 0.11, rx: 0.092, rf: 0.098, rb: 0.01, z: 0.018 },
      { bone, y: 0.05, rx: 0.082, rf: 0.094, rb: 0.01, z: 0.018 },
      { bone, y: 0.02, rx: 0.062, rf: 0.08, rb: 0.01, z: 0.018 },
    ], 12, 0x0f2030, { variation: 0.01, turn: 0 });
    b.loft([
      { bone, y: 0.176, rx: 0.1, rf: 0.106, rb: 0.02, z: 0.006 },
      { bone, y: 0.162, rx: 0.1, rf: 0.108, rb: 0.02, z: 0.006 },
    ], 12, 0xff9a3c, { variation: 0, turn: 0 });
    return;
  }
  if (build.hair === 'hood') {
    const cloth = build.hat ?? p.jacketDark;
    b.loft([
      { bone, y: 0.278, rx: 0.018, rf: 0.03, rb: 0.03, z: -0.03 },
      { bone, y: 0.256, rx: 0.06, rf: 0.07, rb: 0.084, z: -0.022 },
      { bone, y: 0.21, rx: 0.088, rf: 0.088, rb: 0.12, z: -0.014 },
      { bone, y: 0.172, rx: 0.094, rf: 0.088, rb: 0.13, z: -0.012 },
    ], 10, cloth, { variation: 0.05 });
    b.loft([
      { bone, y: 0.18, rx: 0.094, rf: 0.06, rb: 0.13, z: -0.014 },
      { bone, y: 0.11, rx: 0.095, rf: 0.056, rb: 0.128, z: -0.016 },
      { bone, y: 0.04, rx: 0.09, rf: 0.054, rb: 0.116, z: -0.016 },
      { bone: 'neck', y: 0.02, rx: 0.1, rf: 0.07, rb: 0.1, with: ['chest', 0.5] },
    ], 10, cloth, { variation: 0.05 });
    // Cloth over mouth and nose. Only the eyes show.
    b.loft([
      { bone, y: 0.098, rx: 0.07, rf: 0.092, rb: 0.03, z: 0.008 },
      { bone, y: 0.06, rx: 0.066, rf: 0.1, rb: 0.03, z: 0.008 },
      { bone, y: 0.012, rx: 0.056, rf: 0.082, rb: 0.03, z: 0.012 },
      { bone, y: -0.02, rx: 0.044, rf: 0.056, rb: 0.03, z: 0.012 },
    ], 10, p.belt, { variation: 0.04, turn: 0 });
    return;
  }
  if (beanie || build.hair === 'bald') return;
  if (build.hair !== 'ponytail') {
    // Cropped close, higher on top.
    b.loft([
      { bone, y: 0.258, rx: 0.03, rf: 0.036, rb: 0.036, z: -0.01 },
      { bone, y: 0.242, rx: 0.06, rf: 0.066, rb: 0.076, z: -0.006 },
      { bone, y: 0.208, rx: 0.074, rf: 0.078, rb: 0.097, z: -0.003 },
      { bone, y: 0.18, rx: 0.076, rf: 0.07, rb: 0.103, z: -0.002 },
      { bone, y: 0.158, rx: 0.075, rf: 0.012, rb: 0.103, z: -0.002 },
    ], 10, p.hair, { variation: 0.035 });
    b.loft([
      { bone, y: 0.17, rx: 0.075, rf: 0.004, rb: 0.088, z: -0.018 },
      { bone, y: 0.11, rx: 0.071, rf: 0.002, rb: 0.078, z: -0.024 },
      { bone, y: 0.062, rx: 0.055, rf: 0.002, rb: 0.052, z: -0.028 },
    ], 9, p.hair, { variation: 0.03 });
    if (build.hair === 'headband') b.loft([
      { bone, y: 0.188, rx: 0.08, rf: 0.086, rb: 0.109, z: -0.003 },
      { bone, y: 0.158, rx: 0.08, rf: 0.087, rb: 0.111, z: -0.003 },
    ], 11, build.hat ?? p.jacketDark, { variation: 0.04, turn: 0 });
    return;
  }
  // Hair: a cap swept back, and the back of the head.
  b.loft([
    { bone, y: 0.25, rx: 0.026, rf: 0.026, rb: 0.036, z: -0.014 },
    { bone, y: 0.236, rx: 0.055, rf: 0.054, rb: 0.074, z: -0.008 },
    { bone, y: 0.207, rx: 0.073, rf: 0.073, rb: 0.096, z: -0.003 },
    { bone, y: 0.176, rx: 0.0775, rf: 0.072, rb: 0.106, z: -0.002 },
    { bone, y: 0.158, rx: 0.077, rf: 0.02, rb: 0.108, z: -0.002 },
  ], 11, p.hair, { variation: 0.03, turn: 0 });
  b.loft([
    { bone, y: 0.17, rx: 0.077, rf: 0.012, rb: 0.092, z: -0.018 },
    { bone, y: 0.115, rx: 0.074, rf: 0.004, rb: 0.084, z: -0.022 },
    { bone, y: 0.06, rx: 0.06, rf: 0.004, rb: 0.06, z: -0.024 },
    { bone, y: 0.03, rx: 0.042, rf: 0.004, rb: 0.036, z: -0.026 },
  ], 9, p.hair, { variation: 0.03 });
  // Hair tie and ponytail.
  b.loft([
    { bone: 'tail1', y: 0.022, rx: 0.026, rf: 0.026 },
    { bone: 'tail1', y: -0.008, rx: 0.026, rf: 0.026 },
  ], 7, p.jacketDark);
  b.loft([
    { bone: 'tail1', y: 0.0, rx: 0.02, rf: 0.02 },
    { bone: 'tail1', y: -0.035, rx: 0.034, rf: 0.031 },
    { bone: 'tail2', y: 0, rx: 0.034, rf: 0.03, with: ['tail1', 0.5] },
    { bone: 'tail3', y: 0, rx: 0.029, rf: 0.026, with: ['tail2', 0.5] },
    { bone: 'tail3', y: -0.06, rx: 0.02, rf: 0.018 },
    { bone: 'tail3', y: -0.115, rx: 0.005, rf: 0.005 },
  ], 7, p.hair, { variation: 0.03 });
}

/** A smooth shell with a slit of light, and the joints of a neck below it. */
function machineHead(b: BodyBuilder, build: Build) {
  const bone = 'head' as const, shell = build.machine!, light = build.visor!;
  b.loft([
    { bone, y: 0.252, rx: 0.02, rf: 0.02, rb: 0.03, z: -0.012 },
    { bone, y: 0.24, rx: 0.052, rf: 0.052, rb: 0.07, z: -0.008 },
    { bone, y: 0.196, rx: 0.077, rf: 0.082, rb: 0.102, z: -0.002 },
    { bone, y: 0.15, rx: 0.08, rf: 0.092, rb: 0.106, z: 0 },
    { bone, y: 0.142, rx: 0.076, rf: 0.084, rb: 0.104, z: 0 },
  ], 14, shell, { variation: 0.015, turn: 0 });
  // The slit goes almost to the ears, with a brighter eye in it.
  b.loft([
    { bone, y: 0.143, rx: 0.074, rf: 0.084, rb: 0.1, z: 0 },
    { bone, y: 0.112, rx: 0.073, rf: 0.083, rb: 0.098, z: 0 },
  ], 14, 0x0c0e11, { variation: 0, turn: 0 });
  b.loft([
    { bone, y: 0.131, rx: 0.066, rf: 0.0875, rb: 0.01, z: 0 },
    { bone, y: 0.123, rx: 0.066, rf: 0.0875, rb: 0.01, z: 0 },
  ], 14, light, { variation: 0, turn: 0 });
  b.loft([
    { bone, y: 0.113, rx: 0.076, rf: 0.086, rb: 0.104, z: 0 },
    { bone, y: 0.07, rx: 0.07, rf: 0.084, rb: 0.09, z: 0.004 },
    { bone, y: 0.024, rx: 0.052, rf: 0.078, rb: 0.05, z: 0.012 },
    { bone, y: 0.004, rx: 0.034, rf: 0.056, rb: 0.03, z: 0.022 },
  ], 14, shell, { variation: 0.015, turn: 0 });
  for (const s of [1, -1]) b.loft([
    { bone, y: 0.16, rx: 0.012, rf: 0.022, x: s * 0.079, z: -0.016 },
    { bone, y: 0.1, rx: 0.014, rf: 0.026, x: s * 0.079, z: -0.016 },
    { bone, y: 0.06, rx: 0.008, rf: 0.014, x: s * 0.071, z: -0.014 },
  ], 7, 0x3a4147, { variation: 0.02 });
}
/** Plates over chest, back, arms and legs, with a light in the middle. */
function machinePlates(b: BodyBuilder, build: Build) {
  const shell = build.machine!, light = build.visor!;
  b.loft([
    { bone: 'chest', y: 0.225, rx: 0.09, rf: 0.07, rb: 0.084, z: 0 },
    { bone: 'chest', y: 0.17, rx: 0.15, rf: 0.122, rb: 0.12, z: 0 },
    { bone: 'chest', y: 0.06, rx: 0.152, rf: 0.138, rb: 0.122, z: 0 },
    { bone: 'chest', y: -0.01, rx: 0.118, rf: 0.126, rb: 0.112, z: 0 },
  ], 12, shell, { variation: 0.02 });
  b.loft([
    { bone: 'chest', y: 0.128, rx: 0.026, rf: 0.012, z: 0.128 },
    { bone: 'chest', y: 0.08, rx: 0.03, rf: 0.012, z: 0.13 },
  ], 8, light, { variation: 0 });
  b.loft([
    { bone: 'hips', y: 0.075, rx: 0.135, rf: 0.106, rb: 0.112, z: 0 },
    { bone: 'hips', y: -0.02, rx: 0.15, rf: 0.112, rb: 0.124, z: -0.004 },
    { bone: 'hips', y: -0.08, rx: 0.09, rf: 0.106, rb: 0.11, z: -0.004 },
  ], 12, shell, { variation: 0.02 });
  for (const side of ['L', 'R'] as const) {
    b.loft([
      { bone: `elbow${side}`, y: -0.04, rx: 0.042, rf: 0.044, rb: 0.044 },
      { bone: `elbow${side}`, y: -0.1, rx: 0.051, rf: 0.053, rb: 0.052 },
      { bone: `elbow${side}`, y: -0.21, rx: 0.039, rf: 0.04, rb: 0.04 },
    ], 9, shell, { variation: 0.02 });
    b.loft([
      { bone: `thigh${side}`, y: -0.08, rx: 0.074, rf: 0.082, rb: 0.03, z: 0.012 },
      { bone: `thigh${side}`, y: -0.2, rx: 0.074, rf: 0.082, rb: 0.03, z: 0.01 },
      { bone: `thigh${side}`, y: -0.33, rx: 0.056, rf: 0.064, rb: 0.024, z: 0.01 },
    ], 8, shell, { variation: 0.02, turn: 0 });
    b.loft([
      { bone: `shin${side}`, y: -0.05, rx: 0.017, rf: 0.0135, z: 0.095 },
      { bone: `shin${side}`, y: -0.09, rx: 0.017, rf: 0.0135, z: 0.095 },
    ], 6, light, { variation: 0 });
  }
}

/** Hats and what covers the face. */
function buildFace(b: BodyBuilder, build: Build) {
  const bone = 'head' as const;
  if (build.plate !== undefined) {
    b.loft([
      { bone, y: 0.205, rx: 0.078, rf: 0.09, rb: 0.01, z: 0.012 },
      { bone, y: 0.15, rx: 0.086, rf: 0.104, rb: 0.01, z: 0.012 },
      { bone, y: 0.05, rx: 0.084, rf: 0.108, rb: 0.01, z: 0.012 },
      { bone, y: -0.03, rx: 0.058, rf: 0.092, rb: 0.01, z: 0.014 },
    ], 10, build.plate, { variation: 0.05, turn: 0 });
    b.loft([
      { bone, y: 0.152, rx: 0.056, rf: 0.02, rb: 0.01, z: 0.1 },
      { bone, y: 0.1, rx: 0.056, rf: 0.02, rb: 0.01, z: 0.102 },
    ], 4, 0x0f1a14, { variation: 0, turn: 0.5 });
  }
  if (build.visor !== undefined) {
    b.loft([
      { bone, y: 0.135, rx: 0.074, rf: 0.086, rb: 0.01, z: 0.01 },
      { bone, y: 0.103, rx: 0.074, rf: 0.088, rb: 0.01, z: 0.01 },
    ], 12, build.visor, { variation: 0.01, turn: 0 });
    for (const s of [1, -1]) b.loft([
      { bone, y: 0.128, rx: 0.004, rf: 0.05, rb: 0.04, x: s * 0.075, z: -0.01 },
      { bone, y: 0.12, rx: 0.004, rf: 0.05, rb: 0.04, x: s * 0.075, z: -0.01 },
    ], 4, 0x1b1d20, { variation: 0 });
  }
  if (build.mask !== undefined) b.loft([
    { bone, y: 0.098, rx: 0.07, rf: 0.096, rb: 0.03, z: 0.008 },
    { bone, y: 0.06, rx: 0.067, rf: 0.104, rb: 0.03, z: 0.008 },
    { bone, y: 0.012, rx: 0.056, rf: 0.086, rb: 0.03, z: 0.012 },
    { bone, y: -0.02, rx: 0.04, rf: 0.054, rb: 0.03, z: 0.012 },
  ], 10, build.mask, { variation: 0.04, turn: 0 });
  const hat = build.hat ?? 0x222222;
  if (build.hair === 'cap') {
    b.loft([
      { bone, y: 0.27, rx: 0.024, rf: 0.026, rb: 0.03, z: -0.012 },
      { bone, y: 0.255, rx: 0.06, rf: 0.062, rb: 0.074, z: -0.008 },
      { bone, y: 0.216, rx: 0.081, rf: 0.084, rb: 0.102, z: -0.004 },
      { bone, y: 0.168, rx: 0.084, rf: 0.09, rb: 0.108, z: -0.003 },
    ], 12, hat, { variation: 0.035, turn: 0 });
    // The peak, a flat tongue in front.
    b.loft([
      { bone, y: 0.182, rx: 0.066, rf: 0.03, rb: 0.05, z: 0.1 },
      { bone, y: 0.172, rx: 0.072, rf: 0.066, rb: 0.05, z: 0.106 },
      { bone, y: 0.166, rx: 0.07, rf: 0.064, rb: 0.05, z: 0.106 },
    ], 10, hat, { variation: 0.06, turn: 0 });
  }
  if (build.hair === 'hardhat') {
    b.loft([
      { bone, y: 0.294, rx: 0.022, rf: 0.026, rb: 0.03, z: -0.012 },
      { bone, y: 0.28, rx: 0.062, rf: 0.068, rb: 0.08, z: -0.01 },
      { bone, y: 0.24, rx: 0.09, rf: 0.096, rb: 0.115, z: -0.006 },
      { bone, y: 0.186, rx: 0.098, rf: 0.106, rb: 0.124, z: -0.004 },
    ], 14, hat, { variation: 0.015, turn: 0 });
    b.loft([
      { bone, y: 0.188, rx: 0.102, rf: 0.118, rb: 0.128, z: -0.002 },
      { bone, y: 0.178, rx: 0.106, rf: 0.146, rb: 0.13, z: 0 },
    ], 14, hat, { variation: 0.01, turn: 0 });
    // Three ribs from front to back, and a lamp.
    for (const x of [-0.034, 0, 0.034]) b.loft([
      { bone, y: 0.3 - Math.abs(x) * 0.35, rx: 0.006, rf: 0.05, rb: 0.06, x, z: -0.012 },
      { bone, y: 0.25, rx: 0.007, rf: 0.098, rb: 0.116, x, z: -0.006 },
    ], 6, hat, { variation: 0.01 });
    b.loft([
      { bone, y: 0.236, rx: 0.017, rf: 0.014, x: 0, z: 0.1 },
      { bone, y: 0.206, rx: 0.017, rf: 0.014, x: 0, z: 0.108 },
    ], 8, LAMP, { variation: 0 });
  }
  if (build.hair === 'brim') {
    b.loft([
      { bone, y: 0.292, rx: 0.044, rf: 0.056, rb: 0.062, z: -0.008 },
      { bone, y: 0.28, rx: 0.07, rf: 0.078, rb: 0.09, z: -0.006 },
      { bone, y: 0.22, rx: 0.083, rf: 0.088, rb: 0.106, z: -0.004 },
      { bone, y: 0.186, rx: 0.086, rf: 0.092, rb: 0.11, z: -0.003 },
    ], 12, hat, { variation: 0.04, turn: 0 });
    b.loft([
      { bone, y: 0.212, rx: 0.087, rf: 0.093, rb: 0.111, z: -0.003 },
      { bone, y: 0.194, rx: 0.088, rf: 0.094, rb: 0.112, z: -0.003 },
    ], 12, 0x2c2018, { variation: 0.02, turn: 0 });
    b.loft([
      { bone, y: 0.196, rx: 0.1, rf: 0.11, rb: 0.12, z: -0.003 },
      { bone, y: 0.186, rx: 0.17, rf: 0.178, rb: 0.184, z: -0.003 },
      { bone, y: 0.178, rx: 0.168, rf: 0.176, rb: 0.182, z: -0.003 },
    ], 14, hat, { variation: 0.05, turn: 0 });
  }
}

function buildTorso(b: BodyBuilder, p: Palette) {
  // Neck.
  b.loft([
    { bone: 'head', y: 0.045, rx: 0.044, rf: 0.044, rb: 0.052, z: -0.012 },
    { bone: 'neck', y: 0.04, rx: 0.043, rf: 0.045, rb: 0.05, with: ['head', 0.4] },
    { bone: 'neck', y: 0, rx: 0.049, rf: 0.048, rb: 0.054, with: ['chest', 0.4] },
    { bone: 'chest', y: 0.21, rx: 0.075, rf: 0.056, rb: 0.056 },
  ], 9, p.skin, { variation: 0.022 });
  // Shirt, seen where the jacket is open and below its hem.
  b.loft([
    { bone: 'chest', y: 0.222, rx: 0.075, rf: 0.076, rb: 0.05 },
    { bone: 'chest', y: 0.12, rx: 0.12, rf: 0.121, rb: 0.08, z: 0.004 },
    { bone: 'chest', y: 0.0, rx: 0.118, rf: 0.107, rb: 0.08, with: ['spine', 0.35] },
    { bone: 'spine', y: 0.02, rx: 0.12, rf: 0.094, rb: 0.084, with: ['hips', 0.25] },
    { bone: 'hips', y: 0.05, rx: 0.13, rf: 0.095, rb: 0.092 },
  ], 12, p.shirt);
  // Jacket: a boxy cropped shell, open at the front.
  b.loft([
    { bone: 'chest', y: 0.262, rx: 0.066, rf: 0.044, rb: 0.066, z: -0.012, with: ['neck', 0.3] },
    { bone: 'chest', y: 0.236, rx: 0.112, rf: 0.066, rb: 0.083, z: -0.01 },
    { bone: 'chest', y: 0.205, rx: 0.158, rf: 0.09, rb: 0.1, z: -0.008 },
    { bone: 'chest', y: 0.155, rx: 0.165, rf: 0.112, rb: 0.113, z: -0.004 },
    { bone: 'chest', y: 0.085, rx: 0.158, rf: 0.118, rb: 0.112 },
    { bone: 'chest', y: 0.005, rx: 0.147, rf: 0.107, rb: 0.103, with: ['spine', 0.4] },
    { bone: 'spine', y: 0.03, rx: 0.146, rf: 0.107, rb: 0.106, with: ['hips', 0.3] },
    { bone: 'spine', y: 0.0, rx: 0.151, rf: 0.112, rb: 0.112, with: ['hips', 0.45] },
  ], 14, p.jacket);
  b.loft([
    { bone: 'spine', y: 0.012, rx: 0.156, rf: 0.117, rb: 0.117, with: ['hips', 0.45] },
    { bone: 'spine', y: -0.022, rx: 0.151, rf: 0.112, rb: 0.112, with: ['hips', 0.55] },
  ], 14, p.jacketDark);
  // Front opening, drawn as a shirt panel with lapels.
  b.loft([
    { bone: 'chest', y: 0.225, rx: 0.036, rf: 0.012, z: 0.071 },
    { bone: 'chest', y: 0.15, rx: 0.036, rf: 0.012, z: 0.106 },
    { bone: 'chest', y: 0.06, rx: 0.028, rf: 0.011, z: 0.112 },
    { bone: 'spine', y: 0.07, rx: 0.025, rf: 0.011, z: 0.1, with: ['chest', 0.4] },
    { bone: 'spine', y: -0.02, rx: 0.023, rf: 0.012, z: 0.106, with: ['hips', 0.5] },
  ], 6, p.shirt, { turn: 0 });
  for (const s of [1, -1]) {
    b.loft([
      { bone: 'chest', y: 0.262, rx: 0.02, rf: 0.012, x: s * 0.052, z: 0.032 },
      { bone: 'chest', y: 0.205, rx: 0.026, rf: 0.012, x: s * 0.056, z: 0.081 },
      { bone: 'chest', y: 0.13, rx: 0.013, rf: 0.01, x: s * 0.043, z: 0.112 },
    ], 5, p.jacketDark);
  }
  // Collar.
  b.loft([
    { bone: 'neck', y: 0.034, rx: 0.069, rf: 0.02, rb: 0.071, z: -0.006, with: ['chest', 0.6] },
    { bone: 'chest', y: 0.25, rx: 0.078, rf: 0.03, rb: 0.076, z: -0.01 },
    { bone: 'chest', y: 0.225, rx: 0.09, rf: 0.04, rb: 0.08, z: -0.01 },
  ], 9, p.jacketDark);
}

function buildLegs(b: BodyBuilder, p: Palette) {
  b.loft([
    { bone: 'hips', y: 0.082, rx: 0.13, rf: 0.095, rb: 0.096 },
    { bone: 'hips', y: 0.05, rx: 0.139, rf: 0.1, rb: 0.105 },
    { bone: 'hips', y: 0.005, rx: 0.158, rf: 0.104, rb: 0.122 },
    { bone: 'hips', y: -0.045, rx: 0.17, rf: 0.1, rb: 0.127, with: ['spine', 0] },
    { bone: 'hips', y: -0.09, rx: 0.14, rf: 0.082, rb: 0.105 },
    { bone: 'hips', y: -0.115, rx: 0.07, rf: 0.05, rb: 0.06 },
  ], 12, p.trousers);
  b.loft([
    { bone: 'hips', y: 0.094, rx: 0.137, rf: 0.103, rb: 0.103 },
    { bone: 'hips', y: 0.062, rx: 0.143, rf: 0.106, rb: 0.109 },
  ], 12, p.belt, { variation: 0.02 });
  b.loft([
    { bone: 'hips', y: 0.094, rx: 0.016, rf: 0.006, z: 0.103 },
    { bone: 'hips', y: 0.062, rx: 0.016, rf: 0.006, z: 0.106 },
  ], 4, 0xa79a7c, { variation: 0.02 });

  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1;
    const thigh = `thigh${side}` as const, shin = `shin${side}` as const, foot = `foot${side}` as const, toe = `toe${side}` as const;
    b.loft([
      { bone: thigh, y: 0.045, rx: 0.05, rf: 0.062, rb: 0.08, x: s * -0.01, with: ['hips', 0.75] },
      { bone: thigh, y: -0.02, rx: 0.079, rf: 0.085, rb: 0.106, x: s * -0.004, with: ['hips', 0.4] },
      { bone: thigh, y: -0.1, rx: 0.084, rf: 0.093, rb: 0.098 },
      { bone: thigh, y: -0.21, rx: 0.076, rf: 0.087, rb: 0.082, z: 0.004 },
      { bone: thigh, y: -0.32, rx: 0.063, rf: 0.07, rb: 0.066, z: 0.004 },
      { bone: thigh, y: -0.395, rx: 0.056, rf: 0.063, rb: 0.056, z: 0.004, with: [shin, 0.2] },
      { bone: shin, y: 0, rx: 0.055, rf: 0.064, rb: 0.052, with: [thigh, 0.5] },
      { bone: shin, y: -0.045, rx: 0.053, rf: 0.056, rb: 0.056, with: [thigh, 0.12] },
      { bone: shin, y: -0.125, rx: 0.056, rf: 0.051, rb: 0.074, z: -0.004 },
      { bone: shin, y: -0.23, rx: 0.05, rf: 0.047, rb: 0.062, z: -0.003 },
      { bone: shin, y: -0.33, rx: 0.044, rf: 0.046, rb: 0.05 },
      { bone: shin, y: -0.375, rx: 0.049, rf: 0.054, rb: 0.055 },
      { bone: shin, y: -0.392, rx: 0.041, rf: 0.046, rb: 0.046 },
    ], 10, p.trousers);
    // Thigh pocket.
    b.loft([
      { bone: thigh, y: -0.17, rx: 0.012, rf: 0.046, x: s * 0.079, z: 0.002 },
      { bone: thigh, y: -0.18, rx: 0.017, rf: 0.05, x: s * 0.078, z: 0.002 },
      { bone: thigh, y: -0.29, rx: 0.015, rf: 0.044, x: s * 0.067, z: 0.002 },
    ], 6, p.trousers, { variation: 0.05 });
    // Sock.
    b.loft([
      { bone: shin, y: -0.36, rx: 0.034, rf: 0.037 },
      { bone: foot, y: 0.0, rx: 0.036, rf: 0.04, rb: 0.042, with: [shin, 0.5] },
      { bone: foot, y: -0.03, rx: 0.036, rf: 0.045, rb: 0.045 },
    ], 8, p.shirt);
    // Shoe, from toe to heel. The front follows the toe bone.
    b.loft([
      { bone: toe, y: 0.078, rx: 0.022, rf: 0.016, rb: 0.007, z: 0.002 },
      { bone: toe, y: 0.06, rx: 0.038, rf: 0.026, rb: 0.008, z: 0.002 },
      { bone: toe, y: 0.02, rx: 0.048, rf: 0.036, rb: 0.008, z: 0.002, with: [foot, 0.15] },
      { bone: toe, y: -0.02, rx: 0.048, rf: 0.045, rb: 0.008, z: 0.002, with: [foot, 0.6] },
      { bone: foot, y: 0.055, rx: 0.043, rf: 0.063, rb: 0.01, z: -0.056 },
      { bone: foot, y: 0.025, rx: 0.039, rf: 0.078, rb: 0.01, z: -0.056 },
      { bone: foot, y: -0.02, rx: 0.039, rf: 0.083, rb: 0.01, z: -0.056 },
      { bone: foot, y: -0.052, rx: 0.033, rf: 0.075, rb: 0.01, z: -0.056 },
      { bone: foot, y: -0.066, rx: 0.02, rf: 0.05, rb: 0.01, z: -0.054 },
    ], 10, p.shoe, { axis: 'z', variation: 0.02 });
    b.loft([
      { bone: toe, y: 0.083, rx: 0.026, rf: 0.012, rb: 0.012, z: -0.013 },
      { bone: toe, y: 0.055, rx: 0.044, rf: 0.012, rb: 0.012, z: -0.013 },
      { bone: toe, y: 0.0, rx: 0.052, rf: 0.012, rb: 0.012, z: -0.013, with: [foot, 0.4] },
      { bone: foot, y: 0.05, rx: 0.044, rf: 0.012, rb: 0.012, z: -0.073 },
      { bone: foot, y: -0.03, rx: 0.043, rf: 0.014, rb: 0.012, z: -0.073 },
      { bone: foot, y: -0.072, rx: 0.026, rf: 0.014, rb: 0.012, z: -0.073 },
    ], 6, p.sole, { axis: 'z', variation: 0.02 });
  }
}

function buildArms(b: BodyBuilder, p: Palette) {
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1;
    const clavi = `clavi${side}` as const, arm = `arm${side}` as const, elbow = `elbow${side}` as const, hand = `hand${side}` as const;
    const fingers = `fingers${side}` as const, tips = `tips${side}` as const;
    // Shoulder and sleeve in one piece, so the shoulder keeps its shape when the arm lifts.
    b.loft([
      { bone: clavi, y: 0.026, rx: 0.028, rf: 0.032, rb: 0.04, x: s * 0.075, with: ['chest', 0.4] },
      { bone: clavi, y: 0.023, rx: 0.033, rf: 0.044, rb: 0.05, x: s * 0.116, with: [arm, 0.35] },
      { bone: arm, y: 0.0, rx: 0.046, rf: 0.054, rb: 0.056, x: s * -0.002, with: [clavi, 0.35] },
      { bone: arm, y: -0.045, rx: 0.053, rf: 0.059, rb: 0.059, x: s * 0.001, with: [clavi, 0.12] },
      { bone: arm, y: -0.1, rx: 0.051, rf: 0.056, rb: 0.054 },
      { bone: arm, y: -0.18, rx: 0.046, rf: 0.049, rb: 0.048 },
      { bone: arm, y: -0.24, rx: 0.044, rf: 0.044, rb: 0.049, with: [elbow, 0.2] },
      { bone: elbow, y: 0, rx: 0.043, rf: 0.042, rb: 0.05, with: [arm, 0.5] },
      { bone: elbow, y: -0.035, rx: 0.045, rf: 0.047, rb: 0.046, with: [arm, 0.1] },
      { bone: elbow, y: -0.095, rx: 0.045, rf: 0.048, rb: 0.045 },
    ], 10, p.jacket);
    b.loft([
      { bone: elbow, y: -0.082, rx: 0.048, rf: 0.051, rb: 0.048 },
      { bone: elbow, y: -0.118, rx: 0.046, rf: 0.049, rb: 0.046 },
    ], 10, p.jacketDark);
    b.loft([
      { bone: elbow, y: -0.09, rx: 0.036, rf: 0.04, rb: 0.038 },
      { bone: elbow, y: -0.15, rx: 0.034, rf: 0.037, rb: 0.035 },
      { bone: elbow, y: -0.215, rx: 0.024, rf: 0.028, rb: 0.028, with: [hand, 0.2] },
      { bone: hand, y: 0.0, rx: 0.021, rf: 0.027, rb: 0.027, with: [elbow, 0.4] },
      { bone: hand, y: -0.022, rx: 0.021, rf: 0.033, rb: 0.033 },
      { bone: hand, y: -0.055, rx: 0.02, rf: 0.041, rb: 0.038 },
      { bone: hand, y: -0.082, rx: 0.018, rf: 0.04, rb: 0.037, with: [fingers, 0.3] },
    ], 8, p.skin, { variation: 0.022 });
    b.loft([
      { bone: fingers, y: 0.006, rx: 0.017, rf: 0.036, rb: 0.037, with: [hand, 0.4] },
      { bone: fingers, y: -0.02, rx: 0.0155, rf: 0.036, rb: 0.036 },
      { bone: tips, y: 0, rx: 0.014, rf: 0.034, rb: 0.034, with: [fingers, 0.5] },
      { bone: tips, y: -0.028, rx: 0.0125, rf: 0.031, rb: 0.03 },
      { bone: tips, y: -0.046, rx: 0.007, rf: 0.024, rb: 0.022 },
    ], 8, p.skin, { variation: 0.03 });
    // Thumb, folded across the front of the hand.
    b.loft([
      { bone: hand, y: -0.016, rx: 0.014, rf: 0.013, x: s * -0.006, z: 0.03 },
      { bone: hand, y: -0.045, rx: 0.014, rf: 0.013, x: s * -0.014, z: 0.045 },
      { bone: hand, y: -0.078, rx: 0.011, rf: 0.011, x: s * -0.024, z: 0.046 },
      { bone: hand, y: -0.098, rx: 0.006, rf: 0.007, x: s * -0.03, z: 0.041 },
    ], 6, p.skin, { variation: 0.03 });
  }
}

/** What some wear over their clothes, so their shape says what they do. */
function buildGear(b: BodyBuilder, build: Build) {
  if (build.vest !== undefined) {
    b.loft([
      { bone: 'chest', y: 0.215, rx: 0.13, rf: 0.106, rb: 0.112, z: -0.004 },
      { bone: 'chest', y: 0.165, rx: 0.15, rf: 0.138, rb: 0.134, z: -0.002 },
      { bone: 'chest', y: 0.08, rx: 0.168, rf: 0.142, rb: 0.134 },
      { bone: 'chest', y: 0.0, rx: 0.16, rf: 0.13, rb: 0.124, with: ['spine', 0.4] },
      { bone: 'spine', y: 0.045, rx: 0.156, rf: 0.124, rb: 0.12, with: ['hips', 0.25] },
    ], 10, build.vest, { variation: 0.05 });
    for (const x of [-0.074, 0, 0.074]) b.loft([
      { bone: 'spine', y: 0.105, rx: 0.028, rf: 0.02, x, z: 0.122, with: ['chest', 0.5] },
      { bone: 'spine', y: 0.035, rx: 0.028, rf: 0.02, x, z: 0.12, with: ['chest', 0.3] },
    ], 5, build.vest, { variation: 0.1 });
  }
  if (build.pads !== undefined) for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1;
    b.loft([
      { bone: `arm${side}`, y: 0.04, rx: 0.04, rf: 0.05, rb: 0.05, x: s * 0.006, with: [`clavi${side}`, 0.3] },
      { bone: `arm${side}`, y: 0.01, rx: 0.064, rf: 0.07, rb: 0.068, x: s * 0.008, with: [`clavi${side}`, 0.15] },
      { bone: `arm${side}`, y: -0.08, rx: 0.068, rf: 0.072, rb: 0.07, x: s * 0.008 },
      { bone: `arm${side}`, y: -0.115, rx: 0.058, rf: 0.062, rb: 0.06, x: s * 0.008 },
    ], 8, build.pads, { variation: 0.05 });
    b.loft([
      { bone: `shin${side}`, y: 0.05, rx: 0.036, rf: 0.036, rb: 0.01, z: 0.05, with: [`thigh${side}`, 0.4] },
      { bone: `shin${side}`, y: -0.01, rx: 0.052, rf: 0.04, rb: 0.01, z: 0.052 },
      { bone: `shin${side}`, y: -0.2, rx: 0.044, rf: 0.034, rb: 0.01, z: 0.04 },
      { bone: `shin${side}`, y: -0.32, rx: 0.034, rf: 0.026, rb: 0.01, z: 0.038 },
    ], 8, build.pads, { variation: 0.05, turn: 0 });
  }
  if (build.coat !== undefined) for (const side of ['L', 'R'] as const) {
    // Two tails that follow the thighs, open in front.
    const s = side === 'L' ? 1 : -1, thigh = `thigh${side}` as const;
    b.loft([
      { bone: 'hips', y: 0.1, rx: 0.084, rf: 0.085, rb: 0.125, x: s * 0.088, z: -0.008 },
      { bone: 'hips', y: -0.04, rx: 0.104, rf: 0.078, rb: 0.15, x: s * 0.112, z: -0.012, with: [thigh, 0.2] },
      { bone: thigh, y: -0.12, rx: 0.106, rf: 0.082, rb: 0.156, x: s * 0.042, z: -0.02, with: ['hips', 0.3] },
      { bone: thigh, y: -0.3, rx: 0.112, rf: 0.082, rb: 0.17, x: s * 0.056, z: -0.03, with: ['hips', 0.18] },
      { bone: thigh, y: -0.53, rx: 0.118, rf: 0.07, rb: 0.186, x: s * 0.07, z: -0.05, with: ['hips', 0.16] },
    ], 9, build.coat, { variation: 0.05 });
  }
}

/** Aprons, straps, bottles and cloaks. */
function buildWear(b: BodyBuilder, build: Build) {
  const both = [['L', 1], ['R', -1]] as const;
  if (build.apron !== undefined) {
    b.loft([
      { bone: 'chest', y: 0.14, rx: 0.07, rf: 0.012, z: 0.122 },
      { bone: 'chest', y: 0.03, rx: 0.094, rf: 0.012, z: 0.122 },
      { bone: 'spine', y: 0.03, rx: 0.122, rf: 0.014, z: 0.112, with: ['hips', 0.4] },
      { bone: 'hips', y: 0.04, rx: 0.145, rf: 0.016, z: 0.1 },
      { bone: 'hips', y: -0.12, rx: 0.15, rf: 0.02, z: 0.108 },
      { bone: 'hips', y: -0.3, rx: 0.15, rf: 0.02, z: 0.13, with: ['thighL', 0.22] },
    ], 8, build.apron, { variation: 0.05, turn: 0 });
    for (const s of [1, -1]) b.loft([
      { bone: 'chest', y: 0.245, rx: 0.012, rf: 0.008, x: s * 0.06, z: 0.05 },
      { bone: 'chest', y: 0.2, rx: 0.012, rf: 0.008, x: s * 0.062, z: 0.098 },
      { bone: 'chest', y: 0.13, rx: 0.012, rf: 0.008, x: s * 0.058, z: 0.126 },
    ], 4, build.apron, { variation: 0.05 });
    b.loft([
      { bone: 'hips', y: -0.05, rx: 0.06, rf: 0.012, z: 0.122 },
      { bone: 'hips', y: -0.14, rx: 0.066, rf: 0.012, z: 0.128 },
    ], 6, build.apron, { variation: 0.14, turn: 0 });
  }
  if (build.strips !== undefined) {
    const out = build.vest === undefined ? 0 : 0.026;
    for (const [y, k] of [[0.13, 0], [0.055, 0.002]]) b.loft([
      { bone: 'chest', y: y + 0.013, rx: 0.166 + out * 0.3, rf: 0.121 + out, rb: 0.117 + out, z: k },
      { bone: 'chest', y: y - 0.013, rx: 0.165 + out * 0.3, rf: 0.122 + out, rb: 0.117 + out, z: k },
    ], 14, build.strips, { variation: 0.01 });
    for (const [n, s] of both) b.loft([
      { bone: `elbow${n}`, y: -0.05, rx: 0.048, rf: 0.051, rb: 0.049, x: 0 },
      { bone: `elbow${n}`, y: -0.072, rx: 0.048, rf: 0.051, rb: 0.049, x: s * 0.0005 },
    ], 10, build.strips, { variation: 0.01 });
  }
  if (build.braces !== undefined) for (const [, s] of both) for (const back of [false, true]) {
    const z = (k: number) => (back ? -k : k);
    b.loft([
      { bone: 'chest', y: 0.246, rx: 0.017, rf: 0.007, x: s * 0.085, z: z(0.03) },
      { bone: 'chest', y: 0.17, rx: 0.017, rf: 0.007, x: s * 0.088, z: z(0.104) },
      { bone: 'chest', y: 0.05, rx: 0.017, rf: 0.007, x: s * 0.078, z: z(0.117) },
      { bone: 'spine', y: 0.0, rx: 0.017, rf: 0.007, x: s * 0.07, z: z(0.112), with: ['hips', 0.5] },
      { bone: 'hips', y: 0.06, rx: 0.017, rf: 0.007, x: s * 0.068, z: z(0.108) },
    ], 5, build.braces, { variation: 0.03 });
  }
  if (build.tank !== undefined) {
    b.loft([
      { bone: 'chest', y: 0.22, rx: 0.024, rf: 0.024, z: -0.175 },
      { bone: 'chest', y: 0.19, rx: 0.062, rf: 0.06, z: -0.175 },
      { bone: 'chest', y: -0.1, rx: 0.066, rf: 0.064, z: -0.175 },
      { bone: 'chest', y: -0.13, rx: 0.03, rf: 0.03, z: -0.175 },
    ], 10, build.tank, { variation: 0.02 });
    b.loft([
      { bone: 'chest', y: 0.265, rx: 0.012, rf: 0.012, z: -0.175 },
      { bone: 'chest', y: 0.215, rx: 0.016, rf: 0.016, z: -0.175 },
    ], 6, 0x24282a);
    for (const y of [0.13, -0.03]) b.loft([
      { bone: 'chest', y: y + 0.012, rx: 0.07, rf: 0.068, z: -0.175 },
      { bone: 'chest', y: y - 0.012, rx: 0.07, rf: 0.068, z: -0.175 },
    ], 10, 0x24282a, { variation: 0.02 });
  }
  if (build.cloak !== undefined) {
    b.loft([
      { bone: 'neck', y: 0.01, rx: 0.088, rf: 0.07, rb: 0.094, z: -0.012, with: ['chest', 0.7] },
      { bone: 'chest', y: 0.225, rx: 0.17, rf: 0.098, rb: 0.12, z: -0.012 },
      { bone: 'chest', y: 0.15, rx: 0.218, rf: 0.128, rb: 0.15, z: -0.014 },
      { bone: 'chest', y: 0.05, rx: 0.226, rf: 0.14, rb: 0.17, z: -0.016 },
    ], 11, build.cloak, { variation: 0.06 });
    // The long part hangs behind and follows the legs.
    for (const [n, s] of both) b.loft([
      { bone: 'chest', y: 0.12, rx: 0.09, rf: 0.0, rb: 0.06, x: s * 0.086, z: -0.11 },
      { bone: 'spine', y: 0.02, rx: 0.1, rf: 0.0, rb: 0.07, x: s * 0.09, z: -0.12, with: ['hips', 0.4] },
      { bone: 'hips', y: -0.1, rx: 0.11, rf: 0.0, rb: 0.08, x: s * 0.1, z: -0.14, with: [`thigh${n}`, 0.12] },
      { bone: 'hips', y: -0.34, rx: 0.12, rf: 0.0, rb: 0.08, x: s * 0.11, z: -0.17, with: [`thigh${n}`, 0.4] },
      { bone: 'hips', y: -0.54, rx: 0.126, rf: 0.0, rb: 0.07, x: s * 0.116, z: -0.2, with: [`thigh${n}`, 0.5] },
    ], 7, build.cloak, { variation: 0.07 });
  }
}

/** Builds a fighter's rig and its single skinned mesh. */
export function createFighter({ palette, build }: Look): { rig: Rig; mesh: THREE.SkinnedMesh } {
  const rig = createRig(build.shoulders);
  // Shape the body with the arms part-way up. It then bends equally well down and forward.
  for (const [name, z] of [['armL', 0.7], ['armR', -0.7]] as const) rig.joints[name].bone.rotation.z = z;
  for (const name of BONE_NAMES) updateJoint(rig.joints[name]);
  rig.root.updateMatrixWorld(true);

  const hard = new Set([build.tank, build.visor, palette.shoe, palette.belt, palette.sole, build.pads, build.hair === 'helmet' || build.hair === 'hardhat' ? build.hat : undefined, build.plate]);
  const lights = new Set([build.visor, LAMP]);
  const b = new BodyBuilder(rig, build, (c) => (lights.has(c) ? MATTER.light : build.machine !== undefined ? MATTER.hard : c === palette.skin || c === palette.lips ? MATTER.skin : c === palette.hair ? MATTER.hair : hard.has(c) ? MATTER.hard : c === 0xe9e2d8 || c === 0x2a1c16 ? MATTER.eye : MATTER.cloth));
  buildTorso(b, palette);
  buildLegs(b, palette);
  buildArms(b, palette);
  buildHead(b, palette, build);
  buildGear(b, build);
  buildWear(b, build);
  if (build.machine !== undefined) machinePlates(b, build);

  const material = bodyMaterial();
  const mesh = new THREE.SkinnedMesh(b.merge(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  // The mesh follows the bones, so its own bounds say nothing about where it is.
  mesh.frustumCulled = false;
  rig.root.add(mesh);
  const skeleton = new THREE.Skeleton(BONE_NAMES.map((n) => rig.joints[n].bone));
  mesh.bind(skeleton, new THREE.Matrix4());
  return { rig, mesh };
}
