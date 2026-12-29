import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CRANE, hangs, swung } from '../combat/cranes';
import { DEG } from '../core/math';
import { shade } from '../level/kit';
import type { LoadSpot, StageData } from '../world/stageTypes';
import { box, flat } from './barSet';
import { paint } from './stageMesh';

const IRON = 0x4d4f4c, RUST = 0x6e4630;

/** One half of a trap: an arch of teeth, hinged along x. */
function jaw(s: 1 | -1) {
  const parts: THREE.BufferGeometry[] = [], r = 0.24;
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI, x = Math.cos(a) * r, z = Math.sin(a) * r * s;
    if (i < 8) {
      const b = ((i + 0.5) / 8) * Math.PI;
      parts.push(paint(flat(new THREE.BoxGeometry(0.1, 0.022, 0.022).rotateY(-(b + Math.PI / 2) * s).translate(Math.cos(b) * r, 0, Math.sin(b) * r * s)), RUST, 0.08, false));
    }
    if (i > 0 && i < 8) parts.push(paint(flat(new THREE.ConeGeometry(0.014, 0.062, 4).translate(0, 0.036, 0).translate(x, 0, z)), 0xb8b6ac, 0.04, false));
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

const joined = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
const rod = (a: THREE.Vector3Like, b: THREE.Vector3Like, r: number, hue: number, sides = 6) => {
  const from = new THREE.Vector3().copy(a), to = new THREE.Vector3().copy(b), l = from.distanceTo(to);
  return paint(flat(new THREE.CylinderGeometry(r, r, l, sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate(...from.lerp(to, 0.5).toArray())), hue, 0.04, false);
};
/** So high above the floor is the end of the cable. */
const TOP = 13;

/** One load with its slings and its hook. It lies across the lane, its foot at the origin. */
function cargo({ size: [w, h], look, color }: LoadSpot) {
  const parts: THREE.BufferGeometry[] = [], d = CRANE.depth, hook = h + 1.7;
  if (look === 'container') {
    parts.push(box([0, h / 2, 0], [w - 0.1, h - 0.06, d - 0.1], shade(color, -0.2), 0.05));
    for (const s of [-1, 1]) {
      for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += 0.3) parts.push(box([x, h / 2, s * (d / 2 - 0.03)], [0.16, h - 0.26, 0.05], color, 0.04));
      for (let z = -d / 2 + 0.2; z < d / 2 - 0.1; z += 0.3) parts.push(box([s * (w / 2 - 0.03), h / 2, z], [0.05, h - 0.26, 0.16], color, 0.04));
      for (const y of [0.07, h - 0.07]) parts.push(box([0, y, s * (d / 2 - 0.03)], [w, 0.14, 0.08], shade(color, -0.36), 0.03), box([s * (w / 2 - 0.03), y, 0], [0.08, 0.14, d], shade(color, -0.36), 0.03));
      for (const z of [-1, 1]) parts.push(box([s * (w / 2 - 0.05), h / 2, z * (d / 2 - 0.05)], [0.12, h, 0.12], shade(color, -0.36), 0.03));
      // Black and yellow on the edges that hit you.
      for (let i = 0; i < 10; i++) parts.push(box([-w / 2 + ((i + 0.5) * w) / 10, 0.07, s * (d / 2 + 0.02)], [w / 10, 0.14, 0.02], i % 2 ? 0x15181a : 0xe0a828, 0.02));
    }
  } else if (look === 'crates') {
    const n = Math.max(2, Math.round(w / 0.8)), m = Math.max(2, Math.round(h / 0.75));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (let k = 0; k < 3; k++) {
      const at = [-w / 2 + ((i + 0.5) * w) / n, ((j + 0.5) * h) / m, -d / 2 + ((k + 0.5) * d) / 3] as const, size = [w / n - 0.04, h / m - 0.03, d / 3 - 0.04] as const, hue = shade(0x9a6f42, (((i * 7 + j * 5 + k * 3) % 5) - 2) * 0.09);
      parts.push(box([...at], [...size], hue, 0.08));
      for (const y of [-0.4, 0.4]) parts.push(box([at[0], at[1] + y * size[1], at[2]], [size[0] + 0.03, 0.07, size[2] + 0.03], shade(hue, -0.25), 0.05));
    }
    // The net round them.
    for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 6) for (const s of [-1, 1]) parts.push(rod({ x, y: 0, z: s * (d / 2 + 0.03) }, { x, y: h + 0.02, z: s * (d / 2 + 0.03) }, 0.016, 0xc9b27a, 4));
    for (let y = 0.05; y <= h + 0.01; y += h / 5) for (const s of [-1, 1]) parts.push(rod({ x: -w / 2, y, z: s * (d / 2 + 0.03) }, { x: w / 2, y, z: s * (d / 2 + 0.03) }, 0.016, 0xc9b27a, 4), rod({ x: s * (w / 2 + 0.03), y, z: -d / 2 }, { x: s * (w / 2 + 0.03), y, z: d / 2 }, 0.016, 0xc9b27a, 4));
  } else {
    const r = 0.19, n = Math.max(2, Math.floor(w / (r * 2))), rows = Math.max(1, Math.floor(h / (r * 1.75)));
    for (let j = 0; j < rows; j++) for (let i = 0; i < n - (j % 2); i++) {
      const x = -((n - 1 - (j % 2)) * r) + i * r * 2, y = r + j * r * 1.72, l = d / 2 + 0.2 + ((i * 3 + j) % 4) * 0.07;
      parts.push(rod({ x, y, z: -l }, { x, y, z: l }, r, shade(0x7f8b8f, (((i + j * 2) % 3) - 1) * 0.12), 14));
      for (const s of [-1, 1]) parts.push(rod({ x, y, z: s * l }, { x, y, z: s * (l + 0.006) }, r * 0.8, 0x101416, 12));
    }
    for (const z of [-d * 0.3, d * 0.3]) parts.push(box([0, h / 2, z], [w + 0.03, h + 0.04, 0.07], 0xd8641c, 0.04));
  }
  // Slings, the hook block and the cables.
  for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(rod({ x: x * (w / 2 - 0.12), y: h, z: z * (d / 2 - 0.12) }, { x: 0, y: hook, z: 0 }, 0.026, 0x2b3236));
  parts.push(box([0, hook + 0.44, 0], [0.4, 0.62, 0.26], 0xe0a828, 0.04), box([0, hook + 0.44, 0], [0.42, 0.12, 0.28], 0x15181a, 0.02));
  parts.push(paint(flat(new THREE.TorusGeometry(0.13, 0.04, 6, 14, 4.6).rotateZ(-0.8).translate(0, hook + 0.04, 0)), 0x9aa6aa, 0.03, false));
  for (const x of [-0.1, 0.1]) parts.push(rod({ x, y: hook + 0.7, z: 0 }, { x, y: TOP, z: 0 }, 0.022, 0x20262a));
  return joined(parts);
}

