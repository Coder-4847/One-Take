import * as THREE from 'three/webgpu';
import { paint } from '../render/stageMesh';

/** One cross-section: height, half width, half depth, and how far it is pushed forward. */
export type Ring = [y: number, rx: number, rz: number, z?: number];

/** Skins a stack of cross-sections into a closed, faceted shape. */
export function loft(rings: Ring[], sides: number, color: number, variation = 0.035): THREE.BufferGeometry {
  const at = ([y, rx, rz, z = 0]: Ring, i: number) => {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    return [Math.sin(a) * rx, y, Math.cos(a) * rz + z];
  };
  const out: number[] = [];
  const sorted = [...rings].sort((a, b) => a[0] - b[0]);
  for (let r = 0; r < sorted.length - 1; r++) {
    for (let i = 0; i < sides; i++) {
      const a = at(sorted[r], i), b = at(sorted[r], i + 1), c = at(sorted[r + 1], i), d = at(sorted[r + 1], i + 1);
      out.push(...a, ...b, ...d, ...a, ...d, ...c);
    }
  }
  const cap = (ring: Ring, up: boolean) => {
    const mid = [0, ring[0], ring[3] ?? 0];
    for (let i = 0; i < sides; i++) {
      const a = at(ring, i), b = at(ring, i + 1);
      out.push(...mid, ...(up ? a : b), ...(up ? b : a));
    }
  };
  cap(sorted[0], false);
  cap(sorted[sorted.length - 1], true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out), 3));
  g.computeVertexNormals();
  return paint(g, color, variation, false);
}
