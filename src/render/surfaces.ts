import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, dFdx, dFdy, float, mix, mx_noise_float, normalize, positionWorld, smoothstep, texture, vec3 } from 'three/tsl';
import { clamp, seededRandom } from '../core/math';
import type { Surface } from '../world/stageTypes';

/**
 * Fine relief for everything built out of boxes. Each surface is drawn once at start-up into two
 * small repeating textures, colour with shine and a relief map, and laid over the set by world
 * position. No image files, and no seams between neighbouring pieces.
 */
const SIZE = 512;

/** Repeating noise in 0..1, with `cells` bumps across the tile. */
function noise(cells: number, seed: number) {
  const random = seededRandom(seed), grid = Float32Array.from({ length: cells * cells }, () => random());
  return (u: number, v: number) => {
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
    const g = (p: number, q: number) => grid[(((q % cells) + cells) % cells) * cells + (((p % cells) + cells) % cells)];
    return (g(i, j) * (1 - s) + g(i + 1, j) * s) * (1 - t) + (g(i, j + 1) * (1 - s) + g(i + 1, j + 1) * s) * t;
  };
}
function layers(seed: number, from: number, count: number) {
  const list = Array.from({ length: count }, (_, i) => noise(from << i, seed + i * 7));
  return (u: number, v: number) => list.reduce((sum, n, i) => sum + n(u, v) / (1 << (i + 1)), 0) / (1 - 1 / (1 << count));
}

