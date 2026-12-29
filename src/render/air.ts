import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { cameraPosition, float, fract, hash, instanceIndex, mix, mx_noise_float, positionLocal, sin, smoothstep, time, uv, vec2, vec3, vec4, instancedBufferAttribute, cameraWorldMatrix } from 'three/tsl';

const COUNT = [0, 220, 620] as const;

/**
 * What floats in the air around the camera: dust that glints, and glowing ash where something burns.
 * Every speck lives in a box that travels with the camera and comes back in on the other side, so
 * a few hundred are enough for any level.
 */
export function floating(amount: 0 | 1 | 2, o: { hue: number; embers: number }) {
  const r = (k: number) => hash(instanceIndex.add(k * 977)), box = vec3(11, 5, 11);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const hot = r(11).lessThan(o.embers).select(float(1), float(0));
  const wind = vec3(time.mul(0.16), time.mul(mix(float(-0.035), float(0.5), hot)), time.mul(-0.1)).mul(r(5).add(0.4));
  const sway = vec3(sin(time.mul(0.7).add(r(6).mul(20))), sin(time.mul(0.5).add(r(7).mul(20))).mul(0.4), sin(time.mul(0.6).add(r(8).mul(20)))).mul(mix(float(0.22), float(0.5), hot));
  const home = vec3(r(1), r(2), r(3)).mul(box).add(wind).add(sway);
  // The place in the box nearest to the camera.
  const inside = fract(home.sub(cameraPosition).div(box)).sub(0.5).mul(box), away = inside.length();
  m.positionNode = positionLocal.mul(r(4).mul(0.9).add(0.35)).mul(mix(float(1), float(1.5), hot)).add(inside).add(cameraPosition);
  const c = new THREE.Color(o.hue), glint = sin(time.mul(r(9).mul(2).add(0.7)).add(r(10).mul(30))).mul(0.5).add(0.5).pow(2);
  const seen = smoothstep(float(0.25), float(0.9), away).mul(smoothstep(float(5.4), float(3), away));
  m.colorNode = mix(vec3(c.r, c.g, c.b).mul(glint.mul(0.5).add(0.06)), vec3(5.5, 1.5, 0.25).mul(glint.mul(0.7).add(0.3)), hot).mul(seen);
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.0052), m, COUNT[amount]);
  const one = new THREE.Matrix4();
  for (let i = 0; i < COUNT[amount]; i++) mesh.setMatrixAt(i, one);
  mesh.frustumCulled = false;
  return mesh;
}

const PUFFS = 72;
interface Puff { p: THREE.Vector3; v: THREE.Vector3; from: number; to: number; age: number; life: number; thick: number; hue: THREE.Color; rise: number }

/** Smoke, dust and spray as soft clouds that spread, slow down and thin out. */
export class Puffs {
  readonly mesh: THREE.InstancedMesh;
  /** 0 for none, up to 2. */
  amount: 0 | 1 | 2 = 1;
  private readonly list: Puff[];
  private readonly place = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
  private readonly look = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
  private next = 0;

  constructor(private readonly random: () => number) {
    this.list = Array.from({ length: PUFFS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), from: 0, to: 0, age: 1, life: 0, thick: 0, hue: new THREE.Color(), rise: 0 }));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const place = instancedBufferAttribute(this.place) as unknown as ReturnType<typeof vec3> & { w: ReturnType<typeof float>; xyz: ReturnType<typeof vec3> }, look = instancedBufferAttribute(this.look) as unknown as typeof place;
    // Always turned to the camera.
    m.positionNode = place.xyz.add((cameraWorldMatrix as unknown as Node<'mat4'>).mul(vec4(positionLocal.xy.mul(place.w), 0, 0)).toVec4().xyz);
    const id = float(instanceIndex).mul(3.7), p = uv().sub(0.5);
    const billow = mx_noise_float(vec3(p.mul(3.4).add(vec2(id, 0)), time.mul(0.5).add(id))).mul(0.5).add(mx_noise_float(vec3(p.mul(8), id)).mul(0.25));
    m.colorNode = look.xyz;
    m.opacityNode = smoothstep(float(0.5), float(0.08), p.length().sub(billow.mul(0.2))).mul(billow.add(0.75)).saturate().mul(look.w);
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, PUFFS);
    const one = new THREE.Matrix4();
    for (let i = 0; i < PUFFS; i++) this.mesh.setMatrixAt(i, one);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  add(n: number, at: THREE.Vector3Like, o: { angle?: number; speed: number; spread: number; up: number; from: number; to: number; life: number; thick: number; hue: number; rise?: number }) {
    const count = Math.round(n * [0, 1, 1.7][this.amount]), r = () => this.random() * 2 - 1;
    for (let i = 0; i < count; i++) {
      const p = this.list[this.next++ % PUFFS], a = o.angle ?? this.random() * Math.PI * 2;
      p.p.set(at.x + r() * o.from * 0.4, at.y + r() * o.from * 0.3, at.z + r() * o.from * 0.4);
      p.v.set(Math.sin(a) + r() * o.spread, o.up + r() * o.spread * 0.4, Math.cos(a) + r() * o.spread).multiplyScalar(o.speed * (0.4 + this.random() * 0.8));
      Object.assign(p, { from: o.from * (0.7 + this.random() * 0.6), to: o.to * (0.7 + this.random() * 0.6), age: 0, life: o.life * (0.7 + this.random() * 0.6), thick: o.thick, rise: o.rise ?? 0.1 });
      p.hue.set(o.hue);
    }
  }
  update(dt: number) {
    let any = false;
    this.list.forEach((p, i) => {
      if (p.age < p.life) {
        any = true;
        p.age += dt;
        p.v.multiplyScalar(Math.max(0, 1 - 3.4 * dt));
        p.p.addScaledVector(p.v, dt);
        p.p.y += p.rise * dt;
      }
      const t = p.life ? Math.min(1, p.age / p.life) : 1, grown = 1 - (1 - t) ** 2.4;
      this.place.setXYZW(i, p.p.x, p.p.y, p.p.z, t < 1 ? p.from + (p.to - p.from) * grown : 0);
      this.look.setXYZW(i, p.hue.r, p.hue.g, p.hue.b, t < 1 ? p.thick * Math.min(1, t * 12) * (1 - t) ** 1.5 : 0);
    });
    this.mesh.visible = any;
    this.place.needsUpdate = this.look.needsUpdate = true;
  }
  clear() {
    for (const p of this.list) p.age = p.life;
  }
}
