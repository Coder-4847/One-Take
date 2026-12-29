import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { cameraPosition, color, float, mix, mx_noise_float, normalize, normalView, positionLocal, positionWorld, sin, smoothstep, time, transformNormalToView, vec2, vec3, vertexColor } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seededRandom } from '../core/math';
import { INWARD, onWall } from '../level/build';
import { shade } from '../level/kit';
import type { Vec3 } from '../world/stageTypes';
import { flat } from './barSet';
import type { ShellBuilder } from './levelSet';
import { paint } from './stageMesh';

const SIDES = [0, 1, 2, 3] as const;
/** Paint of the shipping lines, gone dull in the salt. */
export const LINES = [0x9c3b24, 0x2c6f77, 0xb8772a, 0x3d5a80, 0x5c6a3e, 0x7f2f3a, 0x8a8c86, 0x2f4a52];

const plain = (at: Vec3, size: Vec3, hue: number, variation = 0.04) => paint(flat(new THREE.BoxGeometry(...size).translate(...at)), hue, variation, false);
const strut = (a: Vec3, b: Vec3, r: number, hue: number) => {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), l = from.distanceTo(to);
  return paint(flat(new THREE.CylinderGeometry(r, r, l, 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate(...from.lerp(to, 0.5).toArray())), hue, 0.04, false);
};

/** Containers stacked two and three high all round, with a passage left at every door. */
export function containerWalls(b: ShellBuilder) {
  const { s, random } = b, H = 2.6;
  for (const side of SIDES) {
    b.where = side;
    const half = b.half(side), layers = s.roof === 'open' ? Math.max(2, Math.round(s.height / H)) : Math.ceil(s.height / H);
    for (let row = 0; row < layers; row++) {
      for (let from = -half - (row % 2 ? 1.4 : 0); from < half;) {
        const to = Math.min(half + 1, from + (random() < 0.3 ? 3.1 : 6.1)), y0 = row * H, hue = random() < 0.3 ? s.wallColor : b.pick(LINES), deep = (random() - 0.35) * 0.12;
        for (const [f, t, lo, hi] of b.spans(side, y0, Math.min(y0 + H, s.roof === 'open' ? 99 : s.height))) {
          const a = Math.max(f, from), z = Math.min(t, to);
          if (z - a < 0.05) continue;
          const put = (along: number, y: number, out: number, size: Vec3, tint: number, material = 'metal', v = 0.05) => b.on(side, along, y, out, size, tint, material, v);
          put((a + z) / 2, lo, -0.12 - deep, [z - a, hi - lo - 0.02, 0.1], shade(hue, -0.16));
          // Ribs of the sheet, then the frame round it.
          for (let x = a + 0.16; x < z - 0.1; x += 0.36) put(x, lo + 0.14, -0.02 - deep, [0.19, hi - lo - 0.3, 0.045], hue);
          put((a + z) / 2, lo, -0.02 - deep, [z - a, 0.14, 0.09], shade(hue, -0.34));
          put((a + z) / 2, hi - 0.16, -0.02 - deep, [z - a, 0.14, 0.09], shade(hue, -0.34));
          for (const x of [a + 0.07, z - 0.07]) put(x, lo, -0.02 - deep, [0.13, hi - lo - 0.02, 0.09], shade(hue, -0.34));
          // Rust that has run down from the seams.
          if (random() < 0.5 && z - a > 1) {
            const x = a + 0.4 + random() * (z - a - 0.8), l = 0.4 + random() * 1.1;
            if (hi - lo > l + 0.3) put(x, hi - 0.2 - l, 0.026 - deep, [0.05 + random() * 0.09, l, 0.004], 0x6a3a22, 'matte', 0.2);
          }
          // The doors of those that stand with their end this way.
          if (to - from < 4 && z - a > 2.4 && hi - lo > 2.3) for (const k of [0.25, 0.4, 0.6, 0.75]) put(a + (z - a) * k, lo + 0.16, 0.03 - deep, [0.035, hi - lo - 0.36, 0.035], 0xaab4b8);
        }
        from = to + 0.05;
      }
    }
  }
}

