import type { Breakable, Decor, LoadSpot, PanelLook, Piece, StageData, HotSpot, Step, Surface, TreeName, Vec3 } from '../world/stageTypes';
import type { WeaponKind } from '../combat/weapons';
import { DEG, seededRandom } from '../core/math';

type Look = { turn?: number; glow?: boolean; noShadow?: boolean; tilt?: [number, number] };
type Lamp = { at: Vec3; color: number; intensity: number; distance: number };

/** Everything the parts of a level add up to. */
export interface Pile {
  pieces: Piece[];
  props: StageData['props'];
  breakables: Breakable[];
  items: StageData['items'];
  zips: NonNullable<StageData['zips']>;
  lamps: Lamp[];
  doors: { at: Vec3; kind: string }[];
  hot: HotSpot[];
  traps: NonNullable<StageData['traps']>;
  loads: LoadSpot[];
  chase: Step[];
  exit: Vec3 | null;
  decor: Pick<Decor, 'signs' | 'steams' | 'shafts' | 'hanging' | 'posters' | 'panes' | 'fires' | 'houses' | 'trees' | 'waters' | 'screens'>;
}
export const pile = (): Pile => ({
  pieces: [], props: [], breakables: [], items: [], zips: [], lamps: [], doors: [], hot: [], traps: [], loads: [], chase: [], exit: null,
  decor: { signs: [], steams: [], shafts: [], hanging: [], posters: [], panes: [], fires: [], houses: [], trees: [], waters: [], screens: [] },
});

/** Deeper or lighter versions of a colour, for edges and trims. */
export function shade(color: number, by: number) {
  const f = (s: number) => {
    const v = (color >> s) & 255;
    return Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by) << s;
  };
  return f(16) | f(8) | f(0);
}
export const mixColor = (list: readonly number[], random: () => number) => list[Math.floor(random() * list.length)];

/**
 * Puts one part together in its own space: x to its left and right, y up, z out of its front.
 * What you see never gets in anybody's way. What stops a body is said with `solid`.
 */
export class Kit {
  readonly random: () => number;
  private readonly s: number;
  private readonly c: number;

  constructor(readonly out: Pile, private readonly at: Vec3, private readonly turn: number, seed: number) {
    this.s = Math.sin(turn * DEG);
    this.c = Math.cos(turn * DEG);
    this.random = seededRandom(seed);
  }

  /** Which way the part is turned, in degrees. */
  get facing() {
    return this.turn;
  }
  /** A point of the part in the world. */
  to([x, y, z]: Vec3): Vec3 {
    return [this.at[0] + x * this.c + z * this.s, this.at[1] + y, this.at[2] - x * this.s + z * this.c];
  }
  pick<T>(list: readonly T[]) {
    return list[Math.floor(this.random() * list.length)];
  }

  /** Stops bodies, bullets and the camera. Nothing to see. `slender` lets the camera pass. */
  solid(at: Vec3, size: Vec3, slender = false) {
    this.out.pieces.push({ kind: 'box', at: this.to(at), size, turn: this.turn, color: 0, hidden: true, slender });
  }
  box(at: Vec3, size: Vec3, color: number, surface?: Surface, look: Look = {}) {
    this.out.pieces.push({ kind: 'box', at: this.to(at), size, color, surface, ghost: true, ...look, turn: this.turn + (look.turn ?? 0) });
  }
  /** A box you see and can stand on. */
  block(at: Vec3, size: Vec3, color: number, surface?: Surface, look: Look & { slender?: boolean } = {}) {
    this.out.pieces.push({ kind: 'box', at: this.to(at), size, color, surface, ...look, turn: this.turn + (look.turn ?? 0) });
  }
  pillar(at: Vec3, radius: number, height: number, color: number, o: { sides?: number; surface?: Surface; top?: number; solid?: boolean; slender?: boolean; glow?: boolean } = {}) {
    this.out.pieces.push({ kind: 'pillar', at: this.to(at), radius, height, color, sides: o.sides ?? 10, surface: o.surface, top: o.top, ghost: !o.solid, slender: o.slender, glow: o.glow });
  }
  bar(from: Vec3, to: Vec3, radius: number, color: number, surface?: Surface, sides = 6, glow = false) {
    this.out.pieces.push({ kind: 'bar', from: this.to(from), to: this.to(to), radius, color, surface, sides, glow });
  }
  ball(at: Vec3, size: Vec3, color: number, glow = false) {
    this.out.pieces.push({ kind: 'ball', at: this.to(at), size, color, glow });
  }
  stairs(at: Vec3, width: number, steps: number, rise: number, run: number, color: number) {
    this.out.pieces.push({ kind: 'stairs', at: this.to(at), width, steps, rise, run, color, turn: this.turn });
  }
  wedge(at: Vec3, size: Vec3, color: number) {
    this.out.pieces.push({ kind: 'wedge', at: this.to(at), size, color, turn: this.turn });
  }