/** What lies in wait: iron jaws on the ground, beams that come along the line, and loads that swing from a crane. */
export class Hazards {
  readonly group = new THREE.Group();
  private readonly traps: { jaws: THREE.Mesh[]; shut: boolean; k: number }[];
  private readonly gantry: THREE.Group | null = null;
  private readonly lamps: THREE.PointLight[] = [];
  private readonly loads: { spot: LoadSpot; swing: THREE.Group; lane: THREE.MeshBasicMaterial; lights: THREE.PointLight[]; s: number; side: number; k: number; warned: number }[];
  private clock = 0;
  private speed = 0;

  constructor(stage: StageData) {
    const iron = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.5, flatShading: true });
    const halves = stage.traps?.length ? [jaw(1), jaw(-1)] : [];
    const plate = stage.traps?.length ? mergeGeometries([
      box([0, 0.012, 0], [0.13, 0.016, 0.13], IRON, 0.05), box([0, 0.008, 0], [0.62, 0.014, 0.035], IRON, 0.05), box([0.34, 0.012, 0], [0.09, 0.02, 0.07], IRON, 0.05), box([-0.34, 0.012, 0], [0.09, 0.02, 0.07], IRON, 0.05),
      ...Array.from({ length: 6 }, (_, i) => box([0.42 + i * 0.045, 0.01, Math.sin(i * 1.4) * 0.03], [0.036, 0.012, 0.02], RUST, 0.1)),
    ].map((g) => (g.index ? g.toNonIndexed() : g))) : null;
    this.traps = (stage.traps ?? []).map((t, i) => {
      const g = new THREE.Group(), jaws = halves.map((h) => new THREE.Mesh(h, iron)), base = new THREE.Mesh(plate!, iron);
      for (const m of [...jaws, base]) m.castShadow = m.receiveShadow = true;
      for (const j of jaws) j.position.y = 0.02;
      g.add(base, ...jaws);
      g.position.set(t.at[0], t.at[1], t.at[2]);
      g.rotation.y = i * 1.9;
      this.group.add(g);
      return { jaws, shut: false, k: 0 };
    });
    const steel = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.55, flatShading: true });
    this.loads = (stage.loads ?? []).map((spot, i) => {
      const at = new THREE.Group(), swing = new THREE.Group(), [w, , l] = spot.size, side = i % 2 ? -1 : 1;
      at.position.set(...spot.at);
      at.rotation.y = spot.turn * DEG;
      const body = new THREE.Mesh(cargo(spot), steel);
      body.castShadow = body.receiveShadow = true;
      body.position.y = -TOP;
      swing.position.y = TOP;
      swing.add(body);
      // The lane lights up before anything comes through it.
      const lane = new THREE.MeshBasicMaterial({ color: 0xff3a12, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.2, l * 0.9).rotateX(-Math.PI / 2).translate(0, 0.014, 0), lane);
      const lights = [-1, 1].map((s) => {
        const light = new THREE.PointLight(0xff4a1c, 0, 9, 1.8);
        light.position.set(0, 1.4, s * l * 0.32);
        return light;
      });
      at.add(swing, floor, ...lights);
      this.group.add(at);
      return { spot, swing, lane, lights, s: side, side, k: 1, warned: 0 };
    });
    this.reset();
    if (stage.ride?.beams) {
      this.speed = stage.ride.speed;
      const g = (this.gantry = new THREE.Group()), wide = 4.6, parts: THREE.BufferGeometry[] = [];
      for (const y of [1.3, 1.92]) parts.push(box([0, y, 0], [wide * 2, 0.09, 0.3], IRON, 0.04));
      for (let i = 0; i < 14; i++) {
        const x = -wide + ((i + 0.5) * wide * 2) / 14;
        parts.push(paint(flat(new THREE.BoxGeometry(0.07, 0.86, 0.07).rotateZ(i % 2 ? 0.8 : -0.8).translate(x, 1.61, 0)), IRON, 0.04, false));
      }
      // Yellow and black, so it can be seen from far away.
      for (let i = 0; i < 18; i++) parts.push(box([-wide + ((i + 0.5) * wide * 2) / 18, 1.3, 0.17], [(wide * 2) / 18, 0.2, 0.03], i % 2 ? 0x161718 : 0xe0b02c, 0.02));
      for (const s of [-1, 1]) {
        parts.push(box([s * wide, -1.4, 0], [0.24, 6.8, 0.3], IRON, 0.05));
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8).translate(s * 1.9, 2.12, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.5, 0.25), fog: false }));
        const light = new THREE.PointLight(0xff3418, 26, 14, 1.8);
        light.position.set(s * 1.9, 2, 0.8);
        this.lamps.push(light);
        g.add(lamp, light);
      }
      const m = new THREE.Mesh(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.6, flatShading: true }));
      m.castShadow = true;
      g.add(m);
      g.position.z = -999;
      this.group.add(g);
    }
  }

  /** A beam is on its way from here. */
  send(z: number) {
    if (this.gantry) this.gantry.position.z = z;
  }
  shut(i: number, on = true) {
    if (this.traps[i]) this.traps[i].shut = on;
  }
  /** The horn has sounded: this lane is not a good place to stand. */
  warn(i: number) {
    if (this.loads[i]) this.loads[i].warned = CRANE.notice;
  }
  /** It is let go and swings to that side. */
  release(i: number, side: number) {
    if (this.loads[i]) Object.assign(this.loads[i], { side, k: 0, warned: 0 });
  }
  reset() {
    this.loads.forEach((l, i) => Object.assign(l, { side: i % 2 ? -1 : 1, k: 1, warned: 0 }));
    this.send(-999);
    for (const t of this.traps) t.shut = false;
  }
  update(dt: number) {
    this.clock += dt;
    this.loads.forEach((l, i) => {
      l.k = Math.min(1, l.k + dt / CRANE.swing);
      l.warned = Math.max(0, l.warned - dt);
      l.s = swung(l.side, l.k);
      const { along, up } = hangs(l.spot, l.s), high = TOP - up, still = l.k >= 1 ? 1 : 0;
      // It hangs on a long cable: where it is, and tilted the way the cable is.
      l.swing.rotation.x = -Math.atan2(along, high) * 0.8 + Math.sin(this.clock * 0.9 + i) * 0.012 * still;
      l.swing.rotation.z = Math.sin(this.clock * 0.7 + i * 2) * 0.012;
      const a = l.swing.rotation.x;
      l.swing.position.set(0, up + TOP * Math.cos(a), along + TOP * Math.sin(a));
      const on = l.warned > 0 ? (Math.sin(this.clock * 19) > -0.2 ? 1 : 0.25) : l.k < 1 ? 0.6 * (1 - l.k) : 0;
      l.lane.opacity = on * 0.34;
      for (const light of l.lights) light.intensity = on * 26;
    });
    if (this.gantry && this.gantry.position.z > -900) {
      this.gantry.position.z += this.speed * dt;
      if (this.gantry.position.z > 70) this.send(-999);
    }
    for (const t of this.traps) {
      t.k = t.shut ? Math.min(1, t.k + dt * 14) : 0;
      // Shut, both arches stand up and meet over the middle.
      t.jaws.forEach((j, i) => (j.rotation.x = (i ? 1 : -1) * t.k * 1.36));
    }
  }
}
