import * as THREE from 'three/webgpu';
import { seededRandom } from '../core/math';

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  turn: THREE.Euler;
  size: THREE.Vector3;
  color: THREE.Color;
  age: number;
  life: number;
  gravity: number;
  drag: number;
}
interface Flash { mesh: THREE.Mesh; age: number; life: number; from: number; to: number; material: THREE.MeshBasicMaterial; follow?: () => THREE.Vector3; spin: number }

/** A bright line that shoots along its path and is gone. */
interface Beam { mesh: THREE.Mesh; material: THREE.MeshBasicMaterial; from: THREE.Vector3; to: THREE.Vector3; age: number; life: number; width: number }

const BITS = 420;
const HIT = new THREE.Color(0xfff0d2), PARRY = new THREE.Color(0xffc65a), DUST = new THREE.Color(0x8d8478), DANGER = new THREE.Color(0xff3b1f);
const MUZZLE = new THREE.Color(0xffd08a), BRASS = new THREE.Color(0xd9a441), GLASS = new THREE.Color(0x6fae7a), SIGHT = new THREE.Color(0x7fe3ff), LOCKED = new THREE.Color(0xffffff);
const TIMBER = new THREE.Color(0x8a5632), tint = new THREE.Color();
const SHOCK = new THREE.Color(0x6d6252);
const tmp = new THREE.Vector3(), across = new THREE.Vector3(), along = new THREE.Vector3(), eye = new THREE.Vector3();

/** A fading ribbon behind a fist or foot. */
const TRAIL = 22;
interface Trail { mesh: THREE.Mesh; points: { p: THREE.Vector3; age: number; power: number }[]; next: number; position: THREE.BufferAttribute; color: THREE.BufferAttribute }

