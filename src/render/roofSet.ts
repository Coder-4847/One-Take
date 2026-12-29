import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { attribute, cameraPosition, color, float, fract, hash, instanceIndex, max, min, mix, mx_noise_float, normalWorldGeometry, normalize, positionLocal, positionWorld, sin, smoothstep, step, texture, time, uv, vec2, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { damp, seededRandom } from '../core/math';
import { BUILDINGS, ROOFTOPS, type Building } from '../world/rooftops';
import type { Mood } from '../world/stageTypes';
import { box, canvasTexture, flat, neon, steam, type BarSet, type Sign } from './barSet';
import { paint } from './stageMesh';
import { surfaceMaterial, surfaceNodes, whenDetailed } from './surfaces';

type V3 = [number, number, number];
const random = seededRandom(4847);
const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];
const cylinder = (at: V3, r0: number, r1: number, h: number, hex: number, sides = 8, turn?: V3) => {
  const g = new THREE.CylinderGeometry(r1, r0, h, sides);
  if (turn) g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]);
  return paint(flat(g.translate(...at)), hex, 0.05, false);
};

/** A room behind every window: walls, floor and a lamp with true depth, worked out per pixel without any geometry. */
export function facadeMaterial(kind: Building['wall']) {
  const m = new THREE.MeshStandardNodeMaterial();
  whenDetailed(() => {
  const s = surfaceNodes(kind, 0.8), info = attribute<'vec4'>('info', 'vec4'), n = normalWorldGeometry;
  const seed = info.z, lit = info.w;
  const tangent = vec3(n.z, 0, n.x.negate());
  const u = positionWorld.dot(tangent).sub(info.x), y = positionWorld.y;
  // Whole windows only: the cell width is stretched to fit the wall.
  const wide = info.y.div(info.y.div(2.15).round().max(1)), tall = 2.75;
  const cu = u.div(wide), cv = y.sub(0.7).div(tall), cell = vec2(cu.floor(), cv.floor());
  const fu = cu.fract().sub(0.5).mul(wide), fv = cv.fract().sub(0.5).mul(tall);
  const id = cell.x.mul(13.7).add(cell.y.mul(57.3)).add(seed.mul(91)).abs();
  const r = (k: number) => hash(id.add(k * 131.7));
  const shop = step(cv, 0.98);
  const hw = mix(float(0.5), wide.mul(0.42), shop), hh = mix(float(0.72), float(1.05), shop);
  const inside = step(fu.abs(), hw).mul(step(fv.abs(), hh)).mul(step(n.y.abs(), 0.5)).mul(step(0, cv));
  const rim = step(fu.abs(), hw.add(0.1)).mul(step(fv.abs(), hh.add(0.1))).mul(step(n.y.abs(), 0.5)).mul(step(0, cv)).sub(inside);
  const bar = step(fu.abs(), 0.025).add(step(fv.sub(0.16).abs(), 0.022)).saturate().mul(inside);

  // The view ray inside the room.
  const ray = normalize(positionWorld.sub(cameraPosition));
  const dx = ray.dot(tangent), dy = ray.y, dz = ray.dot(n).negate().max(0.02);
  const depth = float(2.6), halfW = wide.mul(0.48), floorY = float(-1.2), ceilY = float(1.2);
  const tz = depth.div(dz);
  const tx = halfW.mul(dx.sign()).sub(fu).div(dx.abs().max(0.001).mul(dx.sign()));
  const ty = dy.greaterThan(0).select(ceilY.sub(fv), floorY.sub(fv)).div(dy.abs().max(0.001).mul(dy.sign()));
  const t = min(tz, min(tx, ty));
  const hx = fu.add(dx.mul(t)), hy = fv.add(dy.mul(t)), hz = dz.mul(t);
  const back = step(tz, min(tx, ty).add(0.0001)), side = step(tx, min(tz, ty).add(0.0001)).mul(back.oneMinus());
  const warm = mix(vec3(1, 0.62, 0.3), mix(vec3(1, 0.82, 0.58), vec3(0.45, 0.85, 1), step(0.8, r(3))), step(0.45, r(2)));
  const paper = mix(vec3(0.52, 0.4, 0.3), mix(vec3(0.3, 0.42, 0.42), vec3(0.55, 0.24, 0.2), step(0.66, r(5))), step(0.4, r(4)));
  // Something stands against the back wall: shelves, a doorway, a wardrobe.
  const slot = hx.div(halfW).mul(2).add(r(6).mul(3)).floor(), high = hash(id.add(slot.mul(17))).mul(1.6).sub(0.95);
  const things = back.mul(step(hy, high)).mul(step(0.35, hash(id.add(slot.mul(29))))).mul(0.62);
  const someone = back.mul(smoothstep(float(0.2), float(0.16), vec2(hx.sub(r(7).sub(0.5).mul(1.1)), hy.add(0.55).mul(0.42)).length())).mul(step(0.72, r(8)));
  const lamp = vec3(hx.sub(r(9).sub(0.5)), hy.sub(0.85), hz.sub(1.3)).length();
  const glow = float(1).div(lamp.mul(lamp).mul(0.9).add(0.35));
  let room: Node<'vec3'> = paper.mul(mix(float(1), float(0.72), side)).mul(things.oneMinus()).mul(someone.mul(0.85).oneMinus()).mul(glow).mul(warm) as unknown as Node<'vec3'>;
  room = room.add(warm.mul(smoothstep(float(0.17), float(0.12), lamp)).mul(1.6)) as unknown as Node<'vec3'>;
  // Blinds and curtains.
  const blind = step(hh.mul(r(10).mul(2.6).sub(1)), fv.negate()).oneMinus().mul(step(0.7, r(11)));
  const slats = sin(fv.mul(95)).mul(0.25).add(0.75);
  const drape = step(hw.mul(r(12).mul(0.7)), fu.abs()).mul(step(0.68, r(13))).mul(sin(fu.mul(60)).mul(0.2).add(0.8));
  const cloth = max(blind.mul(slats), drape).mul(shop.oneMinus());
  room = mix(room, warm.mul(mix(vec3(0.75, 0.6, 0.45), vec3(0.6, 0.22, 0.16), step(0.6, r(14)))).mul(0.42).mul(cloth.max(0.4)), step(0.02, cloth)) as unknown as Node<'vec3'>;
  const tv = step(0.86, r(15)).mul(hash(time.mul(5).floor().add(id)).mul(0.5).add(0.5));
  const on = step(r(1), mix(lit, float(0.92), shop));
  const power = on.mul(mix(r(16).mul(0.9).add(0.45), float(1.5), shop)).mul(mix(float(1), float(1.2), tv));
  const dark = vec3(0.018, 0.024, 0.034);
  const base = attribute<'vec3'>('color', 'vec3');
  // Soot under the sills and rain marks from the roof.
  const streak = mx_noise_float(vec3(u.mul(2.2), y.mul(0.16), seed)).mul(0.2).add(mx_noise_float(vec3(u.mul(0.35), y.mul(0.35), seed.add(4))).mul(0.24)).add(0.94);
  const under = smoothstep(float(0.5), float(0), hh.negate().sub(0.1).sub(fv)).mul(step(fv, hh.negate())).mul(step(fu.abs(), hw)).mul(0.3).oneMinus();
  const low = smoothstep(float(-1), float(5), y).mul(0.35).add(0.65);
  const wall = base.mul(s.light).mul(streak).mul(under).mul(low);
  const frame = mix(vec3(0.03, 0.04, 0.045), vec3(0.15, 0.13, 0.105), step(0.5, hash(seed.mul(7.7))));
  const glass = inside.mul(bar.oneMinus());
  m.colorNode = mix(mix(wall, frame, max(rim, bar)), dark, glass);
  m.roughnessNode = mix(mix(s.rough.mul(0.72), float(0.45), rim), float(0.08), glass);
  m.normalNode = s.normal;
  m.emissiveNode = room.mul(glass).mul(power).mul(1.25);
  m.needsUpdate = true;
  });
  return m;
}

