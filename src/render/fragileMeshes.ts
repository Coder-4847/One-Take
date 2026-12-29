import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Fragile } from '../world/breakables';
import { paint } from './stageMesh';
import { seededRandom } from '../core/math';
import type { PanelLook } from '../world/stageTypes';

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

/** A panel stands on y = 0, x along it. `whole` is how it looks before, `left` what stays in the frame. */
function panel(f: Fragile): { whole: THREE.BufferGeometry; pane?: THREE.BufferGeometry; left: THREE.BufferGeometry } {
  const [w, h, d] = f.size!, c = f.color, random = seededRandom(f.index * 37 + 5), box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, hue: number, lean = 0) => plain(new THREE.BoxGeometry(sx, sy, sz).rotateZ(lean).translate(x, y + sy / 2, z), hue);
  const tone = (hue: number, by: number) => new THREE.Color(hue).offsetHSL(0, 0, by).getHex();
  const whole: THREE.BufferGeometry[] = [], left: THREE.BufferGeometry[] = [];
  /** Three sides of something torn off. */
  const spike = (x: number, y: number, sx: number, sy: number, sz: number, hue: number, up = 1) => plain(new THREE.CylinderGeometry(0.001, 1, 1, 4).rotateY(Math.PI / 4).scale(sx * 0.7, up * sy, sz * 0.7).translate(x, y + (up * sy) / 2, 0), hue);
  if (f.look === 'glass') {
    for (const s of [-1, 1]) (whole.push(box(s * (w / 2 - 0.02), 0, 0, 0.04, h, d, 0xc9cdc9)), left.push(box(s * (w / 2 - 0.02), 0, 0, 0.04, h, d, 0xc9cdc9)));
    for (const y of [0, h - 0.04]) (whole.push(box(0, y, 0, w, 0.04, d, 0xc9cdc9)), left.push(box(0, y, 0, w, 0.04, d, 0xc9cdc9)));
    whole.push(box(w / 2 - 0.09, h * 0.42, d / 2, 0.03, 0.3, 0.03, 0x59646a));
    for (let i = 0; i < 9; i++) left.push(spike(-w / 2 + ((i + 0.5) * w) / 9, 0.03, w / 10, 0.05 + random() * 0.2, 0.012, 0xb8d4d8), spike(-w / 2 + ((i + 0.5) * w) / 9, h - 0.03, w / 10, 0.05 + random() * 0.26, 0.012, 0xb8d4d8, -1));
    return { whole: mergeGeometries(whole), pane: new THREE.BoxGeometry(w - 0.08, h - 0.08, 0.012).translate(0, h / 2, 0), left: mergeGeometries(left) };
  }
  if (f.look === 'paper') {
    for (const s of [-1, 1]) (whole.push(box(s * (w / 2 - 0.025), 0, 0, 0.05, h, d * 0.6, 0x4d2e22)), left.push(box(s * (w / 2 - 0.025), 0, 0, 0.05, h, d * 0.6, 0x4d2e22)));
    whole.push(box(0, 0, 0, w, 0.3, d * 0.5, 0x5a3a28));
    left.push(box(0, 0, 0, w, 0.3, d * 0.5, 0x5a3a28));
    for (let i = 1; i < 4; i++) whole.push(box(-w / 2 + (i * w) / 4, 0.3, 0, 0.018, h - 0.3, 0.03, 0x4d2e22));
    for (let y = 0.3; y < h; y += 0.32) whole.push(box(0, y, 0, w, 0.018, 0.03, 0x4d2e22));
    whole.push(box(0, 0.3, 0, w - 0.05, h - 0.32, 0.008, 0xf0dfb4));
    for (let i = 0; i < 6; i++) left.push(spike(-w / 2 + ((i + 0.5) * w) / 6, h, w / 6, 0.1 + random() * 0.4, 0.008, 0xe8d6ac, -1));
    return { whole: mergeGeometries(whole), left: mergeGeometries(left) };
  }
  if (f.look === 'plaster') {
    // A papered wall on thin studs.
    const n = Math.max(3, Math.round(w / 0.26));
    for (let i = 0; i < n; i++) whole.push(box(-w / 2 + ((i + 0.5) * w) / n, 0, 0, w / n - 0.002, h, d, tone(c, i % 2 ? -0.045 : 0.01)));
    whole.push(box(0, 0, 0, w, 0.14, d + 0.04, 0xe6dfcf), box(0, 0.92, 0, w, 0.06, d + 0.03, 0xe6dfcf));
    left.push(box(0, 0, 0, w, 0.14, d + 0.04, 0xe6dfcf));
    for (let i = 0; i < n * 2; i++) left.push(spike(-w / 2 + ((i + 0.5) * w) / n / 2, 0.1, w / n / 2, 0.08 + random() * 0.34, d, tone(c, -0.05)), spike(-w / 2 + ((i + 0.5) * w) / n / 2, h, w / n / 2, 0.06 + random() * 0.36, d, tone(c, 0.02), -1));
    for (const s of [-0.5, 0.5]) left.push(box(s * w * 0.5, 0, 0, 0.05, h, 0.05, 0xb89a68));
    return { whole: mergeGeometries(whole), left: mergeGeometries(left) };
  }
  if (f.look === 'door') {
    whole.push(box(0, 0, 0, w, h, d * 0.55, c));
    for (const [y, k] of [[0.18, 0.36], [0.62, 0.28]]) for (const s of [-1, 1]) for (const z of [-1, 1]) whole.push(box(s * w * 0.22, h * y, z * d * 0.29, w * 0.32, h * k, 0.02, tone(c, 0.05)));
    for (const z of [-1, 1]) whole.push(plain(new THREE.IcosahedronGeometry(0.035, 1).translate(w * 0.4, h * 0.46, z * (d * 0.3 + 0.04)), 0xc99a3f));
    for (const y of [0.24, 0.78]) left.push(box(-w / 2 + 0.05, h * y, 0, 0.12, 0.2, d * 0.5, c), spike(-w / 2 + 0.05, h * y + 0.2, 0.1, 0.14, d * 0.4, tone(c, 0.1)));
    return { whole: mergeGeometries(whole), left: mergeGeometries(left) };
  }
  const pickets = f.look === 'pickets', wide = pickets ? 0.09 : 0.15, n = Math.max(3, Math.round(w / (pickets ? 0.17 : 0.162)));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n, hue = tone(c, (random() - 0.5) * 0.09), high = h - (pickets ? 0.06 : random() * 0.03);
    whole.push(box(x, 0.04, 0.02, wide, high - 0.04, 0.026, hue));
    if (pickets) whole.push(spike(x, high, 0.09, 0.07, 0.026, hue));
    if (random() < 0.8) {
      const stub = 0.1 + random() * 0.3;
      left.push(box(x, 0.02, 0.02, wide, stub, 0.026, hue), spike(x - wide * 0.2, stub, wide * 0.5, 0.1 + random() * 0.14, 0.026, tone(hue, 0.08)));
    }
  }
  for (const y of pickets ? [0.26, 0.78] : [0.3, h * 0.55, h - 0.3]) whole.push(box(0, y, -0.02, w, 0.08, 0.045, tone(c, -0.07)));
  left.push(box(-w * 0.4, 0.3, -0.02, w * 0.2, 0.08, 0.045, tone(c, -0.07)), box(w * 0.42, 0.24, -0.02, w * 0.16, 0.08, 0.045, tone(c, -0.07), 0.3));
  return { whole: mergeGeometries(whole), left: mergeGeometries(left) };
}

