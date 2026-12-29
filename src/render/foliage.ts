import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { attribute, color, float, hash, instanceIndex, mix, mx_noise_float, positionLocal, positionView, screenCoordinate, interleavedGradientNoise, sin, smoothstep, time, uniformArray, uv, vec2, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seededRandom } from '../core/math';
import type { Decor, TreeName, Vec3 } from '../world/stageTypes';

type Tree = Decor['trees'][number];
type Tri = { pos: number[]; tint: number[] };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const tone = new THREE.Color();
function tri(o: Tri, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, hue: number, light: readonly [number, number, number]) {
  for (const [i, p] of [a, b, c].entries()) {
    o.pos.push(p.x, p.y, p.z);
    tone.set(hue).multiplyScalar(light[i]);
    o.tint.push(tone.r, tone.g, tone.b);
  }
}
function finish(o: Tri) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(o.tint, 3));
  g.computeVertexNormals();
  return g;
}
/** A stem from one point to another, thinner at the far end. */
function stem(o: Tri, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, hue: number, sides = 6, light = 1) {
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  const at = (p: THREE.Vector3, r: number, i: number) => V(Math.cos((i / sides) * Math.PI * 2) * r, 0, Math.sin((i / sides) * Math.PI * 2) * r).applyQuaternion(q).add(p);
  for (let i = 0; i < sides; i++) {
    const l = light * (0.86 + ((i * 7) % 5) * 0.06);
    tri(o, at(a, r0, i), at(b, r1, i), at(b, r1, i + 1), hue, [l, l, l]);
    tri(o, at(a, r0, i), at(b, r1, i + 1), at(a, r0, i + 1), hue, [l, l, l]);
  }
}

/** Boughs hanging in tiers, ragged at the rim and lighter at the tips. One metre high, half a metre to each side. */
function pine(random: () => number, bare: number): THREE.BufferGeometry {
  const o: Tri = { pos: [], tint: [] };
  stem(o, V(0, -0.02, 0), V(0, 0.9, 0), 0.032, 0.006, 0x4d3a2d, 7);
  for (let i = 0; i < 5; i++) {
    const a = random() * 6.28, y = bare * (0.4 + random() * 0.7);
    stem(o, V(0, y, 0), V(Math.cos(a) * 0.14, y + 0.012, Math.sin(a) * 0.14), 0.006, 0.002, 0x3d3028, 3);
  }
  const tiers = 11;
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1), y = bare + (0.99 - bare) * k ** 0.92, r = 0.5 * (1 - k) ** 0.82 + 0.02, n = Math.round(13 - k * 6), spin = random() * 6.28, high = ((0.99 - bare) / tiers) * 1.7;
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * Math.PI * 2, w = (Math.PI / n) * 1.12, own = r * (0.74 + random() * 0.38), droop = high * (0.5 + random() * 0.4) + own * 0.1;
      const top = V(0, y + high * 0.75, 0), tip = V(Math.cos(a) * own, y - droop, Math.sin(a) * own);
      const mid = (s: number, out: number, down: number) => V(Math.cos(a + s * w) * own * out, y - droop * down, Math.sin(a + s * w) * own * out);
      const l = mid(1, 0.72, 0.42), rgt = mid(-1, 0.72, 0.42), mix0 = 0.42 + random() * 0.1, hue = [0x44603f, 0x3d5a42, 0x4e6a42][Math.floor(random() * 3)];
      tri(o, top, l, tip, hue, [mix0, 0.75, 1.24]);
      tri(o, top, tip, rgt, hue, [mix0 * 0.9, 1.12, 0.66]);
      // The dark underside.
      tri(o, l, V(0, y - high * 0.1, 0), tip, hue, [0.4, 0.22, 0.5]);
      tri(o, tip, V(0, y - high * 0.1, 0), rgt, hue, [0.5, 0.22, 0.4]);
      // Two twigs that break the line.
      for (const s of [0.5, -0.5]) {
        const root = mid(s, 0.7, 0.4), end = mid(s * 1.3, 1 + random() * 0.14, 1.05);
        tri(o, root.clone().add(V(0, 0.008, 0)), end, root.clone().add(V(0, -0.012, 0)), hue, [0.8, 1.3, 0.5]);
      }
    }
  }
  return finish(o);
}

