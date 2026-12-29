import * as THREE from 'three/webgpu';
import { cameraPosition, float, fract, hash, mix, mx_noise_float, normalize, positionWorld, smoothstep, step, time, uv, vec2, vec3 } from 'three/tsl';
import { DOOR, INWARD, onWall, type Side } from '../level/build';
import { shade } from '../level/kit';
import type { Decor, Ride, Vec3 } from '../world/stageTypes';
import { box, flat } from './barSet';
import type { ShellBuilder } from './levelSet';
import { paint } from './stageMesh';

const SIDES = [0, 1, 2, 3] as const;
type Trees = Decor['trees'];
const OUT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const HOMES = [0xb9b39c, 0x7f9aa3, 0xc7a27a, 0x9aa583, 0xb98d84, 0xd2c8b0, 0x8f8ba0];
const ROOFING = [0x4d4640, 0x5a3e36, 0x3f474c, 0x5b5348];

const rod = (a: Vec3, b: Vec3, r: number, hue: number, sides = 6) => {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), l = from.distanceTo(to);
  return paint(flat(new THREE.CylinderGeometry(r, r, l, sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate(...from.lerp(to, 0.5).toArray())), hue, 0.05, false);
};

/** A family house as seen over a fence: clapboard, a gabled roof, lit windows, a chimney. */
function home(b: ShellBuilder, x: number, z: number, turn: number, [w, h, d]: Vec3, hue: number) {
  const { random } = b, a = (turn * Math.PI) / 180, put = (g: THREE.BufferGeometry, material: string) => b.bin(material).push(g.rotateY(a).translate(x, 0, z));
  const roof = b.pick(ROOFING), rise = d * 0.36, trim = 0xe6dfcf;
  put(box([0, h / 2, 0], [w, h, d], hue), 'plaster');
  for (let y = 0.3; y < h; y += 0.24) put(box([0, y, 0], [w + 0.05, 0.025, d + 0.05], shade(hue, -0.16)), 'matte');
  const slope = Math.atan2(rise, d / 2), long = Math.hypot(rise, d / 2) + 0.5;
  for (const s of [1, -1]) {
    const g = new THREE.BoxGeometry(w + 0.9, 0.16, long).rotateX(s * slope).translate(0, h + rise / 2 - 0.1, s * (d / 4 + 0.12));
    put(paint(flat(g), roof, 0.07, false), 'tar');
    // The gable end.
    const t = new THREE.BufferGeometry(), e = s * (w / 2 + 0.01), v = [[e, h, -d / 2], [e, h, d / 2], [e, h + rise, 0]];
    t.setAttribute('position', new THREE.Float32BufferAttribute((s > 0 ? [v[1], v[0], v[2]] : [v[0], v[1], v[2]]).flat(), 3));
    t.computeVertexNormals();
    put(paint(t, shade(hue, -0.05), 0.02, false), 'matte');
  }
  put(box([w * 0.28, h + rise * 0.85, -d * 0.12], [0.6, rise + 0.9, 0.6], 0x8a4a3a), 'brick');
  for (const [s, n, wide] of [[1, Math.max(2, Math.round(w / 3)), w], [-1, Math.max(2, Math.round(w / 3)), w]] as const) for (let floor = 0; floor * 2.7 + 2 < h; floor++) for (let i = 0; i < n; i++) {
    const at = -wide / 2 + ((i + 0.5) * wide) / n, y = 1.45 + floor * 2.7, lit = random() < 0.4;
    put(box([at, y, s * (d / 2 + 0.03)], [1.25, 1.5, 0.08], trim), 'matte');
    put(box([at, y, s * (d / 2 + 0.06)], [1, 1.26, 0.06], lit ? b.pick([0xffc680, 0xffd9a0, 0x9ad8e0]) : 0x35464c), lit ? 'shine' : 'glassy');
    put(box([at, y, s * (d / 2 + 0.08)], [0.05, 1.26, 0.06], trim), 'matte');
    put(box([at, y, s * (d / 2 + 0.08)], [1, 0.05, 0.06], trim), 'matte');
    for (const k of [-0.82, 0.82]) put(box([at + k, y, s * (d / 2 + 0.05)], [0.32, 1.5, 0.05], shade(hue, -0.5)), 'matte');
  }
}

