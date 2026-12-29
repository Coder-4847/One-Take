import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { color, float, hash, mix, mx_noise_float, mx_worley_noise_float, normalView, positionLocal, positionViewDirection, positionWorld, reflector, sin, smoothstep, step, texture, time, uniform, uv, vec2, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { damp, seededRandom } from '../core/math';
import { DOOR, INWARD, onWall, type Side } from '../level/build';
import { shade } from '../level/kit';
import { expandPiece } from '../world/stageGeometry';
import type { Decor, GroundName, PrintName, StageData, Surface, Vec3 } from '../world/stageTypes';
import { box, cone, flat, motes, neon, painted, posterPrints, steam, windowMaterial, type BarSet } from './barSet';
import { facadeMaterial, rainfall, sky, skyline, splashes, walls as houseWalls } from './roofSet';
import { LASTING, paint, sharedSurface } from './stageMesh';
import { surfaceNodes } from './surfaces';
import { buildTrees, buildWater, meadow, screenMaterial } from './foliage';
import { bulwark, containerWalls, harbour, hullWalls } from './port';
import { carRoof, trackBed, fences, forest, logs, station, trainCar } from './backdrops';

type Shell = Decor['shell'];
type Opening = Decor['openings'][number];
const V = (...v: Vec3) => new THREE.Vector3(...v);
const rod = (a: Vec3, b: Vec3, r: number, hue: number, sides = 6) => {
  const from = V(...a), to = V(...b), l = from.distanceTo(to);
  const g = new THREE.CylinderGeometry(r, r, l, sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), to.clone().sub(from).normalize())).translate(...from.lerp(to, 0.5).toArray());
  return paint(flat(g), hue, 0.04, false);
};
const cord = (point: (t: number) => Vec3, r = 0.012) => paint(flat(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, k) => V(...point(k / 8)))), 16, r, 3)), 0x0c0c0e, 0, false);

/** Materials are made once, so a level can be rebuilt again and again while it is edited. */
const kept = new Map<string, THREE.Material>();
function keep<T extends THREE.Material>(name: string, make: () => T) {
  if (!kept.has(name)) kept.set(name, make());
  LASTING.add(kept.get(name)!);
  return kept.get(name) as T;
}
const facade = (kind: 'brick' | 'plaster' | 'concrete') => keep(`facade ${kind}`, () => facadeMaterial(kind));
const matte = () => keep('matte', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, flatShading: true }));
const shine = () => keep('shine', () => {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.color.setScalar(2.4);
  return m;
});
const glassy = () => keep('glassy', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.5, flatShading: true }));
const paper = (of: PrintName = 'market') => keep(`paper ${of}`, () => new THREE.MeshStandardMaterial({ map: posterPrints(of), roughness: 0.95 }));

// ---- The ground

/** Colour, shine and relief of a floor, worked out from where you stand on it. */
function groundNodes(kind: GroundName, base: number) {
  const s = surfaceNodes(({ planks: 'wood', tiles: 'tile', asphalt: 'tar', steel: 'metal', grass: 'tar', needles: 'tar', gravel: 'tar', carpet: 'plaster' } as Partial<Record<GroundName, Surface>>)[kind] ?? 'concrete', ({ asphalt: 0.35, carpet: 0.15, grass: 0.5 } as Partial<Record<GroundName, number>>)[kind] ?? 0.7);
  const p = positionWorld.xz, tone = color(base), broad = mx_noise_float(vec3(p.mul(0.35), 2)).mul(0.22).add(mx_noise_float(vec3(p.mul(1.7), 5)).mul(0.12)).add(1);
  const joint = (f: Node<'vec2'>, w: Node<'vec2'>) => f.sub(0.5).abs().sub(float(0.5).sub(w)).max(0).div(w).length().oneMinus().saturate();
  let light: Node<'float'> = s.light, tint: Node<'vec3'> = tone as unknown as Node<'vec3'>;
  if (kind === 'tiles') {
    const at = p.mul(2), cell = at.floor(), k = hash(cell.x.mul(37.1).add(cell.y.mul(913.3)).add(4000));
    const odd = cell.x.add(cell.y).mul(0.5).fract().mul(2);
    tint = mix(tone, color(shade(base, -0.58)), odd).mul(k.mul(0.26).add(0.86)) as unknown as Node<'vec3'>;
    light = s.light.mul(0.35).add(0.65).mul(joint(at.fract() as Node<'vec2'>, vec2(0.022)).mul(0.75).add(0.25)) as unknown as Node<'float'>;
  } else if (kind === 'paving') {
    const row = p.y.div(0.62), r = row.floor(), at = vec2(p.x.div(0.94).add(r.mul(0.5).fract()), row), cell = at.floor(), k = hash(cell.x.mul(71.7).add(cell.y.mul(311.3)).add(9000));
    tint = tone.mul(k.mul(0.42).add(0.76)) as unknown as Node<'vec3'>;
    light = s.light.mul(joint(at.fract() as Node<'vec2'>, vec2(0.018, 0.028)).mul(0.8).add(0.2)) as unknown as Node<'float'>;
  } else if (kind === 'asphalt') {
    const grit = mx_noise_float(vec3(p.mul(46), 1)).mul(0.2).add(1), patch = smoothstep(float(0.28), float(0.3), mx_noise_float(vec3(p.mul(0.22), 31)));
    const crack = smoothstep(float(0.012), float(0.002), mx_noise_float(vec3(p.mul(0.8), 14)).abs()).mul(step(0.05, mx_noise_float(vec3(p.mul(0.3), 8))));
    light = s.light.mul(0.18).add(0.4).mul(grit).mul(patch.mul(-0.2).add(1)).mul(crack.mul(-0.55).add(1)) as unknown as Node<'float'>;
  } else if (kind === 'grass') {
    // Mown in stripes, worn thin where people walk.
    const stripe = smoothstep(float(-0.15), float(0.15), sin(p.x.add(p.y.mul(0.22)).mul(3.6))).mul(0.2).add(0.86), fine = mx_noise_float(vec3(p.mul(vec2(34, 11)), 2)).mul(0.34).add(1);
    const worn = smoothstep(float(0.34), float(0.6), mx_noise_float(vec3(p.mul(0.33), 12)).add(mx_noise_float(vec3(p.mul(2.1), 4)).mul(0.24)));
    tint = mix(tone, color(0x7a6238), worn) as unknown as Node<'vec3'>;
    light = s.light.mul(0.3).add(0.62).mul(stripe).mul(fine) as unknown as Node<'float'>;
  } else if (kind === 'needles') {
    // Brown needles in every direction, moss in the damp places, a trodden path.
    const straw = mx_noise_float(vec3(p.x.mul(64).add(p.y.mul(13)), p.y.mul(9), 1)).max(mx_noise_float(vec3(p.y.mul(58).sub(p.x.mul(17)), p.x.mul(8), 6))).mul(0.62).add(0.78);
    const moss = smoothstep(float(0.12), float(0.42), mx_noise_float(vec3(p.mul(0.5), 21)).add(mx_noise_float(vec3(p.mul(3.1), 9)).mul(0.25)));
    tint = mix(tone, color(0x4c5a2c), moss) as unknown as Node<'vec3'>;
    light = s.light.mul(0.35).add(0.6).mul(mix(straw, float(0.92), moss.mul(0.7))) as unknown as Node<'float'>;
  } else if (kind === 'gravel') {
    const stones = mx_worley_noise_float(vec3(p.mul(13), 1)), big = mx_worley_noise_float(vec3(p.mul(5), 4)), own = hash(p.mul(13).floor().x.mul(71).add(p.mul(13).floor().y.mul(311)).add(9000));
    light = s.light.mul(0.25).add(0.6).mul(smoothstep(float(0.62), float(0.12), stones).mul(0.75).add(0.4)).mul(big.mul(-0.3).add(1.12)).mul(own.mul(0.3).add(0.84)) as unknown as Node<'float'>;
  } else if (kind === 'carpet') {
    const pile = mx_noise_float(vec3(p.mul(110), 1)).mul(0.24).add(1), trod = mx_noise_float(vec3(p.mul(0.7), 5)).mul(0.12).add(1);
    light = pile.mul(trod).mul(0.9) as unknown as Node<'float'>;
    return { tint: tint.mul(light), rough: float(0.96) as unknown as Node<'float'>, normal: s.normal };
  } else if (kind === 'steel') {
    // Raised lozenges, two ways round.
    const at = p.mul(9), c = at.floor(), odd = c.x.add(c.y).mul(0.5).fract().mul(2), f = at.fract().sub(0.5), u = mix(f.x.add(f.y), f.x.sub(f.y), odd), w = mix(f.x.sub(f.y), f.x.add(f.y), odd);
    light = s.light.mul(smoothstep(float(0.5), float(0.38), u.abs().add(w.abs().mul(3))).mul(0.4).add(0.8)) as unknown as Node<'float'>;
  }
  return { tint: tint.mul(light).mul(broad), rough: s.rough, normal: s.normal };
}

