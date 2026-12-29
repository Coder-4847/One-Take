import type * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { Fn, float, interleavedGradientNoise, mix, screenCoordinate, smoothstep, texture, uniform, vec2, vogelDiskSample } from 'three/tsl';

/** Counts frames while the picture is smoothed over several of them, so grain falls differently in each. 0 otherwise. */
export const jitter = uniform(0);
export const grainAt = () => interleavedGradientNoise(screenCoordinate.xy.add(jitter.mul(5.588238)));

const LAYOUT = { 2: { search: 5, taps: 9 }, 3: { search: 8, taps: 18 } } as const;

/**
 * Shadows that are sharp where a thing touches the ground and soften with its height, as from a real
 * lamp. How far away the thing is comes from asking the shadow map again for points closer to the light,
 * which works the same on both graphics backends.
 */
export function softShadow(key: { area: number; depth: number }, level: 2 | 3) {
  const { search, taps } = LAYOUT[level], metre = 1 / (key.area * 2), deep = 1 / key.depth;
  return Fn((input: unknown) => {
    const { depthTexture, shadowCoord } = input as { depthTexture: THREE.DepthTexture; shadowCoord: Node<'vec3'> };
    const phi = grainAt().mul(6.2832);
    // Tall as well as wide: the map covers fewer metres from top to bottom.
    const across = vec2(metre, metre / 0.78);
    const blocked = (at: Node<'vec2'>, closer: number) => texture(depthTexture, at).compare(shadowCoord.z.sub(closer * deep) as never).oneMinus();
    let near: Node<'float'> = float(0), mid: Node<'float'> = float(0), far: Node<'float'> = float(0);
    for (let i = 0; i < search; i++) {
      const at = shadowCoord.xy.add(vogelDiskSample(i as never, search as never, phi).mul(across).mul(0.32)) as unknown as Node<'vec2'>;
      near = near.add(blocked(at, 0.02)) as unknown as Node<'float'>;
      mid = mid.add(blocked(at, 1)) as unknown as Node<'float'>;
      far = far.add(blocked(at, 3.6)) as unknown as Node<'float'>;
    }
    const some = near.max(0.001);
    const radius = mix(float(0.018), float(0.1), smoothstep(float(0), float(1), mid.div(some))).add(far.div(some).mul(0.16)).toVar();
    let light: Node<'float'> = float(0);
    for (let i = 0; i < taps; i++) light = light.add(texture(depthTexture, shadowCoord.xy.add(vogelDiskSample(i as never, taps as never, phi.add(1.7)).mul(across).mul(radius)) as never).compare(shadowCoord.z as never)) as unknown as Node<'float'>;
    return light.div(taps);
  });
}