/** Many small leaves standing on the surface of a few rounded masses. */
function leaves(o: Tri, random: () => number, balls: { at: THREE.Vector3; r: THREE.Vector3 }[], per: number, size: number, hues: readonly number[], low: number, high: number) {
  const n = V(0, 0, 0), u = V(0, 0, 0), w = V(0, 0, 0);
  for (const b of balls) {
    for (let i = 0; i < per; i++) {
      n.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).normalize();
      const deep = 0.8 + random() * 0.26, p = n.clone().multiply(b.r).multiplyScalar(deep).add(b.at);
      n.add(V((random() - 0.5) * 0.9, (random() - 0.2) * 0.7, (random() - 0.5) * 0.9)).normalize();
      u.set(random() - 0.5, random() - 0.5, random() - 0.5).cross(n).normalize();
      w.crossVectors(n, u);
      const s = size * (0.7 + random() * 0.7), hue = hues[Math.floor(random() * hues.length)];
      const light = (0.42 + 0.72 * ((p.y - low) / (high - low))) * (deep > 0.96 ? 1.12 : 0.74) * (0.88 + random() * 0.24);
      const a = p.clone().addScaledVector(u, s), c = p.clone().addScaledVector(u, -s), d = p.clone().addScaledVector(w, s * 0.55).addScaledVector(n, s * 0.2), e = p.clone().addScaledVector(w, -s * 0.55).addScaledVector(n, s * 0.2);
      tri(o, a, d, c, hue, [light * 1.1, light, light * 0.9]);
      tri(o, a, c, e, hue, [light * 0.95, light * 0.8, light * 0.86]);
    }
    // A dark heart, so nobody looks through it.
    const core = new THREE.IcosahedronGeometry(0.8, 1).toNonIndexed(), q = core.getAttribute('position');
    for (let i = 0; i < q.count; i += 3) {
      const v = [0, 1, 2].map((k) => V(q.getX(i + k), q.getY(i + k), q.getZ(i + k)).multiply(b.r).add(b.at));
      tri(o, v[0], v[1], v[2], hues[0], [0.34, 0.34, 0.34]);
    }
  }
}
const OAK = [0x5d7a34, 0x6d8a3a, 0x86953c, 0x4f6d33], BIRCH = [0x8f9a3e, 0xa9a544, 0x7b8c3a], BUSH = [0x4f6d36, 0x5f7c3a, 0x43602f];