/** Darkness where things meet the floor, drawn once from above. */
function contactShade(stage: StageData, X: number, Z: number) {
  const scale = Math.min(28, 900 / Math.max(X, Z)), w = Math.ceil(X * 2 * scale), h = Math.ceil(Z * 2 * scale), off = w * 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, w, h);
  c.shadowColor = 'rgba(0,0,0,0.75)';
  c.shadowBlur = scale * 0.7;
  c.shadowOffsetX = off;
  for (const s of stage.pieces.flatMap(expandPiece)) {
    if (s.q || s.center[1] - s.size[1] / 2 > 0.4 || s.size[1] < 0.12 || s.size[0] * s.size[2] < 0.02) continue;
    c.save();
    c.translate((s.center[0] + X) * scale - off, (s.center[2] + Z) * scale);
    c.rotate(-s.turn);
    c.fillRect((-s.size[0] / 2) * scale, (-s.size[2] / 2) * scale, s.size[0] * scale, s.size[2] * scale);
    c.restore();
  }
  for (const b of stage.breakables ?? []) if (b.kind === 'table') c.fillRect((b.at[0] - b.size![0] / 2 + X) * scale - off, (b.at[2] - b.size![2] / 2 + Z) * scale, b.size![0] * scale, b.size![2] * scale);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** The floor, with the mirror of what shines above it. */
function ground(stage: StageData) {
  const { decor, wet: soaked = 0 } = stage, { shell } = decor!, X = shell.size[0] / 2 + 1.7, Z = shell.size[1] / 2 + 1.7;
  const m = new THREE.MeshStandardNodeMaterial();
  const map = contactShade(stage, X, Z), dark = texture(map, uv()).r.mul(0.8).add(0.2);
  const n = groundNodes(shell.ground, shell.groundColor), p = positionWorld.xz;
  const film = smoothstep(float(0.34 - soaked * 0.44), float(0.72 - soaked * 0.34), mx_noise_float(vec3(p.mul(0.42), 3)).add(mx_noise_float(vec3(p.mul(1.3), 7)).mul(0.4)));
  m.colorNode = n.tint.mul(dark).mul(mix(float(1), float(0.55), film));
  m.roughnessNode = mix(n.rough.mul(1 - soaked * 0.4), float(0.09), film);
  m.normalNode = mix(n.normal, normalView, film.mul(0.9)).normalize();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(X * 2, Z * 2).rotateX(-Math.PI / 2), m);
  mesh.receiveShadow = true;
  let mirror: ReturnType<typeof reflector> | null = null, level = -1;
  const setQuality = (reflections: number) => {
    if (reflections === level) return;
    level = reflections;
    if (mirror) {
      mesh.remove(mirror.target);
      mirror.dispose();
      mirror = null;
    }
    if (reflections > 0 && soaked > 0.1) {
      mirror = reflector({ resolutionScale: reflections, bounces: false });
      mirror.target.rotateX(-Math.PI / 2);
      const wave = mx_noise_float(vec3(p.mul(vec2(5, 13)), soaked > 0.9 ? time.mul(1.4) : 1)).mul(mix(float(0.006), float(0.0018), film));
      const base = mirror.uvNode!, spread = mix(float(0.034), float(0.012), film);
      let sum: Node<'vec3'> = vec3(0);
      const taps = [-1, -0.45, 0, 0.4, 1];
      for (const [i, t] of taps.entries()) sum = sum.add(mirror.sample(base.add(vec2(wave.mul(i % 2 ? 1 : -0.6), spread.mul(t)))).rgb.min(vec3(2.2)));
      const glance = positionViewDirection.dot(normalView).saturate().oneMinus().pow(3).mul(0.8).add(0.1);
      m.emissiveNode = sum.div(taps.length).mul(glance).mul(mix(float(0.12 + soaked * 0.16), float(0.95), film)).mul(dark);
      mesh.add(mirror.target);
    } else m.emissiveNode = vec3(0);
    m.needsUpdate = true;
  };
  return {
    mesh, setQuality,
    dispose: () => {
      setQuality(0);
      map.dispose();
      m.dispose();
      mesh.geometry.dispose();
    },
  };
}

// ---- What the parts bring

interface Swing { pivot: THREE.Group; x: number; z: number; vx: number; vz: number }
export interface Dressing {
  group: THREE.Group;
  jolt: (x: number, z: number, power: number) => void;
  update: (dt: number) => void;
}

