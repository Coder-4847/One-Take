import type { Reaction } from './moves';

/** Every weapon as plain data. Model space: the barrel points along +z, up is +y, the grip is at the origin. */
export type WeaponKind = 'pistol' | 'smg' | 'shotgun' | 'bottle';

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
}

export interface Weapon {
  name: string;
  shot?: Shot;
  ammo: number;
  /** Held with two hands. `fore` is the distance from the grip to the other hand. */
  long?: boolean;
  fore?: number;
  muzzle: number;
  /** Height of the barrel above the grip. */
  bore: number;
  /** What it does when thrown at someone. */
  thrown: { damage: number; posture: number; breaks?: boolean };
  /** Rounds in the thug's copy, shots per attack, and damage of each to Mara. */
  thug?: { ammo: number; burst: number; interval: number; damage: number; reaction: Reaction };
}

export const WEAPONS: Record<WeaponKind, Weapon> = {
  pistol: {
    name: 'Pistol', ammo: 7, muzzle: 0.17, bore: 0.045,
    shot: { damage: 17, farDamage: 9, near: 2, far: 6, posture: 14, reaction: 'body', closeReaction: 'stagger', push: 2.6, lift: 0, stop: 0.045, interval: 0.24, pellets: 1, spread: 0, kick: 1 },
    thrown: { damage: 9, posture: 22 },
    thug: { ammo: 6, burst: 1, interval: 0, damage: 13, reaction: 'body' },
  },
  smg: {
    name: 'SMG', ammo: 24, muzzle: 0.26, bore: 0.05,
    shot: { damage: 5.5, farDamage: 3, near: 2, far: 6, posture: 5, reaction: 'flinch', closeReaction: 'body', push: 1.1, lift: 0, stop: 0.016, interval: 0.085, auto: true, pellets: 1, spread: 2.2, kick: 0.5 },
    thrown: { damage: 10, posture: 24 },
    thug: { ammo: 15, burst: 5, interval: 0.09, damage: 4, reaction: 'flinch' },
  },
  shotgun: {
    name: 'Shotgun', ammo: 4, long: true, fore: 0.27, muzzle: 0.52, bore: 0.05,
    shot: { damage: 34, farDamage: 7, near: 1.7, far: 5.5, posture: 40, reaction: 'stagger', closeReaction: 'down', push: 7, lift: 2.6, stop: 0.12, interval: 0.72, pellets: 7, spread: 5, kick: 2.2 },
    thrown: { damage: 13, posture: 34 },
    thug: { ammo: 3, burst: 1, interval: 0, damage: 24, reaction: 'stagger' },
  },
  bottle: { name: 'Bottle', ammo: 0, muzzle: 0.2, bore: 0, thrown: { damage: 8, posture: 45, breaks: true } },
};

/** What the thug brings, round after round. */
export const ROUNDS: (WeaponKind | null)[] = ['pistol', null, 'shotgun', 'smg'];