/** Height in 0..1, brightness around 1, and roughness, at one point of the tile. */
type Recipe = (u: number, v: number) => [height: number, light: number, rough: number];
const edge = (x: number, w: number) => clamp(Math.min(x, 1 - x) / w, 0, 1);
const seedOf = (a: number, b: number, k = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Metres one tile covers, and how strongly the relief shows. */
const RECIPES: Record<Surface, { metres: number; relief: number; make: () => Recipe }> = {
  brick: { metres: 2, relief: 2.6, make: () => {
    const rough = layers(3, 24, 4), big = layers(9, 3, 3);
    return (u, v) => {
      const rows = 24, cols = 8, y = v * rows, row = Math.floor(y), x = u * cols + (row % 2) * 0.5, col = Math.floor(x) % cols;
      const fx = x - Math.floor(x), fy = y - row, joint = Math.min(edge(fx, 0.05), edge(fy, 0.15));
      const own = seedOf(col, row), n = rough(u, v), chip = own > 0.9 ? 0.25 : 0;
      const face = joint * (0.72 + own * 0.12 - chip) + n * 0.2;
      return [face, joint < 0.55 ? 0.62 + n * 0.14 : 0.8 + own * 0.34 + (big(u, v) - 0.5) * 0.35 + (n - 0.5) * 0.2, joint < 0.55 ? 0.96 : 0.74 + n * 0.16];
    };
  } },
  concrete: { metres: 3, relief: 1.5, make: () => {
    const fine = layers(21, 32, 4), big = layers(5, 3, 4), drip = noise(40, 77), vein = layers(14, 6, 4);
    return (u, v) => {
      const n = fine(u, v), b = big(u, v), pit = n > 0.7 ? (n - 0.7) * 2.6 : 0;
      const crack = clamp(1 - Math.abs(vein(u, v) - 0.5) * 90, 0, 1) * (b > 0.52 ? 1 : 0);
      const seam = Math.min(edge(v, 0.006), edge(u, 0.004));
      return [0.6 + n * 0.18 - pit - crack * 0.4 - (1 - seam) * 0.5, 0.86 + (b - 0.5) * 0.55 + (n - 0.5) * 0.18 - drip(u, v * 0.05) * 0.1 - crack * 0.35 - (1 - seam) * 0.3, 0.72 + (b - 0.5) * 0.5];
    };
  } },
  plaster: { metres: 3, relief: 1.3, make: () => {
    const fine = layers(31, 20, 5), big = layers(12, 4, 4), peel = layers(44, 5, 5);
    return (u, v) => {
      const n = fine(u, v), off = clamp((peel(u, v) - 0.6) * 26, 0, 1);
      return [0.7 + n * 0.16 - off * 0.34, (0.94 + (big(u, v) - 0.5) * 0.5 + (n - 0.5) * 0.16) * (1 - off * 0.36), 0.8 + off * 0.14];
    };
  } },
  metal: { metres: 2, relief: 1.7, make: () => {
    const brush = noise(256, 8), big = layers(18, 4, 4), rust = layers(61, 7, 5);
    return (u, v) => {
      const px = (u * 2) % 1, py = (v * 2) % 1, seam = Math.min(edge(px, 0.012), edge(py, 0.012));
      const rx = Math.min(Math.abs(px - 0.06), Math.abs(px - 0.94)), ry = Math.abs(((py * 6) % 1) - 0.5) / 6;
      const rivet = clamp(1 - Math.hypot(rx, ry) / 0.014, 0, 1), worn = clamp((rust(u, v) - 0.57) * 14, 0, 1);
      const b = brush(u, v * 0.06);
      return [0.6 * seam + rivet * 0.4 - worn * 0.1 + b * 0.03, (0.94 + (b - 0.5) * 0.12 + (big(u, v) - 0.5) * 0.3) * (1 - worn * 0.42) * (0.65 + seam * 0.35), 0.36 + worn * 0.5 + (big(u, v) - 0.5) * 0.3];
    };
  } },
  wood: { metres: 1.6, relief: 1.8, make: () => {
    const grain = noise(128, 15), wave = layers(26, 4, 4), knots = layers(37, 6, 3);
    return (u, v) => {
      const planks = 8, x = u * planks, i = Math.floor(x), f = x - i, own = seedOf(i, 4), gap = edge(f, 0.04);
      const end = edge((v + own) % 1, 0.006), g = grain(u + wave(u, v) * 0.05, v * 0.05 + own), k = clamp((knots(u, v) - 0.68) * 9, 0, 1);
      return [0.65 * Math.min(gap, end) + g * 0.22 - k * 0.1, (0.74 + own * 0.34 + (g - 0.5) * 0.42) * (0.45 + 0.55 * Math.min(gap, end)) * (1 - k * 0.4), 0.6 + g * 0.22];
    };
  } },
  tar: { metres: 3, relief: 2.1, make: () => {
    const grit = noise(256, 2), fine = layers(52, 40, 3), big = layers(71, 3, 4);
    return (u, v) => {
      const strip = (u * 3) % 1, lap = edge(strip, 0.014), g = grit(u, v), b = big(u, v);
      return [0.5 + g * 0.34 + fine(u, v) * 0.14 - (1 - lap) * 0.2 + (strip < 0.05 ? 0.1 : 0), 0.84 + (g - 0.5) * 0.36 + (b - 0.5) * 0.5 - (1 - lap) * 0.32, 0.86 - (b > 0.56 ? (b - 0.56) * 2 : 0)];
    };
  } },
  tile: { metres: 1.6, relief: 1.6, make: () => {
    const fine = layers(83, 16, 4), big = layers(91, 4, 3);
    return (u, v) => {
      const x = u * 10, y = v * 10, fx = x % 1, fy = y % 1, own = seedOf(Math.floor(x), Math.floor(y)), joint = Math.min(edge(fx, 0.05), edge(fy, 0.05));
      return [joint * 0.8 + own * 0.05, joint < 0.6 ? 0.5 : 0.88 + own * 0.2 + (big(u, v) - 0.5) * 0.3, joint < 0.6 ? 0.9 : 0.24 + fine(u, v) * 0.16];
    };
  } },
};

const cache = new Map<Surface, { look: THREE.DataTexture; relief: THREE.DataTexture; metres: number }>();
function baked(kind: Surface) {
  const known = cache.get(kind);
  if (known) return known;
  const { make, metres, relief: depth } = RECIPES[kind], recipe = make();
  const height = new Float32Array(SIZE * SIZE), look = new Uint8Array(SIZE * SIZE * 4), relief = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const [h, light, rough] = recipe((x + 0.5) / SIZE, (y + 0.5) / SIZE), i = y * SIZE + x;
    height[i] = h;
    look[i * 4] = clamp(light / 1.6, 0, 1) * 255;
    look[i * 4 + 1] = clamp(rough, 0.05, 1) * 255;
    look[i * 4 + 2] = clamp(h, 0, 1) * 255;
    look[i * 4 + 3] = 255;
  }
  const at = (x: number, y: number) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4;
    const dx = (at(x - 1, y) - at(x + 1, y)) * depth, dy = (at(x, y - 1) - at(x, y + 1)) * depth, n = Math.hypot(dx, dy, 1);
    relief.set([((dx / n) * 0.5 + 0.5) * 255, ((dy / n) * 0.5 + 0.5) * 255, 255, 255], i);
  }
  const wrap = (data: Uint8Array) => {
    const t = new THREE.DataTexture(data, SIZE, SIZE);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  const made = { look: wrap(look), relief: wrap(relief), metres };
  cache.set(kind, made);
  return made;
}

/** Built again when the player changes how fine surfaces are. */
let detail: 0 | 1 | 2 = 1;
const dressed = new Set<() => void>();
export function surfaceDetail(level: 0 | 1 | 2) {
  if (level === detail) return;
  detail = level;
  for (const again of dressed) again();
}
/** Runs now, and again after each change of detail. */
export function whenDetailed(dress: () => void) {
  dressed.add(dress);
  dress();
}
/** How deep the hollows look, in metres. */
const DEPTH: Record<Surface, number> = { brick: 0.022, concrete: 0.012, plaster: 0.01, metal: 0.008, wood: 0.014, tar: 0.012, tile: 0.01 };

/** The true flat direction of the face, whatever the vertex normals say. */
const faceNormal = () => normalize(dFdx(positionWorld).cross(dFdy(positionWorld)));

export interface SurfaceNodes { light: Node<'float'>; rough: Node<'float'>; normal: Node<'vec3'>; up: Node<'float'> }

