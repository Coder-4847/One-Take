import type { Reaction } from './moves';

/**
 * Every weapon as plain data. Model space: the barrel or blade points along +z, up is +y, and the
 * grip is at the origin. A cutting edge faces -y, toward the knuckles.
 */
export type WeaponKind =
  | 'pistol' | 'revolver' | 'smg' | 'rifle' | 'shotgun'
  | 'laserpistol' | 'laserrifle'
  | 'knife' | 'katana' | 'baton' | 'wok' | 'shield'
  | 'bolt' | 'flare'
  | 'bat' | 'axe' | 'extinguisher' | 'crossbow'
  | 'cargohook' | 'wrench' | 'flaregun'
  | 'pole' | 'shuriken' | 'bottle' | 'pot';

export interface Shot {
  /** Per trigger pull, up close and beyond `far` metres. */
  damage: number;
  farDamage: number;
  near: number;
  far: number;
  posture: number;
  reaction: Reaction;
  /** Used instead of `reaction` at point-blank range. */
  closeReaction: Reaction;
  push: number;
  lift: number;
  stop: number;
  /** Seconds between shots. */
  interval: number;
  auto?: boolean;
  pellets: number;
  /** Drawn spread of the pellets in degrees. Hits are judged by distance, not luck. */
  spread: number;
  /** Strength of the kick in arms, camera and controller. */
  kick: number;
  /** A beam of light instead of a bullet, in this colour. */
  beam?: number;
  /** Seconds of holding the trigger for a full charge. A quick press still fires a weak one. */
  charge?: number;
  /** Seconds until a spent cell has filled again. */
  recharge?: number;
  /** Flies this fast instead of striking at once, and stays in what it hits. */
  bolt?: number;
  /** What flies, when it is not a bolt. */
  missile?: 'flare';
  /** A cloud that reaches this far. It blinds and pushes everybody in it. */
  spray?: number;
}

/** Which set of moves a hand weapon is used with. */
export type Style = 'katana' | 'knife' | 'club' | 'shield' | 'staff' | 'bat';

export interface Melee {
  style: Style;
  /** Metres it adds to the reach of a strike. */
  length: number;
  /** Multiplies damage, and balance taken. */
  force: number;
  heft: number;
  /** Where the edge begins and ends along the weapon, for the trail behind it. */
  edge: [number, number];
  /** Colour of the trail. */
  trail: number;
  /** What it does to bullets on a well-timed parry, or all the time while blocking. */
  bullets?: 'parry' | 'block';
  sound: 'blade' | 'club' | 'pan' | 'shock';
}

export interface Weapon {
  name: string;
  shot?: Shot;
  melee?: Melee;
  /** Rounds, cells, pieces in the hand, or how many blows it lasts. */
  ammo: number;
  /** Held with two hands. `fore` is the distance from the grip to the other hand. */
  long?: boolean;
  fore?: number;
  muzzle: number;
  /** Height of the barrel above the grip. */
  bore: number;
  /** What it does when thrown at someone. */
  thrown: { damage: number; posture: number; breaks?: boolean; /** Bursts and burns everyone this close, in metres. */ scalds?: number; sticks?: boolean; light?: boolean; speed?: number };
  /** Several in one hand, thrown one by one. */
  stack?: boolean;
  /** Rounds in the thug's copy, shots per attack, and damage of each to Mara. */
  thug?: { ammo: number; burst: number; interval: number; damage: number; reaction: Reaction };
}

const RED = 0xff3448, CYAN = 0x4ff0ff;

