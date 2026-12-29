import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { attribute, cameraPosition, float, mix, mx_noise_float, normalView, normalWorld, positionGeometry, positionView, positionViewDirection, positionWorld, sin, smoothstep, step, vec3 } from 'three/tsl';

/** What a part of a body is made of. Written into the mesh, read by the material. */
export const MATTER = { cloth: 0, skin: 1, hair: 2, hard: 3, eye: 4, light: 5 } as const;

let fine = true;
const worn = new Set<() => void>();
export function bodyDetail(on: boolean) {
  if (on === fine) return;
  fine = on;
  for (const again of worn) again();
}

/** One material for a whole body: skin that lets light through, folded cloth with a weave, hair and leather. */
export function bodyMaterial() {
  const m = new THREE.MeshSSSNodeMaterial({ vertexColors: true, roughness: 0.74, flatShading: true });
  // A thin cool edge, strongest from above, keeps the silhouette clear in every light.
  const facing = positionViewDirection.dot(normalView).saturate(), rim = facing.oneMinus().pow(3.2);
  const edge = vec3(0.34, 0.46, 0.6).mul(rim).mul(normalWorld.y.mul(0.5).add(0.6).saturate());
  const dress = () => {
    m.needsUpdate = true;
    if (!fine) {
      m.colorNode = m.roughnessNode = m.normalNode = null;
      m.thicknessColorNode = null as never;
      m.emissiveNode = edge.mul(0.55);
      return;
    }
    const kind = attribute<'float'>('matter', 'float'), is = (k: number) => step(kind.sub(k).abs(), 0.5) as unknown as Node<'float'>;
    const skin = is(MATTER.skin), hair = is(MATTER.hair), hard = is(MATTER.hard), eye = is(MATTER.eye), cloth = is(MATTER.cloth), light = is(MATTER.light);
    // Worked out on the body before it moves, so nothing swims.
    const p = positionGeometry, close = smoothstep(float(5), float(1.2), positionWorld.sub(cameraPosition).length());
    const folds = mx_noise_float(p.mul(vec3(13, 5, 13))).add(mx_noise_float(p.mul(vec3(31, 15, 31)).add(7)).mul(0.45));
    const weave = sin(p.x.add(p.z).mul(1500)).mul(sin(p.y.mul(1500))).mul(smoothstep(float(2.4), float(0.9), positionWorld.sub(cameraPosition).length()));
    const pores = mx_noise_float(p.mul(260)).mul(close), blush = mx_noise_float(p.mul(19)).mul(0.5).add(0.5);
    const strands = mx_noise_float(p.mul(vec3(170, 14, 170)));
    const base = attribute<'vec3'>('color', 'vec3');
    const tone = cloth.mul(folds.mul(0.13).add(weave.mul(0.07))).add(hair.mul(strands).mul(0.35)).add(skin.mul(pores).mul(0.05)).add(1);
    // The colour of the part itself is multiplied in by the material.
    m.colorNode = vec3(tone).mul(mix(vec3(1), mix(vec3(1.03, 0.99, 0.97), vec3(1.07, 0.88, 0.84), blush), skin)) as never;
    m.roughnessNode = cloth.mul(float(0.82).sub(folds.mul(0.07))).add(skin.mul(float(0.47).add(pores.mul(0.1)).add(blush.mul(0.08)))).add(hair.mul(strands.mul(0.12).add(0.58))).add(hard.mul(folds.mul(0.12).add(0.4))).add(eye.mul(0.08)).clamp(0.05, 1) as never;
    // Folds and pores bend the light: the slope of the height, measured on the screen.
    const height = cloth.mul(folds).mul(0.019).add(skin.mul(pores).mul(0.0006)).add(hair.mul(strands).mul(0.0011)).add(hard.mul(folds).mul(0.002));
    m.normalNode = bend(height as unknown as Node<'float'>) as never;
    // Light from behind glows red through ears, nose and fingers. Thin cloth lets a little through as well.
    m.thicknessColorNode = mix(base.mul(0.22), vec3(0.95, 0.24, 0.1), skin).mul(hard.add(eye).oneMinus()) as never;
    m.thicknessDistortionNode = float(0.35) as never;
    m.thicknessAmbientNode = skin.mul(0.09) as never;
    m.thicknessAttenuationNode = float(0.085) as never;
    m.thicknessPowerNode = float(3) as never;
    m.thicknessScaleNode = float(2.6) as never;
    // Fibres catch the light at the edge of cloth.
    m.emissiveNode = edge.mul(mix(float(0.42), float(0.6), cloth)).add(base.mul(rim).mul(cloth).mul(0.1)).add(base.mul(light).mul(3.2)) as never;
  };
  worn.add(dress);
  dress();
  return m;
}

function bend(height: Node<'float'>) {
  const dx = positionView.dFdx(), dy = positionView.dFdy(), n = normalView, r1 = dy.cross(n), r2 = n.cross(dx), det = dx.dot(r1);
  const slope = height.dFdx().mul(r1).add(height.dFdy().mul(r2)).mul(det.sign());
  return det.abs().mul(n).sub(slope).normalize();
}
