import * as THREE from 'three/webgpu';
import { seededRandom } from '../core/math';
import { Puffs } from './air';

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
  /** Glows as it flies and cools down. Such bits are drawn out along their way. */
  hot: number;
}
interface Flash { mesh: THREE.Mesh; age: number; life: number; from: number; to: number; material: THREE.MeshBasicMaterial; follow?: () => THREE.Vector3; spin: number }

/** A bright line that shoots along its path and is gone. `stay` makes it a ray of light that thins out where it is. */
interface Beam { stay: boolean; color: THREE.Color; mesh: THREE.Mesh; material: THREE.MeshBasicMaterial; from: THREE.Vector3; to: THREE.Vector3; age: number; life: number; width: number }

const BITS = 560;
const FLAME = new THREE.Color(0xff7a24), SOUP = new THREE.Color(0xe0964a);
const HIT = new THREE.Color(0xfff0d2), PARRY = new THREE.Color(0xffc65a), DUST = new THREE.Color(0x8d8478), DANGER = new THREE.Color(0xff3b1f);
const MUZZLE = new THREE.Color(0xffd08a), BRASS = new THREE.Color(0xd9a441), GLASS = new THREE.Color(0x6fae7a), SIGHT = new THREE.Color(0x7fe3ff), LOCKED = new THREE.Color(0xffffff), CLEAR = new THREE.Color(0x4aa0ff);
const VOLT = new THREE.Color(0x6fd0ff);
const TIMBER = new THREE.Color(0x8a5632), tint = new THREE.Color();
const DROP = new THREE.Color(0x9fb4c8);
const SHOCK = new THREE.Color(0x6d6252);
const tmp = new THREE.Vector3(), across = new THREE.Vector3(), along = new THREE.Vector3(), eye = new THREE.Vector3();

/** A fading ribbon behind a fist or foot. */
const TRAIL = 22;
interface Trail { thin: boolean; mesh: THREE.Mesh; points: { p: THREE.Vector3; age: number; power: number }[]; next: number; position: THREE.BufferAttribute; color: THREE.BufferAttribute }

/** The air a blade has gone through: a sheet between its foot and its point, smoothed between frames. */
const SLASH = 12, FINE = 5, SLASH_TIME = 0.17;
interface Slash { mesh: THREE.Mesh; points: { a: THREE.Vector3; b: THREE.Vector3; age: number; power: number }[]; color: THREE.Color; position: THREE.BufferAttribute; tint: THREE.BufferAttribute }
const spline = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** A thin diamond: the line a cut leaves for an instant. */
function sliver() {
  const g = new THREE.BufferGeometry();
  const w = 0.028;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, -w, 0, 0, w, 0, 1, 0, 0, 0, w, 0, 0, -w, 0], 3));
  return g;
}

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

/** Ribbons: Mara, four opponents, and one for charges and stars. Sheets of light: Mara and four opponents. */
const TRAILS = 6, SLASHES = 5;
export const EXTRA_TRAIL = 5;