/** Gardens end at a fence. Behind it the next houses look over, each a little too much like the last. */
export function fences(b: ShellBuilder): Trees {
  const { s, random } = b, trees: Trees = [], hue = s.wallColor, H = 1.95;
  for (const side of SIDES) {
    b.where = side;
    const half = b.half(side), [nx, nz] = OUT[side];
    const step = 0.155, n = Math.round((half * 2) / step);
    for (let i = 0; i < n; i++) {
      const a = -half + (i + 0.5) * step;
      if (b.openings.some((o) => o.side === side && Math.abs(o.along - a) < DOOR.half)) continue;
      b.on(side, a, 0, -0.06, [step - 0.012, H - 0.03 + ((i * 37) % 7) * 0.006, 0.026], shade(hue, ((i * 53) % 11) * 0.022 - 0.12), 'wood');
    }
    for (const [f, t] of b.spans(side, 0, 1)) for (const y of [0.35, 1.05, 1.68]) b.on(side, (f + t) / 2, y, 0, [t - f, 0.09, 0.045], shade(hue, -0.24), 'wood');
    for (let a = -half; a <= half + 0.01; a += 2.4) if (b.free(side, a, 0.1, 0, 1)) {
      b.on(side, a, 0, -0.02, [0.12, H + 0.1, 0.12], shade(hue, -0.12), 'wood');
      b.on(side, a, H + 0.1, -0.05, [0.18, 0.05, 0.18], shade(hue, 0.12), 'wood');
    }
    // A hedge where nothing else stands.
    if (s.clutter > 0) for (let a = -half + 1.4; a < half - 1.2; a += 3.2 + random() * 2.4) {
      if (random() > s.clutter || !b.free(side, a, 2.6, 0, 1.2)) continue;
      const [x, , z] = b.point(side, a, 0, 0.4);
      trees.push({ kind: 'bush', at: [x, 0, z], size: [0.9 + random() * 0.4, 0.75 + random() * 0.4, 0.8], turn: random() * 360, color: 0 });
    }
    b.where = 'above';
    for (let a = -half - 6; a < half + 7; a += 12 + random() * 2.5) {
      const [x, z] = onWall({ side, along: a }, 6.4 + random() * 1.4, s.size);
      home(b, x, z, side < 2 ? 90 : 0, [8.6 + random() * 1.4, 3.1 + (random() < 0.55 ? 2.7 : 0), 7.4], b.pick(HOMES));
      const [tx, tz] = onWall({ side, along: a + 6.4 }, 4 + random() * 4, s.size), tall = 6 + random() * 4;
      trees.push({ kind: random() < 0.68 ? 'oak' : 'birch', at: [tx, 0, tz], size: [tall * 0.9, tall, tall * 0.9], turn: random() * 360, color: 0 });
    }
    for (let a = -half - 24; a < half + 24; a += 7) {
      const [x, z] = onWall({ side, along: a + random() * 4 }, 19 + random() * 14, s.size), tall = 9 + random() * 7;
      trees.push({ kind: random() < 0.75 ? 'oak' : 'pine', at: [x, -0.5, z], size: [tall, tall, tall], turn: random() * 360, color: 0 });
    }
    // The lawns out there.
    const g = new THREE.PlaneGeometry(half * 2 + 120, 60).rotateX(-Math.PI / 2).rotateY(side < 2 ? Math.PI / 2 : 0), [gx, gz] = onWall({ side, along: 0 }, 31.7, s.size);
    b.bin('matte').push(paint(flat(g.translate(gx + nx * 0.01, -0.04, gz + nz * 0.01)), 0x5d6b34, 0.03, false));
  }
  return trees;
}