/** Lays a surface over the world: walls by x or z and height, floors from above. */
export function surfaceNodes(kind: Surface, strength = 1): SurfaceNodes {
  const { look, relief, metres } = baked(kind);
  // The direction the screen sees is not reliably outward, so its sign is taken from the vertex normal.
  const raw = faceNormal(), n = raw.mul(raw.dot(cameraRay()).greaterThan(0).select(float(-1), float(1)));
  const a = n.abs(), p = positionWorld.div(metres);
  const up = a.y.greaterThan(0.6), sideways = a.x.greaterThan(a.z);
  let at = up.select(p.xz, sideways.select(p.zy, p.xy)) as unknown as Node<'vec2'>;
  if (detail === 2) {
    // Hollows shift behind their edges as she walks past: two steps down the line of sight.
    const eye = normalize(cameraRay()), slide = up.select(eye.xz, sideways.select(eye.zy, eye.xy)).div(eye.dot(n).abs().max(0.32)).mul(DEPTH[kind] / metres);
    const near = smoothstep(float(13), float(6), cameraRay().length());
    const first = texture(look, at).b.oneMinus();
    const second = texture(look, at.add(slide.mul(first).mul(near)) as never).b.oneMinus();
    at = at.add(slide.mul(first.add(second).mul(0.5)).mul(near)) as unknown as Node<'vec2'>;
  }
  const map = texture(look, at);
  let bump: Node<'vec2'> = (detail ? texture(relief, at).xy.mul(2).sub(1).mul(strength) : vec3(0).xy) as unknown as Node<'vec2'>;
  let light: Node<'float'> = map.r.mul(1.6) as unknown as Node<'float'>, rough: Node<'float'> = map.g as unknown as Node<'float'>;
  if (detail === 2) {
    // The same material again, much smaller and turned, so there is grain to see from close by.
    const close = smoothstep(float(7), float(1.5), cameraRay().length()), small = at.yx.mul(vec3(5.3, -5.3, 0).xy).add(0.37) as unknown as Node<'vec2'>;
    bump = bump.add(texture(relief, small).xy.mul(2).sub(1).mul(0.34 * strength).mul(close)) as unknown as Node<'vec2'>;
    const fine = texture(look, small);
    light = light.mul(fine.r.mul(1.6).sub(0.9).mul(0.3).mul(close).add(1)).mul(map.b.mul(0.5).add(0.62).min(1)) as unknown as Node<'float'>;
    // Greasy and dusty patches: no wall shines the same all over.
    const patch = mx_noise_float(positionWorld.mul(0.9)).mul(0.13).add(mx_noise_float(positionWorld.mul(3.7)).mul(0.07));
    rough = rough.add(patch).add(fine.g.sub(0.6).mul(0.22).mul(close)).clamp(0.05, 1) as unknown as Node<'float'>;
  }
  const lean = up.select(vec3(bump.x, 0, bump.y), sideways.select(vec3(0, bump.y, bump.x), vec3(bump.x, bump.y, 0))) as unknown as Node<'vec3'>;
  const world = normalize(n.add(lean));
  return {
    light, rough,
    normal: normalize(cameraViewMatrix.transformDirection(world)) as unknown as Node<'vec3'>,
    up: smoothstep(float(0.6), float(0.9), n.y) as unknown as Node<'float'>,
  };
}
const cameraRay = () => positionWorld.sub(cameraPosition);

/** Painted vertex colour with the relief of a real material, and rain on it when it is outside. */
export function surfaceMaterial(kind: Surface, o: { wet?: number; strength?: number; metal?: number } = {}) {
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: false, metalness: o.metal ?? (kind === 'metal' ? 0.45 : 0) });
  whenDetailed(() => {
  const s = surfaceNodes(kind, o.strength ?? 0.75);
  const dirt = mx_noise_float(positionWorld.mul(vec3(0.55, 0.9, 0.55))).mul(0.14).add(1);
  let tint: Node<'vec3'> = attribute<'vec3'>('color', 'vec3').mul(s.light).mul(dirt) as unknown as Node<'vec3'>;
  let rough: Node<'float'> = s.rough;
  let normal: Node<'vec3'> = s.normal;
  if (o.wet) {
    // Rain darkens everything, gathers on flat tops, and fills the hollows first.
    const pool = smoothstep(float(0.02), float(0.4), mx_noise_float(vec3(positionWorld.xz.mul(0.38), 4)).add(mx_noise_float(vec3(positionWorld.xz.mul(1.4), 9)).mul(0.3))).mul(s.up).mul(o.wet);
    tint = tint.mul(mix(float(1 - 0.22 * o.wet), float(0.5), pool)) as unknown as Node<'vec3'>;
    rough = mix(s.rough.mul(1 - 0.34 * o.wet), float(0.07), pool) as unknown as Node<'float'>;
    normal = normalize(mix(s.normal, cameraViewMatrix.transformDirection(vec3(0, 1, 0)), pool.mul(0.94))) as unknown as Node<'vec3'>;
  }
  m.colorNode = tint;
  m.roughnessNode = rough;
  m.normalNode = normal;
  m.needsUpdate = true;
  });
  return m;
}