/** Four walls of a house, carrying what the window shader needs. */
export function walls(b: Pick<Building, 'box' | 'height' | 'color' | 'lit'>, seed: number) {
  const [x0, z0, x1, z1] = b.box, out: THREE.BufferGeometry[] = [];
  const c = new THREE.Color(b.color);
  for (const [nx, nz, w, x, z] of [[1, 0, z1 - z0, x1, (z0 + z1) / 2], [-1, 0, z1 - z0, x0, (z0 + z1) / 2], [0, 1, x1 - x0, (x0 + x1) / 2, z1], [0, -1, x1 - x0, (x0 + x1) / 2, z0]] as const) {
    const g = new THREE.PlaneGeometry(w, b.height).toNonIndexed();
    g.rotateY(Math.atan2(nx, nz)).translate(x, b.height / 2, z);
    // Where this wall begins along its own direction.
    const from = Math.min(...[-1, 1].map((s) => (x + s * nz * w * 0.5) * nz - (z - s * nx * w * 0.5) * nx));
    const n = g.getAttribute('position').count, info = new Float32Array(n * 4), tint = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      info.set([from, w, seed + nx * 0.31 + nz * 0.57, b.lit], i * 4);
      tint.set([c.r, c.g, c.b], i * 3);
    }
    g.deleteAttribute('uv');
    g.setAttribute('info', new THREE.BufferAttribute(info, 4));
    g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    out.push(g);
  }
  return out;
}

/** Gradient sky with the city's light on the clouds. */
export function sky(o: NonNullable<Mood['sky']> = { low: [0.115, 0.075, 0.125], high: [0.012, 0.02, 0.048], cloudLow: [0.3, 0.125, 0.15], cloudHigh: [0.035, 0.045, 0.085] }, flash?: Node<'float'>) {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
  const d = normalize(positionLocal), h = d.y;
  const flow = d.xz.div(h.abs().add(0.16)).mul(0.9).add(vec2(time.mul(0.006), time.mul(0.003)));
  const cloud = smoothstep(float(-0.15), float(0.55), mx_noise_float(vec3(flow, 1)).add(mx_noise_float(vec3(flow.mul(2.6), 5)).mul(0.45)).add(mx_noise_float(vec3(flow.mul(6.1), 8)).mul(0.2)));
  const night = mix(vec3(...o.low), vec3(...o.high), smoothstep(float(-0.02), float(0.5), h));
  const lit = mix(vec3(...o.cloudLow), vec3(...o.cloudHigh), smoothstep(float(0), float(0.6), h));
  // Stars where the clouds leave room, and a moon that lights the clouds around it far more brightly than any lamp.
  const grid = d.mul(85), cell = grid.floor(), star = hash(cell.x.mul(17.1).add(cell.y.mul(311.7)).add(cell.z.mul(74.3)).add(9000));
  const twinkle = sin(time.mul(star.mul(5).add(1)).add(star.mul(700))).mul(0.3).add(0.7);
  const stars = step(0.986, star).mul(smoothstep(float(0.34), float(0.05), grid.fract().sub(0.5).length())).mul(smoothstep(float(0.05), float(0.4), h)).mul(twinkle).mul(cloud.oneMinus().pow(2)).mul(1.5);
  const at = normalize(vec3(...(o.moon?.at ?? [0, -1, 0]))), size = o.moon?.size ?? 0.05, toMoon = d.dot(at).clamp(-1, 1).acos();
  const face = mx_noise_float(d.mul(60)).mul(0.14).add(mx_noise_float(d.mul(150)).mul(0.07)).add(0.95);
  const thin = cloud.mul(0.82).oneMinus(), hue = vec3(...(o.moon?.hue ?? [0, 0, 0]));
  const disc = smoothstep(float(size), float(size * 0.93), toMoon).mul(face).mul(thin).mul(9);
  const halo = float(0.012).div(toMoon.mul(toMoon).mul(3).add(0.03)).mul(cloud.mul(1.5).add(0.35));
  const dark = mix(night.add(stars), lit, cloud.mul(0.85)).add(hue.mul(disc.add(halo)));
  // Lightning shines through the clouds, brightest where they are thick.
  m.colorNode = flash ? dark.add(vec3(0.55, 0.68, 1).mul(flash).mul(cloud.mul(1.3).add(0.12)).mul(smoothstep(float(0.9), float(0), h).mul(0.8).add(0.2))) : dark;
  // It travels with the camera, so it is never cut off by the far limit.
  m.positionNode = positionLocal.add(cameraPosition);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(70, 32, 20), m);
  m.depthTest = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = -9;
  return mesh;
}

