export type Vec3 = [number, number, number];

/** Boxes and wedges sit on `at`: x and z are the centre, y is the bottom. Rotation is in degrees. */
export type Piece =
  | { kind: 'box'; at: Vec3; size: Vec3; color: number; turn?: number; ghost?: boolean; glow?: boolean; noShadow?: boolean }
  /** Rises toward -z before turning. */
  | { kind: 'wedge'; at: Vec3; size: Vec3; color: number; turn?: number }
  /** Climbs toward -z before turning, starting at `at`. */
  | { kind: 'stairs'; at: Vec3; width: number; steps: number; rise: number; run: number; color: number; turn?: number }
  | { kind: 'pillar'; at: Vec3; radius: number; height: number; color: number; sides?: number };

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

export interface StageData {
  name: string;
  spawn: { at: Vec3; facing: number };
  /** Where the opponent waits. */
  opponent: { at: Vec3; facing: number };
  bounds: { halfX: number; halfZ: number; height: number };
  pieces: Piece[];
  /** Cardboard boxes the player can knock around. */
  props: { at: Vec3; size: Vec3; turn: number }[];
  /** Weapons lying around. `at` is the surface they lie on. */
  items: { kind: 'pistol' | 'smg' | 'shotgun' | 'bottle'; at: Vec3; turn: number }[];
  labels: Label[];
  tape: Tape[];
}