/** The steel inside of a ship or a shed: plates between ribs, a dark band below, pipes above. */
export function hullWalls(b: ShellBuilder) {
  const { s, random } = b, H = s.height, hue = s.wallColor;
  for (const side of SIDES) {
    b.where = side;
    const half = b.half(side);
    const part = (y0: number, y1: number, tint: number) => {
      for (const [f, t, lo, hi] of b.spans(side, y0, y1)) {
        const [x, z] = onWall({ side, along: (f + t) / 2 }, 0.1, s.size);
        b.bin('metal').push(paint(flat(new THREE.BoxGeometry(...(side < 2 ? [0.2, hi - lo, t - f] : [t - f, hi - lo, 0.2]) as Vec3, side < 2 ? 1 : Math.ceil(t - f), 2, side < 2 ? Math.ceil(t - f) : 1).translate(x, (lo + hi) / 2, z)), tint, 0.05, y0 === 0));
      }
    };
    part(0, 1.24, shade(hue, -0.42));
    part(1.24, H, hue);
    for (const [f, t] of b.spans(side, 1.2, 1.3)) b.on(side, (f + t) / 2, 1.2, 0, [t - f, 0.07, 0.03], 0xd8a32c, 'metal');
    // Ribs, each a T of steel with a knee at the top.
    const n = Math.max(3, Math.round((half * 2) / 1.7));
    for (let i = 0; i <= n; i++) {
      const a = -half + 0.08 + ((half * 2 - 0.16) * i) / n;
      if (!b.free(side, a, 0.24, 0, H)) continue;
      b.on(side, a, 0, 0, [0.03, H, 0.18], shade(hue, -0.2), 'metal');
      b.on(side, a, 0, 0.18, [0.16, H, 0.025], shade(hue, 0.06), 'metal');
      b.on(side, a, H - 0.46, 0.16, [0.05, 0.46, 0.22], shade(hue, -0.2), 'metal');
      for (let y = 0.3; y < H; y += 0.55) b.on(side, a, y, 0.2, [0.03, 0.03, 0.02], shade(hue, -0.3), 'metal');
    }
    for (const y of [H * 0.62, H - 0.5]) for (const [f, t] of b.spans(side, y, y + 0.1)) b.on(side, (f + t) / 2, y, 0, [t - f, 0.05, 0.12], shade(hue, -0.25), 'metal');
    if (s.clutter <= 0) continue;
    for (const [k, r, tint] of [[0, 0.07, 0x8f3a26], [1, 0.05, 0x8a8f8c], [2, 0.035, 0x2f6a72]] as const) b.bin('metal').push(strut(b.point(side, -half, H - 0.72 - k * 0.17, 0.3), b.point(side, half, H - 0.72 - k * 0.17, 0.3), r, tint));
    for (let a = -half + 1; a < half - 0.8; a += 1.7 + random() * 1.7) {
      if (random() > s.clutter) continue;
      const kind = random();
      if (kind < 0.35 && b.free(side, a, 0.6, 1.2, 2.3)) {
        const [x, y, z] = b.point(side, a, 1.75, 0.03);
        b.posters.push({ at: [x, y, z], turn: INWARD[side], width: 0.4, tilt: (random() - 0.5) * 0.05, sheet: Math.floor(random() * 8) });
      } else if (kind < 0.65 && b.free(side, a, 0.5, 1.1, 2.1)) {
        b.on(side, a, 1.45, 0, [0.4, 0.5, 0.16], 0x4d5a60, 'metal');
        b.on(side, a, 1.82, 0.16, [0.05, 0.05, 0.02], random() < 0.5 ? 0xff4a2a : 0x5fe08a, 'shine', 0);
        b.bin('metal').push(strut(b.point(side, a, 1.95, 0.08), b.point(side, a, H - 0.8, 0.08), 0.018, 0x20262a));
      } else if (b.free(side, a, 0.5, 1.3, 2)) {
        // A valve wheel on its pipe.
        const [x, y, z] = b.point(side, a, 1.55, 0.26);
        b.bin('metal').push(strut(b.point(side, a, 0, 0.12), b.point(side, a, H - 0.75, 0.12), 0.05, 0x7a4b34));
        b.bin('metal').push(paint(flat(new THREE.TorusGeometry(0.13, 0.016, 5, 14).rotateY((INWARD[side] * Math.PI) / 180).translate(x, y, z)), 0xc8402a, 0.04, false));
      }
    }
  }
}