/** The rest of the city, far off in the haze. */
export function skyline() {
  const count = 150, m = new THREE.MeshBasicNodeMaterial({ fog: false });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), m, count);
  const at = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + random() * 0.05, r = 58 + random() * 42, tall = random() > 0.86;
    at.compose(new THREE.Vector3(Math.cos(a) * r, -2, Math.sin(a) * r), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.round(random() * 4) * 0.4), new THREE.Vector3(6 + random() * 8, tall ? 34 + random() * 26 : 14 + random() * 17, 6 + random() * 8));
    mesh.setMatrixAt(i, at);
  }
  const face = normalWorldGeometry;
  const u = positionWorld.x.mul(face.z).sub(positionWorld.z.mul(face.x)).mul(0.62), v = positionWorld.y.mul(0.6), id = u.floor().mul(7.3).add(v.floor().mul(91.7)).add(instanceIndex.toFloat().mul(3.1)).abs();
  const lamp = step(0.2, u.fract()).mul(step(u.fract(), 0.8)).mul(step(0.3, v.fract())).mul(step(v.fract(), 0.78)).mul(step(0.66, hash(id))).mul(step(normalWorldGeometry.y.abs(), 0.5));
  const far = smoothstep(float(50), float(108), positionWorld.sub(cameraPosition).length());
  const haze = mix(vec3(0.034, 0.032, 0.066), vec3(0.13, 0.066, 0.1), smoothstep(float(26), float(0), positionWorld.y));
  const light = mix(vec3(0.85, 0.46, 0.22), vec3(0.28, 0.52, 0.75), step(0.75, hash(id.add(5))));
  m.colorNode = mix(vec3(0.02, 0.024, 0.04).add(light.mul(lamp).mul(hash(id.add(9)).mul(0.5).add(0.28))), haze, far.mul(0.62).add(0.2));
  mesh.frustumCulled = false;
  return mesh;
}

/** Streaks that stay round the camera, and fall through the world rather than with it. */
export function rainfall(count: number) {
  const g = new THREE.PlaneGeometry(0.0075, 0.62), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending });
  const r = (k: number) => hash(instanceIndex.add(k * 7919));
  const size = vec3(22, 13, 22), speed = r(4).mul(4).add(15);
  const world = vec3(r(1), r(2), r(3)).mul(size).add(vec3(time.mul(1.5), time.mul(speed).negate(), time.mul(0.5)));
  const home = fract(world.sub(cameraPosition).div(size).add(0.5)).sub(0.5).mul(size).add(cameraPosition);
  // Turned to the camera about its own length.
  const to = home.sub(cameraPosition), across = normalize(vec3(to.z, 0, to.x.negate()));
  const lean = vec3(0.09, 1, 0.03);
  m.positionNode = home.add(across.mul(positionLocal.x)).add(lean.mul(positionLocal.y));
  const near = smoothstep(float(0.8), float(2.6), to.length()).mul(smoothstep(float(11.5), float(6), to.length()));
  m.colorNode = vec3(0.6, 0.7, 0.95).mul(near).mul(uv().y.mul(uv().y.oneMinus()).mul(4)).mul(0.2);
  const mesh = new THREE.InstancedMesh(g, m, count), one = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, one);
  mesh.frustumCulled = false;
  return mesh;
}

/** Drops bursting on the roofs: thin rings that open and fade, close to the camera. */
export function splashes(count: number, on: Pick<Building, 'box' | 'height'>[] = BUILDINGS.slice(0, 7)) {
  const g = new THREE.RingGeometry(0.72, 1, 10).rotateX(-Math.PI / 2), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const mesh = new THREE.InstancedMesh(g, m, count), at = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const b = on[i % on.length];
    at.makeTranslation(b.box[0] + random() * (b.box[2] - b.box[0]), b.height + 0.012, b.box[1] + random() * (b.box[3] - b.box[1]));
    mesh.setMatrixAt(i, at);
  }
  const life = fract(time.mul(hash(instanceIndex).mul(0.8).add(1.4)).add(hash(instanceIndex.add(99))));
  m.positionNode = positionLocal.mul(life.mul(0.075).add(0.006));
  m.colorNode = vec3(0.55, 0.66, 0.9).mul(life.oneMinus().pow(2)).mul(0.34);
  mesh.frustumCulled = false;
  return mesh;
}

/** The street between the houses, soaked and full of coloured light. */
function street() {
  const w = 1024, h = 4096, metres = 24, long = 90;
  const map = canvasTexture(w, h, (c) => {
    c.fillStyle = '#17171b';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = random() > 0.5 ? `rgba(70,66,72,${random() * 0.14})` : `rgba(4,5,9,${random() * 0.2})`;
      c.beginPath();
      c.ellipse(random() * w, random() * h, 8 + random() * 60, 5 + random() * 30, random() * 3, 0, 7);
      c.fill();
    }
    // Paving stones along both sides.
    c.strokeStyle = 'rgba(0,0,0,0.5)';
    c.lineWidth = 3;
    for (const x of [250, 774]) for (let y = 0; y < h; y += 46) c.strokeRect(x - 62, y, 62, 46), c.strokeRect(x, y, 62, 46);
    // Light from the stalls and signs lying on the wet ground.
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 130; i++) {
      const x = 256 + random() * 512, y = random() * h, r = 50 + random() * 130, g = c.createRadialGradient(x, y, 0, x, y, r);
      const hue = pick(['255,140,50', '255,170,80', '255,60,100', '40,200,220', '255,90,40', '255,190,110']);
      g.addColorStop(0, `rgba(${hue},${0.2 + random() * 0.24})`);
      g.addColorStop(1, `rgba(${hue},0)`);
      c.fillStyle = g;
      c.save();
      c.translate(0, y);
      c.scale(1, 1.9);
      c.translate(0, -y);
      c.fillRect(x - r, y - r, r * 2, r * 2);
      c.restore();
    }
    c.globalCompositeOperation = 'source-over';
  });
  const m = new THREE.MeshStandardNodeMaterial();
  const wave = mx_noise_float(vec3(positionWorld.xz.mul(5), time.mul(1.2))).mul(0.0022);
  const lit = texture(map, uv().add(wave)).rgb;
  m.colorNode = lit.mul(0.6);
  m.roughnessNode = float(0.22);
  m.emissiveNode = lit.mul(lit).mul(2.6);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(metres * 2, long).rotateX(-Math.PI / 2), m);
  ground.receiveShadow = true;
  return ground;
}