/** The forest does not end at the edge of the clearing. */
export function forest(b: ShellBuilder, passing = false): Trees {
  const { s, random } = b, trees: Trees = [];
  for (const side of SIDES) {
    b.where = side;
    const half = b.half(side);
    // Undergrowth and fallen trunks mark the edge.
    for (let a = -half; a < half; a += 0.95 + random() * 0.8) {
      if (!b.free(side, a, 1, 0, 1)) continue;
      const [x, , z] = b.point(side, a, 0, -0.35 - random() * 0.5), kind = random();
      trees.push({ kind: kind < 0.55 ? 'fern' : 'bush', at: [x, 0, z], size: kind < 0.55 ? [1.5, 0.85, 1.5] : [1.4, 1 + random() * 0.6, 1.3], turn: random() * 360, color: 0 });
    }
    if (!passing) for (let a = -half + 1; a < half; a += 5 + random() * 6) if (b.free(side, a, 3, 0, 1)) {
      const p = b.point(side, a - 1.6, 0.24, -0.5 - random()), q = b.point(side, a + 1.6, 0.3, -0.4 - random());
      b.bin('wood').push(rod(p, q, 0.22 + random() * 0.08, 0x54432f, 9));
    }
    b.where = 'above';
    for (let row = 0; row < 5; row++) for (let a = -half - row * 4; a < half + row * 4; a += 2.1 + row * 0.7 + random() * 1.4) {
      const deep = 1.6 + row * 3.4 + random() * 2.6, [x, z] = onWall({ side, along: a }, deep, s.size), tall = 9 + random() * 8;
      // The way in stays open.
      if (deep < 5 && b.openings.some((o) => o.side === side && Math.abs(o.along - a) < 1.5)) continue;
      trees.push({ kind: random() < 0.9 ? 'pine' : 'birch', at: [x, -0.1, z], size: [tall * 0.5, tall, tall * 0.5], turn: random() * 360, color: 0 });
    }
    // From a train the ground lies lower, and moves.
    if (passing) continue;
    const g = new THREE.PlaneGeometry(half * 2 + 90, 45).rotateX(-Math.PI / 2).rotateY(side < 2 ? Math.PI / 2 : 0), [gx, gz] = onWall({ side, along: 0 }, 24.1, s.size);
    b.bin('matte').push(paint(flat(g.translate(gx, -0.04, gz)), 0x40382a, 0.03, false));
  }
  return trees;
}

/** Cream tiles, a band of colour, benches of light, adverts nobody has changed for years. */
export function station(b: ShellBuilder) {
  const { s, random } = b, H = s.height, band = s.wallColor;
  for (const side of SIDES) {
    b.where = side;
    const half = b.half(side);
    const part = (y0: number, y1: number, hue: number, material: string, out = 0.1) => {
      for (const [f, t, lo, hi] of b.spans(side, y0, y1)) {
        const [x, z] = onWall({ side, along: (f + t) / 2 }, out, s.size);
        b.bin(material).push(box([x, (lo + hi) / 2, z], side < 2 ? [0.2, hi - lo, t - f] : [t - f, hi - lo, 0.2], hue, 0.03, y0 === 0));
      }
    };
    part(0, 0.42, shade(band, -0.45), 'tile', 0.07);
    part(0.42, 1.62, 0xcfc8ae, 'tile');
    part(1.62, 1.98, band, 'tile', 0.09);
    part(1.98, H, 0xcfc8ae, 'tile');
    for (const y of [1.6, 1.98]) for (const [f, t] of b.spans(side, 1.5, 2)) b.on(side, (f + t) / 2, y, -0.01, [t - f, 0.035, 0.045], shade(band, -0.5), 'tile');
    // Ribs that carry the vault, and the curve under the ceiling.
    const n = Math.max(2, Math.round((half * 2) / 4.4));
    for (let i = 0; i <= n; i++) {
      const a = -half + 0.16 + ((half * 2 - 0.32) * i) / n;
      if (b.free(side, a, 0.4, 0, H)) b.on(side, a, 0, -0.02, [0.32, H, 0.17], 0xa9a48e, 'tile');
    }
    b.on(side, 0, H - 0.42, 0, [half * 2, 0.42, 0.2], 0x6f6f63, 'concrete');
    b.on(side, 0, H - 0.24, 0.2, [half * 2, 0.24, 0.2], 0x6f6f63, 'concrete');
    if (s.clutter <= 0) continue;
    for (const [k, r] of [[0, 0.07], [1, 0.045], [2, 0.03]] as const) b.bin('metal').push(rod(b.point(side, -half, H - 0.56 - k * 0.15, 0.13), b.point(side, half, H - 0.56 - k * 0.15, 0.13), r, [0x5a4a3a, 0x59666a, 0x7a3b30][k], 8));
    // Framed adverts.
    for (let a = -half + 1.9; a < half - 1.6; a += 3.1 + random() * 1.6) {
      if (random() > s.clutter + 0.1 || !b.free(side, a, 1.5, 0.6, 2.2)) continue;
      b.on(side, a, 0.74, 0, [1.3, 1.52, 0.05], 0x2f3634, 'metal');
      const [x, y, z] = b.point(side, a, 1.5, 0.056);
      b.posters.push({ at: [x, y, z], turn: INWARD[side], width: 1.06, tilt: 0, sheet: Math.floor(random() * 8) });
      b.on(side, a, 2.3, 0.02, [1.1, 0.04, 0.1], 0xeef2c4, 'shine', 0);
    }
  }
}