/** Plates up to the hip with a rail on top: the edge of a ship's deck. Below it the hull goes down into the sea. */
export function bulwark(b: ShellBuilder) {
  const { s } = b, hue = s.wallColor, [w, d] = s.size;
  for (const side of SIDES) {
    b.where = side;
    const half = b.half(side), n = Math.round((half * 2) / 1.6);
    b.on(side, 0, 0, -0.12, [half * 2 + 0.24, 0.86, 0.1], hue, 'metal');
    b.on(side, 0, 0.84, -0.18, [half * 2 + 0.3, 0.06, 0.22], shade(hue, 0.12), 'metal');
    for (let i = 0; i <= n; i++) {
      const a = -half + ((half * 2) * i) / n;
      b.on(side, a, 0, 0, [0.05, 0.8, 0.2], shade(hue, -0.2), 'metal');
      b.bin('metal').push(strut(b.point(side, a, 0.86, -0.08), b.point(side, a, 1.32, -0.08), 0.022, 0xd8dcd6));
    }
    for (const y of [1.1, 1.32]) b.bin('metal').push(strut(b.point(side, -half, y, -0.08), b.point(side, half, y, -0.08), 0.024, 0xd8dcd6));
    // Lamps along the rail, so the edge can be seen in the rain.
    for (let a = -half + 1.6; a < half; a += 4.8) b.on(side, a, 0.9, -0.12, [0.1, 0.1, 0.1], 0xffb45a, 'shine', 0);
  }
  b.where = '';
  b.bin('metal').push(plain([0, -4.1, 0], [w + 0.5, 8, d + 0.5], shade(hue, -0.35)));
}

/** Deep water under a storm. Two swells cross each other, with foam on top of them and light on their backs. */
function sea(size: number, y: number, tone: number, glow: readonly [Vec3, Vec3]) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0.05 });
  const swell = (p: Node<'vec2'>) => sin(p.x.mul(0.21).add(p.y.mul(0.09)).add(time.mul(0.9))).mul(0.62).add(sin(p.y.mul(0.17).sub(p.x.mul(0.12)).add(time.mul(0.71))).mul(0.5)).add(sin(p.x.mul(0.53).add(p.y.mul(0.41)).add(time.mul(1.5))).mul(0.16)) as unknown as Node<'float'>;
  const at = positionLocal.xz as unknown as Node<'vec2'>;
  // Flat toward the horizon, or it would look like hills.
  m.positionNode = positionLocal.add(vec3(0, swell(at).mul(smoothstep(float(size * 0.42), float(size * 0.12), at.length())), 0));
  const p = positionLocal.xz as unknown as Node<'vec2'>, fine = (k: number, v: number) => mx_noise_float(vec3(p.mul(k).add(time.mul(v)), time.mul(0.35)));
  const e = 0.25, h = (o: Vec3) => {
    const q = p.add(vec2(o[0], o[2])) as unknown as Node<'vec2'>;
    return swell(q).add(mx_noise_float(vec3(q.mul(0.8), time.mul(0.5))).mul(0.34)).add(mx_noise_float(vec3(q.mul(2.3).sub(time.mul(0.6)), 3)).mul(0.1));
  };
  const here = h([0, 0, 0]);
  m.normalNode = transformNormalToView(normalize(vec3(here.sub(h([e, 0, 0])).div(e), 1, here.sub(h([0, 0, e])).div(e))));
  const top = smoothstep(float(0.55), float(1.25), swell(p).add(fine(1.4, 0.3).mul(0.5))).mul(smoothstep(float(0.05), float(0.4), fine(3.1, 0.5).add(0.15)));
  const dim = smoothstep(float(26), float(size * 0.5), positionWorld.sub(cameraPosition).length());
  m.colorNode = mix(color(tone), vec3(0.62, 0.7, 0.72), top.mul(0.75)).mul(dim.oneMinus());
  m.roughnessNode = mix(top.mul(0.6).add(0.12), float(1), dim);
  const far = smoothstep(float(12), float(85), positionWorld.sub(cameraPosition).length()), up = normalView.z.oneMinus().saturate();
  m.emissiveNode = mix(mix(vec3(...glow[1]), vec3(...glow[0]), far).mul(up.mul(0.6).add(0.12)), vec3(...glow[0]).mul(2.1), dim);
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.5, size * 0.62, 96, 64).rotateX(-Math.PI / 2), m);
  mesh.position.y = y;
  mesh.frustumCulled = false;
  return mesh;
}

