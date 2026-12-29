import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Item } from '../combat/items';
import type { Fighter } from '../combat/fighter';
import { WEAPONS, type WeaponKind } from '../combat/weapons';
import { smooth } from '../core/math';
import { HILT, PALM } from '../anim/solver';
import { paint } from './stageMesh';

const C = { steel: 0x4b5259, dark: 0x25282c, grip: 0x1d1f21, wood: 0x7d4a2a, brass: 0xc99a3f, glass: 0x3f7a4c, label: 0xd8c9a3, red: 0xb8452b, bright: 0xaab6c0, edge: 0xeef4f8, olive: 0x4d5240, shell: 0xc9ccd0, wrap: 0x1f2a44, iron: 0x34363a };

type V = [number, number, number];
/** A box from its centre and size, optionally tapered toward the front and tilted, in degrees. */
const box = (size: V, at: V, color: number, tilt = 0, taper = 1) => {
  const g = new THREE.BoxGeometry(...size).toNonIndexed();
  const p = g.getAttribute('position');
  if (taper !== 1) for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setXY(i, p.getX(i) * taper, p.getY(i) * taper);
  g.rotateX((tilt * Math.PI) / 180).translate(...at).deleteAttribute('uv');
  g.computeVertexNormals();
  return paint(g, color, 0.05, false);
};
/** A round part along z. `rings` are [z, radius]. */
const round = (rings: [number, number][], x: number, y: number, color: number, sides = 7) => {
  const g = new THREE.LatheGeometry(rings.map(([z, r]) => new THREE.Vector2(r, z)), sides).toNonIndexed();
  g.rotateX(Math.PI / 2).translate(x, y, 0).deleteAttribute('uv');
  g.computeVertexNormals();
  return paint(g, color, 0.05, false);
};

/** A ring around z, for guards and coils. */
const ring = (r: number, tube: number, z: number, color: number, y = 0, sides = 10) => {
  const g = new THREE.TorusGeometry(r, tube, 5, sides).toNonIndexed().translate(0, y, z).deleteAttribute('uv');
  g.computeVertexNormals();
  return paint(g, color, 0.05, false);
};
/**
 * A blade seen from the side: points along the spine and along the edge as [z, y], with a thick
 * middle and thin borders, so both bevels catch the light.
 */
const blade = (spine: [number, number][], edge: [number, number][], thick: number, color: number, bevel: number) => {
  const pos: number[] = [], tint: number[] = [];
  const c = new THREE.Color(color), e = new THREE.Color(bevel);
  const tri = (a: V, b: V, d: V, k: THREE.Color) => {
    for (const v of [a, b, d]) {
      pos.push(...v);
      tint.push(k.r, k.g, k.b);
    }
  };
  for (const s of [1, -1]) for (let i = 0; i < spine.length - 1; i++) {
    const at = (list: [number, number][], k: number, x: number): V => [x, list[k][1], list[k][0]];
    const mid = (k: number): V => [s * thick, spine[k][1] * 0.62 + edge[k][1] * 0.38, spine[k][0] * 0.62 + edge[k][0] * 0.38];
    const quad = (a: V, b: V, d: V, f: V, k: THREE.Color) => {
      if (s > 0) (tri(a, b, d, k), tri(b, f, d, k));
      else (tri(a, d, b, k), tri(b, d, f, k));
    };
    const back = s * thick * 0.7;
    quad(at(spine, i, back), at(spine, i + 1, back), mid(i), mid(i + 1), c);
    quad(mid(i), mid(i + 1), at(edge, i, 0), at(edge, i + 1, 0), e);
    if (s > 0) (tri(at(spine, i, thick * 0.7), at(spine, i, -thick * 0.7), at(spine, i + 1, thick * 0.7), c), tri(at(spine, i + 1, thick * 0.7), at(spine, i, -thick * 0.7), at(spine, i + 1, -thick * 0.7), c));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
};

type Parts = THREE.BufferGeometry[];
/** `steel` shines, `glow` gives off its own light. */
interface Model { body?: Parts; steel?: Parts; glow?: Parts }
const KATANA_Z = [0.06, 0.2, 0.34, 0.48, 0.62, 0.74, 0.8];
/** The gentle curve of the sword: the point ends up behind the handle's line. */
const curve = (z: number) => 0.042 * ((z - 0.06) / 0.74) ** 2;

/** A curved plate standing on z, bent round the arm behind it. Its face looks along -y, away from the knuckles. */
const plate = (width: number, bottom: number, top: number, off: number, bend: number, thick: number, color: number, taper = 0.72): THREE.BufferGeometry => {
  const pos: number[] = [], tint: number[] = [], c = new THREE.Color(color), k = new THREE.Color();
  const h = top - bottom, slope = Math.min(0.09, h * 0.25);
  const rows = [[bottom, taper], [bottom + slope, 1], [bottom + h * 0.5, 1.02], [top - slope, 1], [top, Math.min(1, taper + 0.1)]], n = 6;
  const at = (r: number, i: number, back: number): V => {
    const u = (i / n) * 2 - 1, [z, w] = rows[r];
    return [u * w * width * 0.5, off + bend * u * u + back * thick, z];
  };
  const quad = (a: V, b: V, d: V, e: V, shade: number) => {
    k.copy(c).multiplyScalar(shade);
    for (const v of [a, b, d, a, d, e]) (pos.push(...v), tint.push(k.r, k.g, k.b));
  };
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) {
    const shade = 0.92 + ((r * 7 + i * 5) % 4) * 0.05;
    quad(at(r, i, 0), at(r, i + 1, 0), at(r + 1, i + 1, 0), at(r + 1, i, 0), shade);
    quad(at(r, i + 1, 1), at(r, i, 1), at(r + 1, i, 1), at(r + 1, i + 1, 1), 0.6);
  }
  for (let r = 0; r < rows.length - 1; r++) (quad(at(r, 0, 1), at(r, 0, 0), at(r + 1, 0, 0), at(r + 1, 0, 1), 0.75), quad(at(r, n, 0), at(r, n, 1), at(r + 1, n, 1), at(r + 1, n, 0), 0.75));
  for (let i = 0; i < n; i++) (quad(at(0, i, 1), at(0, i + 1, 1), at(0, i + 1, 0), at(0, i, 0), 0.7), quad(at(4, i, 0), at(4, i + 1, 0), at(4, i + 1, 1), at(4, i, 1), 0.9));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
};