/** Logs laid on each other, with moss between them, crossing at the corners. */
export function logs(b: ShellBuilder) {
  const { s, random } = b, H = s.height, r = 0.17, hue = s.wallColor;
  for (const side of SIDES) {
    b.where = side;
    const half = b.half(side);
    for (let y = r, i = 0; y < H; y += r * 1.86, i++) for (const [f, t] of b.spans(side, y - r * 0.5, y + r * 0.5)) {
      const own = shade(hue, (random() - 0.5) * 0.22), over = i % 2 ? 0.34 : 0.1;
      const p = b.point(side, f <= -half + 0.01 ? f - over : f, y, -r * 0.8), q = b.point(side, t >= half - 0.01 ? t + over : t, y, -r * 0.8);
      b.bin('wood').push(rod(p, q, r * (0.95 + random() * 0.08), own, 9));
      b.on(side, (f + t) / 2, y + r * 0.78, -r * 0.9, [t - f, 0.07, 0.12], 0x5a5c42, 'matte');
    }
    if (s.clutter > 0) for (let a = -half + 1; a < half - 0.8; a += 1.6 + random() * 2.2) {
      if (random() > s.clutter || !b.free(side, a, 0.8, 1.2, 2.3)) continue;
      const kind = random();
      if (kind < 0.4) {
        const [x, y, z] = b.point(side, a, 1.6, 0.06);
        b.posters.push({ at: [x, y, z], turn: INWARD[side], width: 0.36, tilt: (random() - 0.5) * 0.14, sheet: Math.floor(random() * 8) });
      } else if (kind < 0.75) {
        // Coils of rope and tools on nails.
        const [x, y, z] = b.point(side, a, 1.75, 0.09);
        for (let k = 0; k < 3; k++) b.bin('matte').push(paint(flat(new THREE.TorusGeometry(0.17 - k * 0.012, 0.018, 5, 16).rotateY(side < 2 ? Math.PI / 2 : 0).translate(x, y - 0.17, z)), 0xa88a5c, 0.1, false));
        b.on(side, a, 1.74, 0, [0.03, 0.03, 0.12], 0x2b2f31, 'metal');
      } else {
        b.on(side, a, 1.5, 0, [0.9, 0.05, 0.24], 0x6b4a32, 'wood');
        for (let k = 0; k < 4; k++) b.on(side, a - 0.32 + k * 0.2, 1.55, 0.06, [0.1, 0.12 + random() * 0.1, 0.1], b.pick([0x8c3b2a, 0x3d6b5a, 0xb98a3c, 0x59666a]), 'metal');
      }
    }
  }
}