/** A crane as tall as a church, that takes containers off a ship. Legs along x, its arm out over -z. */
function gantry(hue: number, up: boolean) {
  const parts: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [], H = 26;
  for (const x of [-7, 7]) for (const z of [0, 11]) {
    parts.push(plain([x, H / 2, z], [0.9, H, 0.9], hue));
    parts.push(plain([x, 0.6, z], [1.6, 1.2, 2.4], 0x20262a));
  }
  for (const z of [0, 11]) for (const y of [9, H]) parts.push(plain([0, y, z], [15, 0.9, 0.8], hue));
  for (const x of [-7, 7]) {
    parts.push(plain([x, H, 5.5], [0.8, 0.9, 12], hue), strut([x, 9, 0], [x, H, 11], 0.24, hue), strut([x, 0.6, 11], [x, 9, 0], 0.2, hue));
  }
  parts.push(plain([0, H + 1.4, 9], [4.4, 2.6, 7], 0xc9ccc4), plain([0, H + 9, 1], [1, 15, 1], hue), strut([-7, H, 0], [0, H + 16, 1], 0.3, hue), strut([7, H, 0], [0, H + 16, 1], 0.3, hue));
  // The arm, down over the ship or folded up for the storm.
  const arm: THREE.BufferGeometry[] = [];
  for (const x of [-1.6, 1.6]) arm.push(plain([x, 0, -17], [0.5, 0.9, 34], hue));
  for (let z = -2; z > -34; z -= 4) arm.push(plain([0, 0, z], [3.6, 0.3, 0.3], hue));
  for (const g of arm) parts.push(g.rotateX(up ? 1.25 : 0).translate(0, H + 0.4, -0.4));
  if (!up) for (const z of [-15, -31]) parts.push(strut([0, H + 16, 1], [0, H + 0.8, z], 0.13, 0x30383c));
  for (const [x, y, z] of [[0, H + 16.8, 1], up ? [0, H + 32, -11] : [0, H + 1.3, -34]] as Vec3[]) lamps.push(plain([x, y, z], [0.7, 0.7, 0.7], 0xff2a18, 0));
  for (const x of [-6, -2, 2, 6]) lamps.push(plain([x, H - 0.7, 0.2], [0.8, 0.25, 0.5], 0xffc070, 0));
  return { parts, lamps };
}