const AWNINGS = [0xb0342a, 0xd08a2e, 0x2c6f77, 0x8c2f56, 0x3f6b3c, 0xc9b186];
/** One stall: posts, counter, striped awning, goods, and a bulb that lights it. */
function stall(x: number, z: number, turn: number, into: { solid: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] }) {
  const parts: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], hue = pick(AWNINGS), w = 2.1 + random() * 0.7, d = 1.4;
  for (const [px, pz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) parts.push(cylinder([px, 1.1, pz], 0.03, 0.03, 2.2, 0x2c2a2a, 5));
  parts.push(box([0, 0.45, d / 2 - 0.25], [w - 0.1, 0.9, 0.5], pick([0x5b3a26, 0x3c4a50, 0x6b2f26]), 0.08), box([0, 0.93, d / 2 - 0.2], [w + 0.1, 0.06, 0.66], 0x8a6a48));
  const stripes = 7;
  for (let i = 0; i < stripes; i++) {
    const g = flat(new THREE.BoxGeometry(w / stripes + 0.045, 0.03, d + 0.9).rotateX(0.24).translate(-w / 2 + ((i + 0.5) * w) / stripes, 2.34, 0.18));
    parts.push(paint(g, i % 2 ? 0xd9cbb0 : hue, 0.06, false));
    parts.push(box([-w / 2 + ((i + 0.5) * w) / stripes, 2.1, d / 2 + 0.6], [w / stripes, 0.2, 0.02], i % 2 ? 0xd9cbb0 : hue));
  }
  for (let i = 0; i < 9; i++) {
    const at: V3 = [-w / 2 + 0.2 + random() * (w - 0.4), 1.03, d / 2 - 0.36 + random() * 0.36], c = pick([0xc2452c, 0xd9a13a, 0x5d8a45, 0xe0d3b4, 0x8c3b2a, 0x3b7d86]);
    if (random() > 0.5) parts.push(paint(flat(new THREE.IcosahedronGeometry(0.075 + random() * 0.04, 0).translate(...at)), c, 0.1, false));
    else parts.push(box(at, [0.2, 0.14, 0.18], c, 0.1));
  }
  for (let i = 0; i < 3; i++) parts.push(box([(random() - 0.5) * w, 0.2, -d / 2 - 0.3 + random() * 0.3], [0.5, 0.4, 0.4], pick([0x8a6b45, 0x4a5c66, 0x9a4a2a]), 0.1));
  const lamp = paint(flat(new THREE.SphereGeometry(0.085, 8, 6).translate(0, 1.95, 0.3)), 0xffc27a, 0, false), sheet = paint(flat(new THREE.PlaneGeometry(w - 0.2, 0.62).translate(0, 1.55, -d / 2 + 0.05)), 0x9a5a2c, 0.12, false);
  glow.push(lamp, sheet);
  const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, 0, z);
  into.solid.push(...parts.map(place));
  into.glow.push(...glow.map(place));
}

/** People in the rain, seen from above: umbrellas that sway and drift along. */
function crowd(count: number) {
  const body = (() => {
    const parts = [
      paint(flat(new THREE.CylinderGeometry(0.17, 0.22, 0.92, 6).translate(0, 0.96, 0)), 0x5a5f6b, 0.1, false), paint(flat(new THREE.IcosahedronGeometry(0.13, 0).translate(0, 1.56, 0)), 0x8d6a55, 0.05, false),
      box([-0.09, 0.27, 0], [0.12, 0.54, 0.14], 0x2b2f38), box([0.09, 0.27, 0.05], [0.12, 0.54, 0.14], 0x2b2f38),
    ];
    return mergeGeometries(parts);
  })();
  const top = flat(new THREE.ConeGeometry(0.62, 0.28, 8, 1, true).translate(0, 1.98, 0));
  const spots = Array.from({ length: count }, () => {
    const lane = random() > 0.5 ? 1 : -1;
    return { x: lane * (0.5 + random() * 1.9), z: -42 + random() * 84, turn: lane > 0 ? 0 : Math.PI, speed: lane * (0.25 + random() * 0.6) * (random() > 0.35 ? 1 : 0), size: 0.92 + random() * 0.14, hue: pick([0x15171d, 0xa8301f, 0x1d5560, 0x20242c, 0xc98a2c, 0x5a2442]) };
  });
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true }), shade = new THREE.MeshStandardMaterial({ roughness: 0.42, flatShading: true, side: THREE.DoubleSide });
  const people = new THREE.InstancedMesh(body, cloth, count), umbrellas = new THREE.InstancedMesh(top, shade, count);
  people.frustumCulled = umbrellas.frustumCulled = false;
  const at = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  spots.forEach((o, i) => umbrellas.setColorAt(i, new THREE.Color(o.hue)));
  const update = (clock: number) => {
    spots.forEach((o, i) => {
      const z = ((((o.z + clock * o.speed + 42) % 84) + 84) % 84) - 42;
      p.set(o.x + Math.sin(clock * 0.3 + i) * 0.15, Math.abs(Math.sin(clock * 5 * Math.abs(o.speed) + i)) * 0.035, z);
      at.compose(p, q.setFromAxisAngle(up, o.turn + Math.sin(clock * 0.5 + i * 2) * 0.25), s.setScalar(o.size));
      people.setMatrixAt(i, at);
      umbrellas.setMatrixAt(i, at);
    });
    people.instanceMatrix.needsUpdate = umbrellas.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { meshes: [people, umbrellas], update };
}

/** Strings of paper lanterns and bare bulbs across the street. */
function strings() {
  const cords: THREE.BufferGeometry[] = [], spots: { p: V3; big: boolean; hue: number }[] = [];
  for (let i = 0; i < 21; i++) {
    const z = -41 + i * 4.1 + random(), y = 4.4 + random() * 2.1, sag = 0.8 + random() * 0.7, skew = (random() - 0.5) * 3, big = i % 3 !== 1, n = big ? 7 : 16;
    if (z > -1.5 && z < 11) continue;
    const point = (t: number): V3 => [-6 + 12 * t, y - Math.sin(Math.PI * t) * sag, z + skew * t];
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, k) => new THREE.Vector3(...point(k / 8))));
    cords.push(paint(flat(new THREE.TubeGeometry(curve, 16, 0.012, 3)), 0x0c0c0e, 0, false));
    for (let k = 1; k <= n; k++) {
      const [x, py, pz] = point(k / (n + 1));
      spots.push({ p: [x, py - (big ? 0.24 : 0.05), pz], big, hue: big ? pick([0xff4a1c, 0xff5a24, 0xffa238]) : 0xffc27a });
    }
  }
  const m = new THREE.MeshBasicNodeMaterial();
  m.colorNode = attribute<'vec3'>('color', 'vec3').mul(2.3);
  const lamps = spots.map((s) => paint(flat(new THREE.SphereGeometry(s.big ? 0.19 : 0.045, s.big ? 9 : 5, s.big ? 6 : 4).scale(1, s.big ? 0.86 : 1, 1).translate(...s.p)), s.hue, 0.03, false));
  return [new THREE.Mesh(mergeGeometries(cords), new THREE.MeshBasicMaterial({ vertexColors: true })), new THREE.Mesh(mergeGeometries(lamps), m)];
}

