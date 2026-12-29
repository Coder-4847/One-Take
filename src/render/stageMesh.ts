import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Label, StageData, Surface } from '../world/stageTypes';
import { expandPiece, type Solid, wedgePoints } from '../world/stageGeometry';
import { clamp, lerp, seededRandom } from '../core/math';
import { surfaceMaterial } from './surfaces';

const random = seededRandom(2038);

function wedgeGeometry(size: [number, number, number]) {
  const p = wedgePoints(size);
  const faces = [
    [0, 1, 5], [0, 5, 4], // slope
    [3, 2, 4], [3, 4, 5], // back
    [2, 3, 1], [2, 1, 0], // bottom
    [2, 0, 4], [1, 3, 5], // sides
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(faces.flat().flatMap((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]])), 3));
  return g;
}

/** Splits big faces so the paint variation reads as brushwork instead of flat plastic. */
const cuts = (length: number) => clamp(Math.round(length / 1.1), 1, 14);

function solidGeometry(s: Solid): THREE.BufferGeometry {
  const [w, h, l] = s.size;
  let g: THREE.BufferGeometry;
  if (s.shape === 'box') g = new THREE.BoxGeometry(w, h, l, cuts(w), cuts(h), cuts(l));
  else if (s.shape === 'pillar') g = new THREE.CylinderGeometry(s.top ?? w / 2, w / 2, h, s.sides, cuts(h));
  else if (s.shape === 'ball') g = new THREE.IcosahedronGeometry(0.5, 1).scale(w, h, l);
  else g = wedgeGeometry(s.size);
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute('uv');
  if (s.q) g.applyQuaternion(new THREE.Quaternion(...s.q));
  else g.rotateY(s.turn);
  g.translate(...s.center);
  g.computeVertexNormals();
  return g;
}