/** A flat star with alternating long and short points. */
function star(points: number, inner: number) {
  const pos: number[] = [];
  for (let i = 0; i < points * 2; i++) {
    const at = (k: number) => {
      const a = (k / (points * 2)) * Math.PI * 2, r = k % 2 ? inner : k % 4 ? 0.62 : 1;
      return [Math.sin(a) * r, Math.cos(a) * r, 0];
    };
    pos.push(0, 0, 0, ...at(i + 1), ...at(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** Shards, flashes and dust in the same cut-paper style as the bodies. Everything is pooled. */
export class FightEffects {
  readonly group = new THREE.Group();
  private readonly shards: THREE.InstancedMesh;
  private readonly bits: Bit[] = [];
  private readonly flashes: Flash[] = [];
  private readonly shapes = { hit: star(5, 0.2), parry: star(4, 0.1), ring: new THREE.RingGeometry(0.82, 1, 20, 1), wave: new THREE.RingGeometry(0.965, 1, 40, 1) };
  private readonly dummy = new THREE.Object3D();
  private readonly random = seededRandom(41);
  private readonly beams: Beam[] = [];
  private readonly sight: THREE.Mesh;
  private readonly sightMaterial: THREE.MeshBasicMaterial;
  private readonly light = new THREE.PointLight(0xffb765, 0, 7, 1.6);
  private readonly trails: Trail[] = [];
  private next = 0;

  constructor() {
    const material = new THREE.MeshBasicMaterial({ vertexColors: false });
    this.shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), material, BITS);
    this.shards.frustumCulled = false;
    for (let i = 0; i < BITS; i++) {
      this.bits.push({
        p: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), turn: new THREE.Euler(), size: new THREE.Vector3(),
        color: new THREE.Color(), age: 1, life: 0, gravity: 0, drag: 0,
      });
      this.shards.setColorAt(i, HIT);
    }
    this.group.add(this.shards);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false });
      const mesh = new THREE.Mesh(this.shapes.hit, m);
      mesh.visible = false;
      mesh.renderOrder = 10;
      this.flashes.push({ mesh, material: m, age: 1, life: 0, from: 0, to: 0, spin: 0 });
      this.group.add(mesh);
    }
    // Thin boxes along +z, one metre long, stretched to fit.
    const line = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    const lineMaterial = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    for (let i = 0; i < 12; i++) {
      const material = lineMaterial();
      const mesh = new THREE.Mesh(line, material);
      mesh.visible = false;
      this.beams.push({ mesh, material, from: new THREE.Vector3(), to: new THREE.Vector3(), age: 1, life: 0, width: 0 });
      this.group.add(mesh);
    }
    for (let t = 0; t < 3; t++) {
      const g = new THREE.BufferGeometry();
      const position = new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3), color = new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3);
      position.setUsage(THREE.DynamicDrawUsage);
      color.setUsage(THREE.DynamicDrawUsage);
      const index: number[] = [];
      for (let i = 0; i < TRAIL - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setAttribute('position', position).setAttribute('color', color).setIndex(index);
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      mesh.frustumCulled = false;
      this.trails.push({ mesh, points: Array.from({ length: TRAIL }, () => ({ p: new THREE.Vector3(), age: 9, power: 0 })), next: 0, position, color });
      this.group.add(mesh);
    }
    this.sightMaterial = lineMaterial();
    this.sight = new THREE.Mesh(line, this.sightMaterial);
    this.sight.visible = false;
    this.group.add(this.sight, this.light);
    // One invisible frame at start compiles the materials, so the first hit does not stutter.
    this.write();
  }

  private burst(n: number, at: { x: number; y: number; z: number }, angle: number, o: { speed: number; spread: number; up: number; size: number; life: number; color: THREE.Color; gravity: number; drag: number }) {
    const r = () => this.random() * 2 - 1;
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.next++ % BITS];
      b.p.set(at.x, at.y, at.z);
      const speed = o.speed * (0.35 + this.random() * 0.9);
      b.v.set(Math.sin(angle) + r() * o.spread, o.up + r() * o.spread * 0.8, Math.cos(angle) + r() * o.spread).normalize().multiplyScalar(speed);
      b.spin.set(r() * 14, r() * 14, r() * 14);
      b.turn.set(r() * 3, r() * 3, r() * 3);
      const s = o.size * (0.5 + this.random());
      b.size.set(s, s * 0.35, s * 1.7);
      b.color.copy(o.color).multiplyScalar(0.8 + this.random() * 0.5);
      b.age = 0;
      b.life = o.life * (0.6 + this.random() * 0.6);
      b.gravity = o.gravity;
      b.drag = o.drag;
    }
  }

  private flash(shape: keyof FightEffects['shapes'], at: { x: number; y: number; z: number }, color: THREE.Color, from: number, to: number, life: number, follow?: () => THREE.Vector3) {
    const f = this.flashes.reduce((a, b) => (a.age / (a.life || 1e-6) > b.age / (b.life || 1e-6) ? a : b));
    Object.assign(f, { age: 0, life, from, to, follow, spin: (this.random() - 0.5) * 1.4 });
    f.mesh.geometry = this.shapes[shape];
    f.mesh.position.set(at.x, at.y, at.z);
    f.material.color.copy(color).multiplyScalar(1.6);
    f.mesh.visible = true;
  }

  hit(at: { x: number; y: number; z: number }, angle: number, power: number) {
    this.flash('hit', at, HIT, 0.08 + power * 0.06, 0.16 + power * 0.2, 0.09 + power * 0.04);
    this.burst(6 + Math.round(power * 12), at, angle, { speed: 3 + power * 4, spread: 0.7, up: 0.25, size: 0.014 + power * 0.008, life: 0.32, color: HIT, gravity: 9, drag: 3 });
  }
  block(at: { x: number; y: number; z: number }, angle: number) {
    this.flash('ring', at, HIT, 0.06, 0.24, 0.12);
    this.burst(5, at, angle + Math.PI, { speed: 2.4, spread: 1, up: 0.2, size: 0.01, life: 0.22, color: DUST, gravity: 6, drag: 4 });
  }
  parry(at: { x: number; y: number; z: number }, angle: number) {
    this.flash('parry', at, PARRY, 0.3, 0.75, 0.16);
    this.flash('wave', at, PARRY, 0.1, 0.55, 0.2);
    this.burst(22, at, angle, { speed: 7, spread: 1.1, up: 0.5, size: 0.012, life: 0.42, color: PARRY, gravity: 13, drag: 1.5 });
  }
  /** Star: parry it. Ring in red: get out of the way. */
  warn(at: () => THREE.Vector3, unblockable: boolean, seconds: number) {
    if (unblockable) {
      this.flash('ring', at(), DANGER, 0.5, 0.12, seconds, at);
      this.flash('parry', at(), DANGER, 0.1, 0.32, 0.4, at);
    } else this.flash('parry', at(), PARRY, 0.12, 0.42, Math.min(seconds, 0.45), at);
  }
  /** Flash, light, tracers, a spent case, and sparks where the bullets end. */
  shot(muzzle: THREE.Vector3, ends: { x: number; y: number; z: number; wall: boolean }[], yaw: number, kick: number, body: boolean) {
    this.flash('hit', muzzle, MUZZLE, 0.1 + kick * 0.05, 0.2 + kick * 0.13, 0.05);
    this.flash('parry', muzzle, HIT, 0.05, 0.16 + kick * 0.16, 0.035);
    this.light.position.copy(muzzle);
    this.light.intensity = 10 + kick * 9;
    this.burst(2 + Math.round(kick * 3), muzzle, yaw, { speed: 5, spread: 0.35, up: 0.1, size: 0.009, life: 0.12, color: MUZZLE, gravity: 0, drag: 6 });
    this.burst(1, { x: muzzle.x - Math.sin(yaw) * 0.16, y: muzzle.y + 0.02, z: muzzle.z - Math.cos(yaw) * 0.16 }, yaw - 1.7, { speed: 2.3, spread: 0.2, up: 1.1, size: 0.012, life: 0.9, color: BRASS, gravity: 11, drag: 0.4 });
    ends.forEach((e, i) => {
      this.beam(muzzle, e, i ? 0.006 : 0.012);
      if (e.wall && !(body && i === 0)) {
        this.burst(ends.length > 1 ? 3 : 7, e, yaw + Math.PI, { speed: 3, spread: 0.9, up: 0.5, size: 0.011, life: 0.35, color: i % 2 ? DUST : HIT, gravity: 9, drag: 2 });
      }
    });
  }
  private beam(from: THREE.Vector3, to: { x: number; y: number; z: number }, width: number) {
    const b = this.beams.reduce((a, c) => (a.age / (a.life || 1e-6) > c.age / (c.life || 1e-6) ? a : c));
    b.from.copy(from);
    b.to.set(to.x, to.y, to.z);
    b.width = width;
    b.age = 0;
    b.life = 0.075;
    b.mesh.visible = true;
  }

  /** The thug's aim: a thin blue line that turns white and thick just before he fires. Null hides it. */
  aimLine(from: THREE.Vector3 | null, to?: { x: number; y: number; z: number }, progress = 0, locked = false) {
    this.sight.visible = !!from && !!to;
    if (!from || !to) return;
    this.sight.position.copy(from);
    this.sight.lookAt(to.x, to.y, to.z);
    const w = locked ? 0.032 : 0.006 + progress * 0.007;
    this.sight.scale.set(w, w, from.distanceTo(tmp.set(to.x, to.y, to.z)));
    this.sightMaterial.color.copy(locked ? LOCKED : SIGHT).multiplyScalar(locked ? 2 : 1.2);
    this.sightMaterial.opacity = locked ? 1 : 0.25 + progress * 0.5;
  }
  warnShot(at: () => THREE.Vector3) {
    this.flash('ring', at(), SIGHT, 0.36, 0.06, 0.5, at);
  }

  shatter(at: { x: number; y: number; z: number }) {
    this.flash('hit', at, HIT, 0.1, 0.3, 0.08);
    this.burst(26, at, 0, { speed: 4.2, spread: 2.2, up: 0.7, size: 0.017, life: 0.7, color: GLASS, gravity: 12, drag: 1 });
  }
  /** Splinters and dust where a table was. */
  timber(at: { x: number; y: number; z: number }, angle: number) {
    this.burst(34, at, angle, { speed: 3.6, spread: 1.8, up: 0.8, size: 0.022, life: 1.1, color: TIMBER, gravity: 11, drag: 1 });
    this.dust(at, 1);
  }
  /** Pieces of something small in its own colour. They stay on the floor for a while. */
  crockery(at: { x: number; y: number; z: number }, angle: number, hex: number) {
    this.burst(9, at, angle, { speed: 2.4, spread: 1.5, up: 0.7, size: 0.014, life: 2.6, color: tint.set(hex), gravity: 11, drag: 0.8 });
  }
  catch(at: () => THREE.Vector3) {
    this.flash('ring', at(), PARRY, 0.04, 0.15, 0.16, at);
  }
  clatter(at: { x: number; y: number; z: number }) {
    this.burst(4, at, 0, { speed: 1.6, spread: 1.6, up: 0.6, size: 0.008, life: 0.2, color: HIT, gravity: 8, drag: 3 });
  }

  /** Adds a point to a ribbon. Power 0 ends it. */
  trail(slot: number, at: THREE.Vector3 | null, power: number) {
    const t = this.trails[slot];
    if (!at || power <= 0) return;
    const last = t.points[(t.next + TRAIL - 1) % TRAIL];
    // A jump means a new movement began, so do not connect it to the old one.
    if (last.age < 0.2 && last.p.distanceTo(at) > 0.6) for (const q of t.points) q.age = 9;
    const p = t.points[t.next];
    t.next = (t.next + 1) % TRAIL;
    p.p.copy(at);
    p.age = 0;
    p.power = power;
  }
  private drawTrails(dt: number, camera: THREE.Camera) {
    camera.getWorldPosition(eye);
    for (const t of this.trails) {
      let any = false;
      const newest = t.points[(t.next + TRAIL - 1) % TRAIL];
      for (let i = 0; i < TRAIL; i++) {
        const q = t.points[(t.next + i) % TRAIL];
        // Faded points fold into the oldest visible one, so nothing stretches back to an earlier blow.
        if (q.age >= 0.15) q.p.copy(t.points.reduce((o, x) => (x.age < 0.15 && x.age > o.age ? x : o), newest).p);
        const n = t.points[(t.next + Math.min(i + 1, TRAIL - 1)) % TRAIL], b = t.points[(t.next + Math.max(i - 1, 0)) % TRAIL];
        q.age += dt;
        const k = Math.max(0, 1 - q.age / 0.15) * q.power;
        if (k > 0) any = true;
        along.subVectors(n.age < 1 ? n.p : q.p, b.age < 1 ? b.p : q.p);
        across.crossVectors(along, tmp.subVectors(eye, q.p)).normalize().multiplyScalar(0.012 + 0.05 * k);
        for (const [s, sign] of [[0, 1], [1, -1]] as const) {
          t.position.setXYZ(i * 2 + s, q.p.x + across.x * sign, q.p.y + across.y * sign, q.p.z + across.z * sign);
          // One edge is brighter, which reads as a blade of air.
          const c = k * (s ? 0.16 : 0.5);
          t.color.setXYZ(i * 2 + s, c, c * 0.86, c * 0.66);
        }
      }
      t.mesh.visible = any;
      if (any) t.position.needsUpdate = t.color.needsUpdate = true;
    }
  }

  /** Air pushed out by a heavy blow. */
  shock(at: { x: number; y: number; z: number }, power: number) {
    this.flash('wave', at, SHOCK, 0.1, 0.24 + power * 0.26, 0.13);
  }
  /** Embers drawn along with a charging run. */
  charge(at: { x: number; y: number; z: number }, angle: number, amount: number) {
    if (this.random() < 0.25 + amount * 0.6) this.burst(1, at, angle + Math.PI, { speed: 2 + amount * 3, spread: 0.6, up: 0.35, size: 0.008 + amount * 0.008, life: 0.35, color: PARRY, gravity: -1, drag: 2 });
  }

  dust(at: { x: number; y: number; z: number }, power: number) {
    for (let i = 0; i < 6; i++) {
      this.burst(2 + Math.round(power * 2), { x: at.x, y: 0.05 + Math.max(0, at.y - 0.12), z: at.z }, (i / 6) * Math.PI * 2, { speed: 1.4 + power * 1.8, spread: 0.35, up: 0.3, size: 0.018, life: 0.5, color: DUST, gravity: 2.5, drag: 4 });
    }
  }

  update(dt: number, camera: THREE.Camera) {
    for (const b of this.bits) {
      if (b.age >= b.life) continue;
      b.age += dt;
      b.v.y -= b.gravity * dt;
      b.v.multiplyScalar(Math.max(0, 1 - b.drag * dt));
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0.012) {
        b.p.y = 0.012;
        b.v.multiplyScalar(0.4);
      }
      b.turn.x += b.spin.x * dt;
      b.turn.y += b.spin.y * dt;
    }
    this.write();
    this.drawTrails(dt, camera);
    this.light.intensity = this.light.intensity < 0.05 ? 0 : this.light.intensity * Math.pow(0.5, dt / 0.022);
    for (const b of this.beams) {
      if (!b.mesh.visible) continue;
      b.age += dt;
      const t = b.age / b.life;
      if (t >= 1) {
        b.mesh.visible = false;
        continue;
      }
      // The tail catches up with the head.
      const length = b.from.distanceTo(b.to), tail = length * t * t;
      b.mesh.position.lerpVectors(b.from, b.to, length > 0 ? tail / length : 0);
      b.mesh.lookAt(b.to);
      b.mesh.scale.set(b.width, b.width, Math.max(length - tail, 0.01));
      b.material.color.copy(MUZZLE).multiplyScalar(2.2);
      b.material.opacity = 1 - t;
    }
    for (const f of this.flashes) {
      if (!f.mesh.visible) continue;
      f.age += dt;
      const t = f.age / f.life;
      if (t >= 1) {
        f.mesh.visible = false;
        continue;
      }
      if (f.follow) f.mesh.position.copy(f.follow());
      f.mesh.quaternion.copy(camera.quaternion);
      f.mesh.rotateZ(f.spin + t * 0.5);
      f.mesh.scale.setScalar(f.from + (f.to - f.from) * (1 - (1 - t) ** 3));
      f.material.opacity = 1 - t * t;
    }
  }

  clear() {
    for (const b of this.bits) b.age = b.life;
    for (const f of this.flashes) f.mesh.visible = false;
    for (const b of this.beams) b.mesh.visible = false;
    this.sight.visible = false;
    for (const t of this.trails) for (const q of t.points) q.age = 9;
    this.light.intensity = 0;
    this.write();
  }

  private write() {
    this.bits.forEach((b, i) => {
      const left = b.life > 0 ? Math.max(0, 1 - b.age / b.life) : 0;
      this.dummy.position.copy(b.p);
      this.dummy.rotation.copy(b.turn);
      this.dummy.scale.copy(b.size).multiplyScalar(Math.max(left ** 0.5, 1e-5));
      this.dummy.updateMatrix();
      this.shards.setMatrixAt(i, this.dummy.matrix);
      this.shards.setColorAt(i, b.color);
    });
    this.shards.instanceMatrix.needsUpdate = true;
    if (this.shards.instanceColor) this.shards.instanceColor.needsUpdate = true;
  }
}
