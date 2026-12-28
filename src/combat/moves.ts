import type { StrikeLimb } from './duets';

/** Every number behind the fight. Timing lives in the clips as `hit`, `chain` and `free`, so the pose editor changes it too. */
/** `flinch` shakes the body without interrupting it. */
export type Reaction = 'flinch' | 'head' | 'body' | 'turn' | 'leg' | 'stagger' | 'down';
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
  /** What it hits with, so the blow can be guided onto his body. */
  limb?: StrikeLimb;
  /** Seconds before the hit in which she covers the ground. Leaps use most of the wind-up. */
  leap?: boolean;
  next: { light?: MoveName; heavy?: MoveName };
}

export type MoveName =
  | 'jab' | 'cross' | 'hook' | 'roundhouse' | 'spinkick' | 'uppercut' | 'sweep'
  | 'elbow' | 'bodyhook' | 'knee' | 'backfist' | 'pushkick' | 'legkick' | 'axekick'
  | 'superman' | 'flyingknee' | 'flyingkick'
  | 'toss' | 'disarm' | 'grab'
  | 'thugStraight' | 'thugSwing' | 'thugKick' | 'thugShoot';

/**
 * How a string can begin, by where the stick points compared with the opponent. The first one that
 * was not used a moment ago is played, so the same button does not give the same move every time.
 */
export const OPENERS: Record<'light' | 'heavy', Record<'none' | 'toward' | 'side' | 'away', MoveName[]>> = {
  light: { none: ['jab', 'elbow'], toward: ['jab', 'elbow'], side: ['bodyhook', 'jab'], away: ['backfist', 'jab'] },
  heavy: { none: ['roundhouse', 'legkick'], toward: ['roundhouse', 'axekick'], side: ['legkick', 'roundhouse'], away: ['pushkick', 'legkick'] },
};

