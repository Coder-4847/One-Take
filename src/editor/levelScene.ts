import * as THREE from 'three/webgpu';
import { buildLevel, buildPart, seedOf } from '../level/build';
import type { LevelData, ManName, PartData } from '../level/format';
import { pile, type Pile } from '../level/kit';
import { MOODS } from '../level/moods';
import { buildDressing, buildShell, type Dressing, type ShellSet } from '../render/levelSet';
import { FragileMeshes } from '../render/fragileMeshes';
import type { Stage3D } from '../render/renderer';
import { buildPropMeshes, buildStageMesh, LASTING } from '../render/stageMesh';
import { WeaponMeshes } from '../render/weaponMeshes';
import { DEG } from '../core/math';
import type { Solid } from '../world/stageGeometry';
import type { StageData, Vec3 } from '../world/stageTypes';
import type { Pick } from './levelDoc';
import { localBox, tops } from './placing';

interface Built { group: THREE.Group; pile: Pile; dressing: Dressing; tops: Solid[]; home: PartData }
const MARA = 0xe04a44, FOES = [0x6fcfd6, 0xf2c14e, 0xe08a4a, 0xa6c96a, 0xc58ae0, 0xe0708a];

let weapons: WeaponMeshes | null = null;
/** Everything one part looks like. */
export function drawPart(p: PartData, seed: number): Built {
  const out = pile();
  buildPart(p, seed, out);
  const dressing = buildDressing(out.decor, out.zips), group = new THREE.Group();
  group.add(buildStageMesh({ pieces: out.pieces, shell: 'level', wet: 0, bounds: { halfX: 1, halfZ: 1, height: 1 }, tape: [], labels: [] }), dressing.group);
  if (out.breakables.length) group.add(new FragileMeshes(out.breakables.map((b, index) => ({ ...b, index, broken: false, collider: null, left: 1 })), 0).group);
  if (out.props.length) buildPropMeshes({ props: out.props } as unknown as StageData).forEach((m, i) => {
    const b = out.props[i];
    m.position.set(b.at[0], b.at[1] + b.size[1] / 2, b.at[2]);
    m.rotation.y = ((b.turn ?? 0) * Math.PI) / 180;
    group.add(m);
  });
  for (const i of out.items) {
    const m = (weapons ??= new WeaponMeshes()).build(i.kind);
    m.position.set(i.at[0], i.at[1] + 0.05, i.at[2]);
    m.rotation.set(0, (i.turn ?? 0) * DEG, Math.PI / 2);
    m.userData.lasting = true;
    group.add(m);
  }
  return { group, pile: out, dressing, tops: tops(out), home: p };
}
/** Frees what only this thing used. */
export function discard(root: THREE.Object3D) {
  if (root.userData.lasting) return;
  for (const c of [...root.children]) discard(c);
  const m = root as THREE.Mesh;
  if (!m.isMesh && !(root as THREE.Sprite).isSprite) return;
  m.geometry?.dispose();
  for (const material of [m.material].flat()) if (material && !LASTING.has(material)) material.dispose();
  if (m instanceof THREE.InstancedMesh) m.dispose();
}