const SIGNS: Sign[] = [
  { text: 'HOTEL', at: [-16.92, 12.2, -10], turn: 90, height: 1.5, hue: '#ff3d6e' },
  { text: 'OPEN 24', at: [-16.92, 13.8, 1.6], turn: 90, height: 0.8, hue: '#2fe0e8', flicker: 0.5 },
  { text: 'KARAOKE', at: [15.52, 12.4, 25.4], turn: -90, height: 1.25, hue: '#ff3d9e' },
  { text: 'TEA', at: [15.52, 13.6, 33.4], turn: -90, height: 1.1, hue: '#ffb347' },
  { text: 'LUCKY 8', at: [-5.9, 4.6, 14], turn: 90, height: 0.9, hue: '#ff3d6e' },
  { text: 'NOODLES', at: [-5.9, 5.4, -2], turn: 90, height: 1, hue: '#ff9a3d' },
  { text: 'MARKET', at: [-5.9, 5.2, -22], turn: 90, height: 1.1, hue: '#2fe0e8' },
  { text: 'DUMPLINGS', at: [5.9, 3.5, 5], turn: -90, height: 0.7, hue: '#ffb347' },
  { text: 'PAWN', at: [5.9, 5.6, 15.5], turn: -90, height: 1, hue: '#7dffb0', flicker: 0.4 },
  { text: 'BATHS', at: [5.9, 7.2, -14], turn: -90, height: 1.3, hue: '#6fa8ff' },
  { text: 'FISH', at: [4.9, 5.4, 34], turn: -90, height: 1, hue: '#2fe0e8' },
  { text: 'ARCADE', at: [-5.9, 5, 33], turn: 90, height: 1.1, hue: '#b06aff' },
];

/** A painted advertisement on a steel frame. */
function billboard(at: V3, turn: number, size: [number, number], draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const w = 1024, h = Math.round((1024 * size[1]) / size[0]), map = canvasTexture(w, h, (c) => draw(c, w, h));
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.5 });
  const dots = sin(uv().x.mul(size[0] * 60)).mul(sin(uv().y.mul(size[1] * 60))).mul(0.12).add(0.92);
  m.colorNode = texture(map).rgb.mul(0.4);
  m.emissiveNode = texture(map).rgb.mul(dots).mul(0.92);
  const g = new THREE.Group(), face = new THREE.Mesh(new THREE.PlaneGeometry(...size), m);
  const frame = new THREE.Mesh(mergeGeometries([
    box([0, 0, -0.1], [size[0] + 0.24, size[1] + 0.24, 0.14], 0x23282c),
    ...[-0.36, 0.36].map((x) => box([x * size[0], -size[1] / 2 - 0.8, -0.14], [0.12, 1.7, 0.12], 0x23282c)),
  ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true }));
  g.add(face, frame);
  g.position.set(...at);
  g.rotation.y = (turn * Math.PI) / 180;
  return g;
}