export const MOVES: Record<MoveName, Move> = {
  // Mara, first string: straight lines, ending in the spin kick. Heavy branches off at every step.
  jab: { clip: 'jab', damage: 5, posture: 7, range: 1.0, reach: 1.5, arc: 80, lunge: 1.7, reaction: 'head', push: 2.2, lift: 0, side: 1, height: 'high', stop: 0.055, limb: 'handL', next: { light: 'cross', heavy: 'sweep' } },
  cross: { clip: 'cross', damage: 7, posture: 9, range: 1.02, reach: 1.55, arc: 80, lunge: 1.5, reaction: 'head', push: 2.8, lift: 0, side: -1, height: 'high', stop: 0.07, limb: 'handR', next: { light: 'hook', heavy: 'uppercut' } },
  hook: { clip: 'hook', damage: 9, posture: 13, range: 0.84, reach: 1.4, arc: 110, lunge: 1.4, reaction: 'turn', push: 3.4, lift: 0, side: -1, height: 'high', stop: 0.095, limb: 'handL', next: { light: 'spinkick', heavy: 'roundhouse' } },
  roundhouse: { clip: 'roundhouse', damage: 13, posture: 22, range: 1.18, reach: 1.7, arc: 120, lunge: 1.9, reaction: 'stagger', push: 4.6, lift: 0, side: 1, height: 'high', stop: 0.12, heavy: true, limb: 'footR', next: { light: 'backfist', heavy: 'spinkick' } },
  spinkick: { clip: 'spinkick', damage: 18, posture: 30, range: 1.05, reach: 1.75, arc: 80, lunge: 1.7, reaction: 'down', push: 7, lift: 2.4, side: 1, height: 'mid', stop: 0.16, heavy: true, limb: 'footR', next: {} },
  uppercut: { clip: 'uppercut', damage: 14, posture: 24, range: 0.8, reach: 1.35, arc: 80, lunge: 1.4, reaction: 'down', push: 2.4, lift: 5.4, side: 1, height: 'high', stop: 0.15, heavy: true, limb: 'handR', next: {} },
  sweep: { clip: 'sweep', damage: 10, posture: 18, range: 1.02, reach: 1.6, arc: 150, lunge: 1.4, reaction: 'down', push: 1.6, lift: 1.4, side: 1, height: 'low', stop: 0.11, heavy: true, limb: 'footR', next: {} },
  // Second string: close and nasty.
  elbow: { clip: 'elbow', damage: 8, posture: 11, range: 0.74, reach: 1.4, arc: 100, lunge: 1.7, reaction: 'head', push: 2.2, lift: 0, side: 1, height: 'high', stop: 0.08, limb: 'elbowR', next: { light: 'bodyhook', heavy: 'legkick' } },
  bodyhook: { clip: 'bodyhook', damage: 8, posture: 12, range: 0.8, reach: 1.4, arc: 110, lunge: 1.2, reaction: 'body', push: 1.8, lift: 0, side: -1, height: 'mid', stop: 0.085, limb: 'handL', next: { light: 'knee', heavy: 'axekick' } },
  knee: { clip: 'knee', damage: 10, posture: 15, range: 0.66, reach: 1.3, arc: 90, lunge: 1.2, reaction: 'body', push: 2.6, lift: 0, side: 1, height: 'mid', stop: 0.1, limb: 'kneeR', next: { light: 'backfist', heavy: 'uppercut' } },
  backfist: { clip: 'backfist', damage: 11, posture: 17, range: 0.98, reach: 1.55, arc: 110, lunge: 1.4, reaction: 'turn', push: 3.8, lift: 0, side: 1, height: 'high', stop: 0.11, heavy: true, limb: 'handR', next: { light: 'elbow', heavy: 'pushkick' } },
  legkick: { clip: 'legkick', damage: 8, posture: 16, range: 1.0, reach: 1.55, arc: 120, lunge: 1.4, reaction: 'leg', push: 1.6, lift: 0, side: 1, height: 'mid', stop: 0.085, limb: 'footR', next: { light: 'cross', heavy: 'roundhouse' } },
  pushkick: { clip: 'pushkick', damage: 10, posture: 26, range: 1.14, reach: 1.75, arc: 70, lunge: 1.6, reaction: 'stagger', push: 8.5, lift: 0, side: 1, height: 'mid', stop: 0.12, heavy: true, limb: 'footR', next: { light: 'jab', heavy: 'spinkick' } },
  axekick: { clip: 'axekick', damage: 16, posture: 28, range: 1.02, reach: 1.6, arc: 70, lunge: 1.4, reaction: 'down', push: 1.2, lift: 0.6, side: 1, height: 'high', stop: 0.15, heavy: true, limb: 'footR', next: {} },
  // On the run. The flying kick grows with how long it was charged.
  superman: { clip: 'superman', damage: 12, posture: 20, range: 1.0, reach: 1.7, arc: 80, lunge: 3, reaction: 'stagger', push: 5.4, lift: 0, side: -1, height: 'high', stop: 0.12, heavy: true, leap: true, limb: 'handR', next: { light: 'elbow', heavy: 'uppercut' } },
  flyingknee: { clip: 'flyingknee', damage: 15, posture: 26, range: 0.72, reach: 1.5, arc: 90, lunge: 3.2, reaction: 'stagger', push: 6, lift: 0, side: 1, height: 'mid', stop: 0.14, heavy: true, leap: true, limb: 'kneeR', next: { light: 'elbow', heavy: 'axekick' } },
  flyingkick: { clip: 'flyingkick', damage: 20, posture: 40, range: 1.08, reach: 1.8, arc: 80, lunge: 4.2, reaction: 'down', push: 8.5, lift: 3, side: 1, height: 'mid', stop: 0.2, heavy: true, leap: true, unblockable: true, limb: 'footR', next: {} },

  // Hands on. A toss, disarm or grab leads into any opener.
  toss: { clip: 'toss', damage: 0, posture: 0, range: 0, reach: 0, arc: 0, lunge: 0, reaction: 'stagger', push: 3, lift: 0, side: 1, height: 'high', stop: 0.07, effect: 'toss', next: {} },
  disarm: { clip: 'disarm', damage: 4, posture: 26, range: 0.86, reach: 2.2, arc: 200, lunge: 1.5, reaction: 'stagger', push: 2.2, lift: 0, side: 1, height: 'high', stop: 0.07, effect: 'disarm', next: {} },
  grab: { clip: 'grab', damage: 15, posture: 20, range: 0.78, reach: 1.25, arc: 120, lunge: 0.9, reaction: 'down', push: 5.6, lift: 4, side: 1, height: 'mid', stop: 0.05, heavy: true, effect: 'grab', next: {} },

  // The thug. Slow wind-ups that can be read, then a fast strike.
  thugStraight: { clip: 'thugStraight', damage: 9, posture: 24, range: 1.08, reach: 1.5, arc: 60, lunge: 1.5, reaction: 'head', push: 2.8, lift: 0, side: -1, height: 'high', stop: 0.07, limb: 'handR', next: { light: 'thugSwing' } },
  thugSwing: { clip: 'thugSwing', damage: 14, posture: 36, range: 0.9, reach: 1.45, arc: 120, lunge: 1.5, reaction: 'stagger', push: 3.8, lift: 0, side: -1, height: 'high', stop: 0.09, limb: 'handL', heavy: true, next: {} },
  thugKick: { clip: 'thugKick', damage: 16, posture: 0, range: 1.22, reach: 1.7, arc: 50, lunge: 2, reaction: 'down', push: 6, lift: 1.8, side: 1, height: 'mid', stop: 0.12, limb: 'footR', heavy: true, unblockable: true, next: {} },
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

  /** Seconds of holding heavy at a sprint for a full charge, and what that adds. */
  chargeTime: 0.8,
  chargeKick: 0.35,
  chargePower: 0.7,
  /** Shares of his health below which he can be finished: always, and while stunned. */
  finishHealth: 0.3,
  finishStunned: 0.6,
  finishReach: 2,
  /** Seconds the two finisher buttons may be apart. */
  chord: 0.13,
};