/** Two long walls of windows with the night going by. */
export function trainCar(b: ShellBuilder, ride: Ride | undefined) {
  const { s } = b, H = s.height, [w, d] = s.size, hue = s.wallColor, long: readonly Side['side'][] = d >= w ? [0, 1] : [2, 3];
  const seats = 0.72, top = Math.min(H - 0.52, 1.95), group: THREE.Mesh[] = [];
  for (const side of SIDES) {
    b.where = side;
    const half = b.half(side), glazed = long.includes(side);
    const part = (f: number, t: number, y0: number, y1: number, tone: number, material: string) => {
      const [x, z] = onWall({ side, along: (f + t) / 2 }, 0.06, s.size);
      b.bin(material).push(box([x, (y0 + y1) / 2, z], side < 2 ? [0.12, y1 - y0, t - f] : [t - f, y1 - y0, 0.12], tone, 0.02, y0 === 0));
    };
    for (const [f, t] of b.spans(side, 0, seats)) {
      part(f, t, 0, seats, shade(hue, -0.2), 'metal');
      b.on(side, (f + t) / 2, 0, 0, [t - f, 0.12, 0.03], 0x24292b, 'metal');
      b.on(side, (f + t) / 2, seats, 0, [t - f, 0.05, 0.07], 0xb7bcb4, 'metal');
    }
    for (const [f, t, y0, y1] of b.spans(side, top, H)) part(f, t, y0, y1, hue, 'plaster');
    if (!glazed) {
      for (const [f, t] of b.spans(side, seats, top)) part(f, t, seats, top, hue, 'plaster');
      continue;
    }
    const n = Math.max(1, Math.round((half * 2) / 2.3)), each = (half * 2) / n;
    for (let i = 0; i < n; i++) {
      const a = -half + (i + 0.5) * each, open = b.openings.some((o) => o.side === side && Math.abs(o.along - a) < DOOR.half + each / 2);
      if (open) {
        for (const [f, t] of b.spans(side, seats, top)) {
          const lo = Math.max(f, a - each / 2), hi = Math.min(t, a + each / 2);
          if (hi - lo > 0.02) part(lo, hi, seats, top, hue, 'plaster');
        }
        continue;
      }
      part(a - each / 2, a - each / 2 + 0.2, seats, top, hue, 'plaster');
      part(a + each / 2 - 0.2, a + each / 2, seats, top, hue, 'plaster');
      const [x, z] = onWall({ side, along: a }, 0.05, s.size), m = new THREE.Mesh(new THREE.PlaneGeometry(each - 0.4, top - seats), passing(ride));
      m.position.set(x, (top + seats) / 2, z);
      m.rotation.y = (INWARD[side] * Math.PI) / 180;
      m.userData.where = side;
      group.push(m);
      for (const k of [-1, 1]) b.on(side, a + k * (each / 2 - 0.2), seats, -0.01, [0.05, top - seats, 0.035], 0xaab0a8, 'metal');
      for (const y of [seats + 0.03, top - 0.04, seats + (top - seats) * 0.72]) b.on(side, a, y, -0.02, [each - 0.4, 0.035, 0.04], 0xaab0a8, 'metal');
    }
    // A line of small signs above the windows.
    for (let a = -half + 1; a < half - 0.8; a += 1.25) if (b.free(side, a, 1, top, H)) {
      const [x, y, z] = b.point(side, a, Math.min(H - 0.24, top + 0.3), 0.008);
      if (s.clutter > 0.2) b.posters.push({ at: [x, y, z], turn: INWARD[side], width: 0.3, tilt: 0, sheet: Math.floor(b.random() * 8) });
    }
  }
  return group;
}
/** The ceiling of a car: curved at the edges, with a line of light and rails to hold on to. */
export function carRoof(b: ShellBuilder) {
  const { s } = b, [w, d] = s.size, H = s.height, long = d >= w, L = long ? d : w, W = long ? w : d;
  const at = (across: number, y: number, along: number, size: Vec3, hue: number, material: string, tone = 0.03) => b.bin(material).push(box(long ? [across, y, along] : [along, y, across], long ? size : [size[2], size[1], size[0]], hue, tone));
  const line = (across: number, y: number, r: number, hue: number) => b.bin('metal').push(long ? rod([across, y, -L / 2], [across, y, L / 2], r, hue, 8) : rod([-L / 2, y, across], [L / 2, y, across], r, hue, 8));
  at(0, H + 0.06, 0, [W, 0.12, L], 0xb9bcae, 'plaster');
  for (const s1 of [-1, 1]) {
    at(s1 * (W / 2 - 0.16), H - 0.1, 0, [0.32, 0.2, L], 0xa9ada0, 'plaster');
    at(s1 * (W / 2 - 0.4), H - 0.04, 0, [0.24, 0.1, L], 0xb2b6a8, 'plaster');
    line(s1 * Math.min(0.75, W / 2 - 0.75), H - 0.36, 0.018, 0xc6cbc2);
    for (let z = -L / 2 + 0.9; z < L / 2 - 0.5; z += 1.15) {
      const x = s1 * Math.min(0.75, W / 2 - 0.75), p = (y: number, dz = 0): Vec3 => (long ? [x, y, z + dz] : [z + dz, y, x]);
      b.bin('metal').push(rod(p(H), p(H - 0.36), 0.01, 0xc6cbc2, 5));
      b.bin('matte').push(paint(flat(new THREE.TorusGeometry(0.07, 0.011, 5, 12).rotateY(long ? Math.PI / 2 : 0).translate(...p(H - 0.54, 0.4)))  , 0x22282a, 0, false), rod(p(H - 0.36, 0.4), p(H - 0.47, 0.4), 0.007, 0x22282a, 4));
    }
  }
  for (let z = -L / 2 + 0.9; z < L / 2 - 0.4; z += 1.7) {
    at(0, H - 0.02, z, [0.34, 0.06, 1.3], 0x7b8078, 'metal');
    at(0, H - 0.055, z, [0.24, 0.03, 1.2], 0xf0f4c8, 'shine', 0);
  }
}

