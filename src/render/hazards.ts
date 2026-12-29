import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StageData } from '../world/stageTypes';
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

/** What lies in wait: iron jaws on the ground, and the beams that come along the line. */
export class Hazards {
  readonly group = new THREE.Group();
  private readonly traps: { jaws: THREE.Mesh[]; shut: boolean; k: number }[];
  private readonly gantry: THREE.Group | null = null;
  private readonly lamps: THREE.PointLight[] = [];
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
  reset() {
    this.send(-999);
    for (const t of this.traps) t.shut = false;
  }
  update(dt: number) {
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