/** The grip is at the origin, the barrel or blade runs along +z and up is +y. */
const MODELS: Record<WeaponKind, () => Model> = {
  pistol: () => ({ body: [
    box([0.028, 0.1, 0.045], [0, -0.012, -0.006], C.grip, 14),
    ...[-0.03, -0.012, 0.006].map((y) => box([0.0305, 0.006, 0.034], [0, y, -0.004 - y * 0.25], C.dark, 14)),
    box([0.031, 0.008, 0.052], [0, -0.062, -0.018], C.steel, 14),
    box([0.03, 0.022, 0.17], [0, 0.036, 0.07], C.dark),
    box([0.012, 0.01, 0.055], [0, 0.0, 0.05], C.dark),
    box([0.008, 0.032, 0.008], [0, 0.014, 0.076], C.dark),
    box([0.006, 0.02, 0.008], [0, 0.018, 0.048], C.steel, -14),
    box([0.006, 0.01, 0.01], [0, 0.082, 0.15], C.red),
    box([0.022, 0.01, 0.01], [0, 0.081, -0.025], C.dark),
    round([[0.16, 0.0001], [0.16, 0.009], [0.172, 0.009], [0.172, 0.0001]], 0, 0.06, C.dark),
  ], steel: [
    box([0.031, 0.034, 0.2], [0, 0.06, 0.065], C.steel, 0, 0.92),
    ...[-0.024, -0.016, -0.008, 0].map((z) => box([0.0325, 0.026, 0.003], [0, 0.06, z], C.bright)),
    box([0.012, 0.004, 0.034], [0.01, 0.077, 0.055], C.brass),
  ] }),
  revolver: () => ({ body: [
    box([0.03, 0.075, 0.042], [0, -0.006, -0.012], C.wood, 24),
    box([0.032, 0.04, 0.048], [0, -0.046, -0.034], C.wood, 40),
    box([0.012, 0.03, 0.012], [0, 0.078, -0.032], C.dark, -30),
    box([0.008, 0.026, 0.008], [0, 0.01, 0.07], C.dark),
    box([0.012, 0.008, 0.05], [0, -0.002, 0.046], C.dark),
  ], steel: [
    box([0.026, 0.05, 0.1], [0, 0.045, 0.03], C.bright),
    round([[0.012, 0.0001], [0.012, 0.024], [0.018, 0.028], [0.056, 0.028], [0.062, 0.024], [0.062, 0.0001]], 0, 0.046, C.steel, 6),
    round([[0.075, 0.0001], [0.075, 0.0125], [0.235, 0.0115], [0.25, 0.013], [0.25, 0.0001]], 0, 0.06, C.bright, 8),
    box([0.012, 0.016, 0.15], [0, 0.036, 0.15], C.steel),
    box([0.008, 0.012, 0.15], [0, 0.077, 0.15], C.steel),
    box([0.005, 0.014, 0.014], [0, 0.088, 0.236], C.red),
  ] }),
  smg: () => ({ body: [
    box([0.03, 0.1, 0.042], [0, -0.012, -0.004], C.grip, 12),
    box([0.042, 0.062, 0.25], [0, 0.056, 0.05], C.dark),
    box([0.036, 0.016, 0.22], [0, 0.095, 0.04], C.steel),
    box([0.024, 0.17, 0.034], [0, -0.055, 0.115], C.steel, -9),
    ...[-0.02, -0.06, -0.1].map((y) => box([0.0255, 0.005, 0.036], [0, y, 0.12 - y * 0.16], C.dark, -9)),
    round([[0.17, 0.0001], [0.17, 0.014], [0.24, 0.014], [0.24, 0.018], [0.27, 0.018], [0.27, 0.0001]], 0, 0.058, C.steel),
    box([0.012, 0.012, 0.17], [0, 0.078, -0.13], C.steel),
    box([0.026, 0.085, 0.016], [0, 0.042, -0.215], C.dark),
    box([0.044, 0.01, 0.05], [0, 0.058, 0.1], C.red),
  ] }),
  rifle: () => ({ body: [
    box([0.032, 0.1, 0.044], [0, -0.014, -0.006], C.grip, 18),
    box([0.044, 0.06, 0.24], [0, 0.05, 0.06], C.olive),
    box([0.04, 0.03, 0.22], [0, 0.092, 0.06], C.dark),
    box([0.028, 0.075, 0.056], [0, -0.012, 0.115], C.steel, -8),
    box([0.028, 0.07, 0.056], [0, -0.07, 0.132], C.steel, -20),
    box([0.046, 0.05, 0.2], [0, 0.056, 0.28], C.olive, 0, 0.88),
    ...[0.21, 0.245, 0.28, 0.315, 0.35].map((z) => box([0.05, 0.014, 0.014], [0, 0.066, z], C.dark)),
    round([[0.38, 0.0001], [0.38, 0.01], [0.5, 0.01], [0.5, 0.0155], [0.555, 0.0155], [0.555, 0.0001]], 0, 0.062, C.dark),
    box([0.03, 0.05, 0.12], [0, 0.046, -0.12], C.dark),
    box([0.038, 0.088, 0.1], [0, 0.028, -0.21], C.olive, 0),
    box([0.04, 0.1, 0.014], [0, 0.026, -0.266], C.grip),
    // Sight on a rail.
    box([0.02, 0.012, 0.2], [0, 0.112, 0.07], C.steel),
    box([0.036, 0.038, 0.062], [0, 0.136, 0.045], C.dark),
    box([0.007, 0.03, 0.008], [0, 0.1, 0.37], C.steel),
  ], glow: [box([0.022, 0.022, 0.002], [0, 0.138, 0.0775], 0xff5a3c)] }),
  shotgun: () => ({ body: [
    box([0.034, 0.095, 0.048], [0, -0.012, -0.018], C.wood, 24),
    box([0.044, 0.07, 0.21], [0, 0.045, 0.05], C.steel),
    box([0.0455, 0.022, 0.06], [0, 0.056, 0.07], C.dark),
    box([0.04, 0.062, 0.2], [0, 0.012, -0.16], C.wood, 11),
    box([0.044, 0.105, 0.05], [0, -0.012, -0.265], C.wood, 6),
    box([0.046, 0.11, 0.012], [0, -0.014, -0.294], C.grip, 6),
    round([[0.14, 0.0001], [0.14, 0.015], [0.55, 0.015], [0.55, 0.0001]], 0, 0.062, C.dark),
    round([[0.14, 0.0001], [0.14, 0.013], [0.47, 0.013], [0.47, 0.0001]], 0, 0.028, C.steel),
    round([[0.21, 0.0001], [0.21, 0.026], [0.24, 0.03], [0.35, 0.03], [0.38, 0.026], [0.38, 0.0001]], 0, 0.03, C.wood, 8),
    ...[0.25, 0.275, 0.3, 0.325].map((z) => ring(0.03, 0.0025, z, C.grip, 0.03, 8)),
    box([0.007, 0.012, 0.012], [0, 0.083, 0.53], C.brass),
  ] }),
  laserpistol: () => ({ body: [
    box([0.03, 0.1, 0.046], [0, -0.012, -0.008], C.grip, 16),
    box([0.036, 0.05, 0.15], [0, 0.05, 0.04], C.shell),
    box([0.03, 0.02, 0.06], [0, 0.082, 0.0], C.shell, -8),
    box([0.01, 0.01, 0.055], [0, 0.0, 0.05], C.dark),
    box([0.026, 0.026, 0.05], [0, 0.045, -0.05], C.dark),
  ], steel: [
    round([[0.11, 0.0001], [0.11, 0.013], [0.18, 0.011], [0.18, 0.017], [0.2, 0.014], [0.2, 0.0001]], 0, 0.052, C.steel, 8),
    ...[0.128, 0.146, 0.164].map((z) => ring(0.0155, 0.003, z, C.bright, 0.052, 8)),
  ], glow: [
    box([0.0375, 0.012, 0.07], [0, 0.052, 0.035], 0x4ff0ff),
    box([0.006, 0.006, 0.05], [0, 0.0935, 0.002], 0x4ff0ff, -8),
    round([[0.199, 0.0001], [0.199, 0.008], [0.2015, 0.0001]], 0, 0.052, 0xb8fbff, 8),
  ] }),
  laserrifle: () => ({ body: [
    box([0.032, 0.1, 0.044], [0, -0.014, -0.006], C.grip, 18),
    box([0.05, 0.07, 0.2], [0, 0.052, 0.05], C.shell),
    box([0.056, 0.04, 0.12], [0, 0.03, -0.08], C.dark),
    box([0.042, 0.1, 0.12], [0, 0.02, -0.2], C.shell, 6, 0.8),
    box([0.044, 0.11, 0.014], [0, 0.014, -0.264], C.grip, 6),
    box([0.034, 0.03, 0.16], [0, 0.016, 0.29], C.dark),
    box([0.03, 0.075, 0.04], [0, -0.012, 0.11], C.dark, -6),
    // Two rails with the light running between them.
    box([0.012, 0.03, 0.4], [0.019, 0.056, 0.36], C.steel, 0, 0.8),
    box([0.012, 0.03, 0.4], [-0.019, 0.056, 0.36], C.steel, 0, 0.8),
    box([0.024, 0.03, 0.11], [0, 0.112, 0.03], C.dark),
  ], steel: [
    ...[0.2, 0.28, 0.36, 0.44, 0.52].map((z) => box([0.056, 0.044, 0.012], [0, 0.056, z], C.bright)),
    round([[-0.03, 0.0001], [-0.03, 0.02], [0.1, 0.02], [0.1, 0.0001]], 0, 0.098, C.steel, 8),
  ], glow: [
    box([0.012, 0.012, 0.42], [0, 0.056, 0.36], 0xff3448),
    box([0.0515, 0.012, 0.11], [0, 0.056, 0.05], 0xff3448),
    box([0.016, 0.016, 0.002], [0, 0.114, 0.0865], 0xff8a92),
  ] }),
  knife: () => ({ body: [
    round([[-0.062, 0.0001], [-0.062, 0.013], [-0.05, 0.016], [-0.02, 0.0135], [0.02, 0.0155], [0.048, 0.013], [0.048, 0.0001]], 0, 0, C.grip, 6),
    ...[-0.034, -0.016, 0.002, 0.02].map((z) => ring(0.0145, 0.0018, z, C.dark, 0, 6)),
    box([0.012, 0.05, 0.01], [0, -0.004, 0.052], C.steel),
  ], steel: [blade([[0.056, 0.012], [0.13, 0.014], [0.2, 0.012], [0.24, 0.006], [0.272, -0.006]], [[0.056, -0.014], [0.13, -0.02], [0.2, -0.02], [0.24, -0.015], [0.274, -0.007]], 0.0028, C.bright, C.edge)] }),
  katana: () => ({ body: [
    // Wrapped handle: dark cloth crossing over pale skin.
    box([0.021, 0.029, 0.25], [0, 0, -0.085], C.label),
    ...Array.from({ length: 10 }, (_, i) => box([0.0245, 0.0125, 0.03], [0, i % 2 ? 0.006 : -0.006, -0.198 + i * 0.025], C.wrap, i % 2 ? 34 : -34)),
    box([0.026, 0.034, 0.014], [0, 0, -0.213], C.brass),
    round([[0.04, 0.0001], [0.04, 0.034], [0.043, 0.037], [0.047, 0.034], [0.047, 0.0001]], 0, 0, C.dark, 10),
    ring(0.0355, 0.0022, 0.0435, C.brass),
    box([0.013, 0.03, 0.02], [0, 0.001, 0.056], C.brass),
  ], steel: [blade(KATANA_Z.map((z) => [z, 0.014 + curve(z)]), KATANA_Z.map((z, i) => (i === 6 ? [0.803, 0.0135 + curve(0.8)] : [z, -0.014 + curve(z) + (i === 5 ? 0.003 : 0)])), 0.0034, C.bright, C.edge)] }),
  baton: () => ({ body: [
    round([[-0.09, 0.0001], [-0.09, 0.018], [-0.075, 0.02], [0.06, 0.017], [0.066, 0.024], [0.08, 0.024], [0.08, 0.0001]], 0, 0, C.grip, 8),
    ...[-0.05, -0.028, -0.006, 0.016, 0.038].map((z) => ring(0.0185, 0.0024, z, C.dark, 0, 8)),
    round([[0.08, 0.0001], [0.08, 0.014], [0.3, 0.013], [0.3, 0.0001]], 0, 0, C.dark, 8),
    round([[0.3, 0.0001], [0.3, 0.016], [0.5, 0.015], [0.52, 0.009], [0.52, 0.0001]], 0, 0, C.shell, 8),
  ], steel: [...[0.32, 0.37, 0.42, 0.47].map((z) => ring(0.0165, 0.004, z, C.bright, 0, 8))],
    glow: [...[0.345, 0.395, 0.445].map((z) => ring(0.0155, 0.0032, z, 0x58c4ff, 0, 8)), box([0.012, 0.004, 0.012], [0, 0.021, 0.05], 0x58c4ff)] }),
  wok: () => {
    // A bowl around y, moved out to the end of its handle. Its round bottom faces the knuckles.
    const pan = new THREE.LatheGeometry([[0.0001, -0.052], [0.06, -0.047], [0.115, -0.024], [0.155, 0.012], [0.162, 0.014], [0.158, 0.02], [0.15, 0.016], [0.11, -0.016], [0.055, -0.038], [0.0001, -0.043]].map(([r, y]) => new THREE.Vector2(r, y)), 16).toNonIndexed();
    pan.translate(0, 0.012, 0.34).deleteAttribute('uv');
    pan.computeVertexNormals();
    return { body: [
      paint(pan, C.iron, 0.12, false),
      round([[-0.07, 0.0001], [-0.07, 0.013], [-0.055, 0.016], [0.06, 0.0145], [0.07, 0.012], [0.07, 0.0001]], 0, 0, C.wood, 7),
      box([0.02, 0.012, 0.13], [0, 0.006, 0.125], C.steel, -6),
      ring(0.012, 0.003, -0.074, C.brass, 0, 7),
      ...[-0.02, 0.02].map((x) => box([0.008, 0.008, 0.02], [x * 0.5, 0.018, 0.192], C.brass)),
    ] };
  },
  shield: () => ({ body: [
    plate(0.54, -0.52, 0.5, -0.105, 0.075, 0.016, 0x2c3a47),
    // A band across the face, a frame round the window, the grip and two brackets.
    plate(0.5, -0.2, 0.02, -0.114, 0.066, 0.01, 0x18222b, 0.98),
    plate(0.36, 0.2, 0.42, -0.114, 0.04, 0.01, 0x141b22, 0.9),
    round([[-0.06, 0.0001], [-0.06, 0.016], [0.06, 0.016], [0.06, 0.0001]], 0, 0, C.grip, 7),
    ...[-0.07, 0.07].map((z) => box([0.03, 0.1, 0.02], [0, -0.045, z], C.dark)),
    ...[-0.22, 0.22].flatMap((x) => [-0.36, -0.09, 0.14].map((z) => box([0.02, 0.012, 0.02], [x, -0.105 + 0.05, z], C.bright))),
  ], steel: [
    plate(0.56, -0.53, -0.47, -0.108, 0.078, 0.024, C.steel, 0.98), plate(0.5, 0.46, 0.51, -0.108, 0.07, 0.024, C.steel, 0.98),
  ], glow: [plate(0.3, 0.25, 0.37, -0.122, 0.03, 0.006, 0x3d7f9c, 0.94), plate(0.3, -0.105, -0.085, -0.12, 0.028, 0.006, 0xff9a3c, 1)] }),
  pole: () => ({ body: [
    // Bamboo: a joint every hand's width or two, bound with cloth where the hands go.
    ...[-0.72, -0.47, -0.23, 0.02, 0.27, 0.51, 0.75].map((z, i) => round([[z, 0.0001], [z, 0.0165], [z + 0.012, 0.0145], [z + 0.12, 0.0138], [z + 0.232, 0.0148], [z + 0.24, 0.017], [z + 0.24, 0.0001]], 0, 0, i % 2 ? 0xc2a45a : 0xb3954c, 8)),
    ...[-0.4, -0.37, -0.34, -0.31, -0.03, 0, 0.03, 0.06].map((z) => ring(0.0165, 0.004, z, C.red, 0, 8)),
  ], steel: [round([[0.93, 0.0001], [0.93, 0.019], [0.985, 0.018], [0.99, 0.0001]], 0, 0, C.steel, 8), round([[-0.735, 0.0001], [-0.735, 0.018], [-0.69, 0.018], [-0.69, 0.0001]], 0, 0, C.steel, 8)] }),
  pot: () => {
    // Hangs from its handle, which lies along z.
    const y = (g: THREE.BufferGeometry, color: number) => {
      const f = (g.index ? g.toNonIndexed() : g).deleteAttribute('uv');
      f.computeVertexNormals();
      return paint(f, color, 0.06, false);
    };
    const lathe = (rings: [number, number][]) => new THREE.LatheGeometry(rings.map(([r, h]) => new THREE.Vector2(r, h)), 16);
    return { body: [
      y(lathe([[0.0001, -0.32], [0.12, -0.32], [0.142, -0.3], [0.146, -0.12], [0.152, -0.115], [0.152, -0.105], [0.138, -0.105], [0.136, -0.14]]), 0x5b6469),
      y(lathe([[0.137, -0.145], [0.0001, -0.142]]), 0xb4662a),
      y(new THREE.TorusGeometry(0.143, 0.006, 5, 16, Math.PI).rotateY(Math.PI / 2).translate(0, -0.11, 0).scale(1, 0.92, 1), C.dark),
      round([[-0.05, 0.0001], [-0.05, 0.012], [0.05, 0.012], [0.05, 0.0001]], 0, 0.022, C.wood, 7),
    ] };
  },
  bat: () => ({ body: [
    round([[-0.2, 0.0001], [-0.2, 0.024], [-0.188, 0.025], [-0.18, 0.015], [0.02, 0.0135], [0.02, 0.0001]], 0, 0, C.dark, 10),
    ...Array.from({ length: 8 }, (_, i) => ring(0.0145, 0.0022, -0.165 + i * 0.023, i % 2 ? 0x33383c : C.dark, 0, 9)),
    round([[0.02, 0.0001], [0.02, 0.0135], [0.2, 0.0165], [0.34, 0.0255], [0.46, 0.032], [0.66, 0.034], [0.705, 0.029], [0.72, 0.014], [0.72, 0.0001]], 0, 0, 0xc89a5c, 12),
    round([[0.46, 0.0324], [0.46, 0.0332], [0.475, 0.0335], [0.475, 0.0324]], 0, 0, C.red, 12),
    round([[0.6, 0.034], [0.6, 0.0348], [0.62, 0.0348], [0.62, 0.034]], 0, 0, C.red, 12),
  ] }),
  axe: () => ({ body: [
    round([[-0.21, 0.0001], [-0.21, 0.02], [-0.19, 0.022], [-0.15, 0.0155], [0.2, 0.014], [0.55, 0.0155], [0.75, 0.017], [0.75, 0.0001]], 0, 0, 0x9a6a3c, 8),
    round([[-0.04, 0.0001], [-0.04, 0.0175], [0.05, 0.0175], [0.05, 0.0001]], 0, 0, C.red, 8),
    box([0.034, 0.075, 0.075], [0, 0.018, 0.68], C.red),
  ], steel: [
    box([0.03, 0.05, 0.066], [0, 0.05, 0.68], C.steel),
    blade([[0.6, -0.15], [0.645, -0.02], [0.715, -0.02], [0.765, -0.15]].map(([z, y]) => [z, y]) as [number, number][], [[0.59, -0.17], [0.65, -0.185], [0.715, -0.185], [0.775, -0.17]], 0.013, C.bright, C.edge),
    box([0.022, 0.11, 0.06], [0, -0.07, 0.68], C.bright),
  ] }),
  extinguisher: () => ({ body: [
    // The cylinder hangs under the grip, its horn points forward.
    round([[-0.16, 0.0001], [-0.16, 0.055], [-0.145, 0.068], [0.17, 0.068], [0.215, 0.05], [0.235, 0.024], [0.25, 0.022], [0.25, 0.0001]], 0, -0.075, C.red, 16),
    round([[-0.02, 0.0688], [-0.02, 0.0696], [0.1, 0.0696], [0.1, 0.0688]], 0, -0.075, C.label, 16),
    round([[-0.1, 0.0688], [-0.1, 0.0705], [-0.09, 0.0705], [-0.09, 0.0688]], 0, -0.075, C.dark, 16),
    box([0.022, 0.016, 0.15], [0, 0.0, 0.01], C.dark),
    box([0.022, 0.012, 0.13], [0, 0.03, 0.0], C.dark, -9),
    round([[0.12, 0.0001], [0.12, 0.012], [0.2, 0.014], [0.34, 0.036], [0.34, 0.03], [0.21, 0.0001]], 0, 0.05, C.dark, 10),
    box([0.014, 0.014, 0.07], [0.03, -0.02, 0.25], C.dark, 40),
  ], steel: [round([[0.25, 0.0001], [0.25, 0.026], [0.275, 0.026], [0.275, 0.0001]], 0, -0.06, C.bright, 8), ring(0.02, 0.004, 0.09, C.bright, 0.045)] }),
  crossbow: () => ({ body: [
    box([0.032, 0.05, 0.34], [0, 0.03, 0.2], C.wood, 0, 0.8),
    box([0.036, 0.07, 0.2], [0, 0.005, -0.13], C.wood, 12),
    box([0.028, 0.09, 0.034], [0, -0.03, 0.0], C.wood, 14),
    box([0.04, 0.03, 0.05], [0, 0.058, 0.04], C.dark),
    round([[-0.06, 0.0001], [-0.06, 0.017], [0.1, 0.017], [0.1, 0.0001]], 0, 0.105, C.dark, 9),
    box([0.012, 0.04, 0.02], [0, 0.08, 0.02], C.dark),
    round([[0.08, 0.0001], [0.08, 0.005], [0.5, 0.005], [0.5, 0.0001]], 0, 0.066, 0xc0985f, 6),
  ], steel: [
    ...[-1, 1].flatMap((s) => [0, 1, 2].map((i) => {
      const g = box([0.095, 0.02 - i * 0.003, 0.02], [0, 0, 0], C.steel).rotateY(s * (0.2 + i * 0.2)).translate(s * (0.05 + i * 0.087), 0.058, 0.36 - i * i * 0.012 - i * 0.022);
      return g;
    })),
    ...[-1, 1].map((s) => round([[0, 0.0001], [0, 0.0016], [0.34, 0.0016], [0.34, 0.0001]], 0, 0, C.shell, 4).rotateY(s * 0.8).translate(0, 0.064, 0.075)),
    round([[0.49, 0.0001], [0.5, 0.009], [0.54, 0.0001]], 0, 0.066, C.edge, 4),
  ] }),
  cargohook: () => ({ body: [
    // A turned handle across the fist, and the shank out between two fingers.
    round([[-0.075, 0.0001], [-0.075, 0.016], [-0.05, 0.0195], [0, 0.017], [0.05, 0.0195], [0.075, 0.016], [0.075, 0.0001]], 0, 0, 0x9a5a2e, 9).rotateX(Math.PI / 2),
    ...[-0.045, 0.045].map((y) => ring(0.0185, 0.003, 0, C.dark, 0, 9).rotateX(Math.PI / 2).translate(0, y, 0)),
    round([[0.012, 0.0001], [0.012, 0.012], [0.03, 0.0095], [0.21, 0.0095], [0.21, 0.0001]], 0, 0, C.steel, 8),
  ], steel: [
    ...Array.from({ length: 9 }, (_, i) => {
      // Round in a half circle, thinner toward the point.
      const at = (k: number) => {
        const a = Math.PI / 2 - (k / 9) * 4;
        return [0.21 + Math.cos(a) * 0.066, Math.sin(a) * 0.066 - 0.066] as const;
      };
      const [z0, y0] = at(i), [z1, y1] = at(i + 1), l = Math.hypot(z1 - z0, y1 - y0), r = 0.0095 - i * 0.0007;
      return round([[-0.004, r], [l + 0.004, i === 8 ? 0.0012 : r - 0.0007]], 0, 0, i > 6 ? C.edge : C.bright, 7).rotateX(-Math.atan2(y1 - y0, z1 - z0)).translate(0, y0, z0);
    }),
  ] }),
  wrench: () => ({ body: [
    box([0.026, 0.044, 0.62], [0, 0, 0.13], 0xb23a24),
    box([0.012, 0.024, 0.52], [0.0095, 0, 0.1], 0x7c2416), box([0.012, 0.024, 0.52], [-0.0095, 0, 0.1], 0x7c2416),
    round([[-0.21, 0.0001], [-0.21, 0.018], [-0.2, 0.026], [-0.18, 0.022], [-0.18, 0.0001]], 0, 0, 0xb23a24, 8),
    box([0.04, 0.075, 0.12], [0, 0.006, 0.46], 0xb23a24),
  ], steel: [
    // Fixed jaw, sliding jaw, and the wheel between them.
    box([0.036, 0.05, 0.19], [0, 0.038, 0.6], C.steel), box([0.036, 0.1, 0.05], [0, 0.005, 0.71], C.bright),
    box([0.032, 0.036, 0.17], [0, -0.052, 0.56], C.steel), box([0.034, 0.05, 0.05], [0, -0.03, 0.62], C.bright),
    ...Array.from({ length: 5 }, (_, i) => box([0.036, 0.008, 0.012], [0, -0.004 + (i % 2) * 0.004, 0.632 + i * 0.012], C.edge)),
    ...Array.from({ length: 4 }, (_, i) => ring(0.021, 0.0045, 0.47 + i * 0.011, C.bright, -0.052, 10)),
  ] }),
  flaregun: () => ({ body: [
    box([0.034, 0.1, 0.048], [0, -0.035, -0.02], 0xe0641c, 14), box([0.03, 0.045, 0.1], [0, 0.03, 0.02], 0xe0641c),
    box([0.008, 0.02, 0.03], [0, 0.066, -0.03], C.dark, -20), ring(0.022, 0.0035, 0, C.dark, -0.012).rotateY(Math.PI / 2).translate(0, 0, 0.04),
    round([[0.03, 0.0001], [0.03, 0.028], [0.2, 0.026], [0.215, 0.03], [0.225, 0.03], [0.225, 0.02], [0.06, 0.02], [0.06, 0.0001]], 0, 0.05, 0xd8541a, 12),
    round([[0.1, 0.0272], [0.1, 0.0285], [0.125, 0.0285], [0.125, 0.0272]], 0, 0.05, C.shell, 12),
  ], steel: [round([[-0.012, 0.0001], [-0.012, 0.024], [0.03, 0.024], [0.03, 0.0001]], 0, 0.05, C.steel, 12)] }),
  flare: () => ({ body: [round([[-0.05, 0.0001], [-0.05, 0.02], [0.03, 0.02], [0.05, 0.0001]], 0, 0, 0xffe0c0, 8)], glow: [round([[-0.09, 0.0001], [-0.06, 0.03], [0.02, 0.045], [0.07, 0.0001]], 0, 0, 0xff6a38, 8)] }),
  bolt: () => ({ body: [
    round([[-0.2, 0.0001], [-0.2, 0.0055], [0.2, 0.0055], [0.2, 0.0001]], 0, 0, 0xc0985f, 6),
    box([0.002, 0.034, 0.07], [0, 0, -0.165], C.red),
    box([0.034, 0.002, 0.07], [0, 0, -0.165], C.red),
  ], steel: [round([[0.19, 0.0001], [0.2, 0.011], [0.26, 0.0001]], 0, 0, C.edge, 4)] }),
  shuriken: () => {
    const pos: number[] = [], tint: number[] = [];
    const dark = new THREE.Color(C.steel), bright = new THREE.Color(C.edge);
    const at = (a: number, r: number, y = 0): V => [Math.sin(a) * r, y, Math.cos(a) * r];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2, step = Math.PI / 4;
      for (const s of [1, -1]) {
        // Each arm: a hub, two bevels, and a hooked point.
        const hub = at(a, 0.014, s * 0.004), tip = at(a + 0.16, 0.054), left = at(a - step, 0.017), right = at(a + step, 0.017);
        for (const [q, w, k] of [[left, tip, bright], [tip, right, dark]] as [V, V, THREE.Color][]) {
          for (const v of s > 0 ? [hub, q, w] : [hub, w, q]) (pos.push(...v), tint.push(k.r, k.g, k.b));
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    g.computeVertexNormals();
    return { body: [ring(0.0075, 0.0035, 0, C.dark, 0, 8).rotateX(Math.PI / 2)], steel: [g] };
  },
  bottle: () => ({ body: [
    round([[-0.05, 0.0001], [-0.05, 0.013], [0.03, 0.0135], [0.07, 0.034], [0.09, 0.036], [0.2, 0.036], [0.205, 0.0001]], 0, 0, C.glass, 9),
    round([[0.1, 0.0365], [0.1, 0.0375], [0.17, 0.0375], [0.17, 0.0365]], 0, 0, C.label, 9),
    round([[-0.062, 0.0001], [-0.062, 0.0145], [-0.046, 0.0145], [-0.046, 0.0001]], 0, 0, C.brass, 7),
  ] }),
};

/** From weapon space into the right hand. A barrel follows the forearm, a handle lies across the palm. */
const IN_HAND = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0.018, -0.088, 0.004);
const IN_FIST = new THREE.Matrix4().makeRotationX(HILT).setPosition(PALM.x, PALM.y, PALM.z);
/** A star is held flat between thumb and fingers. */
const IN_FINGERS = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.012, -0.12, 0.04);
const matrix = new THREE.Matrix4(), other = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);