/** Everything on the market rooftops that is only there to be seen. */
export function buildRoofSet(): BarSet {
  const group = new THREE.Group();
  const add = (parts: THREE.BufferGeometry[], material: THREE.Material, cast = true) => {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  group.add(sky(), skyline(), street());

  // Houses.
  for (const kind of ['brick', 'plaster', 'concrete'] as const) {
    const list = BUILDINGS.map((b, i) => ({ b, i })).filter(({ b }) => b.wall === kind);
    add(list.flatMap(({ b, i }) => walls(b, i * 3.7 + 1)), facadeMaterial(kind));
  }
  const top = (b: Building) => {
    const [x0, z0, x1, z1] = b.box;
    return paint(flat(new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.ceil((x1 - x0) / 2), Math.ceil((z1 - z0) / 2)).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, b.height, (z0 + z1) / 2)), b.roof === 'tar' ? 0x4e4f57 : 0x7b7670, 0.03, false, 6);
  };
  add(BUILDINGS.filter((b) => b.roof === 'tar').map(top), surfaceMaterial('tar', { wet: 1 }));
  add(BUILDINGS.filter((b) => b.roof === 'concrete').map(top), surfaceMaterial('concrete', { wet: 1 }));

  // What hangs on the walls: cornices, bands, pipes, air conditioners, balconies, cables.
  const stone: THREE.BufferGeometry[] = [], metal: THREE.BufferGeometry[] = [], wood: THREE.BufferGeometry[] = [];
  for (const b of BUILDINGS) {
    const [x0, z0, x1, z1] = b.box, tone = new THREE.Color(b.color).offsetHSL(0, -0.12, 0.09).getHex();
    const run = ['T1', 'T2'].includes(b.id);
    for (const [side, x, from, to] of [[1, x1, z0, z1], [-1, x0, z0, z1]] as const) {
      const facesStreet = side > 0 ? x < 0 : x > 0;
      if (!facesStreet && !run) continue;
      const mine = side > 0 ? x1 : x0;
      stone.push(box([mine + side * 0.06, b.height - 0.2, (from + to) / 2], [0.26, 0.4, to - from + 0.2], tone));
      // Walls she runs along stay clear up to where her feet go.
      const clear = run ? 14.2 : 0;
      for (let y = 3.5; y < b.height - 1.2; y += 2.75 * 2) if (y > clear) stone.push(box([mine + side * 0.04, y, (from + to) / 2], [0.14, 0.13, to - from], tone));
      if (run) continue;
      for (let z = from + 1.2; z < to - 1; z += 2.1 + random() * 2.4) {
        const y = 3.7 + Math.floor(random() * Math.max(1, (b.height - 4.6) / 2.75)) * 2.75;
        if (y > b.height - 0.9) continue;
        const kind = random();
        if (kind < 0.42) metal.push(box([mine + side * 0.26, y - 0.35, z], [0.46, 0.46, 0.76], 0x8b9294), box([mine + side * 0.5, y - 0.35, z], [0.02, 0.36, 0.36], 0x2c3336), box([mine + side * 0.24, y - 0.62, z], [0.4, 0.05, 0.6], 0x353c40));
        else if (kind < 0.6) {
          metal.push(box([mine + side * 0.42, y - 0.85, z], [0.84, 0.06, 1.7], 0x363d42));
          for (let k = -4; k <= 4; k++) metal.push(box([mine + side * 0.82, y - 0.4, z + k * 0.2], [0.025, 0.86, 0.025], 0x23292d));
          metal.push(box([mine + side * 0.82, y + 0.04, z], [0.05, 0.05, 1.74], 0x23292d));
          for (let k = 0; k < 3; k++) wood.push(box([mine + side * 0.6, y - 0.7, z - 0.5 + k * 0.45], [0.22, 0.24, 0.22], pick([0x9a4a2a, 0x3f6b3c, 0x55713c])));
        }
      }
      for (let k = 0; k < 3; k++) metal.push(cylinder([mine + side * 0.09, b.height / 2, from + (to - from) * (0.1 + random() * 0.8)], 0.055, 0.055, b.height, pick([0x4d4138, 0x3b4649, 0x6b4a36]), 6));
    }
  }

  // Life on the roofs, beside the running line.
  const y = Object.fromEntries(BUILDINGS.map((b) => [b.id, b.height])) as Record<string, number>;
  const vent = (x: number, h: number, z: number) => metal.push(cylinder([x, h + 0.3, z], 0.14, 0.14, 0.6, 0x7d868a, 9), cylinder([x, h + 0.68, z], 0.24, 0.05, 0.2, 0x9aa2a4, 9));
  for (const [id, x, z] of [['A', -16, 35], ['A', -15.4, 34.4], ['A', -7.2, 27], ['B', -16.2, 9], ['B', -16.2, 10.2], ['C', -15.8, 4.6], ['C', -7, -6.4], ['D', -16.2, -20], ['D', -7.2, -18], ['E', 7.2, 1], ['F', 16.2, 13.8], ['F', 16.2, 18.4], ['G', 15, 30], ['G', 15, 31.2]] as const) vent(x, y[id], z);
  const antenna = (x: number, h: number, z: number, tall: number) => {
    metal.push(cylinder([x, h + tall / 2, z], 0.022, 0.016, tall, 0x8b9294, 5));
    for (let k = 0; k < 5; k++) metal.push(box([x, h + tall - 0.12 - k * 0.17, z], [0.9 - k * 0.12, 0.014, 0.014], 0x8b9294));
  };
  for (const [id, x, z, tall] of [['A', -16.4, 42.3, 3], ['B', -16.4, 19.6, 2.6], ['C', -7.8, -2.4, 4.6], ['D', -16.4, -30.2, 3.2], ['E', 16.3, 0.6, 2.6], ['F', 6.8, 20.2, 2.8], ['G', 15.2, 42.4, 3]] as const) antenna(x, y[id], z, tall);
  const dish = (x: number, h: number, z: number, turn: number) => metal.push(paint(flat(new THREE.SphereGeometry(0.42, 10, 4, 0, 6.283, 0, 0.85).rotateX(0.9).rotateY(turn).translate(x, h + 0.75, z)), 0xb9bdba, 0.04, false), cylinder([x, h + 0.35, z], 0.035, 0.035, 0.7, 0x4b5256, 5));
  dish(-6.9, y.B, 14.4, 1.2);
  dish(-16.3, y.C, 3.2, 1.9);
  dish(16.1, y.F, 16.6, -1.4);
  dish(6.2, y.G, 38.4, 1);
  for (const [id, x, z, w, l] of [['A', -9.2, 27.2, 1.6, 1.1], ['B', -14.6, 14.6, 1.8, 1.2], ['D', -8.1, -18.6, 1.2, 1.4], ['F', 8.2, 13, 1.5, 1.2]] as const) for (let k = 0; k < 3; k++) wood.push(box([x + (k - 1) * w * 0.31, y[id] + 0.03, z], [w * 0.28, 0.035, l], 0x6d5238, 0.12));
  for (const [id, x, z] of [['A', -16.3, 28.4], ['B', -7.1, 12.4], ['C', -13.6, 5.2], ['D', -13, -30.2], ['F', 9.6, 20.2], ['G', 9.4, 42.2], ['G', 5.9, 35.6]] as const) {
    const n = 2 + Math.floor(random() * 3);
    for (let k = 0; k < n; k++) wood.push(cylinder([x + (random() - 0.5) * 0.8, y[id] + 0.17, z + (random() - 0.5) * 0.5], 0.13, 0.17, 0.34, pick([0x9c5232, 0x7d4630, 0x3f5f63]), 8), paint(flat(new THREE.IcosahedronGeometry(0.2 + random() * 0.12, 0).translate(x + (random() - 0.5) * 0.8, y[id] + 0.45, z + (random() - 0.5) * 0.5)), pick([0x3f5f34, 0x55713c, 0x2f4d33]), 0.14, false));
  }
  // Pipes that crawl over the roof tops, and railings on the street side of the fight roofs.
  for (const [id, a, b] of [['A', [-16.7, 26], [-16.7, 42]], ['B', [-16.7, 7], [-16.7, 20]], ['D', [-16.7, -30.6], [-16.7, -17]], ['F', [16.6, 11], [16.6, 20.6]], ['G', [15.3, 29], [15.3, 42.6]]] as const) for (const k of [0, 1]) {
    const len = Math.abs(b[1] - a[1]);
    metal.push(cylinder([a[0] + (k ? 0.17 : 0) * -Math.sign(a[0]), y[id] + 0.12, (a[1] + b[1]) / 2], 0.05, 0.05, len, k ? 0x7a4b34 : 0x59666a, 7, [Math.PI / 2, 0, 0]));
  }
  for (const [x, h, z0, z1] of [[-6.1, y.B, 7, 16.4], [-6.1, y.D, -31, -24.4], [6.1, y.F, 11, 20], [5.12, y.G, 29, 42.6]] as const) {
    for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / Math.round((z1 - z0) / 1.5)) metal.push(cylinder([x, h + 0.62, z], 0.026, 0.026, 0.8, 0x39424a, 6));
    for (const r of [0.62, 1.02]) metal.push(cylinder([x, h + r, (z0 + z1) / 2], 0.022, 0.022, z1 - z0, 0x39424a, 6, [Math.PI / 2, 0, 0]));
  }
  // The water tower: hoops, a roof, a ladder.
  const [tx, tz, ty] = [7, 31.2, y.G + 2.6];
  for (const k of [0.25, 0.9, 1.6, 2.25]) metal.push(paint(flat(new THREE.CylinderGeometry(1.475, 1.475, 0.06, 20, 1, true).translate(tx, ty + k, tz)), 0x2f3538, 0.04, false));
  wood.push(paint(flat(new THREE.ConeGeometry(1.68, 0.95, 18).translate(tx, ty + 2.95, tz)), 0x4b3a30, 0.07, false));
  metal.push(cylinder([tx, ty - 1.3, tz], 0.09, 0.09, 2.6, 0x4b5256), ...[[-1, -1, 1, 1], [1, -1, -1, 1]].flatMap(([a, , , ]) => [box([tx, ty - 1.3, tz - 1], [2, 0.05, 0.05], 0x363d42), box([tx + a, ty - 1.3, tz], [0.05, 0.05, 2], 0x363d42)]));
  for (let k = 0; k < 14; k++) metal.push(box([tx + 1.52, y.G + 0.3 + k * 0.36, tz], [0.03, 0.03, 0.4], 0x363d42));
  for (const s of [-0.2, 0.2]) metal.push(box([tx + 1.52, y.G + 2.6, tz + s], [0.03, 5.2, 0.03], 0x363d42));

  // Skylights with warm rooms below.
  const glowing: THREE.BufferGeometry[] = [];
  for (const [id, x, z, w, l] of [['B', -8.6, 11.4, 1.1, 1.8], ['D', -14.2, -18.4, 1.8, 1.1], ['F', 14.6, 18.4, 1.6, 1.1], ['G', 13.6, 31.6, 1.1, 1.8], ['A', -14.4, 33.2, 1.6, 1.1], ['C', -14.6, 3.8, 1.1, 1.1]] as const) {
    metal.push(box([x, y[id] + 0.05, z], [w + 0.18, 0.1, l + 0.18], 0x343b40));
    glowing.push(paint(flat(new THREE.BoxGeometry(w, 0.02, l).translate(x, y[id] + 0.105, z)), 0xa8652c, 0.1, false));
    for (const t of [-0.25, 0, 0.25]) metal.push(box([x + (w > l ? t * w : 0), y[id] + 0.125, z + (w > l ? 0 : t * l)], w > l ? [0.035, 0.03, l] : [w, 0.03, 0.035], 0x23292d));
  }
  add(stone, surfaceMaterial('concrete', { wet: 0.7 }));
  add(metal, surfaceMaterial('metal', { wet: 0.8 }));

  // The market.
  const goods = { solid: wood, glow: glowing };
  for (let z = -41; z < 43; z += 3.1) for (const s of [-1, 1]) if (random() > 0.14) stall(s * 4.3, z + random() * 0.6, (-s * Math.PI) / 2, goods);
  add(wood, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, flatShading: true }));
  const shine = new THREE.MeshBasicMaterial({ vertexColors: true });
  shine.color.setScalar(2.4);
  add(glowing, shine, false);
  const people = crowd(110);
  group.add(...people.meshes, ...strings());
  for (const s of SIGNS) group.add(neon(s));

  const halden = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0c2c3a');
    g.addColorStop(1, '#1f8a94');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#d9f4ee';
    c.lineWidth = 7;
    for (let i = 0; i < 6; i++) {
      c.globalAlpha = 0.85 - i * 0.13;
      c.beginPath();
      c.arc(w * 0.79, h * 0.5, h * (0.1 + i * 0.075), 0.6 + i * 0.5, 4.8 + i * 0.5);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.fillStyle = '#f1f7ee';
    c.font = `600 ${h * 0.36}px "Barlow Condensed", sans-serif`;
    c.fillText('HALDEN', w * 0.06, h * 0.56);
    c.font = `500 ${h * 0.13}px "Barlow Condensed", sans-serif`;
    c.fillText('We move like you.', w * 0.065, h * 0.78);
  };
  const film = (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = '#c23a22';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f0d9a8';
    for (let k = 0; k < 18; k++) {
      c.beginPath();
      c.moveTo(w * 0.8, h * 0.6);
      c.arc(w * 0.8, h * 0.6, w, (k / 18) * 6.283, ((k + 0.4) / 18) * 6.283);
      c.globalAlpha = 0.22;
      c.fill();
    }
    c.globalAlpha = 1;
    c.font = `600 ${h * 0.44}px "Barlow Condensed", sans-serif`;
    c.fillText('ONE', w * 0.06, h * 0.46);
    c.fillText('TAKE', w * 0.06, h * 0.88);
  };
  group.add(billboard([-11.5, 12.4, -33.2], 0, [7.4, 3.2], halden), billboard([11.5, 11.9, 44], 180, [6.4, 3], film), billboard([12, 10.4, -9.4], 0, [6, 2.7], film), billboard([-6, 12.2, 36.6], 90, [6.6, 3], halden));

  // The line itself, hanging slack until she is on it.
  for (const z of ROOFTOPS.zips!) {
    const from = new THREE.Vector3(...z.from), to = new THREE.Vector3(...z.to);
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, k) => from.clone().lerp(to, k / 16).add(new THREE.Vector3(0, -Math.sin((Math.PI * k) / 16) * 0.5, 0))));
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.024, 5), new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.6 }));
    group.add(cable);
  }

  // Arrows in old road paint where the way leads over an edge.
  const arrow = canvasTexture(256, 512, (c) => {
    c.clearRect(0, 0, 256, 512);
    c.fillStyle = '#e8b13c';
    for (const y0 of [30, 190, 350]) {
      c.beginPath();
      for (const [px, py] of [[128, 0], [236, 84], [236, 140], [128, 56], [20, 140], [20, 84]]) c.lineTo(px, y0 + py);
      c.fill();
    }
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) {
      c.globalAlpha = random() * 0.6;
      c.fillRect(random() * 256, random() * 512, 2 + random() * 26, 1 + random() * 7);
    }
  });
  const road = new THREE.MeshStandardMaterial({ map: arrow, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, emissive: 0xe8b13c, emissiveMap: arrow, emissiveIntensity: 0.12 });
  for (const [x, h, z, turn] of [[-11.5, y.A, 26.2, 0], [-11.5, y.B, 8, 0], [-15.9, y.C, -5.8, 0], [-8.6, y.D, -22, -90], [11.6, y.E, 7.8, 180], [14.4, y.F, 19, 180]] as const) {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(1, 2).rotateX(-Math.PI / 2).rotateY((turn * Math.PI) / 180), road);
    a.position.set(x, h + 0.014, z);
    a.receiveShadow = true;
    group.add(a);
  }
  const hoods: THREE.BufferGeometry[] = [];
  // The same arrow up the walls that can be climbed.
  for (const [x, h, z, turn] of [[-11.5, y.B + 1.2, 5.99, 0], [11.6, y.E + 1.9, 9.99, 180]] as const) {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.8), road);
    a.position.set(x, h, z + (turn ? -0.02 : 0.02));
    a.rotation.y = (turn * Math.PI) / 180;
    group.add(a);
    hoods.push(box([x, h, z + (turn ? 0.02 : -0.02)], [1.25, 2.1, 0.05], 0x2c3a40, 0.05));
  }

  // Washing on lines, moving in the wind.
  const linen = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.9 });
  const free = uv().y.oneMinus(), blow = sin(time.mul(2.1).add(positionLocal.x.mul(1.7)).add(positionLocal.z.mul(1.3))).mul(0.16).add(sin(time.mul(3.7).add(positionLocal.y.mul(4)).add(positionLocal.z.mul(2.1))).mul(0.06)).add(0.07);
  linen.positionNode = positionLocal.add(vec3(blow.mul(free).mul(0.8), 0, blow.mul(free)));
  linen.colorNode = attribute<'vec3'>('color', 'vec3').mul(mx_noise_float(positionWorld.mul(7)).mul(0.12).add(1));
  const washing: THREE.BufferGeometry[] = [], cords: THREE.BufferGeometry[] = [];
  for (const [a, b] of [[[-16.6, y.A + 2.5, 28.2], [-13, y.A + 2.3, 25.4]], [[-16.6, y.D + 2.5, -23.5], [-13.8, y.D + 2.4, -30.4]], [[16.3, y.E + 2.6, 4.6], [16.3, y.E + 2.5, 9.6]], [[15.4, y.G + 2.7, 33], [15.2, y.G + 2.5, 41.4]], [[-17, 11.6, 12], [-17, 11.4, 19]]] as const) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), length = from.distanceTo(to), turn = Math.atan2(-(to.z - from.z), to.x - from.x);
    cords.push(paint(flat(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, 0.008, 3)), 0x17191c, 0, false));
    for (const p of [from, to]) metal.length && cords.push(cylinder([p.x, p.y - 1.25, p.z], 0.025, 0.025, 2.5, 0x39424a, 5));
    for (let d = 0.35; d < length - 0.5;) {
      const w = 0.4 + random() * 0.6, h = 0.55 + random() * 0.75, mid = from.clone().lerp(to, (d + w / 2) / length);
      washing.push(paintKeepingUv(new THREE.PlaneGeometry(w, h, 4, 5).translate(0, -h / 2, 0).rotateY(turn).translate(mid.x, mid.y, mid.z), pick([0xd8d0bf, 0x8f3b30, 0x2f6b73, 0xc99a45, 0x46506b, 0xb9b3a4])));
      d += w + 0.1 + random() * 0.25;
    }
  }
  const sheets = add(washing, linen);
  sheets.frustumCulled = false;
  add(cords, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));

  // Warm mist rising out of the market between the houses.
  for (const [h, amount, z] of [[2.6, 0.2, 0], [4.4, 0.13, 3], [6.2, 0.08, -4]] as const) {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    const n = mx_noise_float(vec3(positionWorld.xz.mul(0.16).add(vec2(time.mul(0.03), time.mul(-0.05))), time.mul(0.05).add(h))).add(mx_noise_float(vec3(positionWorld.xz.mul(0.5), time.mul(0.07))).mul(0.4)).mul(0.5).add(0.5);
    const edges = smoothstep(float(0), float(0.18), uv().x).mul(smoothstep(float(1), float(0.82), uv().x));
    m.colorNode = mix(vec3(1, 0.42, 0.18), vec3(0.8, 0.22, 0.42), sin(positionWorld.z.mul(0.12).add(h)).mul(0.5).add(0.5)).mul(n.saturate()).mul(edges).mul(amount);
    const layer = new THREE.Mesh(new THREE.PlaneGeometry(13, 86).rotateX(-Math.PI / 2), m);
    layer.position.set(0, h, z);
    group.add(layer);
  }
  for (const [x, h, z, w, t] of [[-16, y.A + 0.7, 35, 0.9, 2.2], [-16.2, y.B + 0.7, 9, 0.9, 2.4], [-15.8, y.C + 0.7, 4.6, 0.8, 2], [-7.2, y.D + 0.7, -18, 0.9, 2.2], [16.2, y.F + 0.7, 18.4, 0.9, 2.4], [15, y.G + 0.7, 30, 1, 2.6], [-3.9, 2.2, 18, 2, 3.4], [3.8, 2.2, 6, 2, 3.6], [-3.9, 2.2, -14, 2, 3.4], [3.9, 2.2, -24, 2, 3.4]] as const) group.add(steam([x, h, z], w, t, 0.3, 0xc9b8c4));

  // Lamps over the doors of the stair houses, and red lights on the towers.
  const beacon = new THREE.MeshBasicNodeMaterial({ fog: false });
  beacon.colorNode = color(0xff2a1a).mul(sin(time.mul(2.4)).mul(0.5).add(0.5).pow(3).mul(5).add(0.3));
  for (const [x, h, z] of [[-20, 19.5, -4], [19, 18.5, 32], [-14, 15.6, -39]] as const) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), beacon);
    l.position.set(x, h, z);
    group.add(l);
  }
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc583).multiplyScalar(4) });
  const doorAt = (x: number, h: number, z: number, nx: number, nz: number) => {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), bulb);
    l.position.set(x + nx * 0.18, h + 2.12, z + nz * 0.18);
    group.add(l);
    hoods.push(box([x + nx * 0.12, h + 2.24, z + nz * 0.12], [0.34, 0.05, 0.34], 0x2b3236), box([x + nx * 0.02, h + 0.96, z + nz * 0.02], [nx ? 0.06 : 0.95, 1.92, nx ? 0.95 : 0.06], 0x3d5a58), box([x + nx * 0.06, h + 0.95, z + nz * 0.06 + (nx ? 0.36 : 0)], [0.05, 0.05, 0.12], 0xb59a55));
  };
  doorAt(-7.9, y.A, 39.5, 0, -1);
  doorAt(-9.1, y.C, -2.6, -1, 0);
  doorAt(-7.7, y.D, -27.5, 0, 1);
  add(hoods, surfaceMaterial('metal', { wet: 0.4 }));

  let rain: THREE.InstancedMesh | null = null, drops: THREE.InstancedMesh | null = null, level = -1, clock = 0, gust = 0;
  return {
    group,
    spill: () => {},
    jolt: (_x, _z, power) => {
      gust = Math.max(gust, power);
    },
    setQuality: (_, amount = 1) => {
      if (amount === level) return;
      level = amount;
      for (const old of [rain, drops]) if (old) {
        group.remove(old);
        old.dispose();
        old.geometry.dispose();
        (old.material as THREE.Material).dispose();
      }
      rain = rainfall([600, 1700, 3400][amount]);
      drops = splashes([350, 1500, 3000][amount]);
      group.add(rain, drops);
    },
    update: (dt) => {
      if (dt <= 0) return;
      clock += dt;
      gust = damp(gust, 0, 0.3, dt);
      people.update(clock);
    },
  };
}

function paintKeepingUv(g: THREE.BufferGeometry, hex: number) {
  const n = g.toNonIndexed(), kept = n.getAttribute('uv');
  paint(n, hex, 0.03, false);
  n.setAttribute('uv', kept);
  return n;
}