function broad(random: () => number, kind: 'oak' | 'birch') {
  const o: Tri = { pos: [], tint: [] }, slim = kind === 'birch', bark = slim ? 0xd6d0c2 : 0x5a4636;
  stem(o, V(0, -0.02, 0), V(0.01, 0.42, 0), slim ? 0.022 : 0.045, slim ? 0.016 : 0.03, bark, 8);
  stem(o, V(0.01, 0.42, 0), V(0, 0.8, 0.02), slim ? 0.016 : 0.03, 0.008, bark, 7);
  if (slim) for (let i = 0; i < 9; i++) {
    const a = random() * 6.28, y = 0.04 + random() * 0.5;
    stem(o, V(Math.cos(a) * 0.016, y, Math.sin(a) * 0.016), V(Math.cos(a) * 0.017, y + 0.008, Math.sin(a) * 0.017), 0.008, 0.007, 0x2c2826, 4);
  }
  const balls: { at: THREE.Vector3; r: THREE.Vector3 }[] = [], n = slim ? 9 : 12;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + random(), k = i / n, y = 0.44 + k * 0.42, out = (slim ? 0.2 : 0.3) * Math.sin(Math.PI * (0.18 + k * 0.72)) * (0.75 + random() * 0.4), s = (slim ? 0.12 : 0.17) * (0.8 + random() * 0.45);
    const at = V(Math.cos(a) * out, y, Math.sin(a) * out);
    stem(o, V(0, y - 0.13, 0), at, slim ? 0.007 : 0.014, 0.004, bark, 5);
    balls.push({ at, r: V(s, s * 0.7, s) });
  }
  leaves(o, random, balls, slim ? 34 : 52, slim ? 0.026 : 0.032, slim ? BIRCH : OAK, 0.34, 0.95);
  return finish(o);
}
function bush(random: () => number) {
  const o: Tri = { pos: [], tint: [] }, balls = Array.from({ length: 6 }, (_, i) => ({ at: V(Math.cos(i * 1.2) * 0.24, 0.36 + (i % 3) * 0.12, Math.sin(i * 1.2) * 0.24), r: V(0.27, 0.32, 0.27) }));
  leaves(o, random, balls, 60, 0.062, BUSH, 0, 0.95);
  return finish(o);
}
function fern(random: () => number) {
  const o: Tri = { pos: [], tint: [] };
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.28 + random() * 0.4, reach = 0.36 + random() * 0.16, high = 0.6 + random() * 0.4, hue = [0x5a7a3c, 0x6c8a44, 0x4c6b3a][i % 3];
    const at = (t: number, side: number) => {
      const w = Math.sin(Math.PI * Math.min(1, t + 0.12)) * 0.075 * side, r = reach * t;
      return V(Math.cos(a) * r - Math.sin(a) * w, high * Math.sin(t * 2.3) * 0.9 - Math.abs(w) * 0.5, Math.sin(a) * r + Math.cos(a) * w);
    };
    for (let k = 0; k < 6; k++) for (const s of [1, -1]) {
      const t = k / 6, u = (k + 0.78) / 6, l = 0.55 + t * 0.7;
      tri(o, at(t, 0), at(u, s), at(u, 0), hue, [l, l * 1.15, l]);
      tri(o, at(t, 0), at(t + 0.03, s * 0.9), at(u, s), hue, [l, l, l * 1.1]);
    }
  }
  return finish(o);
}
/** A clipped hedge of any size, leaf by leaf. */
function hedge([w, h, d]: Vec3, random: () => number) {
  const o: Tri = { pos: [], tint: [] };
  const face = (n: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, at: THREE.Vector3, W: number, H: number) => {
    for (let i = 0; i < Math.min(2600, W * H * 105); i++) {
      const p = at.clone().addScaledVector(u, (random() - 0.5) * W).addScaledVector(v, (random() - 0.5) * H).addScaledVector(n, (random() - 0.55) * 0.09), s = 0.05 + random() * 0.035, spin = random() * 6.28;
      const a = u.clone().multiplyScalar(Math.cos(spin)).addScaledVector(v, Math.sin(spin)).addScaledVector(n, 0.5 * random()).normalize().multiplyScalar(s), b = u.clone().multiplyScalar(-Math.sin(spin)).addScaledVector(v, Math.cos(spin)).multiplyScalar(s * 0.55);
      const l = (0.45 + 0.6 * (p.y / h)) * (0.8 + random() * 0.4), hue = BUSH[Math.floor(random() * 3)];
      tri(o, p.clone().add(a), p.clone().add(b), p.clone().sub(a), hue, [l * 1.15, l, l * 0.8]);
      tri(o, p.clone().add(a), p.clone().sub(a), p.clone().sub(b), hue, [l, l * 0.75, l * 0.85]);
    }
  };
  const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
  face(Z, X, Y, V(0, h / 2, d / 2), w, h);
  face(Z.clone().negate(), X, Y, V(0, h / 2, -d / 2), w, h);
  face(X, Z, Y, V(w / 2, h / 2, 0), d, h);
  face(X.clone().negate(), Z, Y, V(-w / 2, h / 2, 0), d, h);
  face(Y, X, Z, V(0, h, 0), w, d);
  const g = finish(o), core = new THREE.BoxGeometry(w - 0.06, h - 0.04, d - 0.06).translate(0, h / 2, 0).toNonIndexed();
  core.deleteAttribute('uv');
  core.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: core.getAttribute('position').count * 3 }, (_, i) => [0.028, 0.05, 0.02][i % 3]), 3));
  return mergeGeometries([g, core]);
}