/** Draws every weapon, wherever the fight says it is. */
const KINDS = Object.keys(WEAPONS) as WeaponKind[];
/** Numbers per weapon in a recording: which one, its kind, place and rotation. */
const NOTE = 9;

export class WeaponMeshes {
  readonly group = new THREE.Group();
  private readonly geometry = new Map<WeaponKind, { part: 'body' | 'steel' | 'glow'; geometry: THREE.BufferGeometry }[]>();
  private readonly meshes = new Map<Item, THREE.Group>();
  private readonly materials = {
    body: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.2 }),
    steel: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.24, metalness: 0.45, emissive: 0x8fa6bb, emissiveIntensity: 0.07, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };

  constructor() {
    // Bright enough to bleed into the picture.
    this.materials.glow.color.setScalar(1.9);
    for (const kind of Object.keys(MODELS) as WeaponKind[]) {
      const model = MODELS[kind]();
      this.geometry.set(kind, (['body', 'steel', 'glow'] as const).filter((part) => model[part]?.length).map((part) => ({ part, geometry: mergeGeometries(model[part]!) })));
    }
  }

  build(kind: WeaponKind) {
    const g = new THREE.Group();
    for (const { part, geometry } of this.geometry.get(kind)!) {
      const mesh = new THREE.Mesh(geometry, this.materials[part]);
      mesh.castShadow = mesh.receiveShadow = part !== 'glow';
      g.add(mesh);
    }
    return g;
  }

  update(items: readonly Item[], alpha: number, visible: (owner: Fighter) => boolean) {
    for (const [item, mesh] of this.meshes) {
      if (items.includes(item)) continue;
      this.group.remove(mesh);
      this.meshes.delete(item);
    }
    for (const item of items) {
      let mesh = this.meshes.get(item);
      if (!mesh) {
        this.meshes.set(item, (mesh = this.build(item.kind)));
        this.group.add(mesh);
      }
      mesh.visible = !item.gone && (!item.owner || visible(item.owner));
      if (!mesh.visible) continue;
      if (item.pin) {
        const { pin } = item;
        pin.bone.updateWorldMatrix(true, false);
        pin.offset ??= new THREE.Matrix4().copy(pin.bone.matrixWorld).invert().multiply(other.compose(item.p, item.q, ONE));
        matrix.multiplyMatrices(pin.bone.matrixWorld, pin.offset).decompose(mesh.position, mesh.quaternion, s);
        continue;
      }
      if (!item.owner) {
        mesh.position.lerpVectors(item.last, item.p, alpha);
        mesh.quaternion.slerpQuaternions(item.lastQ, item.q, alpha);
        continue;
      }
      const hand = item.owner.animator.rig.joints.handR.bone, { melee, stack } = item.weapon;
      hand.updateWorldMatrix(true, false);
      matrix.multiplyMatrices(hand.matrixWorld, melee ? IN_FIST : stack ? IN_FINGERS : IN_HAND).decompose(p, q, s);
      const k = smooth(item.join);
      mesh.position.lerpVectors(item.fromP, p, k);
      mesh.position.y += Math.sin(Math.PI * k) * 0.1;
      mesh.quaternion.slerpQuaternions(item.fromQ, q, k);
    }
  }

  private readonly ids = new Map<Item, number>();
  private readonly doubles = new Map<number, THREE.Group>();
  private count = 0;
  /** Where every visible weapon is now, for the film. */
  record() {
    const out: number[] = [];
    for (const [item, { visible, position: p, quaternion: r }] of this.meshes) {
      if (!visible) continue;
      if (!this.ids.has(item)) this.ids.set(item, this.count++);
      out.push(this.ids.get(item)!, KINDS.indexOf(item.kind), p.x, p.y, p.z, r.x, r.y, r.z, r.w);
    }
    return Float32Array.from(out);
  }
  /** Shows recorded weapons in place of the real ones, `k` of the way to the next picture. */
  show(list: Float32Array, next: Float32Array, k: number) {
    for (const m of this.meshes.values()) m.visible = false;
    for (const m of this.doubles.values()) m.visible = false;
    for (let i = 0; i < list.length; i += NOTE) {
      const id = list[i];
      let mesh = this.doubles.get(id);
      if (!mesh) {
        this.doubles.set(id, (mesh = this.build(KINDS[list[i + 1]])));
        this.group.add(mesh);
      }
      mesh.visible = true;
      mesh.position.fromArray(list, i + 2);
      mesh.quaternion.fromArray(list, i + 5);
      let j = i;
      if (next[j] !== id) for (j = 0; j < next.length && next[j] !== id; j += NOTE);
      if (j >= next.length) continue;
      p.fromArray(next, j + 2);
      if (p.distanceToSquared(mesh.position) > 2) continue;
      mesh.position.lerp(p, k);
      mesh.quaternion.slerp(q.fromArray(next, j + 5), k);
    }
  }
  /** Back to the real ones. */
  clearFilm() {
    for (const m of this.doubles.values()) this.group.remove(m);
    this.doubles.clear();
  }

  /** Tip of the barrel or blade in the world, as last drawn. */
  muzzle(item: Item, out = new THREE.Vector3()) {
    const w = WEAPONS[item.kind];
    return this.along(item, w.muzzle + (w.melee ? 0 : 0.02), out, w.bore + (w.melee ? 0 : 0.012));
  }
  /** Any place along it. */
  along(item: Item, z: number, out = new THREE.Vector3(), y = 0) {
    const mesh = this.meshes.get(item);
    if (!mesh) return out.copy(item.p);
    mesh.updateWorldMatrix(true, false);
    return mesh.localToWorld(out.set(0, y, z));
  }
}
