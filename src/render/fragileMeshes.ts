import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Fragile } from '../world/breakables';
import { paint } from './stageMesh';

const plain = (g: THREE.BufferGeometry, color: number, patch = 6) => {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  return paint(n, color, 0.05, false, patch);
};
const turned = (points: [number, number][], sides = 10) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides);

const SHAPES = {
  bowl: () => turned([[0.001, 0.012], [0.04, 0.012], [0.045, 0], [0.05, 0.015], [0.085, 0.05], [0.1, 0.082], [0.094, 0.082], [0.075, 0.05], [0.001, 0.045]], 12),
  bottle: () => turned([[0.001, 0], [0.036, 0], [0.036, 0.15], [0.03, 0.185], [0.014, 0.215], [0.014, 0.27], [0.001, 0.27]], 9),
  jar: () => turned([[0.001, 0], [0.042, 0], [0.046, 0.05], [0.04, 0.1], [0.044, 0.105], [0.044, 0.13], [0.001, 0.13]], 9),
};

function table([w, h, l]: [number, number, number], color: number) {
  const parts = [plain(new THREE.BoxGeometry(w, 0.05, l, 2, 1, 4).translate(0, h - 0.025, 0), color)];
  parts.push(plain(new THREE.BoxGeometry(w - 0.1, 0.08, l - 0.1).translate(0, h - 0.09, 0), 0x3a2119));
  for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(plain(new THREE.BoxGeometry(0.07, h - 0.05, 0.07).translate(x * (w / 2 - 0.08), (h - 0.05) / 2, z * (l / 2 - 0.09)), 0x3a2119));
  return mergeGeometries(parts);
}

interface Plank { mesh: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3; rest: number; still: boolean }

/** Draws what can break: small things as instances, tables one by one, and the planks they turn into. */
export class FragileMeshes {
  readonly group = new THREE.Group();
  private readonly small: { mesh: THREE.InstancedMesh; ids: number[] }[] = [];
  private readonly tables = new Map<number, THREE.Mesh>();
  private readonly planks: Plank[] = [];
  private readonly wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true });
  private next = 0;

  constructor(private readonly list: readonly Fragile[], planks = 36) {
    const glaze = new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.05, flatShading: true });
    for (const kind of ['bowl', 'bottle', 'jar'] as const) {
      const ids = list.filter((f) => f.kind === kind).map((f) => f.index);
      if (!ids.length) continue;
      const g = SHAPES[kind]();
      const mesh = new THREE.InstancedMesh(g.toNonIndexed(), glaze, ids.length);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      ids.forEach((id, i) => mesh.setColorAt(i, new THREE.Color(list[id].color)));
      this.small.push({ mesh, ids });
      this.group.add(mesh);
    }
    for (const f of list) if (f.kind === 'table') {
      const mesh = new THREE.Mesh(table(f.size!, f.color), this.wood);
      mesh.position.set(...f.at);
      mesh.castShadow = mesh.receiveShadow = true;
      this.tables.set(f.index, mesh);
      this.group.add(mesh);
    }
    const board = mergeGeometries([plain(new THREE.BoxGeometry(0.2, 0.045, 0.72), 0x6b3d26)]), leg = plain(new THREE.BoxGeometry(0.065, 0.065, 0.62), 0x3a2119);
    for (let i = 0; i < planks; i++) {
      const mesh = new THREE.Mesh(i % 3 === 2 ? leg : board, this.wood);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.visible = false;
      this.planks.push({ mesh, v: new THREE.Vector3(), spin: new THREE.Vector3(), rest: i % 3 === 2 ? 0.035 : 0.025, still: true });
      this.group.add(mesh);
    }
    this.refresh();
  }

  /** Shows what is whole and hides what is not. */
  refresh() {
    const m = new THREE.Matrix4(), gone = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { mesh, ids } of this.small) {
      ids.forEach((id, i) => {
        const f = this.list[id];
        mesh.setMatrixAt(i, f.broken ? gone : m.makeRotationY(id * 1.7).setPosition(...f.at));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const [id, mesh] of this.tables) mesh.visible = !this.list[id].broken;
  }

  reset() {
    for (const p of this.planks) {
      p.mesh.visible = false;
      p.still = true;
    }
    this.refresh();
  }

  /** A table comes apart around whoever went through it. */
  splinter(f: Fragile, angle: number) {
    const [w, h, l] = f.size!;
    for (let i = 0; i < 9; i++) {
      const p = this.planks[this.next++ % this.planks.length], leg = i % 3 === 2;
      p.mesh.visible = true;
      p.still = false;
      p.mesh.position.set(f.at[0] + ((i % 3) - 1) * w * 0.32, leg ? h * 0.5 : h, f.at[2] + (Math.floor(i / 3) - 1) * l * 0.32);
      p.mesh.rotation.set(Math.random() * 0.4, Math.random() * 0.5, Math.random() * 0.4);
      const out = Math.atan2(p.mesh.position.x - f.at[0], p.mesh.position.z - f.at[2]);
      const speed = 0.7 + Math.random() * 1.6;
      p.v.set(Math.sin(angle) * 1.3 + Math.sin(out) * speed, 1.2 + Math.random() * 2.4, Math.cos(angle) * 1.3 + Math.cos(out) * speed);
      p.spin.set((Math.random() - 0.5) * 13, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 13);
    }
  }

  update(dt: number, limit: { x: number; z: number }) {
    for (const p of this.planks) {
      if (p.still || dt <= 0) continue;
      const { position: at, rotation: r } = p.mesh;
      p.v.y -= 15 * dt;
      at.addScaledVector(p.v, dt);
      at.x = THREE.MathUtils.clamp(at.x, -limit.x + 0.3, limit.x - 0.3);
      at.z = THREE.MathUtils.clamp(at.z, -limit.z + 0.3, limit.z - 0.3);
      r.x += p.spin.x * dt;
      r.y += p.spin.y * dt;
      r.z += p.spin.z * dt;
      if (at.y > p.rest) continue;
      at.y = p.rest;
      if (Math.abs(p.v.y) > 1.1) {
        p.v.multiplyScalar(0.45);
        p.v.y = Math.abs(p.v.y) * 0.6;
        p.spin.multiplyScalar(0.5);
        continue;
      }
      // Slides to a stop, turning flat.
      p.v.y = 0;
      p.v.multiplyScalar(Math.pow(0.5, dt / 0.09));
      p.spin.multiplyScalar(Math.pow(0.5, dt / 0.05));
      const flat = (a: number) => a + (Math.round(a / Math.PI) * Math.PI - a) * Math.min(1, dt * 14);
      r.x = flat(r.x);
      r.z = flat(r.z);
      const off = Math.abs(Math.sin(r.x)) + Math.abs(Math.sin(r.z));
      at.y = p.rest + off * 0.12;
      if (p.v.lengthSq() < 0.002 && off < 0.02) p.still = true;
    }
  }
}