const SHAPES: Record<Exclude<TreeName, 'hedge'>, readonly (() => THREE.BufferGeometry)[]> = {
  pine: [() => pine(seededRandom(3), 0.12), () => pine(seededRandom(8), 0.26), () => pine(seededRandom(21), 0.18)],
  oak: [() => broad(seededRandom(5), 'oak'), () => broad(seededRandom(14), 'oak')],
  birch: [() => broad(seededRandom(9), 'birch'), () => broad(seededRandom(31), 'birch')],
  bush: [() => bush(seededRandom(2))],
  fern: [() => fern(seededRandom(6))],
};
const shapes = new Map<string, THREE.BufferGeometry>();
const shape = (kind: Exclude<TreeName, 'hedge'>, i: number) => {
  const id = `${kind} ${i}`;
  if (!shapes.has(id)) shapes.set(id, SHAPES[kind][i]());
  return shapes.get(id)!;
};

let leafy: THREE.MeshStandardNodeMaterial | null = null;
/** Leaves and boughs, moved by a wind that comes in gusts. */
export function leafMaterial() {
  if (leafy) return leafy;
  const m = (leafy = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, side: THREE.DoubleSide, flatShading: true }));
  const p = positionLocal, gust = sin(time.mul(0.9).add(p.x.mul(0.11)).add(p.z.mul(0.07))).mul(0.5).add(0.6), high = smoothstep(float(0.3), float(7), p.y);
  const sway = sin(time.mul(1.7).add(p.x.mul(0.6)).add(p.z.mul(0.4))).mul(high).mul(0.11), shake = sin(time.mul(7).add(p.x.mul(5)).add(p.y.mul(4)).add(p.z.mul(6))).mul(0.012).mul(high.add(0.15));
  m.positionNode = p.add(vec3(sway.add(shake), shake.mul(0.6), sway.mul(0.5).sub(shake)).mul(gust));
  m.colorNode = attribute<'vec3'>('color', 'vec3').mul(mx_noise_float(p.mul(0.23)).mul(0.28).add(1));
  // Light comes through thin leaves.
  m.emissiveNode = attribute<'vec3'>('color', 'vec3').mul(vec3(1.1, 1.15, 0.5)).mul(0.1);
  // A bough in front of the lens thins out, so it never hides the fight.
  // It goes tuft by tuft, with only a breath of grain at the edges.
  const grain = interleavedGradientNoise(screenCoordinate.xy), tuft = mx_noise_float(p.mul(2.1)).mul(0.62).add(0.5).clamp(0.04, 0.96);
  m.opacityNode = smoothstep(float(3.6), float(4.9), positionView.length()).sub(tuft.mul(0.9).add(grain.mul(0.08))).add(0.5);
  m.alphaTest = 0.5;
  return m;
}

