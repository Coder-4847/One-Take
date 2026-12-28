/** Every number behind the fight. Timing lives in the clips as `hit`, `chain` and `free`, so the pose editor changes it too. */
/** `flinch` shakes the body without interrupting it. */
export type Reaction = 'flinch' | 'head' | 'body' | 'stagger' | 'down';
/** What happens on the `hit` moment of the clip. Plain strikes leave this out. */
export type Effect = 'shoot' | 'toss' | 'disarm' | 'grab';

export interface Move {
  clip: string;
  damage: number;
  /** Balance taken. A fighter with none left is stunned. */
  posture: number;
  /** Distance the attacker steps to, and the furthest it still connects, centre to centre in metres. */
  range: number;
  reach: number;
  /** Full width of the hit cone in degrees. */
  arc: number;
  /** Furthest step toward the target. */
  lunge: number;
  reaction: Reaction;
  /** Speed the victim is pushed away at, and thrown up when knocked down, in m/s. */
  push: number;
  lift: number;
  /** Which way the victim's head turns: 1 toward their left. */
  side: 1 | -1;
  height: 'high' | 'mid' | 'low';
  /** Seconds of hit-stop. */
  stop: number;
  heavy?: boolean;
  /** Cannot be parried or blocked. Dodge it. Light hits do not interrupt it either. */
  unblockable?: boolean;
  effect?: Effect;
  next: { light?: MoveName; heavy?: MoveName };
}

export type MoveName =
  | 'jab' | 'cross' | 'hook' | 'roundhouse' | 'spinkick' | 'uppercut' | 'sweep'
  | 'toss' | 'disarm' | 'grab'
  | 'thugStraight' | 'thugSwing' | 'thugKick' | 'thugShoot';

export const OPENERS = { light: 'jab', heavy: 'roundhouse' } as const;

export const MOVES: Record<MoveName, Move> = {
  // Mara. Light, light, light, light ends in the spin kick. Heavy branches off at every step.
  jab: { clip: 'jab', damage: 5, posture: 7, range: 1.02, reach: 1.5, arc: 80, lunge: 1.7, reaction: 'head', push: 2.2, lift: 0, side: 1, height: 'high', stop: 0.05, next: { light: 'cross', heavy: 'sweep' } },
  cross: { clip: 'cross', damage: 7, posture: 9, range: 1.05, reach: 1.55, arc: 80, lunge: 1.5, reaction: 'head', push: 2.8, lift: 0, side: -1, height: 'high', stop: 0.06, next: { light: 'hook', heavy: 'uppercut' } },
  hook: { clip: 'hook', damage: 9, posture: 13, range: 0.84, reach: 1.4, arc: 110, lunge: 1.4, reaction: 'stagger', push: 3.4, lift: 0, side: -1, height: 'high', stop: 0.085, next: { light: 'spinkick', heavy: 'roundhouse' } },
  roundhouse: { clip: 'roundhouse', damage: 13, posture: 22, range: 1.18, reach: 1.7, arc: 120, lunge: 1.9, reaction: 'stagger', push: 4.6, lift: 0, side: 1, height: 'high', stop: 0.1, heavy: true, next: { light: 'cross', heavy: 'spinkick' } },
  spinkick: { clip: 'spinkick', damage: 18, posture: 30, range: 1.2, reach: 1.75, arc: 80, lunge: 1.7, reaction: 'down', push: 7, lift: 2.4, side: 1, height: 'mid', stop: 0.14, heavy: true, next: {} },
  uppercut: { clip: 'uppercut', damage: 14, posture: 24, range: 0.8, reach: 1.35, arc: 80, lunge: 1.4, reaction: 'down', push: 2.4, lift: 5.4, side: 1, height: 'high', stop: 0.13, heavy: true, next: {} },
  sweep: { clip: 'sweep', damage: 10, posture: 18, range: 1.02, reach: 1.6, arc: 150, lunge: 1.4, reaction: 'down', push: 1.6, lift: 1.4, side: 1, height: 'low', stop: 0.1, heavy: true, next: {} },

  // Hands on. A toss, disarm or grab leads into any opener.
  toss: { clip: 'toss', damage: 0, posture: 0, range: 0, reach: 0, arc: 0, lunge: 0, reaction: 'stagger', push: 3, lift: 0, side: 1, height: 'high', stop: 0.07, effect: 'toss', next: {} },
  disarm: { clip: 'disarm', damage: 4, posture: 26, range: 0.86, reach: 2.2, arc: 200, lunge: 1.5, reaction: 'stagger', push: 2.2, lift: 0, side: 1, height: 'high', stop: 0.07, effect: 'disarm', next: {} },
  grab: { clip: 'grab', damage: 15, posture: 20, range: 0.78, reach: 1.25, arc: 120, lunge: 0.9, reaction: 'down', push: 5.6, lift: 4, side: 1, height: 'mid', stop: 0.05, heavy: true, effect: 'grab', next: {} },

  // The thug. Slow wind-ups that can be read, then a fast strike.
  thugStraight: { clip: 'thugStraight', damage: 9, posture: 24, range: 1.08, reach: 1.5, arc: 60, lunge: 1.5, reaction: 'head', push: 2.8, lift: 0, side: -1, height: 'high', stop: 0.07, next: { light: 'thugSwing' } },
  thugSwing: { clip: 'thugSwing', damage: 14, posture: 36, range: 0.9, reach: 1.45, arc: 120, lunge: 1.5, reaction: 'stagger', push: 3.8, lift: 0, side: -1, height: 'high', stop: 0.09, heavy: true, next: {} },
  thugKick: { clip: 'thugKick', damage: 16, posture: 0, range: 1.22, reach: 1.7, arc: 50, lunge: 2, reaction: 'down', push: 6, lift: 1.8, side: 1, height: 'mid', stop: 0.12, heavy: true, unblockable: true, next: {} },
  thugShoot: { clip: 'thugAim', damage: 0, posture: 0, range: 9, reach: 0, arc: 0, lunge: 0, reaction: 'body', push: 2.4, lift: 0, side: 1, height: 'mid', stop: 0.06, effect: 'shoot', next: {} },
};