/** What stands round the port at night: cranes, stacks, masts with floodlights, the sea and a ship on it. */
export function harbour(o: { seed: number; low: Vec3; high: Vec3; /** Only water all round, seen from this high above it. */ sea?: number; swinging?: boolean; close: number }) {
  const group = new THREE.Group(), random = seededRandom(o.seed + 5), parts: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
  const y = o.sea === undefined ? 0 : -o.sea, haze = vec3(...o.low);
  const place = (list: THREE.BufferGeometry[], to: THREE.BufferGeometry[], x: number, z: number, turn: number, k = 1) => {
    for (const g of list) to.push(g.rotateY(turn).scale(k, k, k).translate(x, y, z));
  };
  // Cranes in a row along the quay, which runs off to one side.
  const quay = o.sea === undefined ? 34 + o.close : 40 + o.close;
  for (let i = 0; i < 4; i++) {
    const c = gantry(i % 2 ? 0xb8431f : 0x2f5a78, random() < 0.45);
    const a = o.sea === undefined || o.swinging ? [-54 + i * 34 + random() * 8, -quay] : [-60 + i * 36, -quay - 34];
    place(c.parts, parts, a[0], a[1], (random() - 0.5) * 0.06, 0.92);
    place(c.lamps, lamps, a[0], a[1], 0, 0.92);
  }
  for (let i = 0; i < 90; i++) {
    const angle = random() * Math.PI * 2, r = o.close + 20 + random() * 38, x = Math.cos(angle) * r, z = Math.sin(angle) * r;
    // On the water there are none, except behind the quay.
    if (o.sea !== undefined && z > -quay + (o.swinging ? 14 : -22)) continue;
    const high = 1 + Math.floor(random() * 5);
    for (let k = 0; k < high; k++) parts.push(plain([x + (random() - 0.5) * 0.2, y + 1.3 + k * 2.6, z], random() < 0.5 ? [6, 2.5, 2.4] : [2.4, 2.5, 6], LINES[Math.floor(random() * LINES.length)], 0.1));
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4, r = o.close + 24 + random() * 14, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (o.sea !== undefined && z > -quay) continue;
    parts.push(strut([x, y, z], [x, y + 21, z], 0.24, 0x39434a));
    for (const k of [-1.2, -0.4, 0.4, 1.2]) lamps.push(plain([x + k, y + 21, z], [0.6, 0.5, 0.5], 0xffd098, 0));
  }
  if (o.sea !== undefined) {
    const water = sea(230, y - (o.swinging ? 0 : 1.2), 0x0b2028, [o.low, o.high]);
    group.add(water);
    parts.push(plain([0, y - 1, -quay - 22], [230, 5, 40], 0x343c40));
    for (let x = -80; x < 80; x += 9) parts.push(plain([x, y + 0.4, -quay - 1.8], [1.2, 2.6, 0.5], 0x16191b));
  }
  if (o.swinging) {
    // The ship she hangs over: its deck far below, with open holds and stacks.
    const deck = y + 3.4, hue = 0x7c2f20;
    parts.push(plain([0, y + 0.4, 6], [25, 6, 104], hue), plain([0, deck + 0.05, 6], [23.6, 0.2, 102], 0x3b4a45), plain([0, y - 1, 6], [25.2, 1.4, 104.2], 0x22282a));
    for (const s of [-1, 1]) parts.push(plain([s * 12.4, deck + 0.6, 6], [0.2, 1.2, 104], hue));
    for (let z = -40; z < 50; z += 6.4) for (const x of [-9, -4.5, 0, 4.5, 9]) {
      const high = Math.abs(z - 2) < 13 ? 0 : Math.floor(random() * 3);
      if (!high) parts.push(plain([x, deck + 0.18, z], [2.6, 0.2, 5.9], 0x55625c));
      for (let k = 0; k < high; k++) parts.push(plain([x, deck + 1.4 + k * 2.55, z], [2.44, 2.5, 6], LINES[Math.floor(random() * LINES.length)], 0.08));
    }
    parts.push(plain([0, deck + 6, 52], [20, 12, 7], 0xcfd0c6), plain([0, deck + 12.8, 51], [25, 2, 5], 0xcfd0c6), plain([0, deck + 12.9, 48.4], [23, 0.9, 0.2], 0x10181c));
    for (let k = 0; k < 4; k++) for (let x = -8; x <= 8; x += 2.6) if (random() < 0.6) lamps.push(plain([x, deck + 2.2 + k * 2.6, 48.4], [0.8, 0.8, 0.1], 0xffc884, 0));
    for (const z of [-34, 30]) for (const x of [-11.6, 11.6]) lamps.push(plain([x, deck + 5, z], [0.6, 0.4, 0.6], 0xffd098, 0));
  }
  const steel = new THREE.MeshLambertNodeMaterial({ flatShading: true, fog: false });
  // Rain and dark between here and there: far things sink into the sky.
  const far = smoothstep(float(18), float(120), positionWorld.sub(cameraPosition).length());
  steel.colorNode = vertexColor().rgb.mul(far.oneMinus().mul(0.7).add(0.12));
  steel.emissiveNode = haze.mul(far.mul(0.85).add(0.05)).add(vertexColor().rgb.mul(vec3(1, 0.62, 0.3)).mul(smoothstep(float(26), float(2), positionWorld.y.sub(y))).mul(far.oneMinus()).mul(0.09));
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  glow.color.setScalar(3.4);
  group.add(new THREE.Mesh(mergeGeometries(parts), steel), new THREE.Mesh(mergeGeometries(lamps), glow));
  for (const c of group.children) c.frustumCulled = false;
  return group;
}