/** Signs, lamps, smoke, posters, fires and houses: everything of a part that is not a box. */
export function buildDressing(d: Omit<Decor, 'shell' | 'openings'>, zips: StageData['zips'] = [], prints?: PrintName): Dressing {
  const group = new THREE.Group(), swings: Swing[] = [];
  for (const s of d.signs) group.add(s.paint ? painted(s) : neon(s));
  for (const s of d.steams) group.add(steam(s.at, s.width, s.height, s.amount, s.hue));
  for (const s of d.shafts) group.add(cone(s.at, s.radius, s.height, s.hue, s.amount));
  if (d.panes.length) {
    const glass = keep(`glass ${prints}`, () => windowMaterial(prints === 'suburb' ? 'lawns' : prints === 'forest' ? 'trunks' : 'street'));
    for (const p of d.panes) {
      const g = new THREE.PlaneGeometry(p.width, p.height), t = g.getAttribute('uv');
      // A small window shows a small part of the street.
      const from = Math.abs(Math.sin(p.at[0] * 3.1 + p.at[2] * 1.7)) * (1 - Math.min(p.width / 16, 1)), wide = Math.min(p.width / 16, 1);
      for (let i = 0; i < t.count; i++) t.setX(i, from + t.getX(i) * wide);
      const m = new THREE.Mesh(g, glass);
      m.position.set(...p.at);
      m.rotation.y = (p.turn * Math.PI) / 180;
      group.add(m);
    }
  }
  if (d.trees.length) group.add(buildTrees(d.trees));
  for (const w of d.waters) group.add(buildWater(w, [[0.5, 0.55, 0.6], [0.85, 0.75, 0.6]]));
  for (const s of d.screens) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.width, s.height), keep(`screen ${s.show}`, () => screenMaterial(s.show)));
    m.position.set(...s.at);
    m.rotation.y = (s.turn * Math.PI) / 180;
    group.add(m);
  }
  if (d.posters.length) {
    const sheets = d.posters.map((p, n) => {
      const g = new THREE.PlaneGeometry(p.width, p.width * 1.35), t = g.getAttribute('uv');
      for (let k = 0; k < t.count; k++) t.setXY(k, ((p.sheet % 4) + t.getX(k)) / 4, 1 - (Math.floor(p.sheet / 4) + 1 - t.getY(k)) / 2);
      return g.rotateZ(p.tilt).translate(0, 0, n * 0.0004).rotateY((p.turn * Math.PI) / 180).translate(...p.at);
    });
    const m = new THREE.Mesh(mergeGeometries(sheets), paper(prints));
    m.receiveShadow = true;
    group.add(m);
  }
  for (const f of d.fires) {
    if (f.gas) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(f.radius, f.radius * 0.8, f.height, 14, 1, true), keep('gas', () => {
        const g = new THREE.MeshBasicNodeMaterial({ fog: false });
        g.colorNode = mix(vec3(1.6, 0.35, 0.05), vec3(0.5, 0.9, 2.2), uv().y.mul(0.8)).mul(mx_noise_float(vec3(uv().x.mul(30), time.mul(6), 0)).mul(0.4).add(1));
        return g;
      }));
      m.position.set(...f.at);
      group.add(m);
      continue;
    }
    const m = keep('flame', () => {
      const g = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const p = uv(), rise = time.mul(1.7);
      const lick = mx_noise_float(vec3(p.x.mul(4.5), p.y.mul(3).sub(rise), time.mul(0.6))).mul(0.5).add(mx_noise_float(vec3(p.x.mul(10), p.y.mul(6).sub(rise.mul(1.7)), 3)).mul(0.28));
      const body = smoothstep(float(0.5), float(0.02), p.x.sub(0.5).add(lick.mul(p.y).mul(0.4)).abs().div(p.y.oneMinus().pow(0.75).mul(0.9).add(0.08))).mul(smoothstep(float(0), float(0.1), p.y));
      const heat = body.mul(lick.add(1)).mul(p.y.oneMinus().mul(0.8).add(0.35)).saturate();
      g.colorNode = mix(vec3(0.9, 0.1, 0.01), vec3(3.2, 1.7, 0.5), heat.pow(1.4)).mul(heat);
      return g;
    });
    const s = new THREE.Sprite(m as unknown as THREE.SpriteMaterial);
    s.position.set(f.at[0], f.at[1] + f.height * 0.5, f.at[2]);
    s.scale.set(f.radius * 2.7, f.height * 1.15, 1);
    group.add(s);
  }
  for (const kind of ['brick', 'plaster', 'concrete'] as const) {
    const list = d.houses.filter((h) => h.wall === kind);
    if (list.length) add(group, list.flatMap((h) => houseWalls(h, Math.abs(h.box[0] * 3.7 + h.box[1] * 1.3) % 50)), facade(kind));
  }
  for (const h of d.hanging) {
    const pivot = new THREE.Group(), lamp = h.look === 'lantern';
    pivot.position.set(...h.at);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, h.drop, 4).translate(0, -h.drop / 2, 0), matteBlack());
    if (lamp) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9).scale(1, 0.86, 1), lanternMaterial(h.hue));
      l.position.y = -h.drop - 0.16;
      pivot.add(l, line);
    } else {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.3, 0.2, 14, 1, true), keep('shade', () => new THREE.MeshStandardMaterial({ color: 0x8f2a1c, roughness: 0.4, metalness: 0.2, flatShading: true, side: THREE.DoubleSide })));
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), keep(`bulb ${h.hue}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(h.hue).multiplyScalar(4) })));
      s.position.y = -h.drop - 0.08;
      b.position.y = -h.drop - 0.14;
      pivot.add(s, b, line);
    }
    group.add(pivot);
    swings.push({ pivot, x: 0, z: 0, vx: 0, vz: 0 });
  }
  for (const z of zips) {
    const from = V(...z.from), to = V(...z.to);
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, k) => from.clone().lerp(to, k / 16).add(V(0, -Math.sin((Math.PI * k) / 16) * 0.35, 0))));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.024, 5), keep('cable', () => new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.6 }))));
  }
  let clock = 0;
  return {
    group,
    jolt: (x, z, power) => {
      for (const l of swings) {
        const dx = l.pivot.position.x - x, dz = l.pivot.position.z - z, d = Math.hypot(dx, dz) + 0.6, k = (power * 2.6) / (d * d + 1);
        l.vx += (dz / d) * k;
        l.vz -= (dx / d) * k;
      }
    },
    update: (dt) => {
      if (dt <= 0) return;
      clock += dt;
      swings.forEach((l, i) => {
        l.vx = damp(l.vx + (-l.x * 9 + Math.sin(clock * 0.9 + i * 2) * 0.06) * dt, 0, 1.1, dt);
        l.vz = damp(l.vz + (-l.z * 9 + Math.cos(clock * 0.7 + i) * 0.06) * dt, 0, 1.1, dt);
        l.x += l.vx * dt;
        l.z += l.vz * dt;
        l.pivot.rotation.set(l.x, 0, l.z);
      });
    },
  };
}
const matteBlack = () => keep('black', () => new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }));
const lanternMaterial = (hue: number) => keep(`lantern ${hue}`, () => {
  const m = new THREE.MeshBasicNodeMaterial(), ribs = sin(uv().y.mul(70)).mul(0.12).add(0.9), tone = color(hue);
  m.colorNode = mix(tone.mul(0.55), tone.mul(2).add(vec3(0.35, 0.28, 0.12)), positionViewDirection.dot(normalView).saturate().pow(1.6)).mul(ribs);
  return m;
});
function add(group: THREE.Group, parts: THREE.BufferGeometry[], material: THREE.Material, cast = true) {
  if (!parts.length) return;
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  group.add(mesh);
}

// ---- Walls, houses, ceiling and small detail

/** Parts of a wall without the doors in it. */
function spans(side: Side['side'], half: number, y0: number, y1: number, openings: readonly Opening[], hole: number = DOOR.half, high = 2.3) {
  const out: [from: number, to: number, y0: number, y1: number][] = [];
  let from = -half;
  for (const o of openings.filter((d) => d.side === side).sort((a, b) => a.along - b.along)) {
    if (y0 >= high) break;
    if (o.along - hole > from) out.push([from, o.along - hole, y0, y1]);
    if (y1 > high) out.push([o.along - hole, o.along + hole, high, y1]);
    from = o.along + hole;
  }
  if (half - from > 0.01) out.push([from, half, y0, y1]);
  return out;
}

export class ShellBuilder {
  readonly group = new THREE.Group();
  readonly random: () => number;
  private readonly bins = new Map<string, THREE.BufferGeometry[]>();
  private readonly shellSize: readonly [number, number];
  readonly posters: Decor['posters'] = [];
  readonly lanterns: Decor['hanging'] = [];

  constructor(readonly s: Shell, readonly openings: readonly Opening[], private readonly taken: readonly { x: number; z: number; r: number; low: number; high: number }[], readonly wet: number) {
    this.random = seededRandom(s.seed * 97 + 13);
    this.shellSize = s.size;
  }
  /** The wall being built, or what is overhead. The editor hides those that are in the way. */
  where: number | 'above' | '' = '';
  bin(material: string) {
    const name = `${this.where}|${material}`;
    if (!this.bins.has(name)) this.bins.set(name, []);
    return this.bins.get(name)!;
  }
  half(side: Side['side']) {
    return this.s.size[side < 2 ? 1 : 0] / 2;
  }
  /** A box on a wall: along it, its height, how far it stands out, and its size along, up and out. */
  on(side: Side['side'], along: number, y: number, out: number, [w, h, d]: Vec3, hue: number, material: string, variation = 0.05, grounded = false) {
    const [x, z] = onWall({ side, along }, -out - d / 2, this.shellSize);
    this.bin(material).push(box([x, y + h / 2, z], side < 2 ? [d, h, w] : [w, h, d], hue, variation, grounded));
  }
  point(side: Side['side'], along: number, y: number, out: number): Vec3 {
    const [x, z] = onWall({ side, along }, -out, this.shellSize);
    return [x, y, z];
  }
  /** Parts of a wall between these heights, without the doors in it. */
  spans(side: Side['side'], y0: number, y1: number) {
    return spans(side, this.half(side), y0, y1, this.openings);
  }
  /** Nothing else hangs or stands at this place. */
  free(side: Side['side'], along: number, wide: number, y0: number, y1: number) {
    if (y0 < 2.75 && this.openings.some((o) => o.side === side && Math.abs(o.along - along) < DOOR.half + 0.45 + wide / 2)) return false;
    const [x, , z] = this.point(side, along, 0, 0.3);
    return !this.taken.some((t) => t.high > y0 && t.low < y1 && Math.hypot(t.x - x, t.z - z) < t.r + wide / 2);
  }
  pick<T>(list: readonly T[]) {
    return list[Math.floor(this.random() * list.length)];
  }
  finish() {
    for (const [key, parts] of this.bins) {
      const [where, name] = key.split('|');
      add(this.group, parts, name === 'matte' ? matte() : name === 'shine' ? shine() : name === 'glassy' ? glassy() : name.startsWith('facade') ? facade(name.slice(7) as 'brick') : sharedSurface(name as 'wood', this.wet), name !== 'shine' && this.s.roof === 'open');
      if (where) this.group.children.at(-1)!.userData.where = where === 'above' ? where : Number(where);
    }
  }
}

const SIDES = [0, 1, 2, 3] as const;
const STREET = [0x7a4034, 0x3f6a6b, 0x6b6660, 0x6d4a38, 0x8a5a3c, 0x5f6468, 0x5c4a4e, 0x7d3f35, 0x47555f];

/** Rows of houses all round, each with its own height, colour and windows. */
function houses(b: ShellBuilder) {
  const { s, random } = b;
  for (const side of SIDES) {
    b.where = side;
    const half = b.half(side);
    for (let from = -half; from < half - 0.01;) {
      let to = Math.min(half, from + 6 + random() * 6);
      if (half - to < 4) to = half;
      const wall = b.pick(['brick', 'plaster', 'concrete'] as const), high = 8.5 + Math.floor(random() * 4) * 2.4, hue = random() < 0.35 ? s.wallColor : b.pick(STREET), seed = Math.floor(random() * 50), w = to - from;
      const [nx, nz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][side];
      const mine = b.openings.filter((o) => o.side === side && o.along > from && o.along < to);
      const [x0, z0] = onWall({ side, along: from }, 0, s.size), [x1, z1] = onWall({ side, along: to }, 0, s.size);
      // Where this wall begins along its own direction, as the window shader counts.
      const start = Math.min(x0 * nz - z0 * nx, x1 * nz - z1 * nx), c = new THREE.Color(hue);
      for (const [f, t, y0, y1] of wallParts(from, to, high, mine)) {
        const g = new THREE.PlaneGeometry(t - f, y1 - y0).toNonIndexed(), [x, z] = onWall({ side, along: (f + t) / 2 }, 0, s.size);
        g.rotateY(Math.atan2(nx, nz)).translate(x, (y0 + y1) / 2, z);
        const n = g.getAttribute('position').count, info = new Float32Array(n * 4), tint = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          info.set([start, w, seed + nx * 0.31 + nz * 0.57, 0.42], i * 4);
          tint.set([c.r, c.g, c.b], i * 3);
        }
        g.deleteAttribute('uv');
        g.setAttribute('info', new THREE.BufferAttribute(info, 4));
        g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
        b.bin(`facade ${wall}`).push(g);
      }
      const tone = shade(hue, 0.16), mid = (from + to) / 2;
      b.on(side, mid, high - 0.3, 0, [w + 0.1, 0.42, 0.26], tone, 'concrete');
      for (let y = 3.55; y < high - 1.2; y += 5.5) b.on(side, mid, y, 0, [w, 0.14, 0.1], tone, 'concrete');
      // Foot of the wall, broken by the doors.
      for (const [f, t] of spans(side, half, 0, 0.3, b.openings)) {
        const lo = Math.max(f, from), hi = Math.min(t, to);
        if (hi - lo > 0.1) b.on(side, (lo + hi) / 2, 0, 0, [hi - lo, 0.34, 0.07], shade(hue, -0.4), 'concrete', 0.05, true);
      }
      // Life above the street.
      if (s.clutter > 0) for (let a = from + 1; a < to - 0.9; a += 1.7 + random() * 2.6) {
        const y = 3.75 + Math.floor(random() * Math.max(1, (high - 5) / 2.75)) * 2.75, kind = random();
        if (random() > s.clutter * 1.15 || !b.free(side, a, 1.2, y - 1, y + 0.6)) continue;
        if (kind < 0.5) {
          b.on(side, a, y - 0.55, 0.06, [0.78, 0.48, 0.42], 0x8b9294, 'metal');
          b.on(side, a - 0.12, y - 0.5, 0.48, [0.36, 0.36, 0.02], 0x2c3336, 'metal');
          b.on(side, a, y - 0.62, 0, [0.6, 0.05, 0.44], 0x353c40, 'metal');
        } else if (kind < 0.8) {
          b.on(side, a, y - 0.9, 0, [1.7, 0.06, 0.84], 0x363d42, 'metal');
          for (let k = -4; k <= 4; k++) b.on(side, a + k * 0.2, y - 0.86, 0.8, [0.025, 0.86, 0.025], 0x23292d, 'metal');
          b.on(side, a, y, 0.79, [1.74, 0.05, 0.05], 0x23292d, 'metal');
          for (let k = 0; k < 3; k++) {
            b.on(side, a - 0.5 + k * 0.45, y - 0.84, 0.45, [0.22, 0.22, 0.22], b.pick([0x9a4a2a, 0x6b4a32]), 'matte');
            const [px, py, pz] = b.point(side, a - 0.5 + k * 0.45, y - 0.52, 0.56);
            b.bin('matte').push(paint(flat(new THREE.IcosahedronGeometry(0.17 + random() * 0.08, 0).translate(px, py, pz)), b.pick([0x3f5f34, 0x55713c, 0x2f4d33]), 0.14, false));
          }
        } else {
          const cloth = b.pick([0xb0342a, 0xd08a2e, 0x2c6f77, 0x8c2f56, 0x3f6b3c]);
          for (let k = 0; k < 6; k++) b.on(side, a - 0.62 + k * 0.25, y - 0.2 - 0.12, 0.05, [0.25, 0.05, 0.85], k % 2 ? 0xd9cbb0 : cloth, 'matte');
        }
      }
      if (s.clutter > 0) for (let k = 0; k < 2; k++) {
        const a = from + w * (0.06 + random() * 0.88);
        if (b.free(side, a, 0.3, 0, 4)) b.bin('metal').push(rod(b.point(side, a, 0, 0.09), b.point(side, a, high, 0.09), 0.055, b.pick([0x4d4138, 0x3b4649, 0x6b4a36])));
      }
      from = to;
    }
  }
}
/** One house front with doors cut out of it. */
function wallParts(from: number, to: number, high: number, doors: readonly Opening[]) {
  const out: [number, number, number, number][] = [];
  let at = from;
  for (const o of [...doors].sort((a, b) => a.along - b.along)) {
    if (o.along - DOOR.half > at) out.push([at, o.along - DOOR.half, 0, high]);
    out.push([Math.max(at, o.along - DOOR.half), Math.min(to, o.along + DOOR.half), 2.3, high]);
    at = o.along + DOOR.half;
  }
  if (to > at) out.push([at, to, 0, high]);
  return out;
}

/** The walls of a room: a tougher lower part, a rail, the upper part, and posts. */
function roomWalls(b: ShellBuilder) {
  const { s, random } = b, H = s.roof === 'open' ? Math.max(s.height, 3.2) : s.height;
  const cool = ((s.wallColor >> 16) & 255) < (s.wallColor & 255) + 10;
  const skin = ({ tiles: ['tile', 'plaster'], brick: ['brick', 'brick'], concrete: ['concrete', 'concrete'], panels: ['wood', 'plaster'], houses: ['brick', 'brick'] } as const)[s.walls as 'tiles'];
  const low = s.walls === 'tiles' ? (cool ? 0x8a3a2c : 0x2f5558) : s.walls === 'panels' ? 0x6b4228 : shade(s.wallColor, -0.22), rail = s.walls === 'concrete' ? 0x4b565c : 0x6a4430;
  const part = (side: Side['side'], f: number, t: number, y0: number, y1: number, hue: number, material: string) => {
    const [x, z] = onWall({ side, along: (f + t) / 2 }, 0.1, s.size);
    b.bin(material).push(box([x, (y0 + y1) / 2, z], side < 2 ? [0.2, y1 - y0, t - f] : [t - f, y1 - y0, 0.2], hue, 0.045, y0 === 0));
  };
  for (const side of SIDES) {
    b.where = side;
    const half = b.half(side);
    for (const [f, t] of spans(side, half, 0, 1.15, b.openings)) {
      part(side, f, t, 0, 1.15, low, skin[0]);
      b.on(side, (f + t) / 2, 1.13, 0, [t - f, 0.07, 0.05], rail, s.walls === 'concrete' ? 'metal' : 'wood');
      b.on(side, (f + t) / 2, 0, 0, [t - f, 0.14, 0.035], shade(low, -0.4), 'concrete', 0.05, true);
    }
    for (const [f, t, y0, y1] of spans(side, half, 1.15, H, b.openings)) part(side, f, t, y0, y1, s.wallColor, skin[1]);
    b.on(side, 0, H - 0.16, 0, [half * 2, 0.16, 0.08], rail, s.walls === 'concrete' ? 'concrete' : 'wood');
    // Posts, where nothing hangs.
    const n = Math.max(2, Math.round((half * 2) / 3.4));
    for (let i = 0; i <= n; i++) {
      const a = -half + 0.1 + ((half * 2 - 0.2) * i) / n;
      if (b.free(side, a, 0.3, 0, H)) b.on(side, a, 0, 0, [0.2, H, 0.1], s.walls === 'concrete' ? 0x5d6266 : shade(rail, -0.2), s.walls === 'brick' ? 'brick' : s.walls === 'concrete' ? 'concrete' : 'wood');
    }
    if (s.clutter <= 0) continue;
    // Pipes under the ceiling, a cable, boxes, vents and posters.
    if (random() < s.clutter) for (const [k, r] of [[0, 0.06], [1, 0.035], [2, 0.025]] as const) b.bin('metal').push(rod(b.point(side, -half, H - 0.42 - k * 0.13, 0.12), b.point(side, half, H - 0.42 - k * 0.13, 0.12), r, [0x7a4b34, 0x59666a, 0x3e6058][k], 8));
    for (let a = -half + 0.8; a < half - 0.6; a += 0.9 + random() * 1.7) {
      if (random() > s.clutter) continue;
      const kind = random(), y = 1.45 + random() * 0.5;
      if (kind < 0.5) {
        if (!b.free(side, a, 0.7, 1.1, 2.4)) continue;
        const [x, py, z] = b.point(side, a, y + 0.3, 0.012);
        b.posters.push({ at: [x, py, z], turn: INWARD[side], width: 0.34 + random() * 0.24, tilt: (random() - 0.5) * 0.12, sheet: Math.floor(random() * 8) });
      } else if (kind < 0.7) {
        if (!b.free(side, a, 0.5, 1, 2.2)) continue;
        b.on(side, a, y, 0, [0.34, 0.46, 0.12], 0x59666a, 'metal');
        b.on(side, a, y + 0.05, 0.12, [0.28, 0.36, 0.015], 0x6d7a7e, 'metal');
        b.on(side, a + 0.06, y + 0.3, 0.13, [0.09, 0.06, 0.008], 0xd9a13a, 'matte');
        b.bin('metal').push(rod(b.point(side, a, y + 0.46, 0.05), b.point(side, a, H - 0.4, 0.05), 0.015, 0x2b3236, 5));
      } else if (kind < 0.85 && H > 3.1) {
        if (!b.free(side, a, 0.8, H - 1.2, H - 0.5)) continue;
        b.on(side, a, H - 1.15, 0, [0.7, 0.42, 0.05], 0x39424a, 'metal');
        for (let k = 0; k < 5; k++) b.on(side, a, H - 1.11 + k * 0.075, 0.05, [0.62, 0.03, 0.02], 0x1b2023, 'metal');
      } else if (b.free(side, a, 0.3, 0, H)) b.bin('metal').push(rod(b.point(side, a, 0, 0.08), b.point(side, a, H, 0.08), 0.045, b.pick([0x7a4b34, 0x59666a]), 8));
    }
  }
}

function ceiling(b: ShellBuilder) {
  const { s } = b, [w, d] = s.size, H = s.height, long = w >= d;
  const across = (at: number, y: number, thick: number, high: number, hue: number, skin: string) => b.bin(skin).push(box(long ? [at, y, 0] : [0, y, at], long ? [thick, high, d] : [w, high, thick], hue));
  const length = long ? w : d;
  if (s.roof === 'beams') {
    b.bin('wood').push(box([0, H + 0.1, 0], [w + 0.4, 0.2, d + 0.4], 0x33231f));
    for (let x = -length / 2 + 1.2; x < length / 2 - 0.5; x += 2.6) across(x, H - 0.11, 0.18, 0.24, 0x2c1b16, 'wood');
  } else if (s.roof === 'ceiling') {
    b.bin('plaster').push(box([0, H + 0.1, 0], [w + 0.4, 0.2, d + 0.4], 0xcdc3ad));
    // Coving round the edge, and a round lamp in the middle of each part.
    for (const [k, o] of [[0.16, 0.08], [0.08, 0.16]]) for (const s1 of [-1, 1]) {
      b.bin('plaster').push(box([s1 * (w / 2 - o / 2), H - k / 2, 0], [o, k, d], 0xe2dac6), box([0, H - k / 2, s1 * (d / 2 - o / 2)], [w, k, o], 0xe2dac6));
    }
    const nx = Math.max(1, Math.round(w / 6)), nz = Math.max(1, Math.round(d / 6));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = -w / 2 + ((i + 0.5) * w) / nx, z = -d / 2 + ((j + 0.5) * d) / nz;
      for (const [r, y, t, hue, skin] of [[0.34, 0.015, 0.03, 0xe2dac6, 'plaster'], [0.2, 0.05, 0.05, 0xb08a3c, 'metal'], [0.17, 0.1, 0.07, 0xffe0aa, 'shine']] as const) b.bin(skin).push(paint(flat(new THREE.CylinderGeometry(r, r * 0.86, t, 18).translate(x, H - y, z)), hue, 0.02, false));
    }
    return;
  } else if (s.roof === 'slab') {
    b.bin('concrete').push(box([0, H + 0.1, 0], [w + 0.4, 0.2, d + 0.4], 0x4b4f52));
    for (let x = -length / 2 + 2; x < length / 2 - 1; x += 4) across(x, H - 0.16, 0.36, 0.34, 0x585c5e, 'concrete');
    for (const [k, r] of [[0, 0.09], [0.26, 0.05], [0.42, 0.05]] as const) b.bin('metal').push(long ? rod([-w / 2, H - 0.48, -d * 0.28 + k], [w / 2, H - 0.48, -d * 0.28 + k], r, 0x7a4b34, 8) : rod([-w * 0.28 + k, H - 0.48, -d / 2], [-w * 0.28 + k, H - 0.48, d / 2], r, 0x7a4b34, 8));
  } else {
    b.bin('metal').push(box([0, H + 0.1, 0], [w + 0.4, 0.2, d + 0.4], 0x2b3236));
    const span = long ? d : w;
    for (let x = -length / 2 + 1.5; x < length / 2 - 0.5; x += 3.4) {
      across(x, H - 0.1, 0.16, 0.12, 0x3a4347, 'metal');
      across(x, H - 0.75, 0.12, 0.1, 0x3a4347, 'metal');
      const n = Math.max(2, Math.round(span / 1.1));
      for (let i = 0; i < n; i++) {
        const a = -span / 2 + (span * i) / n, c = a + span / n, up = i % 2;
        const p = (t: number, y: number): Vec3 => (long ? [x, y, t] : [t, y, x]);
        b.bin('metal').push(rod(p(a, up ? H - 0.12 : H - 0.72), p(c, up ? H - 0.72 : H - 0.12), 0.03, 0x3a4347, 5));
      }
    }
  }
  if (s.clutter > 0.25) {
    // A cable tray that runs the length of the room.
    const off = (long ? d : w) * 0.3;
    b.bin('metal').push(box(long ? [0, H - 0.5, off] : [off, H - 0.5, 0], long ? [w, 0.05, 0.3] : [0.3, 0.05, d], 0x4b565c));
    for (let k = 0; k < 4; k++) b.bin('matte').push(box(long ? [0, H - 0.45, off - 0.1 + k * 0.065] : [off - 0.1 + k * 0.065, H - 0.45, 0], long ? [w, 0.04, 0.04] : [0.04, 0.04, d], b.pick([0x15171a, 0x8c2f26, 0x1f4a55])));
    for (let x = -length / 2 + 1; x < length / 2; x += 2) b.bin('metal').push(long ? rod([x, H, off], [x, H - 0.5, off], 0.01, 0x2b3236, 4) : rod([off, H, x], [off, H - 0.5, x], 0.01, 0x2b3236, 4));
  }
}

/** Cables and lanterns across the street, and what people drop on it. */
function outside(b: ShellBuilder, warm: boolean) {
  const { s, random } = b, [w, d] = s.size, narrow = w <= d, span = narrow ? w : d, long = narrow ? d : w;
  const n = Math.round((long / 4.2) * s.clutter * 1.3);
  for (let i = 0; i < n; i++) {
    const along = -long / 2 + 1.5 + ((long - 3) * (i + random() * 0.6)) / n, y = 5 + random() * 1.8, sag = 0.5 + random() * 0.7, skew = (random() - 0.5) * 3, lit = warm && s.lanterns !== false && i % 3 !== 1;
    const point = (t: number): Vec3 => {
      const a = -span / 2 + span * t, c = along + skew * t, h = y - Math.sin(Math.PI * t) * sag;
      return narrow ? [a, h, c] : [c, h, a];
    };
    b.bin('matte').push(cord(point));
    if (!lit) {
      b.bin('matte').push(cord((t) => {
        const [x, h, z] = point(t);
        return [x, h - 0.12 - Math.sin(Math.PI * t) * 0.18, z + 0.05];
      }, 0.009));
      continue;
    }
    const count = Math.max(3, Math.round(span / 1.5));
    for (let k = 1; k <= count; k++) b.lanterns.push({ at: point(k / (count + 1)), drop: 0.08, look: 'lantern', hue: b.pick([0xff4a1c, 0xff5a24, 0xffa238]) });
  }
}

function litter(b: ShellBuilder) {
  const { s, random } = b, [w, d] = s.size, open = s.roof === 'open';
  for (let i = 0; i < w * d * 0.14 * s.clutter; i++) {
    // Swept toward the walls.
    const edge = random() < 0.75, side = b.pick(SIDES), [x, z] = edge ? onWall({ side, along: (random() - 0.5) * 2 * b.half(side) }, -0.15 - random() * random() * 1.6, s.size) : [(random() - 0.5) * w, (random() - 0.5) * d];
    const kind = random();
    let g: THREE.BufferGeometry;
    if (kind < 0.62) g = paint(flat(new THREE.BoxGeometry(0.1 + random() * 0.14, 0.006, 0.08 + random() * 0.1).rotateY(random() * 6).translate(x, 0.008, z)), b.pick([0xb9b3a4, 0x8a7a5c, 0x9c4a34, 0xc9b98c, 0x55606a]), 0.1, false);
    else if (kind < 0.8) g = paint(flat(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 7).rotateZ(1.57).rotateY(random() * 6).translate(x, 0.034, z)), b.pick([0xa62c20, 0x2f7d8a, 0xaab4b8]), 0.06, false);
    else g = paint(flat(new THREE.IcosahedronGeometry(0.03 + random() * 0.035, 0).translate(x, 0.025, z)), b.pick([0x6b6660, 0x4b4744, 0x8a6b45]), 0.1, false);
    b.bin('matte').push(g);
  }
  // Covers and drains in the street.
  if (open && s.ground !== 'planks') for (let i = 0; i < Math.max(1, Math.round((w * d) / 110)); i++) {
    const x = (random() - 0.5) * (w - 2), z = (random() - 0.5) * (d - 2);
    b.bin('metal').push(paint(flat(new THREE.CylinderGeometry(0.34, 0.34, 0.012, 20).translate(x, 0.006, z)), 0x3f474b, 0.05, false), paint(flat(new THREE.TorusGeometry(0.345, 0.014, 4, 20).rotateX(1.571).translate(x, 0.01, z)), 0x24292c, 0.04, false));
    for (let k = -2; k <= 2; k++) b.bin('metal').push(box([x + k * 0.1, 0.014, z], [0.04, 0.008, 0.44 - Math.abs(k) * 0.08], 0x565f63));
  }
}

export interface ShellSet {
  group: THREE.Group;
  setQuality: (reflections: number, particles?: number) => void;
  update: (dt: number, bodies: readonly { x: number; z: number; speed: number; facing: number }[]) => void;
  jolt: Dressing['jolt'];
  /** How far a ship or something that hangs leans, -1 to 1. The world outside moves the other way. */
  rock: (lean: number) => void;
  /** Told when lightning strikes, with the seconds until it can be heard. */
  thunder: ((after: number) => void) | null;
  /** Hides walls the camera looks through from outside, and what is between it and the ground. */
  cutaway: (eye: { x: number; y: number; z: number }) => void;
  dispose: () => void;
}

/** Everything around the parts: ground, walls or houses, doors, ceiling or sky, rain and small detail. */
export function buildShell(stage: StageData): ShellSet {
  const { shell: s, openings } = stage.decor!, group = new THREE.Group(), open = s.roof === 'open';
  // What already stands or hangs near a wall. Small detail keeps away from it.
  const taken = [
    ...stage.pieces.filter((p) => 'size' in p && p.kind !== 'ball' && !('surface' in p && p.hidden && p.size[0] * p.size[2] > 40)).map((p) => {
      const at = (p as { at: Vec3 }).at, size = (p as { size: Vec3 }).size;
      return { x: at[0], z: at[2], r: Math.min(Math.hypot(size[0], size[2]) / 2, 4), low: at[1], high: at[1] + size[1] };
    }).filter((t) => Math.abs(t.x) < s.size[0] / 2 && Math.abs(t.z) < s.size[1] / 2),
    ...stage.decor!.signs.map((p) => ({ x: p.at[0], z: p.at[2], r: p.text.length * p.height * 0.3, low: p.at[1] - p.height, high: p.at[1] + p.height })),
    ...stage.decor!.panes.map((p) => ({ x: p.at[0], z: p.at[2], r: p.width / 2 + 0.2, low: p.at[1] - p.height / 2 - 0.1, high: p.at[1] + p.height / 2 + 0.1 })),
    ...stage.decor!.posters.map((p) => ({ x: p.at[0], z: p.at[2], r: 0.4, low: p.at[1] - 0.4, high: p.at[1] + 0.4 })),
  ];
  const b = new ShellBuilder(s, openings, taken, stage.wet === 1 ? 0.55 : 0);
  const around = s.walls === 'fences' ? fences(b) : s.walls === 'forest' ? forest(b, stage.floating) : [];
  if (s.walls === 'houses') houses(b);
  else if (s.walls === 'station') station(b);
  else if (s.walls === 'logs') logs(b);
  else if (s.walls === 'containers' && !stage.floating) containerWalls(b);
  else if (s.walls === 'hull' && !stage.floating) (open ? bulwark : hullWalls)(b);
  else if (s.walls === 'car') group.add(...trainCar(b, stage.ride));
  else if (!around.length && !stage.floating) roomWalls(b);
  let rushing: { group: THREE.Group; length: number; speed: number } | null = null;
  if (around.length && stage.ride) {
    // Along the line the forest is a band that comes round again and again.
    const length = s.size[1] + 40, band = new THREE.Group(), trees = around.filter((t) => Math.abs(t.at[0]) > s.size[0] / 2 + 1.4 && Math.abs(t.at[2]) < length / 2 - 1 && t.kind !== 'bush');
    for (const k of [0, 1]) {
      const g = buildTrees(trees.map((t) => ({ ...t, at: [t.at[0], t.at[1] - 4.4, t.at[2]] as Vec3 })), false);
      g.position.z = -k * length;
      band.add(g);
    }
    group.add(band);
    rushing = { group: band, length, speed: stage.ride.speed };
  } else if (around.length) group.add(buildTrees(around, false));
  const port = s.walls === 'containers' || s.walls === 'hull', storm = port && !!stage.ride?.wind, flash = uniform(0);
  let far: THREE.Group | null = null;
  if (stage.floating && !port) group.add(trackBed(stage.ride?.speed ?? 0));
  b.where = 'above';
  if (open) {
    const wild = around.length > 0, above: THREE.Object3D[] = [sky(stage.mood?.sky, storm ? flash : undefined), ...(!wild && !port && (stage.mood?.fog.far ?? 60) > 50 ? [skyline()] : [])];
    if (port) {
      const { low, high } = stage.mood?.sky ?? { low: [0.03, 0.05, 0.06] as Vec3, high: [0.01, 0.02, 0.03] as Vec3 };
      far = harbour({ seed: s.seed, low, high, close: Math.max(...s.size) / 2, sea: stage.floating ? 13 : s.walls === 'hull' ? 6.5 : undefined, swinging: stage.floating });
      const pivot = new THREE.Group();
      pivot.position.y = stage.floating ? 24 : 0;
      far.position.y = -pivot.position.y;
      pivot.add(far);
      above.push(pivot);
      far = pivot;
    }
    if (!wild && !port) outside(b, (stage.mood?.hemi.ground ?? 0) >> 16 > 0x70);
    group.add(...above);
    for (const o of above) o.userData.where = 'above';
  } else if (s.roof === 'car') carRoof(b);
  else ceiling(b);
  b.where = '';
  if (s.clutter > 0 && !around.length) litter(b);

  // Doors.
  const strips: { pivot: THREE.Group; side: number; angle: number; speed: number; nx: number; nz: number }[] = [];
  const cloth = keep('cloth', () => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    m.colorNode = mix(vec3(0.03, 0.09, 0.13), vec3(0.5, 0.42, 0.3), step(0.33, uv().y).mul(step(uv().y, 0.45))).mul(mx_noise_float(positionLocal.mul(5)).mul(0.2).add(1));
    return m;
  });
  for (const o of openings) {
    b.where = o.side;
    const steel = o.look === 'steel', frame = steel ? 'metal' : 'wood', hue = steel ? 0x39424a : 0x4d2e22;
    for (const k of [-1, 1]) {
      b.on(o.side, o.along + k * (DOOR.half + 0.06), 0, -0.2, [0.13, 2.36, 0.28], hue, frame);
      // Stone beside the door, where a window of the house may have been cut.
      if (s.walls === 'houses') b.on(o.side, o.along + k * (DOOR.half + 0.36), 0, 0, [0.52, 3.05, 0.05], shade(s.wallColor, -0.3), 'brick', 0.05, true);
    }
    b.on(o.side, o.along, 2.24, -0.2, [DOOR.half * 2 + 0.26, 0.14, 0.3], hue, frame);
    if (s.walls === 'houses') b.on(o.side, o.along, 2.38, 0, [DOOR.half * 2 + 1.24, 0.67, 0.05], shade(s.wallColor, -0.3), 'brick');
    b.on(o.side, o.along, 0, -0.1, [DOOR.half * 2, 0.02, 0.24], 0x59646a, 'metal');
    // A lamp over it, so you always know where they come from.
    b.on(o.side, o.along, 2.5, 0.05, [0.34, 0.05, 0.22], 0x2b3236, 'metal');
    b.on(o.side, o.along, 2.43, 0.09, [0.24, 0.06, 0.12], o.light, 'shine', 0);
    const [ex, , ez] = b.point(o.side, o.along, 0, -1.62), glow = new THREE.MeshBasicNodeMaterial();
    glow.colorNode = color(o.light).mul(uv().y.mul(0.8).add(0.12)).mul(0.85);
    const end = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), glow);
    end.position.set(ex, 1.2, ez);
    end.rotation.y = (INWARD[o.side] * Math.PI) / 180;
    end.userData.where = o.side;
    group.add(end);
    if (steel) {
      // The door itself stands open into the passage.
      const [x, , z] = b.point(o.side, o.along - DOOR.half + 0.05, 0, -0.62);
      b.bin('metal').push(box([x, 1.1, z], o.side < 2 ? [0.94, 2.16, 0.06] : [0.06, 2.16, 0.94], 0x3d5a58));
      continue;
    }
    for (let i = 0; i < 5; i++) {
      const pivot = new THREE.Group(), [x, , z] = b.point(o.side, o.along + (i - 2) * 0.27, 0, 0.02);
      pivot.position.set(x, 2.22, z);
      pivot.rotation.y = (INWARD[o.side] * Math.PI) / 180;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.265, 1.2).translate(0, -0.6, 0), cloth), hinge = new THREE.Group();
      strip.castShadow = true;
      hinge.add(strip);
      pivot.add(hinge);
      pivot.userData.where = o.side;
      group.add(pivot);
      strips.push({ pivot: hinge, side: 1, angle: 0, speed: 0, nx: Math.sin(pivot.rotation.y), nz: Math.cos(pivot.rotation.y) });
    }
  }
  b.finish();
  group.add(b.group);
  const extra = buildDressing({ signs: [], steams: [], shafts: [], panes: [], fires: [], houses: [], trees: [], waters: [], screens: [], posters: b.posters, hanging: b.lanterns }, [], s.prints);
  for (const o of extra.group.children) if (open && !(o instanceof THREE.Mesh)) o.userData.where = 'above';
  group.add(extra.group);
  if (!s.rain) group.add(motes(open ? 90 : 150, Math.min(s.size[0], 18), Math.min(s.size[1], 18)));
  const floor = ground(stage);
  if (!stage.floating) group.add(floor.mesh);
  // What grows on it.
  const solid = stage.pieces.flatMap(expandPiece).filter((p) => p.center[1] - p.size[1] / 2 < 0.3 && p.size[1] > 0.02 && Math.abs(p.center[0]) < s.size[0] / 2 && Math.abs(p.center[2]) < s.size[1] / 2);
  const covered = (x: number, z: number) => solid.some((p) => {
    const dx = x - p.center[0], dz = z - p.center[2], c = Math.cos(p.turn), n = Math.sin(p.turn);
    return Math.abs(dx * c - dz * n) < p.size[0] / 2 + 0.05 && Math.abs(dx * n + dz * c) < p.size[2] / 2 + 0.05;
  }) || stage.decor!.waters.some((w) => Math.abs(x - w.at[0]) < Math.max(...w.size) / 2 && Math.abs(z - w.at[2]) < Math.max(...w.size) / 2);
  const grown = s.ground === 'grass' ? meadow(s.size, s.groundColor, covered, { per: 26, high: 0.13, seed: s.seed }) : s.ground === 'needles' ? meadow(s.size, 0x5d6b34, covered, { per: 11, high: 0.2, seed: s.seed, patchy: 0.42 }) : null;
  if (grown) group.add(grown.mesh);

  // Lightning: a cold light from somewhere behind the clouds, and thunder a little later.
  const bolt = storm ? new THREE.DirectionalLight(0xa8c8ff, 0) : null, strike = { wait: 6, left: 0, second: 0 };
  if (bolt) {
    bolt.position.set(-9, 20, -14);
    group.add(bolt, bolt.target);
  }
  let rocked = 0, told = false;
  let rain: THREE.InstancedMesh | null = null, drops: THREE.InstancedMesh | null = null, level = -1, clock = 0;
  const at = new THREE.Vector3();
  return {
    group,
    rock: (lean) => {
      rocked = lean;
      told = true;
    },
    thunder: null,
    jolt: extra.jolt,
    setQuality: (mirror, amount = 1) => {
      floor.setQuality(mirror);
      grown?.setDensity([0.32, 0.65, 1][amount]);
      if (!s.rain || amount === level) return;
      level = amount;
      for (const old of [rain, drops]) if (old) {
        group.remove(old);
        old.geometry.dispose();
        (old.material as THREE.Material).dispose();
        old.dispose();
      }
      const size = (s.size[0] * s.size[1]) / 320;
      rain = rainfall([600, 1700, 3400][amount]);
      drops = splashes(Math.round(Math.min(4000, [300, 1100, 2200][amount] * size)), [{ box: [-s.size[0] / 2, -s.size[1] / 2, s.size[0] / 2, s.size[1] / 2], height: 0 }]);
      group.add(rain, drops);
    },
    update(dt, bodies) {
      if (dt <= 0) return;
      clock += dt;
      extra.update(dt);
      if (far && stage.ride?.sway) {
        // In the film nobody says how far it leans, so it goes on by itself.
        if (!told) rocked = stage.ride.sway * Math.sin(clock * 0.62);
        told = false;
        far.rotation.set(Math.sin(clock * 0.41) * 0.012 * stage.ride.sway, 0, -rocked * (stage.floating ? 0.055 : 0.04));
      }
      if (bolt) {
        strike.wait -= dt;
        if (strike.wait <= 0) {
          strike.wait = 9 + Math.random() * 13;
          strike.left = 0.5;
          strike.second = 0.12 + Math.random() * 0.1;
          this.thunder?.(0.5 + Math.random() * 1.4);
        }
        strike.left = Math.max(0, strike.left - dt);
        const t = 0.5 - strike.left, k = strike.left > 0 ? Math.exp(-t * 16) + (t > strike.second ? Math.exp(-(t - strike.second) * 9) * 0.8 : 0) : 0;
        flash.value = k;
        bolt.intensity = k * 3.4;
      }
      grown?.tread(bodies);
      if (rushing) rushing.group.position.z = (clock * rushing.speed) % rushing.length;
      for (const t of strips) {
        const p = t.pivot.parent!.getWorldPosition(at);
        let want = Math.sin(clock * 1.3 + (p.x + p.z) * 5) * 0.03;
        for (const o of bodies) {
          const dx = o.x - p.x, dz = o.z - p.z, out = dx * t.nx + dz * t.nz, along = Math.abs(dx * t.nz - dz * t.nx);
          if (along < 0.34 && Math.abs(out) < 0.75) want += (Math.sin(o.facing) * t.nx + Math.cos(o.facing) * t.nz > 0 ? -1 : 1) * 1.15 * (1 - Math.abs(out) / 0.75) * Math.min(1, o.speed / 2 + 0.3);
        }
        t.speed += ((want - t.angle) * 70 - t.speed * 5.5) * dt;
        t.angle += t.speed * dt;
        t.pivot.rotation.x = t.angle;
      }
    },
    cutaway: (eye) => {
      const [w, d] = s.size, out = [eye.x > w / 2 - 0.1, eye.x < 0.1 - w / 2, eye.z > d / 2 - 0.1, eye.z < 0.1 - d / 2], high = eye.y > (open ? 4.6 : s.height - 0.3);
      for (const o of [...group.children, ...b.group.children, ...extra.group.children]) if (o.userData.where !== undefined) o.visible = o.userData.where === 'above' ? !high : !out[o.userData.where as number];
    },
    dispose: () => floor.dispose(),
  };
}

/** Everything in a level that is only there to be seen. */
export function buildLevelSet(stage: StageData): BarSet {
  const shell = buildShell(stage), parts = buildDressing(stage.decor!, stage.zips, stage.decor!.shell.prints);
  const group = new THREE.Group();
  group.add(shell.group, parts.group);
  return {
    group,
    spill: () => {},
    rock: shell.rock,
    onThunder: (tell) => void (shell.thunder = tell),
    jolt: (x, z, power) => {
      shell.jolt(x, z, power);
      parts.jolt(x, z, power);
    },
    setQuality: shell.setQuality,
    update: (dt, bodies) => {
      shell.update(dt, bodies);
      parts.update(dt);
    },
  };
}