/** Bakes colour per face (`patch` vertices share one tone; 6 paints whole quads): slight hue drift, plus darkening near the floor as cheap contact shade. */
export function paint(g: THREE.BufferGeometry, hex: number, variation = 0.05, grounded = true, patch = 3) {
  const base = new THREE.Color(hex);
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += patch) {
    c.copy(base).offsetHSL((random() - 0.5) * 0.012, (random() - 0.5) * 0.04, (random() - 0.5) * variation);
    for (let v = i; v < Math.min(i + patch, pos.count); v++) {
      const shade = grounded ? lerp(0.62, 1, clamp(pos.getY(v) / 0.7, 0, 1)) : 1;
      colors.set([c.r * shade, c.g * shade, c.b * shade], v * 3);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function floorTexture(stage: Pick<StageData, 'bounds' | 'pieces'>) {
  const { halfX, halfZ } = stage.bounds;
  const scale = 48;
  const canvas = document.createElement('canvas');
  canvas.width = halfX * 2 * scale;
  canvas.height = halfZ * 2 * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6a6865';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Layers of loose polygons, like broad paint strokes.
  for (let i = 0; i < 1500; i++) {
    const x = random() * canvas.width, y = random() * canvas.height;
    const r = 20 + random() * 110;
    ctx.fillStyle = random() > 0.5 ? `rgba(150,142,130,${random() * 0.07})` : `rgba(34,40,48,${random() * 0.09})`;
    ctx.beginPath();
    const n = 5 + Math.floor(random() * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + random() * 0.5;
      const d = r * (0.6 + random() * 0.6);
      ctx.lineTo(x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d);
    }
    ctx.fill();
  }
  // Scuffs from years of dragging equipment.
  for (let i = 0; i < 150; i++) {
    ctx.strokeStyle = random() > 0.4 ? 'rgba(20,22,26,0.13)' : 'rgba(205,198,184,0.1)';
    ctx.lineWidth = 1 + random() * 2;
    const x = random() * canvas.width, y = random() * canvas.height, a = random() * 7, l = 20 + random() * 130;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  // Soft contact shade around everything that touches the floor. The shape is drawn far off the
  // canvas so only its blurred shadow lands on it, which works in every browser.
  const off = canvas.width * 2;
  ctx.shadowColor = 'rgba(8,10,14,0.8)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetX = off;
  for (const s of stage.pieces.flatMap(expandPiece)) {
    if (s.center[1] - s.size[1] / 2 > 0.05 || s.size[1] < 0.12) continue;
    ctx.save();
    ctx.translate((s.center[0] + halfX) * scale - off, (s.center[2] + halfZ) * scale);
    ctx.rotate(-s.turn);
    ctx.fillRect((-s.size[0] / 2) * scale - 5, (-s.size[2] / 2) * scale - 5, s.size[0] * scale + 10, s.size[2] * scale + 10);
    ctx.restore();
  }
  ctx.shadowBlur = 70;
  for (const [x, y, w, h] of [
    [-80, -80, canvas.width + 160, 80], [-80, canvas.height, canvas.width + 160, 80],
    [-80, 0, 80, canvas.height], [canvas.width, 0, 80, canvas.height],
  ]) ctx.fillRect(x - off, y, w, h);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function labelMesh(label: Label) {
  const px = 256;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = `600 ${px}px "Barlow Condensed", sans-serif`;
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(label.text).width) + 40;
  canvas.height = px * 1.1;
  ctx.font = font;
  ctx.fillStyle = label.color;
  ctx.textBaseline = 'middle';
  ctx.fillText(label.text, 20, canvas.height / 2);
  // Worn stencil paint.
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 160; i++) {
    ctx.globalAlpha = random() * 0.45;
    ctx.fillRect(random() * canvas.width, random() * canvas.height, 2 + random() * 26, 1 + random() * 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const height = label.height / 0.72;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry((height * canvas.width) / canvas.height, height),
    new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.95, depthWrite: false }),
  );
  mesh.position.set(...label.at);
  if (label.on === 'floor') {
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y += 0.008;
  } else {
    mesh.rotation.y = ((label.turn ?? 0) * Math.PI) / 180;
  }
  mesh.receiveShadow = true;
  return mesh;
}

/** Walls, ribs, roof trusses and hanging lamps. Decoration only: the bounds are the collision. */
function shell(stage: Pick<StageData, 'bounds'>) {
  const { halfX, halfZ, height } = stage.bounds;
  const wall: THREE.BufferGeometry[] = [];
  const roof: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const box = (into: THREE.BufferGeometry[], center: [number, number, number], size: [number, number, number], color: number, variation = 0.03) =>
    into.push(paint(solidGeometry({ shape: 'box', center, size, turn: 0, color, sides: 0, ghost: true, glow: false, shadow: false }), color, variation, true, 6));

  const panel = 0x3d474e, lower = 0x2b3338, rib = 0x252c31;
  for (const s of [-1, 1]) {
    box(wall, [s * (halfX + 0.2), height / 2 + 0.6, 0], [0.4, height - 1.2, halfZ * 2], panel);
    box(wall, [s * (halfX + 0.17), 0.6, 0], [0.4, 1.2, halfZ * 2], lower);
    box(wall, [0, height / 2 + 0.6, s * (halfZ + 0.2)], [halfX * 2, height - 1.2, 0.4], panel);
    box(wall, [0, 0.6, s * (halfZ + 0.17)], [halfX * 2, 1.2, 0.4], lower);
    for (let z = -halfZ + 4; z < halfZ; z += 4) box(wall, [s * (halfX - 0.02), height / 2, z], [0.16, height, 0.24], rib);
    for (const x of [-20, -16, -12, 12, 16, 20]) box(wall, [x, height / 2, s * (halfZ - 0.02)], [0.24, height, 0.16], rib);
  }
  box(roof, [0, height + 0.6, 0], [halfX * 2, 0.2, halfZ * 2], 0x171b1f);
  for (let x = -18; x <= 18; x += 6) {
    box(roof, [x, height + 0.3, 0], [0.18, 0.18, halfZ * 2], 0x20262b);
    box(roof, [x, height - 0.5, 0], [0.18, 0.14, halfZ * 2], 0x20262b);
    for (let z = -halfZ + 1; z < halfZ; z += 2) box(roof, [x, height - 0.1, z], [0.08, 0.8, 0.08], 0x20262b);
  }
  for (const x of [-15, -3, 9]) {
    for (const z of [-8, 2, 12]) {
      box(roof, [x + 3, height - 1.05, z], [0.7, 0.3, 2.6], 0x14171a);
      box(glow, [x + 3, height - 1.22, z], [0.5, 0.05, 2.4], 0xfff0d8, 0);
    }
  }
  return { wall, roof, glow };
}

const dressed = new Map<string, THREE.Material>();
/** Materials that outlive the things drawn with them. */
export const LASTING = new WeakSet<THREE.Material>();
/** One material for each surface, shared by everything on the set. */
export function sharedSurface(kind: Surface, wet = 0) {
  const id = `${kind} ${wet}`;
  if (!dressed.has(id)) dressed.set(id, surfaceMaterial(kind, { wet }));
  LASTING.add(dressed.get(id)!);
  return dressed.get(id)!;
}

export function buildStageMesh(stage: Pick<StageData, 'pieces' | 'shell' | 'wet' | 'bounds' | 'tape' | 'labels'>): THREE.Group {
  const root = new THREE.Group();
  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, flatShading: true });
  const bright = new THREE.MeshBasicMaterial({ vertexColors: true });
  bright.color.setScalar(2.6);

  const add = (parts: THREE.BufferGeometry[], material: THREE.Material, cast: boolean) => {
    if (!parts.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  };

  const solids = stage.pieces.flatMap(expandPiece).filter((s) => !s.hidden);
  const geo = (list: Solid[]) => list.map((s) => paint(solidGeometry(s), s.color, 0.05, s.center[1] - s.size[1] / 2 < 0.1, s.shape === 'wedge' ? 3 : 6));
  add(geo(solids.filter((s) => !s.glow && !s.surface)), matte, true);
  // Outside in the rain, everything is wet.
  const wet = stage.shell === 'roofs' ? 0.9 : stage.shell === 'level' && stage.wet === 1 ? 0.55 : 0;
  for (const kind of new Set(solids.map((s) => s.surface))) if (kind) add(geo(solids.filter((s) => !s.glow && s.surface === kind)), sharedSurface(kind, wet), true);
  const ownShell = stage.shell === 'bar' || stage.shell === 'roofs' || stage.shell === 'level';
  const { wall, roof, glow } = ownShell ? { wall: [], roof: [], glow: [] } : shell(stage);
  add([...wall, ...roof], matte, false);
  matte.roughness = stage.shell === 'bar' ? 0.5 : stage.shell === 'level' ? 0.62 : 0.86;
  add([...geo(solids.filter((s) => s.glow)), ...glow], bright, false);

  // The other sets bring their own floor and walls.
  if (ownShell) return root;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(stage.bounds.halfX * 2, stage.bounds.halfZ * 2),
    new THREE.MeshStandardMaterial({ map: floorTexture(stage), roughness: 0.72 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const strips = stage.tape.map((t) => {
    const dx = t.to[0] - t.from[0], dz = t.to[1] - t.from[1];
    const g = new THREE.PlaneGeometry(t.width ?? 0.06, Math.hypot(dx, dz)).toNonIndexed();
    g.deleteAttribute('uv');
    g.rotateX(-Math.PI / 2);
    g.rotateY(Math.atan2(dx, dz));
    g.translate((t.from[0] + t.to[0]) / 2, 0.006, (t.from[1] + t.to[1]) / 2);
    return paint(g, t.color, 0.04, false);
  });
  add(strips, matte, false);
  for (const label of stage.labels) root.add(labelMesh(label));
  return root;
}

/** Cardboard cartons with a tape seam, one mesh each because they move. */
export function buildPropMeshes(stage: StageData): THREE.Object3D[] {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true });
  const lacquer = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, flatShading: true });
  return stage.props.map(({ size: [w, h, l], look }) => {
    const plain = (g: THREE.BufferGeometry, color: number) => {
      const n = g.toNonIndexed();
      n.deleteAttribute('uv');
      return paint(n, color, 0.05, false, 6);
    };
    if (look === 'stool') {
      const top = h / 2, leg = 0x39424a;
      const parts = [
        plain(new THREE.CylinderGeometry(w * 0.52, w * 0.5, 0.07, 12).translate(0, top - 0.035, 0), 0xb33324),
        plain(new THREE.CylinderGeometry(w * 0.4, w * 0.4, 0.02, 10, 1, true).translate(0, -h * 0.2, 0), leg),
      ];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.78;
        const g = new THREE.CylinderGeometry(0.014, 0.014, h - 0.06, 5).rotateX(0.13).translate(0, -0.03, w * 0.38).rotateY(a);
        parts.push(plain(g, leg));
      }
      const mesh = new THREE.Mesh(mergeGeometries(parts), lacquer);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    }
    const mesh = new THREE.Mesh(
      mergeGeometries([
        plain(new THREE.BoxGeometry(w, h, l), 0xb08a5b),
        plain(new THREE.BoxGeometry(w + 0.006, h + 0.006, 0.07), 0xd8c39a),
      ]),
      material,
    );
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
}
