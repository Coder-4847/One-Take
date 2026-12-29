import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { Fn, float, getViewPosition, lightShadowMatrix, mix, normalize, rtt, screenUV, smoothstep, texture, time, uniform, uniformArray, vec2, vec4 } from 'three/tsl';
import { seededRandom } from '../core/math';
import type { Mood } from '../world/stageTypes';
import { grainAt } from './softShadow';

export const LIT_LAMPS = 10;

/** Soft repeating noise for drifting haze. A picture is much cheaper to read than noise worked out on the spot. */
let haze: THREE.DataTexture | null = null;
function hazeTexture() {
  if (haze) return haze;
  const size = 128, data = new Uint8Array(size * size * 4), random = seededRandom(19);
  const grids = [4, 9, 21].map((n) => ({ n, v: Float32Array.from({ length: n * n }, () => random()) }));
  const ease = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let sum = 0;
    grids.forEach(({ n, v }, i) => {
      const u = (x / size) * n, w = (y / size) * n, a = Math.floor(u), b = Math.floor(w), s = ease(u - a), t = ease(w - b);
      const g = (p: number, q: number) => v[(q % n) * n + (p % n)];
      sum += ((g(a, b) * (1 - s) + g(a + 1, b) * s) * (1 - t) + (g(a, b + 1) * (1 - s) + g(a + 1, b + 1) * s) * t) * [0.55, 0.3, 0.15][i];
    });
    data.fill(sum * 255, (y * size + x) * 4, (y * size + x) * 4 + 4);
  }
  haze = new THREE.DataTexture(data, size, size);
  haze.wrapS = haze.wrapT = THREE.RepeatWrapping;
  haze.magFilter = haze.minFilter = THREE.LinearFilter;
  haze.needsUpdate = true;
  return haze;
}

/**
 * Light that can be seen in the air: beams of the key light where nothing is in its way, and a glow
 * round every lamp, both thicker where the haze drifts together. Worked out at half size.
 */
export class LitAir {
  private readonly toWorld = uniform(new THREE.Matrix4());
  private readonly unproject = uniform(new THREE.Matrix4());
  private readonly eye = uniform(new THREE.Vector3());
  private readonly keyColor = uniform(new THREE.Color());
  private readonly keyFrom = uniform(new THREE.Vector3(0, 1, 0));
  private readonly lamps = uniformArray(Array.from({ length: LIT_LAMPS }, () => new THREE.Vector4(0, -99, 0, 1)));
  private readonly hues = uniformArray(Array.from({ length: LIT_LAMPS }, () => new THREE.Vector4()));
  private readonly thick = uniform(1);
  private readonly shadow = texture(new THREE.DepthTexture(1, 1));
  private readonly ranked: { l: Mood['lamps'][number]; d: number }[] = [];
  readonly node: ReturnType<typeof rtt>;