export function buildTrees(list: readonly Tree[], cast = true) {
  const group = new THREE.Group(), sorted = new Map<string, Tree[]>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
  for (const t of list) {
    if (t.kind === 'hedge') {
      const mesh = new THREE.Mesh(hedge(t.size, seededRandom(Math.round(Math.abs(t.at[0] * 31 + t.at[2] * 17)) + 1)).rotateY((t.turn * Math.PI) / 180).translate(...t.at), leafMaterial());
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      group.add(mesh);
      continue;
    }
    const n = SHAPES[t.kind].length, id = `${t.kind} ${Math.floor(Math.abs(t.at[0] * 7.3 + t.at[2] * 3.1)) % n}`;
    sorted.set(id, [...(sorted.get(id) ?? []), t]);
  }
  for (const [id, trees] of sorted) {
    const [kind, i] = id.split(' '), mesh = new THREE.InstancedMesh(shape(kind as 'pine', Number(i)), leafMaterial(), trees.length);
    trees.forEach((t, k) => mesh.setMatrixAt(k, m.compose(V(...t.at), q.setFromAxisAngle(up, (t.turn * Math.PI) / 180), V(...t.size))));
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

export interface Meadow {
  mesh: THREE.InstancedMesh;
  /** Steps on it, so it lies down where somebody stands. */
  tread: (bodies: readonly { x: number; z: number }[]) => void;
  /** 0 to 1. */
  setDensity: (share: number) => void;
}
/** Blades of grass over a lawn or a forest floor, wherever nothing stands. */
export function meadow(size: readonly [number, number], hue: number, taken: (x: number, z: number) => boolean, o: { per: number; high: number; seed: number; patchy?: number }): Meadow {
  const random = seededRandom(o.seed + 5), blades: Tri = { pos: [], tint: [] };
  for (let i = 0; i < 6; i++) {
    const a = random() * 6.28, lean = 0.25 + random() * 0.6, h = 0.7 + random() * 0.45, w = 0.075, x = (random() - 0.5) * 0.9, z = (random() - 0.5) * 0.9, c = Math.cos(a), s = Math.sin(a);
    const l = V(x - s * w, 0, z + c * w), r = V(x + s * w, 0, z - c * w), k = V(x + c * lean * 0.35 - s * w * 0.7, h * 0.6, z + s * lean * 0.35 + c * w * 0.7), j = V(x + c * lean * 0.35 + s * w * 0.7, h * 0.6, z + s * lean * 0.35 - c * w * 0.7), t = V(x + c * lean, h, z + s * lean);
    tri(blades, l, r, k, 0xffffff, [0.42, 0.42, 0.85]);
    tri(blades, r, j, k, 0xffffff, [0.42, 0.85, 0.85]);
    tri(blades, k, j, t, 0xffffff, [0.85, 0.85, 1.3]);
  }
  const spots: [number, number][] = [], [w, d] = size;
  for (let i = 0; i < w * d * o.per; i++) {
    const x = (random() - 0.5) * w, z = (random() - 0.5) * d;
    if (o.patchy && Math.sin(x * 0.9 + 1.3) * Math.sin(z * 0.7 + x * 0.3) + random() * 0.7 < o.patchy) continue;
    if (!taken(x, z)) spots.push([x, z]);
  }
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.78, side: THREE.DoubleSide });
  const feet = Array.from({ length: 6 }, () => new THREE.Vector3(0, -99, 0)), under = uniformArray(feet, 'vec3');
  const p = positionLocal, up = smoothstep(float(0), float(o.high), p.y);
  let push: Node<'vec2'> = vec2(0) as unknown as Node<'vec2'>, flat: Node<'float'> = float(1) as unknown as Node<'float'>;
  for (let i = 0; i < feet.length; i++) {
    const off = p.xz.sub((under.element(i) as unknown as Node<'vec3'>).xz), far = off.length(), k = smoothstep(float(0.55), float(0.12), far);
    push = push.add(off.div(far.max(0.05)).mul(k).mul(0.16)) as unknown as Node<'vec2'>;
    flat = flat.mul(k.mul(0.62).oneMinus()) as unknown as Node<'float'>;
  }
  const gust = mx_noise_float(vec3(p.xz.mul(0.35).add(time.mul(0.5)), 1)).mul(0.5).add(0.5), sway = sin(time.mul(2.4).add(p.x.mul(1.1)).add(p.z.mul(0.8))).mul(gust).mul(o.high * 0.3).add(gust.mul(o.high * 0.22));
  m.positionNode = vec3(p.x.add(sway.mul(up)).add(push.x.mul(up)), p.y.mul(flat), p.z.add(sway.mul(up).mul(0.6)).add(push.y.mul(up)));
  const own = hash(instanceIndex), dry = mix(vec3(1, 1, 1), vec3(1.5, 1.2, 0.72), smoothstep(float(0.55), float(1), own.add(mx_noise_float(vec3(p.xz.mul(0.4), 3)).mul(0.35))));
  const tint = attribute<'vec3'>('color', 'vec3').mul(color(hue));
  m.colorNode = tint.mul(own.mul(0.4).add(0.85)).mul(dry);
  m.emissiveNode = tint.mul(up).mul(0.09);
  // Lit like the lawn it stands on, not like single blades.
  const g = finish(blades), n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  const mesh = new THREE.InstancedMesh(g, m, Math.max(1, spots.length)), at = new THREE.Matrix4(), q = new THREE.Quaternion();
  spots.forEach(([x, z], i) => {
    const s = 0.16 + random() * 0.08, h = o.high * (0.6 + random() * 0.6);
    mesh.setMatrixAt(i, at.compose(V(x, -0.005, z), q.setFromAxisAngle(V(0, 1, 0), random() * 6.28), V(s, h, s)));
  });
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const all = spots.length;
  return {
    mesh,
    tread: (bodies) => feet.forEach((f, i) => (bodies[i] ? f.set(bodies[i].x, 0, bodies[i].z) : f.set(0, 0, -999))),
    setDensity: (share) => (mesh.count = Math.max(1, Math.floor(all * share))),
  };
}