/** Shards, flashes and dust in the same cut-paper style as the bodies. Everything is pooled. */
export class FightEffects {
  readonly group = new THREE.Group();
  private readonly shards: THREE.InstancedMesh;
  private readonly bits: Bit[] = [];
  private readonly flashes: Flash[] = [];
  private readonly shapes = { hit: star(5, 0.2), parry: star(4, 0.1), ring: new THREE.RingGeometry(0.82, 1, 20, 1), wave: new THREE.RingGeometry(0.965, 1, 40, 1), cut: sliver() };
  private readonly slashes: Slash[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly random = seededRandom(41);
  private readonly beams: Beam[] = [];
  private readonly sight: THREE.Mesh;
  private readonly sightMaterial: THREE.MeshBasicMaterial;
  private readonly light = new THREE.PointLight(0xffb765, 0, 7, 1.6);
  private readonly trails: Trail[] = [];
  private next = 0;
  private readonly puffs = new Puffs(this.random);
  private many: 0 | 1 | 2 = 1;
  /** How many bits and how much smoke, from 0 for few to 2 for most. */
  set particles(amount: 0 | 1 | 2) {
    this.many = this.puffs.amount = amount;
  }
  /** Smoke and dust in the colour of the place they rise in, and drops where the ground is wet. */
  smoke = 0x4a4844;
  wet = false;

  constructor() {
    const material = new THREE.MeshBasicMaterial({ vertexColors: false });
    this.shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), material, BITS);
    this.shards.frustumCulled = false;
    for (let i = 0; i < BITS; i++) {
      this.bits.push({
        p: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), turn: new THREE.Euler(), size: new THREE.Vector3(),
        color: new THREE.Color(), age: 1, life: 0, gravity: 0, drag: 0, hot: 0,
      });
      this.shards.setColorAt(i, HIT);
    }
    this.group.add(this.shards, this.puffs.mesh);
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
    for (let i = 0; i < 20; i++) {
      const material = lineMaterial();
      const mesh = new THREE.Mesh(line, material);
      mesh.visible = false;
      this.beams.push({ stay: false, color: new THREE.Color(), mesh, material, from: new THREE.Vector3(), to: new THREE.Vector3(), age: 1, life: 0, width: 0 });
      this.group.add(mesh);
    }
    for (let t = 0; t < TRAILS; t++) {
      const g = new THREE.BufferGeometry();
      const position = new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3), color = new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3);
      position.setUsage(THREE.DynamicDrawUsage);
      color.setUsage(THREE.DynamicDrawUsage);
      const index: number[] = [];
      for (let i = 0; i < TRAIL - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setAttribute('position', position).setAttribute('color', color).setIndex(index);
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      mesh.frustumCulled = false;
      this.trails.push({ thin: false, mesh, points: Array.from({ length: TRAIL }, () => ({ p: new THREE.Vector3(), age: 9, power: 0 })), next: 0, position, color });
      this.group.add(mesh);
    }
    for (let k = 0; k < SLASHES; k++) {
      const n = (SLASH - 1) * FINE + 1, g = new THREE.BufferGeometry();
      const position = new THREE.BufferAttribute(new Float32Array(n * 9), 3), tint = new THREE.BufferAttribute(new Float32Array(n * 9), 3);
      position.setUsage(THREE.DynamicDrawUsage);
      tint.setUsage(THREE.DynamicDrawUsage);
      const index: number[] = [];
      for (let i = 0; i < n - 1; i++) for (const e of [0, 1]) index.push(i * 3 + e, i * 3 + e + 1, i * 3 + e + 3, i * 3 + e + 1, i * 3 + e + 4, i * 3 + e + 3);
      g.setAttribute('position', position).setAttribute('color', tint).setIndex(index);
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.slashes.push({ mesh, points: [], color: new THREE.Color(), position, tint });
      this.group.add(mesh);
    }
    this.sightMaterial = lineMaterial();
    this.sight = new THREE.Mesh(line, this.sightMaterial);
    this.sight.visible = false;
    this.group.add(this.sight, this.light);
    // One invisible frame at start compiles the materials, so the first hit does not stutter.
    this.write();
  }

  private burst(n: number, at: { x: number; y: number; z: number }, angle: number, o: { speed: number; spread: number; up: number; size: number; life: number; color: THREE.Color; gravity: number; drag: number; hot?: number }) {
    n = Math.round(n * [0.7, 1, 1.5][this.many]);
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
      b.hot = o.hot ?? 0;
    }
  }

  /** Brightness of flashes, and colours that do not need red and green to be told apart. */
  gleam = 1;
  clearer = false;
  private flash(shape: keyof FightEffects['shapes'], at: { x: number; y: number; z: number }, color: THREE.Color, from: number, to: number, life: number, follow?: () => THREE.Vector3, turn?: number) {
    const f = this.flashes.reduce((a, b) => (a.age / (a.life || 1e-6) > b.age / (b.life || 1e-6) ? a : b));
    Object.assign(f, { age: 0, life, from, to, follow, spin: turn ?? (this.random() - 0.5) * 1.4 });
    f.mesh.geometry = this.shapes[shape];
    f.mesh.position.set(at.x, at.y, at.z);
    // Warnings keep their strength, whatever is chosen for the rest.
    f.material.color.copy(color).multiplyScalar(1.6 * (follow ? 1 : this.gleam));
    f.mesh.visible = true;
  }

  hit(at: { x: number; y: number; z: number }, angle: number, power: number) {
    this.flash('hit', at, HIT, 0.08 + power * 0.06, 0.16 + power * 0.2, 0.09 + power * 0.04);
    this.burst(6 + Math.round(power * 12), at, angle, { speed: 3 + power * 4, spread: 0.7, up: 0.25, size: 0.014 + power * 0.008, life: 0.32, color: HIT, gravity: 9, drag: 3, hot: 0.5 });
    // Sweat and rain knocked out of hair and clothes.
    if (power > 0.35) this.puffs.add(1 + power * 2, at, { angle, speed: 1.6 + power * 2, spread: 0.6, up: 0.25, from: 0.08, to: 0.35 + power * 0.3, life: 0.4, thick: this.wet ? 0.3 : 0.16, hue: this.wet ? 0x8b98a8 : 0x8f8478, rise: -0.2 });
  }
  /** A cut: a line of light across him, and sparks along the way the blade went. */
  cut(at: { x: number; y: number; z: number }, angle: number, power: number, tilt: number) {
    this.flash('cut', at, HIT, 0.25 + power * 0.2, 0.45 + power * 0.35, 0.1 + power * 0.04, undefined, tilt);
    this.flash('hit', at, HIT, 0.05, 0.1 + power * 0.1, 0.07);
    this.burst(8 + Math.round(power * 12), at, angle + Math.cos(tilt) * 0.9, { speed: 5 + power * 4, spread: 0.35, up: Math.sin(tilt) * 0.6 + 0.2, size: 0.011 + power * 0.005, life: 0.34, color: HIT, gravity: 10, drag: 2.4, hot: 1 });
  }
  /** Electricity jumping over the body. */
  volt(at: { x: number; y: number; z: number }, power: number) {
    const from = new THREE.Vector3(at.x, at.y, at.z), to = new THREE.Vector3();
    const r = () => this.random() * 2 - 1;
    for (let k = 0; k < 3; k++) {
      from.set(at.x, at.y, at.z);
      for (let i = 0; i < 2; i++) {
        to.copy(from).add(tmp.set(r() * 0.24, r() * 0.24, r() * 0.24));
        this.ray(from, to, VOLT, 0.007 + power * 0.004, 0.1 + this.random() * 0.12);
        from.copy(to);
      }
    }
    this.flash('ring', at, VOLT, 0.08, 0.34, 0.12);
    this.burst(10, at, 0, { speed: 4, spread: 2, up: 0.5, size: 0.008, life: 0.3, color: VOLT, gravity: 6, drag: 3, hot: 1.4 });
  }
  /** A bullet meets steel. */
  deflect(at: { x: number; y: number; z: number }, angle: number, back: boolean) {
    this.flash('parry', at, PARRY, 0.16, back ? 0.62 : 0.34, 0.14);
    if (back) this.flash('wave', at, PARRY, 0.08, 0.42, 0.16);
    this.burst(back ? 20 : 9, at, angle, { speed: 7, spread: 0.8, up: 0.5, size: 0.011, life: 0.36, color: PARRY, gravity: 13, drag: 1.6, hot: 1.6 });
  }

  block(at: { x: number; y: number; z: number }, angle: number) {
    this.flash('ring', at, HIT, 0.06, 0.24, 0.12);
    this.burst(5, at, angle + Math.PI, { speed: 2.4, spread: 1, up: 0.2, size: 0.01, life: 0.22, color: DUST, gravity: 6, drag: 4 });
  }
  parry(at: { x: number; y: number; z: number }, angle: number) {
    this.flash('parry', at, PARRY, 0.3, 0.75, 0.16);
    this.flash('wave', at, PARRY, 0.1, 0.55, 0.2);
    this.burst(22, at, angle, { speed: 7, spread: 1.1, up: 0.5, size: 0.012, life: 0.42, color: PARRY, gravity: 13, drag: 1.5, hot: 1.6 });
  }
  /** Star: parry it. Ring in red: get out of the way. */
  warn(at: () => THREE.Vector3, unblockable: boolean, seconds: number) {
    if (unblockable) {
      const c = this.clearer ? LOCKED : DANGER, k = this.clearer ? 1.5 : 1;
      this.flash('ring', at(), c, 0.5 * k, 0.12, seconds, at);
      this.flash('parry', at(), c, 0.1, 0.32 * k, 0.4, at);
    } else this.flash('parry', at(), this.clearer ? CLEAR : PARRY, 0.12, 0.42, Math.min(seconds, 0.45), at);
  }
  /** Flash, light, tracers, a spent case, and sparks where the bullets end. */
  shot(muzzle: THREE.Vector3, ends: { x: number; y: number; z: number; wall: boolean }[], yaw: number, kick: number, body: boolean) {
    this.flash('hit', muzzle, MUZZLE, 0.1 + kick * 0.05, 0.2 + kick * 0.13, 0.05);
    this.flash('parry', muzzle, HIT, 0.05, 0.16 + kick * 0.16, 0.035);
    this.light.color.set(0xffb765);
    this.light.position.copy(muzzle);
    this.light.intensity = (10 + kick * 9) * this.gleam;
    this.burst(2 + Math.round(kick * 3), muzzle, yaw, { speed: 5, spread: 0.35, up: 0.1, size: 0.009, life: 0.12, color: MUZZLE, gravity: 0, drag: 6, hot: 1.6 });
    this.puffs.add(1 + kick * 2, muzzle, { angle: yaw, speed: 1.1 + kick, spread: 0.3, up: 0.1, from: 0.07, to: 0.5 + kick * 0.35, life: 0.9, thick: 0.2, hue: this.smoke, rise: 0.25 });
    this.burst(1, { x: muzzle.x - Math.sin(yaw) * 0.16, y: muzzle.y + 0.02, z: muzzle.z - Math.cos(yaw) * 0.16 }, yaw - 1.7, { speed: 2.3, spread: 0.2, up: 1.1, size: 0.012, life: 0.9, color: BRASS, gravity: 11, drag: 0.4 });
    ends.forEach((e, i) => {
      this.beam(muzzle, e, i ? 0.006 : 0.012);
      if (e.wall && !(body && i === 0)) {
        this.burst(ends.length > 1 ? 3 : 7, e, yaw + Math.PI, { speed: 3, spread: 0.9, up: 0.5, size: 0.011, life: 0.35, color: i % 2 ? DUST : HIT, gravity: 9, drag: 2, hot: i % 2 ? 0 : 1.2 });
        if (i < 3) this.puffs.add(2, e, { angle: yaw + Math.PI, speed: 1.4, spread: 0.6, up: 0.3, from: 0.06, to: 0.5, life: 0.8, thick: 0.34, hue: this.smoke });
      }
    });
  }
  /** A shot of light: a white core in a coloured sleeve, and a glowing spot where it ends. */
  laser(muzzle: THREE.Vector3, end: { x: number; y: number; z: number; wall: boolean }, yaw: number, hex: number, power: number, body: boolean) {
    tint.set(hex);
    const to = tmp.set(end.x, end.y, end.z).clone(), long = 0.09 + power * 0.2;
    this.ray(muzzle, to, HIT, 0.008 + power * 0.022, long * 0.7);
    this.ray(muzzle, to, tint, 0.022 + power * 0.07, long);
    this.flash('ring', muzzle, tint, 0.03, 0.1 + power * 0.26, 0.12);
    this.flash('parry', muzzle, tint, 0.08, 0.18 + power * 0.34, 0.08);
    this.light.color.copy(tint);
    this.light.position.copy(muzzle);
    this.light.intensity = (9 + power * 26) * this.gleam;
    if (end.wall && !body) {
      this.flash('hit', end, tint, 0.05, 0.12 + power * 0.22, 0.2 + power * 0.3);
      this.burst(5 + Math.round(power * 16), end, yaw + Math.PI, { speed: 2.5 + power * 3, spread: 0.9, up: 0.6, size: 0.01, life: 0.6, color: tint, gravity: 7, drag: 1.4 });
    } else if (body) this.burst(5 + Math.round(power * 14), end, yaw, { speed: 4 + power * 4, spread: 0.7, up: 0.3, size: 0.011, life: 0.4, color: tint, gravity: 5, drag: 2 });
  }
  private ray(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color, width: number, life: number) {
    const b = this.beam(from, to, width);
    b.stay = true;
    b.color.copy(color);
    b.life = life;
  }
  /** Light gathering at the muzzle while a cell fills. */
  gather(at: THREE.Vector3, hex: number, amount: number, dt: number) {
    tint.set(hex);
    this.light.color.copy(tint);
    this.light.position.copy(at);
    this.light.intensity = Math.max(this.light.intensity, 1 + amount * 7);
    if (this.random() < dt * (14 + amount * 26)) this.flash('parry', at, tint, 0.02, 0.05 + amount * 0.16, 0.09);
    if (this.random() < dt * 40) {
      const r = () => (this.random() * 2 - 1) * 0.2;
      this.ray(across.set(at.x + r(), at.y + r(), at.z + r()), at, tint, 0.004, 0.08);
    }
  }

  private beam(from: THREE.Vector3, to: { x: number; y: number; z: number }, width: number) {
    const b = this.beams.reduce((a, c) => (a.age / (a.life || 1e-6) > c.age / (c.life || 1e-6) ? a : c));
    b.from.copy(from);
    b.to.set(to.x, to.y, to.z);
    b.width = width;
    b.age = 0;
    b.life = 0.075;
    b.stay = false;
    b.mesh.visible = true;
    return b;
  }

  /** The thug's aim: a thin blue line that turns white and thick just before he fires. Null hides it. */
  aimLine(from: THREE.Vector3 | null, to?: { x: number; y: number; z: number }, progress = 0, locked = false, color: number | null = null) {
    this.sight.visible = !!from && !!to;
    if (!from || !to) return;
    this.sight.position.copy(from);
    this.sight.lookAt(to.x, to.y, to.z);
    const w = locked ? 0.032 : 0.006 + progress * 0.007;
    this.sight.scale.set(w, w, from.distanceTo(tmp.set(to.x, to.y, to.z)));
    this.sightMaterial.color.copy(locked ? LOCKED : color === null ? SIGHT : tint.set(color)).multiplyScalar(locked ? 2 : 1.2);
    this.sightMaterial.opacity = locked ? 1 : 0.25 + progress * 0.5;
  }
  warnShot(at: () => THREE.Vector3) {
    this.flash('ring', at(), SIGHT, 0.36, 0.06, 0.5, at);
  }

  shatter(at: { x: number; y: number; z: number }) {
    this.flash('hit', at, HIT, 0.1, 0.3, 0.08);
    this.burst(26, at, 0, { speed: 4.2, spread: 2.2, up: 0.7, size: 0.017, life: 0.7, color: GLASS, gravity: 12, drag: 1 });
  }
  /** Somebody touches a stove or a fire. */
  scorch(at: { x: number; y: number; z: number }) {
    this.flash('hit', at, FLAME, 0.14, 0.42, 0.16);
    this.burst(30, at, 0, { speed: 3.4, spread: 2.2, up: 1.5, size: 0.011, life: 0.9, color: FLAME, gravity: 3, drag: 1.8, hot: 2.2 });
    this.puffs.add(7, at, { speed: 0.9, spread: 0.6, up: 1, from: 0.2, to: 0.9, life: 1.2, thick: 0.5, hue: 0x4a4038, rise: 0.8 });
  }
  /** A pot bursts: soup, steam, and a wet ring as wide as it reaches. */
  scald(at: { x: number; y: number; z: number }, reach: number) {
    this.flash('wave', { ...at, y: at.y + 0.1 }, SOUP, 0.2, reach * 0.42, 0.2);
    this.burst(46, at, 0, { speed: 2.2 + reach * 1.6, spread: 2.2, up: 1.1, size: 0.015, life: 0.7, color: SOUP, gravity: 11, drag: 1 });
    this.puffs.add(18, { ...at, y: at.y + 0.2 }, { speed: reach * 1.1, spread: 0.6, up: 0.5, from: 0.3, to: 1.3, life: 1.7, thick: 0.6, hue: 0xe6dccb, rise: 0.7 });
  }
  /** Powder out of the horn. */
  powder(from: THREE.Vector3, yaw: number, reach: number) {
    this.puffs.add(3, from, { angle: yaw, speed: reach * 2.1, spread: 0.24, up: 0.12, from: 0.07, to: 0.85, life: 0.85, thick: 0.46, hue: 0xf2f4f2, rise: 0.12 });
    // Without soft clouds it is a thick stream of flakes.
    const few = !this.puffs.amount;
    this.burst(few ? 12 : 2, from, yaw, { speed: reach * (few ? 1.8 : 2.4), spread: 0.3, up: 0.15, size: few ? 0.034 : 0.012, life: 0.4, color: tint.set(0xffffff), gravity: 2, drag: 3 });
  }
  cloud(at: { x: number; y: number; z: number }, reach: number) {
    this.flash('wave', { ...at, y: at.y + 0.2 }, tint.set(0xffffff), 0.2, reach * 0.5, 0.2);
    this.puffs.add(34, { ...at, y: at.y + 0.4 }, { speed: reach * 1.7, spread: 1.1, up: 0.5, from: 0.4, to: 1.7, life: 2.6, thick: 0.62, hue: 0xf2f4f2, rise: 0.12 });
    this.burst(30, at, 0, { speed: 4, spread: 2.4, up: 0.9, size: 0.014, life: 1.6, color: tint.set(0xb8452b), gravity: 11, drag: 1 });
  }
  /** Blue-white sparks from a live rail. */
  sparks(at: { x: number; y: number; z: number }) {
    const blue = new THREE.Color(0x7fd0ff);
    this.flash('parry', { ...at, y: at.y + 0.2 }, blue, 0.2, 1.3, 0.12);
    this.flash('ring', { ...at, y: at.y + 0.2 }, blue, 0.1, 0.8, 0.2);
    this.light.color.copy(blue);
    this.light.position.set(at.x, at.y + 0.5, at.z);
    this.light.intensity = 70 * this.gleam;
    this.burst(60, at, 0, { speed: 5.5, spread: 3.1, up: 1.1, size: 0.012, life: 0.7, color: blue, gravity: 11, drag: 1, hot: 1.6 });
    this.puffs.add(6, { ...at, y: at.y + 0.3 }, { speed: 0.8, spread: 0.6, up: 0.6, from: 0.2, to: 0.9, life: 1.4, thick: 0.4, hue: this.smoke, rise: 0.6 });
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
  trail(slot: number, at: THREE.Vector3 | null, power: number, thin = false) {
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
    t.thin = thin;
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
        across.crossVectors(along, tmp.subVectors(eye, q.p)).normalize().multiplyScalar(t.thin ? 0.004 + 0.012 * k : 0.012 + 0.05 * k);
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

  /** Adds where a blade is right now: its foot and its point. Power 0 lets the sheet fade. */
  slash(slot: number, foot: THREE.Vector3, point: THREE.Vector3, power: number, hex: number) {
    const { points, color } = this.slashes[slot];
    if (power <= 0) return;
    color.set(hex);
    const last = points[points.length - 1];
    if (last && last.b.distanceTo(point) > 1.7) points.length = 0;
    if (points.length >= SLASH) points.shift();
    points.push({ a: foot.clone(), b: point.clone(), age: 0, power });
  }
  private drawSlashes(dt: number) {
    for (const s of this.slashes) {
      for (const p of s.points) p.age += dt;
      while (s.points.length && s.points[0].age > SLASH_TIME) s.points.shift();
      const n = s.points.length;
      s.mesh.visible = n > 1;
      if (n < 2) continue;
      const at = (i: number) => s.points[Math.min(Math.max(i, 0), n - 1)];
      const count = (SLASH - 1) * FINE + 1;
      for (let i = 0; i < count; i++) {
        const x = Math.min(i / FINE, n - 1), k = Math.min(Math.floor(x), n - 2), t = x - k;
        const [p0, p1, p2, p3] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
        const age = p1.age + (p2.age - p1.age) * t, power = p1.power + (p2.power - p1.power) * t;
        const left = Math.max(0, 1 - age / SLASH_TIME), glow = left * left * power;
        for (const [e, share] of [0.45, 0.86, 1].entries()) {
          const v = (axis: 'x' | 'y' | 'z') => {
            const f = (q: typeof p0) => q.a[axis] + (q.b[axis] - q.a[axis]) * share;
            return spline(f(p0), f(p1), f(p2), f(p3), t);
          };
          s.position.setXYZ(i * 3 + e, v('x'), v('y'), v('z'));
          // Nothing near the hand, brightest just inside the point.
          const c = glow * [0, 0.34, 0.95][e];
          s.tint.setXYZ(i * 3 + e, s.color.r * c, s.color.g * c, s.color.b * c);
        }
      }
      s.position.needsUpdate = s.tint.needsUpdate = true;
    }
  }

  /** Air pushed out by a heavy blow. */
  shock(at: { x: number; y: number; z: number }, power: number) {
    this.flash('wave', at, SHOCK, 0.1, 0.24 + power * 0.26, 0.13);
  }
  /** Embers drawn along with a charging run. */
  charge(at: { x: number; y: number; z: number }, angle: number, amount: number) {
    if (this.random() < 0.25 + amount * 0.6) this.burst(1, at, angle + Math.PI, { speed: 2 + amount * 3, spread: 0.6, up: 0.35, size: 0.008 + amount * 0.008, life: 0.35, color: PARRY, gravity: -1, drag: 2, hot: 1.2 });
  }

  dust(at: { x: number; y: number; z: number }, power: number) {
    for (let i = 0; i < 6; i++) {
      this.burst(2 + Math.round(power * 2), { x: at.x, y: 0.05 + Math.max(0, at.y - 0.12), z: at.z }, (i / 6) * Math.PI * 2, { speed: 1.4 + power * 1.8, spread: 0.35, up: 0.3, size: 0.018, life: 0.5, color: DUST, gravity: 2.5, drag: 4 });
    }
    const low = { x: at.x, y: Math.max(0.1, at.y), z: at.z };
    this.puffs.add(3 + power * 5, low, { speed: 1.5 + power * 1.6, spread: 0.3, up: 0.08, from: 0.16, to: 0.6 + power * 0.5, life: 0.8 + power * 0.4, thick: this.wet ? 0.16 : 0.32, hue: this.wet ? 0x77808e : this.smoke, rise: 0.12 });
    // Water thrown up from wet ground.
    if (this.wet) this.burst(10 + Math.round(power * 16), low, 0, { speed: 2 + power * 2, spread: 2, up: 1.5, size: 0.007, life: 0.5, color: DROP, gravity: 11, drag: 0.6 });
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
    this.puffs.update(dt);
    this.write();
    this.drawTrails(dt, camera);
    this.drawSlashes(dt);
    this.light.intensity = this.light.intensity < 0.05 ? 0 : this.light.intensity * Math.pow(0.5, dt / 0.022);
    for (const b of this.beams) {
      if (!b.mesh.visible) continue;
      b.age += dt;
      const t = b.age / b.life;
      if (t >= 1) {
        b.mesh.visible = false;
        continue;
      }
      if (b.stay) {
        b.mesh.position.copy(b.from);
        b.mesh.lookAt(b.to);
        const w = b.width * (1 - t) ** 1.5;
        b.mesh.scale.set(w, w, Math.max(b.from.distanceTo(b.to), 0.01));
        b.material.color.copy(b.color).multiplyScalar(2.6);
        b.material.opacity = 1 - t * 0.7;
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
      f.mesh.rotateZ(f.spin + (f.mesh.geometry === this.shapes.cut ? 0 : t * 0.5));
      f.mesh.scale.setScalar(f.from + (f.to - f.from) * (1 - (1 - t) ** 3));
      f.material.opacity = 1 - t * t;
    }
  }

  clear() {
    this.puffs.clear();
    for (const b of this.bits) b.age = b.life;
    for (const f of this.flashes) f.mesh.visible = false;
    for (const b of this.beams) b.mesh.visible = false;
    this.sight.visible = false;
    for (const s of this.slashes) (s.points.length = 0), (s.mesh.visible = false);
    for (const t of this.trails) for (const q of t.points) q.age = 9;
    this.light.intensity = 0;
    this.write();
  }

  private write() {
    this.bits.forEach((b, i) => {
      const left = b.life > 0 ? Math.max(0, 1 - b.age / b.life) : 0;
      this.dummy.position.copy(b.p);
      this.dummy.rotation.copy(b.turn);
      const speed = b.v.length();
      if (b.hot && speed > 0.6) {
        // A spark is a streak: it points where it flies and is as long as it is fast.
        this.dummy.lookAt(tmp.copy(b.p).add(b.v));
        this.dummy.scale.set(b.size.x * 0.32, b.size.x * 0.32, b.size.x * (1 + speed * 0.75)).multiplyScalar(Math.max(left ** 0.5, 1e-5));
      } else this.dummy.scale.copy(b.size).multiplyScalar(Math.max(left ** 0.5, 1e-5));
      this.dummy.updateMatrix();
      this.shards.setMatrixAt(i, this.dummy.matrix);
      this.shards.setColorAt(i, b.hot ? tint.copy(b.color).multiplyScalar(1 + b.hot * 2.6 * left) : b.color);
    });
    this.shards.instanceMatrix.needsUpdate = true;
    if (this.shards.instanceColor) this.shards.instanceColor.needsUpdate = true;
  }
}