/** Rules of the fight. Edit live with the ` key in game. */
export const COMBAT = {
  playerHealth: 100,
  thugHealth: 130,
  posture: 100,
  /** Balance regained per second, after a pause. */
  postureRegen: 15,
  postureDelay: 1.4,

  /** Seconds after pressing parry in which a hit is turned away. */
  parryWindow: 0.2,
  /** Pressing again and again shrinks the window to this. */
  mashWindow: 0.07,
  parryPosture: 36,
  /** After a parry or a clean dodge, the next hit within this time does more. */
  counterTime: 1,
  counterDamage: 1.5,

  dodgeDistance: 2.3,
  /** Part of the dodge that cannot be hit, in seconds. */
  dodgeSafeFrom: 0.03,
  dodgeSafeTo: 0.27,

  /** A press this early still counts. */
  buffer: 0.28,
  stunSeconds: 2.6,
  playerStunSeconds: 1.2,
  stunDamage: 1.4,
  /** Health back for a knockout. */
  knockoutHeal: 35,
  /** Fighters face each other and step sideways inside this distance. */
  engageDistance: 4.2,
  minDistance: 0.74,

  /** Guns. Inside `pointBlank` metres she shoots from the hip and cannot miss. */
  pointBlank: 1.65,
  /** She aims at him by herself inside this angle from where the camera looks, in degrees. */
  aimCone: 40,
  /** Seconds the gun stays up after a shot. */
  aimHold: 0.55,
  raiseTime: 0.055,
  /** His aim stops following her this long before the shot. */
  aimLock: 0.16,
  /** He misses by moving targets further than this from his line, in metres. */
  bodyRadius: 0.34,
  disarmReach: 1.95,
  grabReach: 1.5,
  pickupReach: 1.5,
  catchReach: 2.1,
  throwSpeed: 17,
  grabRelease: 0.31,
};