/** Water that lies still or runs, with the sky on it. */
export function buildWater(w: Decor['waters'][number], sky: readonly [Vec3, Vec3]) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.05, metalness: 0.1, transparent: true });
  const at = uv().mul(vec2(...w.size)), flow = time.mul(w.flow || 0.12);
  const wave = mx_noise_float(vec3(at.x.mul(1.6).add(flow.mul(0.3)), at.y.mul(1.2).sub(flow), time.mul(0.25))).add(mx_noise_float(vec3(at.x.mul(4.4), at.y.mul(3.2).sub(flow.mul(1.6)), time.mul(0.4))).mul(0.5));
  const foam = smoothstep(float(0.42), float(0.62), wave.add(w.flow ? mx_noise_float(vec3(at.x.mul(7), at.y.mul(1.4).sub(flow.mul(2)), 2)).mul(0.4) : float(0)));
  const rim = uv().x.mul(uv().x.oneMinus()).mul(uv().y.mul(uv().y.oneMinus())).mul(16).saturate();
  m.colorNode = mix(color(w.color).mul(wave.mul(0.4).add(0.9)), vec3(0.75, 0.82, 0.84), foam.mul(w.flow ? 0.6 : 0.12));
  m.emissiveNode = mix(vec3(...sky[0]), vec3(...sky[1]), wave.mul(0.6).add(0.5).saturate()).mul(0.32);
  m.roughnessNode = foam.mul(0.5).add(0.05);
  m.opacityNode = smoothstep(float(0), float(0.16), rim).mul(0.93);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...w.size).rotateX(-Math.PI / 2), m);
  mesh.position.set(...w.at);
  mesh.rotation.y = (w.turn * Math.PI) / 180;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Pictures from Halden's cameras and test rigs: a figure that fights, wave forms, a house seen
 * from above. All worked out in the shader.
 */
