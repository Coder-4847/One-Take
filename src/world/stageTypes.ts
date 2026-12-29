import type { Plan } from '../combat/take';
import type { WeaponKind } from '../combat/weapons';
export type Vec3 = [number, number, number];

/** What a thing is made of: decides its fine relief and shine. */
export type Surface = 'concrete' | 'brick' | 'plaster' | 'metal' | 'wood' | 'tar' | 'tile';

/** Boxes and wedges sit on `at`: x and z are the centre, y is the bottom. Rotation is in degrees. */
export type Piece =
  | { kind: 'box'; at: Vec3; size: Vec3; color: number; turn?: number; ghost?: boolean; glow?: boolean; noShadow?: boolean; hidden?: boolean; slender?: boolean; surface?: Surface; /** Leans over before it is turned: degrees about x, then z. Only for show. */ tilt?: [number, number] }
  /** Rises toward -z before turning. */
  | { kind: 'wedge'; at: Vec3; size: Vec3; color: number; turn?: number }
  /** Climbs toward -z before turning, starting at `at`. */
  | { kind: 'stairs'; at: Vec3; width: number; steps: number; rise: number; run: number; color: number; turn?: number }
  | { kind: 'pillar'; at: Vec3; radius: number; height: number; color: number; sides?: number; hidden?: boolean; surface?: Surface; ghost?: boolean; glow?: boolean; slender?: boolean; /** Radius at the top, when it is not the same. */ top?: number }
  /** A round bar from one point to another: pipes, legs, cables. Only for show. */
  | { kind: 'bar'; from: Vec3; to: Vec3; radius: number; color: number; sides?: number; surface?: Surface; glow?: boolean }
  /** A faceted lump. Only for show. */
  | { kind: 'ball'; at: Vec3; size: Vec3; color: number; glow?: boolean };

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

/** Burns whoever is driven into it. `size` is its width and depth. */
export interface HotSpot { at: Vec3; size: [number, number]; height: number; turn: number }

export type WallName = 'houses' | 'tiles' | 'brick' | 'concrete' | 'panels';
export type GroundName = 'asphalt' | 'paving' | 'tiles' | 'planks' | 'concrete';
export type RoofName = 'open' | 'beams' | 'slab' | 'trusses';
/** Everything in a level that is only there to be seen, apart from its boxes. */
export interface Decor {
  shell: { size: [number, number]; height: number; walls: WallName; wallColor: number; ground: GroundName; groundColor: number; roof: RoofName; rain: boolean; clutter: number; lanterns?: boolean; seed: number };
  openings: { side: 0 | 1 | 2 | 3; along: number; look: 'curtain' | 'steel'; light: number }[];
  signs: { text: string; at: Vec3; turn: number; height: number; hue: string; flicker?: number; paint?: boolean }[];
  steams: { at: Vec3; width: number; height: number; amount: number; hue: number }[];
  /** Shafts of light under a lamp. */
  shafts: { at: Vec3; radius: number; height: number; hue: number; amount: number }[];
  /** Things that hang and swing. `at` is the hook. */
  hanging: { at: Vec3; drop: number; look: 'lantern' | 'shade'; hue: number }[];
  posters: { at: Vec3; turn: number; width: number; tilt: number; sheet: number }[];
  panes: { at: Vec3; turn: number; width: number; height: number }[];
  fires: { at: Vec3; radius: number; height: number; gas?: boolean }[];
  /** Houses with windows: x and z from, x and z to. */
  houses: { box: [number, number, number, number]; height: number; wall: 'brick' | 'plaster' | 'concrete'; color: number; lit: number }[];
}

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
  /** How much of the light shows in the air. 1 when not given. */
  haze?: number;
  /** Strength of the light that comes from the surroundings. 1 when not given. */
  surroundings?: number;
  /** The key light and its shadows travel with her, for places too big for one shadow map. */
  roaming?: boolean;
  sky?: { low: Vec3; high: Vec3; cloudLow: Vec3; cloudHigh: Vec3; moon?: { at: Vec3; size: number; hue: Vec3 } };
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
  /** Stoves and fires. */
  hot?: HotSpot[];
  /** Where she leaves when everybody is down. Without one the last man ends the take. */
  exit?: Vec3;
  /** How the room around the pieces is built. */
  shell?: 'warehouse' | 'bar' | 'roofs' | 'level';
  /** Half the width and depth between the walls you see, when the bounds lie further out. */
  room?: { x: number; z: number };
  /** 0 dry to 1 soaked. */
  wet?: number;
  /** What a level brings that is neither a box nor breakable: signs, lamps, steam, walls. */
  decor?: Decor;
  /** Who comes in each group. Without it the usual mix is used. */
  groups?: Plan[];
  /** Opponents look for a way round walls. */
  maze?: boolean;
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
