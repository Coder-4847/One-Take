import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Item } from '../combat/items';
import type { Fighter } from '../combat/fighter';
import { WEAPONS, type WeaponKind } from '../combat/weapons';
import { smooth } from '../core/math';
import { paint } from './stageMesh';

const C = { steel: 0x4b5259, dark: 0x25282c, grip: 0x1d1f21, wood: 0x7d4a2a, brass: 0xc99a3f, glass: 0x3f7a4c, label: 0xd8c9a3, red: 0xb8452b };

type V = [number, number, number];
/** A box from its centre and size, optionally tapered toward the front and tilted, in degrees. */
const box = (size: V, at: V, color: number, tilt = 0, taper = 1) => {
  const g = new THREE.BoxGeometry(...size).toNonIndexed();
  const p = g.getAttribute('position');
  if (taper !== 1) for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setXY(i, p.getX(i) * taper, p.getY(i) * taper);
  g.rotateX((tilt * Math.PI) / 180).translate(...at).deleteAttribute('uv');
  g.computeVertexNormals();
  return paint(g, color, 0.05, false);
};
/** A round part along z. `rings` are [z, radius]. */
const round = (rings: [number, number][], x: number, y: number, color: number, sides = 7) => {
  const g = new THREE.LatheGeometry(rings.map(([z, r]) => new THREE.Vector2(r, z)), sides).toNonIndexed();
  g.rotateX(Math.PI / 2).translate(x, y, 0).deleteAttribute('uv');
  g.computeVertexNormals();
  return paint(g, color, 0.05, false);
};

/** The grip is at the origin, the barrel runs along +z and up is +y. */
const MODELS: Record<WeaponKind, () => THREE.BufferGeometry[]> = {
  pistol: () => [
    box([0.028, 0.1, 0.045], [0, -0.012, -0.006], C.grip, 14),
    box([0.03, 0.022, 0.17], [0, 0.036, 0.07], C.dark),
    box([0.031, 0.034, 0.2], [0, 0.06, 0.065], C.steel, 0, 0.92),
    box([0.012, 0.01, 0.055], [0, 0.0, 0.05], C.dark),
    box([0.008, 0.032, 0.008], [0, 0.014, 0.076], C.dark),
    box([0.006, 0.01, 0.01], [0, 0.082, 0.15], C.red),
    box([0.022, 0.01, 0.01], [0, 0.081, -0.025], C.dark),
    round([[0.16, 0.0001], [0.16, 0.009], [0.172, 0.009], [0.172, 0.0001]], 0, 0.06, C.dark),
  ],
  smg: () => [
    box([0.03, 0.1, 0.042], [0, -0.012, -0.004], C.grip, 12),
    box([0.042, 0.062, 0.25], [0, 0.056, 0.05], C.dark),
    box([0.036, 0.016, 0.22], [0, 0.095, 0.04], C.steel),
    box([0.024, 0.17, 0.034], [0, -0.055, 0.115], C.steel, -9),
    round([[0.17, 0.0001], [0.17, 0.014], [0.24, 0.014], [0.24, 0.018], [0.27, 0.018], [0.27, 0.0001]], 0, 0.058, C.steel),
    box([0.012, 0.012, 0.17], [0, 0.078, -0.13], C.steel),
    box([0.026, 0.085, 0.016], [0, 0.042, -0.215], C.dark),
    box([0.044, 0.01, 0.05], [0, 0.058, 0.1], C.red),
  ],
  shotgun: () => [
    box([0.034, 0.095, 0.048], [0, -0.012, -0.018], C.wood, 24),
    box([0.044, 0.07, 0.21], [0, 0.045, 0.05], C.steel),
    box([0.04, 0.062, 0.2], [0, 0.012, -0.16], C.wood, 11),
    box([0.044, 0.105, 0.05], [0, -0.012, -0.265], C.wood, 6),
    box([0.046, 0.11, 0.012], [0, -0.014, -0.294], C.grip, 6),
    round([[0.14, 0.0001], [0.14, 0.015], [0.55, 0.015], [0.55, 0.0001]], 0, 0.062, C.dark),
    round([[0.14, 0.0001], [0.14, 0.013], [0.47, 0.013], [0.47, 0.0001]], 0, 0.028, C.steel),
    round([[0.21, 0.0001], [0.21, 0.026], [0.24, 0.03], [0.35, 0.03], [0.38, 0.026], [0.38, 0.0001]], 0, 0.03, C.wood, 8),
    box([0.007, 0.012, 0.012], [0, 0.083, 0.53], C.brass),
  ],
  bottle: () => [
    round([[-0.05, 0.0001], [-0.05, 0.013], [0.03, 0.0135], [0.07, 0.034], [0.09, 0.036], [0.2, 0.036], [0.205, 0.0001]], 0, 0, C.glass, 9),
    round([[0.1, 0.0365], [0.1, 0.0375], [0.17, 0.0375], [0.17, 0.0365]], 0, 0, C.label, 9),
    round([[-0.062, 0.0001], [-0.062, 0.0145], [-0.046, 0.0145], [-0.046, 0.0001]], 0, 0, C.brass, 7),
  ],
};

/** From weapon space into the right hand: the barrel follows the forearm, the grip sits in the fist. */
const IN_HAND = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0.018, -0.088, 0.004);
const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();

/** Draws every weapon, wherever the fight says it is. */
export class WeaponMeshes {
  readonly group = new THREE.Group();
  private readonly geometry = new Map<WeaponKind, THREE.BufferGeometry>();
  private readonly meshes = new Map<Item, THREE.Mesh>();
  private readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.48, metalness: 0.25 });

  constructor() {
    for (const kind of Object.keys(MODELS) as WeaponKind[]) this.geometry.set(kind, mergeGeometries(MODELS[kind]()));
  }

  update(items: readonly Item[], alpha: number, visible: (owner: Fighter) => boolean) {
    for (const [item, mesh] of this.meshes) {
      if (items.includes(item)) continue;
      this.group.remove(mesh);
      this.meshes.delete(item);
    }
    for (const item of items) {
      let mesh = this.meshes.get(item);
      if (!mesh) {
        mesh = new THREE.Mesh(this.geometry.get(item.kind), this.material);
        mesh.castShadow = mesh.receiveShadow = true;
        this.meshes.set(item, mesh);
        this.group.add(mesh);
      }
      mesh.visible = !item.gone && (!item.owner || visible(item.owner));
      if (!mesh.visible) continue;
      if (!item.owner) {
        mesh.position.lerpVectors(item.last, item.p, alpha);
        mesh.quaternion.slerpQuaternions(item.lastQ, item.q, alpha);
        continue;
      }
      const hand = item.owner.animator.rig.joints.handR.bone;
      hand.updateWorldMatrix(true, false);
      matrix.multiplyMatrices(hand.matrixWorld, IN_HAND).decompose(p, q, s);
      const k = smooth(item.join);
      mesh.position.lerpVectors(item.fromP, p, k);
      mesh.position.y += Math.sin(Math.PI * k) * 0.1;
      mesh.quaternion.slerpQuaternions(item.fromQ, q, k);
    }
  }

  /** Tip of the barrel in the world, as last drawn. */
  muzzle(item: Item, out = new THREE.Vector3()) {
    const mesh = this.meshes.get(item);
    const w = WEAPONS[item.kind];
    out.set(0, w.bore + 0.012, w.muzzle + 0.02);
    if (!mesh) return out.copy(item.p);
    mesh.updateWorldMatrix(true, false);
    return mesh.localToWorld(out);
  }
}