  constructor(depth: { sample: (at: Node<'vec2'>) => Node<'vec4'> }, private readonly camera: THREE.PerspectiveCamera, private readonly key: THREE.DirectionalLight, private readonly mood: Mood, level: 1 | 2) {
    const placeholder = this.shadow.value as THREE.DepthTexture;
    placeholder.compareFunction = THREE.LessEqualCompare;
    const steps = level === 2 ? 22 : 11, noise = hazeTexture();
    const march = Fn(() => {
      const at = screenUV, view = getViewPosition(at, depth.sample(at as unknown as Node<'vec2'>).r, this.unproject);
      const end = this.toWorld.mul(vec4(view, 1)).xyz, ray = end.sub(this.eye), full = ray.length(), dir = ray.div(full);
      const long = full.min(34), dither = grainAt();
      const clump = (p: Node<'vec3'>) => {
        const drift = vec2(time.mul(0.011), time.mul(-0.007));
        return texture(noise, p.xz.mul(0.075).add(drift).add(p.y.mul(0.04)) as never).r.mul(texture(noise, p.xy.add(p.z.mul(0.6)).mul(0.13).sub(drift.mul(2)) as never).r).mul(3.2);
      };
      // The key light, step by step through its shadow map.
      const matrix = lightShadowMatrix(this.key);
      let beams: Node<'float'> = float(0);
      const stride = long.div(steps);
      for (let i = 0; i < steps; i++) {
        const p = this.eye.add(dir.mul(stride.mul(dither.add(i)))) as unknown as Node<'vec3'>;
        const s = matrix.mul(vec4(p, 1)), c = s.xyz.div(s.w);
        const inside = c.x.mul(c.x.oneMinus()).mul(c.y).mul(c.y.oneMinus()).greaterThan(0).select(float(1), float(0));
        const open = this.shadow.sample(vec2(c.x, c.y.oneMinus()) as never).compare(c.z.sub(0.001) as never);
        beams = beams.add(open.mul(inside).mul(clump(p)).mul(smoothstep(float(9), float(1), p.y).mul(0.75).add(0.25))) as unknown as Node<'float'>;
      }
      // Looking toward the light the air is brightest.
      const toward = dir.dot(normalize(this.keyFrom)).mul(0.5).add(0.5), phase = toward.pow(5).mul(1.6).add(0.32);
      let sum: Node<'vec3'> = this.keyColor.mul(beams).mul(stride).mul(phase).mul(0.0019) as unknown as Node<'vec3'>;
      // Each lamp, in one go: how much of its light the line of sight crosses.
      for (let i = 0; i < LIT_LAMPS; i++) {
        const lamp = this.lamps.element(i) as unknown as Node<'vec4'>, hue = this.hues.element(i) as unknown as Node<'vec4'>;
        const q = this.eye.sub(lamp.xyz), b = dir.dot(q), c = float(1).div(q.dot(q).sub(b.mul(b)).max(0.02).sqrt());
        const crossed = c.mul(full.add(b).mul(c).atan().sub(b.mul(c).atan()));
        // Nothing beyond its reach.
        const near = this.eye.add(dir.mul(b.negate().clamp(0, full))), reach = smoothstep(lamp.w, lamp.w.mul(0.25), near.sub(lamp.xyz).length());
        sum = sum.add(hue.rgb.mul(crossed).mul(reach).mul(mix(float(0.55), float(1), clump(near as unknown as Node<'vec3'>)))) as unknown as Node<'vec3'>;
      }
      return vec4(sum.mul(this.thick), 1);
    });
    this.node = rtt(march(), null as never, null as never, { depthBuffer: false } as never);
    (this.node as unknown as { setResolutionScale: (s: number) => void }).setResolutionScale(0.5);
  }

  /** `at` is where the lamps are ranked from: the ones near her matter most. */
  update(at: { x: number; y: number; z: number }) {
    const { camera, key, mood } = this, map = key.shadow.map as unknown as { depthTexture?: THREE.DepthTexture } | null;
    camera.updateMatrixWorld();
    this.toWorld.value.copy(camera.matrixWorld);
    this.unproject.value.copy(camera.projectionMatrixInverse);
    this.eye.value.setFromMatrixPosition(camera.matrixWorld);
    this.keyColor.value.copy(key.color).multiplyScalar(key.intensity);
    this.keyFrom.value.subVectors(key.position, key.target.position);
    this.thick.value = mood.haze ?? 1;
    if (map?.depthTexture) this.shadow.value = map.depthTexture;
    this.ranked.length = 0;
    for (const l of mood.lamps) this.ranked.push({ l, d: Math.hypot(l.at[0] - at.x, (l.at[1] - at.y) * 0.6, l.at[2] - at.z) });
    this.ranked.sort((a, b) => a.d - b.d);
    const last = Math.min(this.ranked[LIT_LAMPS]?.d ?? 60, 60), hue = new THREE.Color();
    for (let i = 0; i < LIT_LAMPS; i++) {
      const place = (this.lamps.array as THREE.Vector4[])[i], tint = (this.hues.array as THREE.Vector4[])[i], r = this.ranked[i];
      if (!r) {
        tint.set(0, 0, 0, 0);
        continue;
      }
      place.set(...r.l.at, r.l.distance);
      hue.set(r.l.color).multiplyScalar(r.l.intensity * 0.0013 * Math.min(1, Math.max(0, (last - r.d) / 6)));
      tint.set(hue.r, hue.g, hue.b, 0);
    }
  }
  dispose() {
    this.node.dispose();
  }
}