  lamp(at: Vec3, color: number, intensity: number, distance: number) {
    this.out.lamps.push({ at: this.to(at), color, intensity, distance });
  }
  shaft(at: Vec3, radius: number, height: number, hue: number, amount = 0.2) {
    this.out.decor.shafts.push({ at: this.to(at), radius, height, hue, amount });
  }
  sign(text: string, at: Vec3, height: number, hue: string, flicker?: number, turn = 0) {
    this.out.decor.signs.push({ text, at: this.to(at), turn: this.turn + turn, height, hue, flicker });
  }
  /** Lettering that does not shine. */
  paint(text: string, at: Vec3, height: number, hue: string, turn = 0) {
    this.out.decor.signs.push({ text, at: this.to(at), turn: this.turn + turn, height, hue, paint: true });
  }
  steam(at: Vec3, width: number, height: number, amount: number, hue = 0xd9d2cc) {
    this.out.decor.steams.push({ at: this.to(at), width, height, amount, hue });
  }
  hang(at: Vec3, drop: number, look: 'lantern' | 'shade', hue: number) {
    this.out.decor.hanging.push({ at: this.to(at), drop, look, hue });
  }
  poster(at: Vec3, width: number, tilt = 0, sheet = Math.floor(this.random() * 8), turn = 0) {
    this.out.decor.posters.push({ at: this.to(at), turn: this.turn + turn, width, tilt, sheet });
  }
  pane(at: Vec3, width: number, height: number) {
    this.out.decor.panes.push({ at: this.to(at), turn: this.turn, width, height });
  }
  fire(at: Vec3, radius: number, height: number, gas = false) {
    this.out.decor.fires.push({ at: this.to(at), radius, height, gas });
  }

  tree(kind: TreeName, at: Vec3, size: Vec3, color = 0, turn = this.random() * 360) {
    this.out.decor.trees.push({ kind, at: this.to(at), size, turn: this.turn + turn, color });
  }
  water(at: Vec3, size: [number, number], color = 0x2c4a50, flow = 0) {
    this.out.decor.waters.push({ at: this.to(at), size, turn: this.turn, color, flow });
  }
  screen(at: Vec3, width: number, height: number, show = Math.floor(this.random() * 6), turn = 0) {
    this.out.decor.screens.push({ at: this.to(at), turn: this.turn + turn, width, height, show });
  }

  /** Burns whoever is thrown into it. */
  hot(at: Vec3, size: [number, number], height: number, kind?: HotSpot['kind']) {
    this.out.hot.push({ at: this.to(at), size, height, turn: this.turn, ...(kind && { kind }) });
  }
  /** Closes a way until somebody goes through it. `at` is the middle of its foot. */
  panel(look: PanelLook, at: Vec3, size: Vec3, color: number, turn = 0) {
    this.out.breakables.push({ kind: 'panel', look, at: this.to(at), size, color, turn: this.turn + turn });
  }
  breaks(kind: Breakable['kind'], at: Vec3, color: number, size?: Vec3) {
    // Tables stand square to the room.
    const across = Math.abs(this.s) > 0.7;
    this.out.breakables.push({ kind, at: this.to(at), color, size: size && (across ? [size[2], size[1], size[0]] : size) });
  }
  loose(look: 'carton' | 'stool', at: Vec3, size: Vec3, turn = 0) {
    this.out.props.push({ at: this.to(at), size, turn: this.turn + turn, look });
  }
  item(kind: WeaponKind, at: Vec3, turn = 0) {
    this.out.items.push({ kind, at: this.to(at), turn: this.turn + turn });
  }
}