let going: THREE.MeshBasicNodeMaterial | null = null;
/** What goes by outside a train window: lamps on a tunnel wall, or trees against the sky. */
function passing(ride: Ride | undefined) {
  if (going && going.userData.of === `${ride?.scenery} ${ride?.speed}`) return going;
  const m = (going = new THREE.MeshBasicNodeMaterial({ fog: false }));
  m.userData.of = `${ride?.scenery} ${ride?.speed}`;
  const v = ride?.speed ?? 0, eye = normalize(positionWorld.sub(cameraPosition));
  // A wall a little way behind the glass, seen at its true depth.
  const side = eye.x.abs().greaterThan(eye.z.abs()), deep = float(1.5), far = side.select(deep.div(eye.x.abs().max(0.2)), deep.div(eye.z.abs().max(0.2)));
  const hit = positionWorld.add(eye.mul(far)), along = side.select(hit.z, hit.x).sub(time.mul(v)), y = hit.y;
  if (ride?.scenery === 'forest') {
    const row = (d: number, high: number) => step(y, mx_noise_float(vec2(along.mul(d), d * 9)).mul(1.3).add(mx_noise_float(vec2(along.mul(d * 4.7), 3)).mul(0.5)).add(high));
    m.colorNode = mix(mix(vec3(0.03, 0.05, 0.075), vec3(0.09, 0.11, 0.12), smoothstep(float(3.4), float(0.6), y)), vec3(0.012, 0.018, 0.02), row(0.5, 2)).mul(row(1.3, 1.2).mul(0.7).oneMinus());
  } else {
    const cell = along.div(5.5), lamp = smoothstep(float(0.075), float(0.02), fract(cell).sub(0.5).abs()).mul(smoothstep(float(0.15), float(0.05), y.sub(1.9).abs()));
    const wash = smoothstep(float(0.5), float(0), fract(cell).sub(0.5).abs()).mul(smoothstep(float(1.6), float(0), y.sub(1.7).abs()));
    const grime = mx_noise_float(vec3(along.mul(0.35), y.mul(3), 2)).mul(0.5).add(0.6), pipe = smoothstep(float(0.05), float(0.03), y.sub(1.22).abs()).add(smoothstep(float(0.035), float(0.02), y.sub(1.4).abs()));
    const rib = smoothstep(float(0.44), float(0.47), fract(along.div(2.75)).sub(0.5).abs()), red = step(0.9, hash(cell.floor().add(500)));
    const hue = mix(vec3(1, 0.86, 0.5), vec3(1, 0.16, 0.08), red);
    m.colorNode = vec3(0.02, 0.026, 0.024).mul(grime).add(vec3(0.03, 0.03, 0.026).mul(pipe)).add(hue.mul(wash).mul(grime).mul(rib.mul(0.5).oneMinus()).mul(0.17)).add(hue.mul(lamp).mul(3));
  }
  // The room looks back out of the glass.
  const glare = smoothstep(float(0.3), float(0), uv().y.sub(0.88).abs()).mul(0.05);
  m.colorNode = (m.colorNode as ReturnType<typeof vec3>).add(vec3(0.9, 0.95, 0.75).mul(glare)).add(vec3(0.012, 0.014, 0.012));
  return m;
}

/** The ground under a moving train, seen from its roof: sleepers, rails, gravel and grass that run away behind. */
export function trackBed(speed: number) {
  const group = new THREE.Group(), long = 150, ground = new THREE.MeshStandardNodeMaterial({ roughness: 1 });
  const x = positionWorld.x, z = positionWorld.z.sub(time.mul(speed)), bed = smoothstep(float(3), float(2.3), x.abs());
  // Blurred along the way, because it goes by so fast.
  const grain = mx_noise_float(vec2(x.mul(7), z.mul(0.7))).mul(0.5).add(0.6), patch = mx_noise_float(vec2(x.mul(0.6), z.mul(0.12))).mul(0.5).add(0.5);
  const sleeper = smoothstep(float(0.24), float(0.12), fract(z.div(0.7)).sub(0.5).abs()).mul(smoothstep(float(1.35), float(1.25), x.abs()));
  const stones = mix(vec3(0.085, 0.08, 0.072), vec3(0.05, 0.032, 0.02), sleeper.mul(0.55)).mul(grain);
  ground.colorNode = mix(mix(vec3(0.022, 0.034, 0.016), vec3(0.05, 0.05, 0.024), patch).mul(grain), stones, bed);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(110, long).rotateX(-Math.PI / 2).translate(0, -4.45, 0), ground);
  plane.receiveShadow = true;
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a0, metalness: 0.9, roughness: 0.3 });
  group.add(plane);
  for (const s of [-1, 1]) group.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, long).translate(s * 0.75, -4.38, 0), steel));
  return group;
}