/** A person as a plain figure, looking the way they will look. */
function figure(hue: number) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: hue, roughness: 0.6, emissive: hue, emissiveIntensity: 0.25 });
  const add = (geometry: THREE.BufferGeometry, y: number, z = 0) => {
    const mesh = new THREE.Mesh(geometry, m);
    mesh.position.set(0, y, z);
    mesh.castShadow = true;
    g.add(mesh);
  };
  const limb = (x: number, y: number, h: number, r: number) => add(new THREE.CapsuleGeometry(r, h, 3, 8).translate(x, 0, 0), y);
  for (const k of [-1, 1]) {
    limb(k * 0.1, 0.42, 0.68, 0.075);
    limb(k * 0.255, 1.13, 0.5, 0.052);
  }
  add(new THREE.CylinderGeometry(0.21, 0.145, 0.62, 10).scale(1, 1, 0.62), 1.15);
  add(new THREE.SphereGeometry(0.115, 12, 10).scale(0.88, 1.12, 1), 1.64);
  add(new THREE.ConeGeometry(0.12, 0.3, 4).rotateX(Math.PI / 2), 0.03, 0.55);
  return g;
}
const words = (text: string, hue: string) => {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
  c.font = '600 44px "Barlow Condensed"';
  canvas.width = Math.ceil(c.measureText(text).width) + 36;
  canvas.height = 62;
  c.font = '600 44px "Barlow Condensed"';
  c.fillStyle = 'rgba(16,19,22,.86)';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = hue;
  c.fillText(text, 18, 46);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, fog: false, sizeAttenuation: false }));
  s.scale.set(canvas.width / 1900, canvas.height / 1900, 1);
  s.renderOrder = 20;
  return s;
};

/** The level as you build it: every part on its own, so one can change without the rest. */
export class LevelScene {
  private readonly built = new Map<string, Built[]>();
  /** What stands where, in the order of the level. */
  parts: Built[] = [];
  private shell: ShellSet | null = null;
  private shellKey = '';
  private readonly marks = new THREE.Group();
  private readonly things = new THREE.Group();
  private readonly outline: THREE.LineSegments;
  private readonly grid: THREE.LineSegments;
  private readonly ray = new THREE.Raycaster();
  private marksKey = '';
  private level: LevelData | null = null;
  /** Extra light to work by. The game never has it. */
  readonly worklight = new THREE.HemisphereLight(0xdfe6f0, 0x8a7f78, 2.2);