export const WEAPONS: Record<WeaponKind, Weapon> = {
  pistol: {
    name: 'Pistol', ammo: 7, muzzle: 0.17, bore: 0.045,
    shot: { damage: 17, farDamage: 9, near: 2, far: 6, posture: 14, reaction: 'body', closeReaction: 'stagger', push: 2.6, lift: 0, stop: 0.045, interval: 0.24, pellets: 1, spread: 0, kick: 1 },
    thrown: { damage: 9, posture: 22 },
    thug: { ammo: 6, burst: 1, interval: 0, damage: 13, reaction: 'body' },
  },
  revolver: {
    name: 'Revolver', ammo: 5, muzzle: 0.25, bore: 0.06,
    shot: { damage: 28, farDamage: 19, near: 2.5, far: 8, posture: 30, reaction: 'stagger', closeReaction: 'down', push: 5, lift: 2, stop: 0.1, interval: 0.46, pellets: 1, spread: 0, kick: 1.9 },
    thrown: { damage: 11, posture: 28 },
    thug: { ammo: 4, burst: 1, interval: 0, damage: 17, reaction: 'stagger' },
  },
  smg: {
    name: 'SMG', ammo: 24, muzzle: 0.26, bore: 0.05,
    shot: { damage: 5.5, farDamage: 3, near: 2, far: 6, posture: 5, reaction: 'flinch', closeReaction: 'body', push: 1.1, lift: 0, stop: 0.016, interval: 0.085, auto: true, pellets: 1, spread: 2.2, kick: 0.5 },
    thrown: { damage: 10, posture: 24 },
    thug: { ammo: 15, burst: 5, interval: 0.09, damage: 4, reaction: 'flinch' },
  },
  rifle: {
    name: 'Rifle', ammo: 18, long: true, fore: 0.3, muzzle: 0.56, bore: 0.05,
    shot: { damage: 9, farDamage: 7, near: 4, far: 11, posture: 9, reaction: 'body', closeReaction: 'stagger', push: 1.7, lift: 0, stop: 0.026, interval: 0.125, auto: true, pellets: 1, spread: 1.1, kick: 0.85 },
    thrown: { damage: 13, posture: 32 },
    thug: { ammo: 12, burst: 3, interval: 0.11, damage: 6.5, reaction: 'body' },
  },
  shotgun: {
    name: 'Shotgun', ammo: 4, long: true, fore: 0.27, muzzle: 0.52, bore: 0.05,
    shot: { damage: 34, farDamage: 7, near: 1.7, far: 5.5, posture: 40, reaction: 'stagger', closeReaction: 'down', push: 7, lift: 2.6, stop: 0.12, interval: 0.72, pellets: 7, spread: 5, kick: 2.2 },
    thrown: { damage: 13, posture: 34 },
    thug: { ammo: 3, burst: 1, interval: 0, damage: 24, reaction: 'stagger' },
  },
  laserpistol: {
    name: 'Laser pistol', ammo: 6, muzzle: 0.2, bore: 0.045,
    shot: { damage: 12, farDamage: 12, near: 2, far: 20, posture: 10, reaction: 'flinch', closeReaction: 'body', push: 1.2, lift: 0, stop: 0.02, interval: 0.16, pellets: 1, spread: 0, kick: 0.35, beam: CYAN, recharge: 0.8 },
    thrown: { damage: 9, posture: 22 },
    thug: { ammo: 6, burst: 2, interval: 0.2, damage: 7, reaction: 'body' },
  },
  laserrifle: {
    name: 'Laser rifle', ammo: 5, long: true, fore: 0.29, muzzle: 0.6, bore: 0.052,
    shot: { damage: 44, farDamage: 44, near: 2, far: 30, posture: 48, reaction: 'down', closeReaction: 'down', push: 8, lift: 2.8, stop: 0.14, interval: 0.5, pellets: 1, spread: 0, kick: 1.7, beam: RED, charge: 0.75, recharge: 4 },
    thrown: { damage: 14, posture: 36 },
    thug: { ammo: 4, burst: 1, interval: 0, damage: 22, reaction: 'stagger' },
  },
  knife: {
    name: 'Knife', ammo: 22, muzzle: 0.27, bore: 0,
    melee: { style: 'knife', length: 0.12, force: 1, heft: 0.9, edge: [0.07, 0.27], trail: 0xdfeaf2, sound: 'blade' },
    thrown: { damage: 24, posture: 26, sticks: true, speed: 20 },
  },
  katana: {
    name: 'Katana', ammo: 24, muzzle: 0.8, bore: 0,
    melee: { style: 'katana', length: 0.42, force: 1.25, heft: 1, edge: [0.16, 0.8], trail: 0xcfe6ff, bullets: 'parry', sound: 'blade' },
    thrown: { damage: 26, posture: 34, sticks: true, speed: 18 },
  },
  baton: {
    name: 'Shock baton', ammo: 20, muzzle: 0.52, bore: 0,
    melee: { style: 'club', length: 0.26, force: 0.9, heft: 1.7, edge: [0.2, 0.52], trail: 0x63c8ff, sound: 'shock' },
    thrown: { damage: 10, posture: 40 },
  },
  wok: {
    name: 'Wok', ammo: 20, muzzle: 0.5, bore: 0,
    melee: { style: 'club', length: 0.2, force: 1.1, heft: 1.25, edge: [0.2, 0.5], trail: 0xffd9a0, bullets: 'block', sound: 'pan' },
    thrown: { damage: 14, posture: 45 },
  },
  shield: {
    name: 'Riot shield', ammo: 30, muzzle: 0.5, bore: 0,
    melee: { style: 'shield', length: 0.12, force: 1, heft: 1.3, edge: [0.3, 0.46], trail: 0x9fd4ff, bullets: 'block', sound: 'club' },
    thrown: { damage: 20, posture: 60, speed: 15 },
  },
  shuriken: {
    name: 'Shuriken', ammo: 8, muzzle: 0.05, bore: 0, stack: true,
    thrown: { damage: 11, posture: 15, sticks: true, light: true, speed: 24 },
    thug: { ammo: 9, burst: 1, interval: 0, damage: 9, reaction: 'body' },
  },
  pole: {
    name: 'Bamboo pole', ammo: 26, muzzle: 0.98, bore: 0,
    melee: { style: 'staff', length: 0.5, force: 1, heft: 1.2, edge: [0.35, 0.98], trail: 0xe8dcae, sound: 'club' },
    thrown: { damage: 16, posture: 40, speed: 15 },
  },
  bat: {
    name: 'Baseball bat', ammo: 24, muzzle: 0.72, bore: 0,
    melee: { style: 'bat', length: 0.36, force: 1.05, heft: 1.5, edge: [0.34, 0.72], trail: 0xf0d8a8, bullets: 'parry', sound: 'club' },
    thrown: { damage: 15, posture: 44, speed: 16 },
  },
  axe: {
    name: 'Felling axe', ammo: 20, muzzle: 0.74, bore: 0,
    melee: { style: 'bat', length: 0.4, force: 1.5, heft: 1.35, edge: [0.56, 0.76], trail: 0xffc9a0, sound: 'blade' },
    thrown: { damage: 30, posture: 50, sticks: true, speed: 15 },
  },
  extinguisher: {
    name: 'Fire extinguisher', ammo: 30, long: true, fore: 0.24, muzzle: 0.34, bore: 0.05,
    shot: { damage: 0.5, farDamage: 0.3, near: 2.4, far: 4.2, posture: 5.2, reaction: 'flinch', closeReaction: 'body', push: 2.1, lift: 0, stop: 0, interval: 0.1, auto: true, pellets: 1, spread: 9, kick: 0.12, spray: 4.4 },
    thrown: { damage: 22, posture: 60, breaks: true, scalds: 2.6, speed: 13 },
    thug: { ammo: 24, burst: 7, interval: 0.1, damage: 1.2, reaction: 'flinch' },
  },
  crossbow: {
    name: 'Crossbow', ammo: 4, long: true, fore: 0.3, muzzle: 0.5, bore: 0.05,
    shot: { damage: 46, farDamage: 46, near: 3, far: 20, posture: 52, reaction: 'stagger', closeReaction: 'down', push: 5.5, lift: 1.8, stop: 0.1, interval: 1.05, pellets: 1, spread: 0, kick: 0.9, bolt: 30 },
    thrown: { damage: 14, posture: 34 },
    thug: { ammo: 5, burst: 1, interval: 0, damage: 20, reaction: 'stagger' },
  },
  bolt: { name: 'Bolt', ammo: 1, muzzle: 0.24, bore: 0, thrown: { damage: 46, posture: 52, sticks: true, light: true, speed: 30 }, thug: { ammo: 1, burst: 1, interval: 0, damage: 20, reaction: 'stagger' } },
  cargohook: {
    name: 'Cargo hook', ammo: 24, muzzle: 0.28, bore: 0,
    melee: { style: 'club', length: 0.16, force: 1.2, heft: 1.2, edge: [0.1, 0.28], trail: 0xffc890, sound: 'blade' },
    thrown: { damage: 22, posture: 34, sticks: true, speed: 17 },
  },
  wrench: {
    name: 'Pipe wrench', ammo: 28, muzzle: 0.74, bore: 0,
    melee: { style: 'bat', length: 0.36, force: 1.3, heft: 1.75, edge: [0.5, 0.74], trail: 0xff9a6a, bullets: 'parry', sound: 'pan' },
    thrown: { damage: 26, posture: 60, speed: 14 },
  },
  flaregun: {
    name: 'Flare gun', ammo: 3, muzzle: 0.22, bore: 0.05,
    shot: { damage: 16, farDamage: 16, near: 3, far: 20, posture: 40, reaction: 'stagger', closeReaction: 'stagger', push: 4, lift: 0, stop: 0.08, interval: 0.8, pellets: 1, spread: 0, kick: 1.3, bolt: 21, missile: 'flare' },
    thrown: { damage: 9, posture: 24 },
    thug: { ammo: 3, burst: 1, interval: 0, damage: 12, reaction: 'stagger' },
  },
  /** Bursts where it lands, and sets fire to whoever stands there. */
  flare: { name: 'Flare', ammo: 1, muzzle: 0.05, bore: 0, thrown: { damage: 16, posture: 40, breaks: true, scalds: 2.1, light: true, speed: 21 }, thug: { ammo: 1, burst: 1, interval: 0, damage: 12, reaction: 'stagger' } },
  pot: { name: 'Boiling pot', ammo: 0, muzzle: 0.2, bore: 0, thrown: { damage: 12, posture: 50, breaks: true, scalds: 1.9, speed: 11 } },
  bottle: { name: 'Bottle', ammo: 0, muzzle: 0.2, bore: 0, thrown: { damage: 8, posture: 45, breaks: true } },
};

/** What the thug brings, round after round. */
export const ROUNDS: (WeaponKind | null)[] = [
  'pistol', null, 'shotgun', 'bat', 'smg', 'katana', 'laserpistol', 'knife', null, 'shuriken', 'rifle', 'baton', 'laserrifle', 'wok', 'extinguisher', 'shield', 'pole', 'crossbow', 'axe', 'revolver', 'wrench', 'flaregun', 'cargohook',
];
/** What only ever leaves a barrel. Nobody picks it up. */
export const MISSILES: ReadonlySet<WeaponKind> = new Set(['bolt', 'flare']);
