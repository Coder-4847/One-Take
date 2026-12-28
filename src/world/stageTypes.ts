import type { WeaponKind } from '../combat/weapons';
export type Vec3 = [number, number, number];

/** What a thing is made of: decides its fine relief and shine. */
export type Surface = 'concrete' | 'brick' | 'plaster' | 'metal' | 'wood' | 'tar' | 'tile';

/** Boxes and wedges sit on `at`: x and z are the centre, y is the bottom. Rotation is in degrees. */
export type Piece =
  | { kind: 'box'; at: Vec3; size: Vec3; color: number; turn?: number; ghost?: boolean; glow?: boolean; noShadow?: boolean; hidden?: boolean; slender?: boolean; surface?: Surface }
  /** Rises toward -z before turning. */
  | { kind: 'wedge'; at: Vec3; size: Vec3; color: number; turn?: number }
  /** Climbs toward -z before turning, starting at `at`. */
  | { kind: 'stairs'; at: Vec3; width: number; steps: number; rise: number; run: number; color: number; turn?: number }
  | { kind: 'pillar'; at: Vec3; radius: number; height: number; color: number; sides?: number; hidden?: boolean; surface?: Surface };

export interface Label {
  text: string;
  at: Vec3;
  /** Height of the letters in metres. */
  height: number;
  color: string;
  on: 'floor' | 'wall';
  turn?: number;
}

export interface Tape {
  from: [number, number];
  to: [number, number];
  color: number;
  width?: number;
}

/** Gives way in a fight. `at` is the centre of its foot. */
export interface Breakable { kind: 'table' | 'bottle' | 'bowl' | 'jar'; at: Vec3; size?: Vec3; color: number }

/** Light, air and colour of a place. */
export interface Mood {
  background: number;
  fog: { color: number; near: number; far: number };
  hemi: { sky: number; ground: number; intensity: number };
  key: { color: number; intensity: number; from: Vec3; area: number; depth: number };
  rim: { color: number; intensity: number; from: Vec3 };
  lamps: { at: Vec3; color: number; intensity: number; distance: number }[];
  exposure: number;
  /** Multiplies dark and light parts of the picture. */
  shadows: Vec3;
  lights: Vec3;
  bloom: number;
  /** The key light and its shadows travel with her, for places too big for one shadow map. */
  roaming?: boolean;
}

export interface StageData {
  name: string;
  spawn: { at: Vec3; facing: number };
  /** Where the opponent waits. */
  opponent: { at: Vec3; facing: number };
  bounds: { halfX: number; halfZ: number; height: number };
  pieces: Piece[];
  /** Cardboard boxes the player can knock around. */
  props: { at: Vec3; size: Vec3; turn: number; look?: 'carton' | 'stool' | 'crate' }[];
  breakables?: Breakable[];
  /** Ways in for the opponents of a take. A stage without doors has one opponent who keeps getting up. */
  doors?: { at: Vec3; facing: number }[];
  /** How the room around the pieces is built. */
  shell?: 'warehouse' | 'bar' | 'roofs';
  /** Where opponents wait along a route, and the lines she can ride. */
  posts?: { at: Vec3; facing: number; area: [number, number, number, number]; men?: number }[];
  zips?: { from: Vec3; to: Vec3 }[];
  /** Where the title picture is taken from, in radians round from her face. */
  titleSide?: number;
  /** Below this height is the street. Falling there puts her back on the last roof. */
  pit?: number;
  mood?: Mood;
  /** Weapons lying around. `at` is the surface they lie on. */
  items: { kind: WeaponKind; at: Vec3; turn: number }[];
  labels: Label[];
  tape: Tape[];
}