interface Plank { mesh: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3; rest: number; still: boolean }

/** Draws what can break: small things as instances, tables one by one, and the planks they turn into. */
export class FragileMeshes {
  readonly group = new THREE.Group();
  private readonly small: { mesh: THREE.InstancedMesh; ids: number[] }[] = [];
  private readonly tables = new Map<number, THREE.Mesh>();
  private readonly planks: Plank[] = [];
  private readonly panels = new Map<number, { whole: THREE.Group; left: THREE.Mesh }>();
  /** Pieces for each kind of panel, used over and over. */
  private readonly bits = new Map<PanelLook, { list: Plank[]; next: number }>();
  private readonly wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true });
  private next = 0;
  /** How many of the planks belong to tables. They come first. */
  private boards = 0;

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
    const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    const clear = new THREE.MeshStandardMaterial({ color: 0xa8c8cc, transparent: true, opacity: 0.24, roughness: 0.04, metalness: 0.5, side: THREE.DoubleSide, depthWrite: false });
    for (const f of list) if (f.kind === 'panel') {
      const g = panel(f), whole = new THREE.Group(), body = new THREE.Mesh(g.whole, matte), left = new THREE.Mesh(g.left, matte);
      body.castShadow = body.receiveShadow = left.castShadow = left.receiveShadow = true;
      whole.add(body);
      if (g.pane) whole.add(new THREE.Mesh(g.pane, clear));
      for (const o of [whole, left]) {
        o.position.set(...f.at);
        o.rotation.y = ((f.turn ?? 0) * Math.PI) / 180;
        this.group.add(o);
      }
      this.panels.set(f.index, { whole, left });
      const look = f.look ?? 'boards';
      if (this.bits.has(look)) continue;
      const make = (i: number): THREE.BufferGeometry => {
        const r = (k: number) => 0.7 + ((i * 7 + k * 5) % 9) * 0.08;
        if (look === 'glass' || look === 'paper') return plain(new THREE.CylinderGeometry(0.13 * r(1), 0.13 * r(1), look === 'glass' ? 0.008 : 0.004, 3).scale(1, 1, r(2)), look === 'glass' ? 0xcfe4e6 : 0xf0dfb4);
        if (look === 'plaster') return plain(new THREE.CylinderGeometry(0.16 * r(1), 0.2 * r(2), 0.05, 5), i % 2 ? f.color : 0xd8d4ca);
        const pickets = look === 'pickets';
        return plain(new THREE.BoxGeometry(pickets ? 0.09 : look === 'door' ? 0.24 : 0.14, 0.028, (look === 'door' ? 0.6 : 0.5) * r(3)), i % 4 === 3 ? new THREE.Color(f.color).offsetHSL(0, 0, -0.08).getHex() : f.color);
      };
      this.bits.set(look, { next: 0, list: Array.from({ length: 26 }, (_, i) => {
        const mesh = new THREE.Mesh(make(i), look === 'glass' ? new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.4, flatShading: true }) : matte);
        mesh.castShadow = look !== 'glass';
        mesh.receiveShadow = true;
        mesh.visible = false;
        this.group.add(mesh);
        const p: Plank = { mesh, v: new THREE.Vector3(), spin: new THREE.Vector3(), rest: 0.016, still: true };
        this.planks.push(p);
        return p;
      }) });
    }
    this.boards = planks;
    const board = mergeGeometries([plain(new THREE.BoxGeometry(0.2, 0.045, 0.72), 0x6b3d26)]), leg = plain(new THREE.BoxGeometry(0.065, 0.065, 0.62), 0x3a2119);
    for (let i = 0; i < planks; i++) {
      const mesh = new THREE.Mesh(i % 3 === 2 ? leg : board, this.wood);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.visible = false;
      this.planks.splice(i, 0, { mesh, v: new THREE.Vector3(), spin: new THREE.Vector3(), rest: i % 3 === 2 ? 0.035 : 0.025, still: true });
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
    for (const [id, { whole, left }] of this.panels) {
      const f = this.list[id];
      whole.visible = !f.broken;
      left.visible = f.broken;
      // Hit once, it hangs crooked.
      const hurt = f.kind === 'panel' && f.left === 1 && (f.look ?? 'boards') !== 'glass' && f.look !== 'paper';
      whole.rotation.set(hurt ? 0.05 : 0, ((f.turn ?? 0) * Math.PI) / 180, hurt ? 0.022 : 0, 'YXZ');
    }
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
      const p = this.planks[this.next++ % this.boards], leg = i % 3 === 2;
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

  /** A panel flies apart, away from whoever went through it. */
  shatter(f: Fragile, angle: number) {
    const [w, h] = f.size!, a = ((f.turn ?? 0) * Math.PI) / 180, bits = this.bits.get(f.look ?? 'boards')!, glass = f.look === 'glass' || f.look === 'paper';
    for (let i = 0; i < 13; i++) {
      const p = bits.list[bits.next++ % bits.list.length], x = (((i % 5) + Math.random()) / 5 - 0.5) * w, y = ((Math.floor(i / 5) + Math.random()) / 3) * h;
      p.mesh.visible = true;
      p.still = false;
      p.mesh.position.set(f.at[0] + Math.cos(a) * x, f.at[1] + y, f.at[2] - Math.sin(a) * x);
      p.mesh.rotation.set(Math.PI / 2 + (Math.random() - 0.5), a, Math.random() * 0.6, 'YXZ');
      const speed = (glass ? 1.6 : 2.4) + Math.random() * 2.6;
      p.v.set(Math.sin(angle) * speed + (Math.random() - 0.5) * 1.4, 0.4 + Math.random() * 2.2, Math.cos(angle) * speed + (Math.random() - 0.5) * 1.4);
      p.spin.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 16);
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