  constructor(private readonly view: Stage3D) {
    const line = new THREE.LineBasicMaterial({ color: 0xf2c14e, depthTest: false, transparent: true, fog: false });
    // Round the part, and an arrow out of its front.
    this.outline = new THREE.LineSegments(new THREE.BufferGeometry(), line);
    this.outline.renderOrder = 30;
    this.outline.frustumCulled = false;
    this.outline.visible = false;
    this.grid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, fog: false, depthWrite: false }));
    this.grid.position.y = 0.02;
    view.scene.add(this.things, this.marks, this.outline, this.grid, this.worklight);
  }

  /** Brings the picture up to date. Only what changed is made again. */
  show(level: LevelData) {
    this.level = level;
    const old = new Map(this.built);
    this.built.clear();
    const spare = new Map([...old].map(([k, v]) => [k, [...v]]));
    this.parts = level.parts.map((p) => {
      const key = `${JSON.stringify(p)} ${level.seed}`, was = spare.get(key)?.pop();
      const b = was ?? drawPart(p, seedOf(p) + level.seed);
      if (!was) this.things.add(b.group);
      else this.move(b, p);
      this.built.set(key, [...(this.built.get(key) ?? []), b]);
      return b;
    });
    for (const list of spare.values()) for (const b of list) {
      this.things.remove(b.group);
      discard(b.group);
    }
    this.view.setMood({ ...MOODS[level.mood], exposure: MOODS[level.mood].exposure * level.light, lamps: this.parts.flatMap((b) => b.pile.lamps), roaming: true });
    this.showMarks(level);
  }

  /** Walls, ground and small detail. Slower, so it waits until the hand rests. */
  surround(level: LevelData) {
    const { name: _, start, groups, light, ...rest } = level, key = JSON.stringify(rest);
    if (key === this.shellKey) return;
    this.shellKey = key;
    const next = buildShell(buildLevel(level));
    if (this.shell) {
      this.view.scene.remove(this.shell.group);
      this.shell.dispose();
      discard(this.shell.group);
    }
    this.shell = next;
    next.setQuality(this.view.mirror, this.view.particles);
    this.view.scene.add(next.group);
    const [w, d] = level.size, lines: number[] = [];
    for (let x = -Math.floor(w / 2); x <= w / 2; x++) lines.push(x, 0, -d / 2, x, 0, d / 2);
    for (let z = -Math.floor(d / 2); z <= d / 2; z++) lines.push(-w / 2, 0, z, w / 2, 0, z);
    this.grid.geometry.dispose();
    this.grid.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  }

  private showMarks(level: LevelData) {
    const key = JSON.stringify([level.start, level.groups]);
    if (key === this.marksKey) return;
    this.marksKey = key;
    for (const c of [...this.marks.children]) {
      this.marks.remove(c);
      discard(c);
    }
    const put = (pick: Pick, at: Vec3, facing: number, hue: number, title: string, men: readonly ManName[]) => {
      const g = new THREE.Group(), half = (men.length - 1) / 2;
      men.forEach((_, i) => {
        const f = figure(hue);
        f.position.x = (i - half) * 0.75;
        f.position.z = -Math.abs(i - half) * 0.3;
        g.add(f);
      });
      const sign = words(title, `#${hue.toString(16).padStart(6, '0')}`);
      sign.position.y = 2.15;
      g.add(sign);
      g.position.set(...at);
      g.rotation.y = facing * DEG;
      g.userData.pick = pick;
      this.marks.add(g);
    };
    put({ kind: 'start' }, level.start.at, level.start.facing, MARA, 'Mara', ['any']);
    level.groups.forEach((g, index) => g.at && put({ kind: 'group', index }, g.at, g.facing ?? 0, FOES[index % FOES.length], `Group ${index + 1}`, g.men));
  }
  set marksShown(on: boolean) {
    this.marks.visible = this.grid.visible = on;
  }

  /** Shows a part at another place without building it again. */
  move(b: Built, p: PartData) {
    const { home } = b, turn = ((p.turn ?? 0) - (home.turn ?? 0)) * DEG, sin = Math.sin(turn), cos = Math.cos(turn), [x, y, z] = home.at;
    b.group.rotation.y = turn;
    b.group.position.set(p.at[0] - (x * cos + z * sin), p.at[1] - y, p.at[2] - (-x * sin + z * cos));
  }
  moveMark(pick: Pick, at: Vec3, facing: number) {
    const g = this.marks.children.find((c) => JSON.stringify(c.userData.pick) === JSON.stringify(pick));
    g?.position.set(...at);
    if (g) g.rotation.y = facing * DEG;
  }

  /** Draws the frame round what is chosen. */
  frame(what: { box: { min: Vec3; max: Vec3 }; at: Vec3; turn: number } | null) {
    this.outline.visible = !!what;
    if (!what) return;
    const { min, max } = what.box, g = 0.04, [a, b] = [min.map((v) => v - g), max.map((v) => v + g)], out: number[] = [];
    const corner = (i: number) => [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]];
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) for (const bit of [1, 2, 4]) if (!(i & bit)) out.push(...corner(i), ...corner(i | bit));
    const f = b[2], y = Math.max(a[1], 0) + 0.02;
    out.push(0, y, f, 0, y, f + 0.6, 0, y, f + 0.6, 0.16, y, f + 0.4, 0, y, f + 0.6, -0.16, y, f + 0.4);
    this.outline.geometry.dispose();
    this.outline.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    this.outline.position.set(...what.at);
    this.outline.rotation.y = what.turn * DEG;
  }
  boxOf(pick: Pick) {
    if (pick.kind === 'part') {
      const p = this.level!.parts[pick.index];
      return { box: localBox(p), at: p.at, turn: p.turn ?? 0 };
    }
    const m = pick.kind === 'start' ? this.level!.start : this.level!.groups[pick.index], wide = pick.kind === 'group' ? this.level!.groups[pick.index].men.length * 0.38 : 0.35;
    return m.at ? { box: { min: [-wide, 0, -0.35] as Vec3, max: [wide, 1.85, 0.35] as Vec3 }, at: m.at, turn: m.facing ?? 0 } : null;
  }

  aim(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2(x, y), this.view.camera);
    return this.ray;
  }
  /** What is under the pointer. */
  pick(x: number, y: number): Pick | null {
    const ray = this.aim(x, y);
    // Marks first, because they are small and drawn over everything.
    const mark = this.marks.visible ? ray.intersectObject(this.marks, true)[0] : undefined;
    if (mark) for (let o: THREE.Object3D | null = mark.object; o; o = o.parent) if (o.userData.pick) return o.userData.pick as Pick;
    let best = -1, least = Infinity;
    this.parts.forEach((b, i) => {
      const hit = ray.intersectObject(b.group, true).find((h) => !(h.object as THREE.Sprite).isSprite && !((h.object as THREE.Mesh).material as THREE.Material).transparent);
      // Doors have no body of their own: their opening counts.
      const d = hit?.distance ?? (this.level!.parts[i].part === 'door' ? this.doorHit(ray, this.level!.parts[i]) : Infinity);
      if (d < least) {
        least = d;
        best = i;
      }
    });
    return best < 0 ? null : { kind: 'part', index: best };
  }
  private doorHit(ray: THREE.Raycaster, p: PartData) {
    const box = new THREE.Box3(new THREE.Vector3(-0.8, 0, -0.8), new THREE.Vector3(0.8, 2.4, 0.8)).translate(new THREE.Vector3(...p.at)), at = ray.ray.intersectBox(box, new THREE.Vector3());
    return at ? at.distanceTo(ray.ray.origin) : Infinity;
  }
  /** Where a part put down at the pointer would go. */
  spot(x: number, y: number, except = -1): { x: number; z: number; y: number; wall: number | null } | null {
    const ray = this.aim(x, y), { size } = this.level!;
    let best: { d: number; p: THREE.Vector3; n: THREE.Vector3 } | null = null;
    this.parts.forEach((b, i) => {
      if (i === except) return;
      for (const h of ray.intersectObject(b.group, true)) {
        const m = h.object as THREE.Mesh;
        if (!m.isMesh || !h.face || (m.material as THREE.Material).transparent) continue;
        if (!best || h.distance < best.d) best = { d: h.distance, p: h.point, n: h.face.normal.clone().transformDirection(m.matrixWorld) };
        break;
      }
    });
    const planes: [THREE.Vector3, number][] = [[new THREE.Vector3(0, 1, 0), 0], [new THREE.Vector3(1, 0, 0), size[0] / 2], [new THREE.Vector3(-1, 0, 0), size[0] / 2], [new THREE.Vector3(0, 0, 1), size[1] / 2], [new THREE.Vector3(0, 0, -1), size[1] / 2]];
    for (const [n, c] of planes) {
      if (ray.ray.direction.dot(n) >= 0) continue;
      const p = ray.ray.intersectPlane(new THREE.Plane(n, c), new THREE.Vector3()), d = p?.distanceTo(ray.ray.origin) ?? Infinity;
      if (p && p.y > -0.01 && Math.abs(p.x) < size[0] / 2 + 0.01 && Math.abs(p.z) < size[1] / 2 + 0.01 && (!best || d < (best as { d: number }).d)) best = { d, p, n };
    }
    if (!best) return null;
    const { p, n } = best as { p: THREE.Vector3; n: THREE.Vector3 };
    return { x: p.x, y: Math.max(0, p.y), z: p.z, wall: Math.abs(n.y) < 0.4 ? Math.atan2(n.x, n.z) : null };
  }
  /** Where the pointer crosses a height. */
  across(x: number, y: number, height: number) {
    return this.aim(x, y).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
  }

  update(dt: number) {
    for (const b of this.parts) b.dressing.update(dt);
    this.shell?.update(dt, []);
    this.shell?.cutaway(this.view.camera.position);
  }
  setQuality(mirror: number, particles = 1) {
    this.shell?.setQuality(mirror, particles);
  }
}