export function screenMaterial(show: number) {
  const m = new THREE.MeshBasicNodeMaterial(), p = uv().sub(0.5).mul(vec2(1.5, 1)), t = time.add(show * 13.7), kind = show % 6;
  const line = (d: Node<'float'>, w = 0.008) => smoothstep(float(w), float(w * 0.3), d.abs()) as unknown as Node<'float'>;
  const hue = ([[0.35, 1, 0.8], [1, 0.62, 0.25], [0.45, 0.8, 1]] as const)[show % 3];
  let ink: Node<'float'>;
  if (kind < 3) {
    // Somebody going through a string of moves, as the machines see it.
    const s = (k: number, a: number) => sin(t.mul(k).add(a));
    const limb = (ax: Node<'float'>, ay: Node<'float'>, bx: Node<'float'>, by: Node<'float'>) => {
      const px = p.x.sub(ax), py = p.y.sub(ay), dx = bx.sub(ax), dy = by.sub(ay), k = px.mul(dx).add(py.mul(dy)).div(dx.mul(dx).add(dy.mul(dy)).max(0.0001)).saturate();
      return line(vec2(px.sub(dx.mul(k)), py.sub(dy.mul(k))).length() as unknown as Node<'float'>, 0.02);
    };
    const f = (n: number) => float(n) as unknown as Node<'float'>, hip = s(1.1, 0).mul(0.05) as unknown as Node<'float'>, neck = hip.add(s(1.7, 1).mul(0.05)) as unknown as Node<'float'>;
    const fist = smoothstep(float(0.4), float(1), s(2.6, show)).mul(0.26), kick = smoothstep(float(0.5), float(1), s(1.3, 2 + show)).mul(0.24);
    ink = limb(hip, f(-0.05), neck, f(0.16)).add(limb(neck, f(0.15), neck.add(0.1).add(fist) as never, f(0.14))).add(limb(neck, f(0.15), neck.add(0.05) as never, f(0.03))).add(limb(hip, f(-0.05), hip.sub(0.11) as never, f(-0.32)))
      .add(limb(hip, f(-0.05), hip.add(0.1).add(kick) as never, kick.mul(1.1).sub(0.32) as never)).add(line(vec2(p.x.sub(neck), p.y.sub(0.24)).length().sub(0.045) as unknown as Node<'float'>, 0.016)) as unknown as Node<'float'>;
    ink = ink.add(line(p.x.abs().sub(0.36) as unknown as Node<'float'>, 0.004).mul(smoothstep(float(0.2), float(0.3), p.y.abs())).mul(0.8)) as unknown as Node<'float'>;
  } else if (kind === 3) ink = line(p.y.sub(mx_noise_float(vec2(p.x.mul(9).add(t.mul(2)), 1)).mul(0.22)) as unknown as Node<'float'>, 0.012).add(line(p.y.add(0.28).sub(mx_noise_float(vec2(p.x.mul(24).add(t.mul(3)), 7)).mul(0.08)) as unknown as Node<'float'>)) as unknown as Node<'float'>;
  else if (kind === 4) {
    // Doors of a street, one after the other, each with somebody behind it.
    const cell = p.mul(vec2(6, 4)).add(vec2(0, 0.5)).floor(), f = p.mul(vec2(6, 4)).add(vec2(0, 0.5)).fract().sub(0.5), on = hash(cell.x.add(cell.y.mul(17)).add(t.mul(0.4).floor()).add(400));
    ink = line(f.abs().x.max(f.abs().y).sub(0.36) as unknown as Node<'float'>, 0.05).mul(0.6).add(smoothstep(float(0.2), float(0.1), f.length()).mul(smoothstep(float(0.7), float(0.72), on))) as unknown as Node<'float'>;
  } else ink = smoothstep(float(0.36), float(0.4), hash(p.y.mul(16).floor().add(p.x.mul(26).add(t.mul(3)).floor().mul(31)).add(700)).sub(p.x.add(0.6).mul(0.6)).abs()).oneMinus().mul(smoothstep(float(0.2), float(0.3), p.y.mul(16).fract())).mul(0.8) as unknown as Node<'float'>;
  const scan = sin(uv().y.mul(260)).mul(0.12).add(0.88), roll = smoothstep(float(0.06), float(0), uv().y.sub(t.mul(0.13).fract()).abs()).mul(0.25);
  const edge = smoothstep(float(0.5), float(0.44), uv().sub(0.5).abs().x.max(uv().sub(0.5).abs().y));
  m.colorNode = vec3(...hue).mul(ink.saturate().mul(1.9).add(0.1).add(roll)).mul(scan).mul(edge);
  return m;
}
