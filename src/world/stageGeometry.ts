import type { Piece, StageData, Surface, Vec3 } from './stageTypes';
import { Euler, Quaternion, Vector3 } from 'three';
import { GROUPS, RAPIER, type World } from '../physics/physics';

export interface Solid {
  shape: 'box' | 'wedge' | 'pillar' | 'ball';
  /** Centre of the shape. */
  center: Vec3;
  /** Full size. For pillars: diameter, height, diameter. */
  size: Vec3;
  /** Rotation about y in radians. */
  turn: number;
  color: number;
  sides: number;
  ghost: boolean;
  glow: boolean;
  shadow: boolean;
  /** Solid but not drawn. */
  hidden?: boolean;
  /** Thin enough for the camera to slip past. */
  slender?: boolean;
  surface?: Surface;
  /** Full rotation, for things that lean. */
  q?: [number, number, number, number];
  /** Radius at the top of a pillar. */
  top?: number;
}

const rad = (deg = 0) => (deg * Math.PI) / 180;

/** Turns authored pieces into simple solids, shared by the renderer and the physics. */
export function expandPiece(p: Piece): Solid[] {
  const base = { sides: 0, ghost: false, glow: false, shadow: true, color: p.color };
  switch (p.kind) {
    case 'box':
    case 'wedge':
      return [{
        ...base,
        shape: p.kind,
        center: [p.at[0], p.at[1] + p.size[1] / 2, p.at[2]],
        size: p.size,
        turn: rad(p.turn),
        ghost: p.kind === 'box' && !!p.ghost,
        glow: p.kind === 'box' && !!p.glow,
        hidden: p.kind === 'box' && !!p.hidden,
        slender: p.kind === 'box' && !!p.slender,
        surface: p.kind === 'box' ? p.surface : undefined,
        shadow: !(p.kind === 'box' && p.noShadow),
        q: p.kind === 'box' && p.tilt ? new Quaternion().setFromEuler(new Euler(rad(p.tilt[0]), rad(p.turn), rad(p.tilt[1]), 'YZX')).toArray() : undefined,
      }];
    case 'pillar':
      return [{
        ...base,
        shape: 'pillar',
        center: [p.at[0], p.at[1] + p.height / 2, p.at[2]],
        size: [p.radius * 2, p.height, p.radius * 2],
        turn: 0,
        sides: p.sides ?? 8,
        hidden: p.hidden,
        surface: p.surface,
        ghost: !!p.ghost,
        glow: !!p.glow,
        slender: !!p.slender,
        top: p.top,
      }];
    case 'bar': {
      const a = new Vector3(...p.from), b = new Vector3(...p.to), length = a.distanceTo(b) || 0.001;
      return [{
        ...base,
        shape: 'pillar',
        center: a.clone().lerp(b, 0.5).toArray(),
        size: [p.radius * 2, length, p.radius * 2],
        turn: 0,
        sides: p.sides ?? 6,
        ghost: true,
        glow: !!p.glow,
        surface: p.surface,
        q: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), b.sub(a).divideScalar(length)).toArray(),
      }];
    }
    case 'ball':
      return [{ ...base, shape: 'ball', center: [p.at[0], p.at[1] + p.size[1] / 2, p.at[2]], size: p.size, turn: 0, ghost: true, glow: !!p.glow }];
    case 'stairs': {
      const turn = rad(p.turn);
      return Array.from({ length: p.steps }, (_, i): Solid => {
        const h = p.rise * (i + 1);
        const d = -(i + 0.5) * p.run;
        return {
          ...base,
          shape: 'box',
          center: [p.at[0] + Math.sin(turn) * d, p.at[1] + h / 2, p.at[2] + Math.cos(turn) * d],
          size: [p.width, h, p.run],
          turn,
        };
      });
    }
  }
}

/** Corner points of a wedge that rises toward -z, centred on its bounds. */
export function wedgePoints([w, h, l]: Vec3): Float32Array {
  const x = w / 2, y = h / 2, z = l / 2;
  return new Float32Array([-x, -y, z, x, -y, z, -x, -y, -z, x, -y, -z, -x, y, -z, x, y, -z]);
}

export function buildColliders(world: World, stage: StageData) {
  const add = (desc: RAPIER.ColliderDesc, slender = false) =>
    world.createCollider(desc.setCollisionGroups(slender ? GROUPS.slender : GROUPS.static).setFriction(0.8));

  const { halfX, halfZ, height } = stage.bounds;
  if (!stage.floating) add(RAPIER.ColliderDesc.cuboid(halfX + 1, 0.5, halfZ + 1).setTranslation(0, -0.5, 0));
  for (const s of [-1, 1]) {
    add(RAPIER.ColliderDesc.cuboid(0.5, height, halfZ + 1).setTranslation(s * (halfX + 0.5), height, 0));
    add(RAPIER.ColliderDesc.cuboid(halfX + 1, height, 0.5).setTranslation(0, height, s * (halfZ + 0.5)));
  }

  for (const s of stage.pieces.flatMap(expandPiece)) {
    if (s.ghost) continue;
    const [w, h, l] = s.size;
    let desc: RAPIER.ColliderDesc | null;
    if (s.shape === 'box') desc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2);
    else if (s.shape === 'pillar') desc = RAPIER.ColliderDesc.cylinder(h / 2, w / 2);
    else desc = RAPIER.ColliderDesc.convexHull(wedgePoints(s.size));
    if (!desc) throw new Error('Stage piece has no volume');
    add(
      desc
        .setTranslation(...s.center)
        .setRotation({ x: 0, y: Math.sin(s.turn / 2), z: 0, w: Math.cos(s.turn / 2) }),
      s.slender,
    );
  }
}

export function buildProps(world: World, stage: StageData): RAPIER.RigidBody[] {
  return stage.props.map((p) => {
    const a = rad(p.turn);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.at[0], p.at[1] + p.size[1] / 2 + 0.005, p.at[2])
        .setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
        .setLinearDamping(0.25)
        .setAngularDamping(0.6)
        .setSleeping(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(p.size[0] / 2, p.size[1] / 2, p.size[2] / 2)
        .setDensity(14)
        .setFriction(0.65)
        .setRestitution(0.08)
        .setCollisionGroups(GROUPS.prop),
      body,
    );
    return body;
  });
}
