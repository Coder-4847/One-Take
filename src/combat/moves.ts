import type { StrikeLimb } from './duets';
import type { Part } from './focus';
import type { Style } from './weapons';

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
  /** Struck with the weapon in the hand, whose length, force and weight are added to the numbers here. */
  armed?: boolean;
  /** Aimed at a certain place on him in Focus. He cannot step out of it. */
  aimed?: Part;
  /** What it hits with, so the blow can be guided onto his body. */
  limb?: StrikeLimb;
  /** Seconds before the hit in which she covers the ground. Leaps use most of the wind-up. */
  leap?: boolean;
  next: { light?: MoveName; heavy?: MoveName };
}

export type MoveName =
  | 'jab' | 'cross' | 'hook' | 'roundhouse' | 'spinkick' | 'uppercut' | 'sweep'
  | 'elbow' | 'bodyhook' | 'knee' | 'backfist' | 'pushkick' | 'legkick' | 'axekick'
  | 'superman' | 'flyingknee' | 'flyingkick' | 'slidekick' | 'divekick'
  | 'toss' | 'flick' | 'flickBack' | 'disarm' | 'grab'
  | 'katanaCut' | 'katanaBack' | 'katanaRise' | 'katanaSpin' | 'katanaOver' | 'katanaThrust' | 'katanaDash'
  | 'knifeSlash' | 'knifeBack' | 'knifeStab' | 'knifeSpin' | 'knifeLunge'
  | 'clubSwing' | 'clubBack' | 'clubLow' | 'clubUp' | 'clubOver'
  | 'shieldBash' | 'shieldEdge' | 'shieldSlam' | 'shieldRush'
  | 'batSwing' | 'batBack' | 'batLow' | 'batOver' | 'batHome'
  | 'staffSwing' | 'staffBack' | 'staffLow' | 'staffSpin' | 'staffOver' | 'staffThrust' | 'staffVault'
  | 'aimHead' | 'aimHand' | 'aimLeg'
  | ThugMove;
export type ThugMove =
  | 'thugStraight' | 'thugSwing' | 'thugKick' | 'thugShoot' | 'thugHook' | 'thugElbow' | 'thugBody' | 'thugKnee' | 'thugUpper'
  | 'thugBack' | 'thugLow' | 'thugPush' | 'thugRound' | 'thugLeap' | 'thugSweep'
  | 'thugSlash' | 'thugBackSlash' | 'thugChop' | 'thugStab' | 'thugFlick' | 'thugBash' | 'thugCharge'
  | 'poleSwing' | 'poleBack' | 'poleSweep' | 'poleThrust' | 'poleSlam'
  | 'batWide' | 'batReturn' | 'batKnees' | 'batSlam' | 'batHomer'
  | 'copyJab' | 'copyCross' | 'copyHook' | 'copyElbow' | 'copyBody' | 'copyKnee' | 'copyBack' | 'copyRound' | 'copySpin' | 'copyUpper' | 'copyAxe' | 'copySweep';

/**
 * How a string can begin, by where the stick points compared with the opponent. The first one that
 * was not used a moment ago is played, so the same button does not give the same move every time.
 */
export type Openers = Record<'light' | 'heavy', Record<'none' | 'toward' | 'side' | 'away', MoveName[]>>;
export const OPENERS: Openers = {
  light: { none: ['jab', 'elbow'], toward: ['jab', 'elbow'], side: ['bodyhook', 'jab'], away: ['backfist', 'jab'] },
  heavy: { none: ['roundhouse', 'legkick'], toward: ['roundhouse', 'axekick'], side: ['legkick', 'roundhouse'], away: ['pushkick', 'legkick'] },
};

/** The same with a hand weapon. Kicks stay in the mix, so nobody forgets she has feet. */
export const ARMED_OPENERS: Record<Style, Openers> = {
  katana: {
    light: { none: ['katanaCut', 'katanaRise'], toward: ['katanaCut', 'katanaRise'], side: ['katanaBack', 'katanaCut'], away: ['katanaRise', 'katanaBack'] },
    heavy: { none: ['katanaOver', 'katanaThrust'], toward: ['katanaThrust', 'katanaOver'], side: ['katanaSpin', 'katanaOver'], away: ['pushkick', 'katanaThrust'] },
  },
  knife: {
    light: { none: ['knifeSlash', 'knifeStab'], toward: ['knifeSlash', 'knifeStab'], side: ['knifeBack', 'knifeSlash'], away: ['knifeStab', 'knifeBack'] },
    heavy: { none: ['knifeLunge', 'legkick'], toward: ['knifeLunge', 'knifeSpin'], side: ['knifeSpin', 'legkick'], away: ['pushkick', 'knifeLunge'] },
  },
  club: {
    light: { none: ['clubSwing', 'clubLow'], toward: ['clubSwing', 'clubBack'], side: ['clubBack', 'clubLow'], away: ['clubLow', 'clubSwing'] },
    heavy: { none: ['clubOver', 'clubUp'], toward: ['clubOver', 'clubUp'], side: ['clubUp', 'roundhouse'], away: ['pushkick', 'clubOver'] },
  },
  bat: {
    light: { none: ['batSwing', 'batLow'], toward: ['batSwing', 'batBack'], side: ['batBack', 'batLow'], away: ['batLow', 'batSwing'] },
    heavy: { none: ['batHome', 'batOver'], toward: ['batOver', 'batHome'], side: ['batHome', 'roundhouse'], away: ['pushkick', 'batHome'] },
  },
  shield: {
    light: { none: ['shieldBash', 'shieldEdge'], toward: ['shieldBash', 'shieldEdge'], side: ['shieldEdge', 'shieldBash'], away: ['shieldEdge', 'shieldBash'] },
    heavy: { none: ['shieldSlam', 'pushkick'], toward: ['shieldSlam', 'pushkick'], side: ['legkick', 'shieldSlam'], away: ['pushkick', 'shieldSlam'] },
  },
  staff: {
    light: { none: ['staffSwing', 'staffThrust'], toward: ['staffThrust', 'staffSwing'], side: ['staffBack', 'staffSwing'], away: ['staffBack', 'staffSwing'] },
    heavy: { none: ['staffOver', 'staffLow'], toward: ['staffOver', 'staffLow'], side: ['staffLow', 'staffSpin'], away: ['staffSpin', 'pushkick'] },
  },
};
/** Out of a sprint. Without an entry she leaps as she does with empty hands. */
export const ARMED_RUN: Partial<Record<Style, MoveName>> = { katana: 'katanaDash', shield: 'shieldRush', staff: 'staffVault' };

/**
 * What the thug strings together. `far` ones start outside arm's length and close the distance.
 * `weight` is how often he picks it compared with the others.
 */
export interface ThugString { moves: ThugMove[]; far?: boolean; weight?: number }
export const THUG_STRINGS: ThugString[] = [
  { moves: ['thugStraight', 'thugHook'], weight: 1.4 },
  { moves: ['thugStraight', 'thugHook', 'thugUpper'] },
  { moves: ['thugStraight', 'thugLow'] },
  { moves: ['thugHook', 'thugBody', 'thugKnee'] },
  { moves: ['thugBody', 'thugElbow'] },
  { moves: ['thugElbow', 'thugBack'] },
  { moves: ['thugLow', 'thugStraight', 'thugSwing'] },
  { moves: ['thugKnee', 'thugPush'] },
  { moves: ['thugStraight', 'thugSweep'], weight: 0.7 },
  { moves: ['thugSwing'] },
  { moves: ['thugRound'] },
  { moves: ['thugKick'], weight: 1.2 },
  { moves: ['thugLeap'], far: true, weight: 1.2 },
  { moves: ['thugLeap', 'thugElbow'], far: true },
  { moves: ['thugPush', 'thugStraight'], far: true },
  { moves: ['thugLow', 'thugRound'], far: true },
  { moves: ['thugKick'], far: true },
];
/** With a gun in his hand he keeps it short, then makes room to shoot again. */
export const GUNMAN_STRINGS: ThugString[] = [
  { moves: ['thugBack'] },
  { moves: ['thugPush'], weight: 1.5 },
  { moves: ['thugElbow', 'thugPush'], weight: 1.3 },
  { moves: ['thugKnee', 'thugBack'] },
  { moves: ['thugLow', 'thugPush'] },
  { moves: ['thugStraight', 'thugKick'], weight: 0.7 },
  { moves: ['thugLeap'], far: true },
  { moves: ['thugPush'], far: true },
];

/** With something in his hand. Kicks and shoves keep her guessing. */
export const ARMED_STRINGS: ThugString[] = [
  { moves: ['thugSlash', 'thugBackSlash'], weight: 1.5 },
  { moves: ['thugSlash'] },
  { moves: ['thugBackSlash', 'thugKick'] },
  { moves: ['thugStab'], weight: 1.2 },
  { moves: ['thugSlash', 'thugBackSlash', 'thugChop'] },
  { moves: ['thugChop'] },
  { moves: ['thugLow', 'thugSlash'] },
  { moves: ['thugBackSlash', 'thugPush'], weight: 0.8 },
  { moves: ['thugStab'], far: true, weight: 1.4 },
  { moves: ['thugChop'], far: true },
  { moves: ['thugPush', 'thugSlash'], far: true },
];

/** With a long pole he keeps her at its end. Inside it he only has a shove. The leg sweep cannot be blocked. */
export const POLE_STRINGS: ThugString[] = [
  { moves: ['poleSwing', 'poleBack'], weight: 1.4 },
  { moves: ['poleBack'] },
  { moves: ['poleSwing', 'poleSweep'], weight: 1.2 },
  { moves: ['poleSweep'] },
  { moves: ['poleSlam'] },
  { moves: ['thugPush'], weight: 0.8 },
  { moves: ['poleThrust'], far: true, weight: 1.6 },
  { moves: ['poleThrust', 'poleSwing'], far: true },
  { moves: ['poleSlam'], far: true, weight: 0.7 },
];

/** Two hands on something heavy. The big swing cannot be blocked, and takes him a long time. */
export const BAT_STRINGS: ThugString[] = [
  { moves: ['batWide', 'batReturn'], weight: 1.4 },
  { moves: ['batWide'] },
  { moves: ['batReturn', 'batKnees'] },
  { moves: ['batKnees', 'batSlam'], weight: 0.9 },
  { moves: ['batSlam'] },
  { moves: ['batHomer'], weight: 1.2 },
  { moves: ['thugPush', 'batHomer'], weight: 0.7 },
  { moves: ['batSlam'], far: true, weight: 1.2 },
  { moves: ['batHomer'], far: true },
  { moves: ['thugPush', 'batWide'], far: true },
];

/** Behind a shield he shoves and rams. Each one opens him for a moment. */
export const SHIELD_STRINGS: ThugString[] = [
  { moves: ['thugBash'], weight: 1.6 },
  { moves: ['thugBash', 'thugLow'] },
  { moves: ['thugLow', 'thugBash'] },
  { moves: ['thugCharge'], far: true, weight: 1.5 },
  { moves: ['thugBash'], far: true },
];

/** What Halden's machines have learned from Mara: her own strings, in her own order. */
export const COPY_STRINGS: ThugString[] = [
  { moves: ['copyJab', 'copyCross', 'copyHook', 'copySpin'], weight: 1.5 },
  { moves: ['copyJab', 'copyCross'] },
  { moves: ['copyElbow', 'copyBody', 'copyKnee', 'copyBack'], weight: 1.2 },
  { moves: ['copyElbow', 'copyBody', 'copyAxe'] },
  { moves: ['copyRound', 'copyBack'] },
  { moves: ['copyJab', 'copySweep'], weight: 0.8 },
  { moves: ['copyKnee', 'copyUpper'] },
  { moves: ['copyRound', 'copySpin'], far: true },
  { moves: ['thugLeap', 'copyElbow'], far: true, weight: 1.2 },
  { moves: ['copyRound'], far: true },
];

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

  // Out of parkour. The slide takes his legs, the dive comes down from a wall, a line or a roof.
  slidekick: { clip: 'slide', damage: 11, posture: 30, range: 0.7, reach: 1.1, arc: 140, lunge: 0, reaction: 'down', push: 3.4, lift: 1.8, side: 1, height: 'low', stop: 0.1, heavy: true, limb: 'footR', next: {} },
  divekick: { clip: 'divekick', damage: 19, posture: 40, range: 0.9, reach: 1.7, arc: 120, lunge: 5, reaction: 'down', push: 8, lift: 2.4, side: 1, height: 'mid', stop: 0.17, heavy: true, leap: true, limb: 'footR', next: { light: 'elbow', heavy: 'spinkick' } },

  // Hands on. A toss, disarm or grab leads into any opener.
  toss: { clip: 'toss', damage: 0, posture: 0, range: 0, reach: 0, arc: 0, lunge: 0, reaction: 'stagger', push: 3, lift: 0, side: 1, height: 'high', stop: 0.07, effect: 'toss', next: {} },
  disarm: { clip: 'disarm', damage: 4, posture: 26, range: 0.86, reach: 2.2, arc: 200, lunge: 1.5, reaction: 'stagger', push: 2.2, lift: 0, side: 1, height: 'high', stop: 0.07, effect: 'disarm', next: {} },
  grab: { clip: 'grab', damage: 15, posture: 20, range: 0.78, reach: 1.25, arc: 120, lunge: 0.9, reaction: 'down', push: 5.6, lift: 4, side: 1, height: 'mid', stop: 0.05, heavy: true, effect: 'grab', next: {} },

  // Stars. Quick enough to throw one between two punches.
  flick: { clip: 'flick', damage: 0, posture: 0, range: 0, reach: 0, arc: 0, lunge: 0, reaction: 'body', push: 1.4, lift: 0, side: -1, height: 'high', stop: 0.03, effect: 'toss', next: {} },
  flickBack: { clip: 'flickBack', damage: 0, posture: 0, range: 0, reach: 0, arc: 0, lunge: 0, reaction: 'body', push: 1.4, lift: 0, side: 1, height: 'high', stop: 0.03, effect: 'toss', next: {} },

  // Katana: two hands, long lines. Down, back, up, round.
  katanaCut: { clip: 'katanaCut', armed: true, damage: 11, posture: 13, range: 0.96, reach: 1.5, arc: 110, lunge: 1.9, reaction: 'turn', push: 2.4, lift: 0, side: 1, height: 'high', stop: 0.085, next: { light: 'katanaBack', heavy: 'katanaThrust' } },
  katanaBack: { clip: 'katanaBack', armed: true, damage: 12, posture: 14, range: 0.96, reach: 1.52, arc: 140, lunge: 1.6, reaction: 'body', push: 2.6, lift: 0, side: -1, height: 'mid', stop: 0.085, next: { light: 'katanaRise', heavy: 'katanaOver' } },
  katanaRise: { clip: 'katanaRise', armed: true, damage: 13, posture: 17, range: 0.94, reach: 1.5, arc: 100, lunge: 1.6, reaction: 'stagger', push: 3.4, lift: 0, side: 1, height: 'high', stop: 0.1, heavy: true, next: { light: 'katanaSpin', heavy: 'katanaSpin' } },
  katanaSpin: { clip: 'katanaSpin', armed: true, damage: 21, posture: 28, range: 0.94, reach: 1.6, arc: 200, lunge: 1.8, reaction: 'down', push: 6, lift: 2.4, side: 1, height: 'mid', stop: 0.16, heavy: true, next: {} },
  katanaOver: { clip: 'katanaOver', armed: true, damage: 19, posture: 34, range: 0.98, reach: 1.54, arc: 60, lunge: 1.9, reaction: 'stagger', push: 3, lift: 0, side: 1, height: 'high', stop: 0.15, heavy: true, next: { light: 'katanaRise', heavy: 'katanaThrust' } },
  katanaThrust: { clip: 'katanaThrust', armed: true, damage: 18, posture: 24, range: 1.04, reach: 1.7, arc: 46, lunge: 2.4, reaction: 'stagger', push: 5.4, lift: 0, side: 1, height: 'mid', stop: 0.13, heavy: true, next: { light: 'katanaBack', heavy: 'katanaSpin' } },
  katanaDash: { clip: 'katanaDash', armed: true, damage: 20, posture: 30, range: 0.86, reach: 1.6, arc: 130, lunge: 3.8, reaction: 'down', push: 4, lift: 2, side: -1, height: 'mid', stop: 0.17, heavy: true, leap: true, next: { light: 'katanaRise', heavy: 'katanaSpin' } },

  // Knife: short, fast and close.
  knifeSlash: { clip: 'knifeSlash', armed: true, damage: 7, posture: 7, range: 0.84, reach: 1.42, arc: 110, lunge: 1.8, reaction: 'head', push: 1.7, lift: 0, side: 1, height: 'high', stop: 0.055, next: { light: 'knifeBack', heavy: 'knifeLunge' } },
  knifeBack: { clip: 'knifeBack', armed: true, damage: 8, posture: 8, range: 0.84, reach: 1.42, arc: 130, lunge: 1.5, reaction: 'turn', push: 1.8, lift: 0, side: -1, height: 'high', stop: 0.06, next: { light: 'knifeStab', heavy: 'legkick' } },
  knifeStab: { clip: 'knifeStab', armed: true, damage: 10, posture: 11, range: 0.9, reach: 1.46, arc: 60, lunge: 1.6, reaction: 'body', push: 2, lift: 0, side: 1, height: 'mid', stop: 0.08, next: { light: 'knifeSpin', heavy: 'pushkick' } },
  knifeSpin: { clip: 'knifeSpin', armed: true, damage: 15, posture: 20, range: 0.9, reach: 1.5, arc: 170, lunge: 1.6, reaction: 'stagger', push: 4.4, lift: 0, side: 1, height: 'high', stop: 0.12, heavy: true, next: { light: 'knifeStab', heavy: 'knifeLunge' } },
  knifeLunge: { clip: 'knifeLunge', armed: true, damage: 18, posture: 24, range: 0.98, reach: 1.6, arc: 60, lunge: 2.8, reaction: 'down', push: 3.6, lift: 1.4, side: -1, height: 'high', stop: 0.14, heavy: true, next: {} },

  // Club: baton and wok. Each swing comes out of the hips.
  clubSwing: { clip: 'clubSwing', armed: true, damage: 10, posture: 15, range: 0.88, reach: 1.42, arc: 120, lunge: 1.8, reaction: 'turn', push: 3, lift: 0, side: 1, height: 'high', stop: 0.09, next: { light: 'clubBack', heavy: 'clubLow' } },
  clubBack: { clip: 'clubBack', armed: true, damage: 11, posture: 16, range: 0.88, reach: 1.44, arc: 130, lunge: 1.5, reaction: 'turn', push: 3, lift: 0, side: -1, height: 'high', stop: 0.095, next: { light: 'clubLow', heavy: 'clubUp' } },
  clubLow: { clip: 'clubLow', armed: true, damage: 9, posture: 18, range: 0.9, reach: 1.46, arc: 130, lunge: 1.5, reaction: 'leg', push: 1.8, lift: 0, side: 1, height: 'mid', stop: 0.09, next: { light: 'clubOver', heavy: 'clubUp' } },
  clubUp: { clip: 'clubUp', armed: true, damage: 15, posture: 24, range: 0.84, reach: 1.4, arc: 80, lunge: 1.6, reaction: 'down', push: 2.6, lift: 5, side: 1, height: 'high', stop: 0.15, heavy: true, next: {} },
  clubOver: { clip: 'clubOver', armed: true, damage: 18, posture: 32, range: 0.92, reach: 1.5, arc: 70, lunge: 2, reaction: 'down', push: 1.8, lift: 0.8, side: 1, height: 'high', stop: 0.16, heavy: true, next: {} },

  // Shield: the face of it, its rim, and all of her weight behind it.
  shieldBash: { clip: 'shieldBash', armed: true, damage: 9, posture: 22, range: 0.94, reach: 1.42, arc: 90, lunge: 1.8, reaction: 'stagger', push: 4.6, lift: 0, side: 1, height: 'mid', stop: 0.1, next: { light: 'shieldEdge', heavy: 'pushkick' } },
  shieldEdge: { clip: 'shieldEdge', armed: true, damage: 11, posture: 18, range: 0.9, reach: 1.42, arc: 140, lunge: 1.5, reaction: 'turn', push: 3, lift: 0, side: -1, height: 'high', stop: 0.1, next: { light: 'shieldSlam', heavy: 'spinkick' } },
  shieldSlam: { clip: 'shieldSlam', armed: true, damage: 17, posture: 32, range: 0.86, reach: 1.4, arc: 80, lunge: 1.8, reaction: 'down', push: 2, lift: 1, side: 1, height: 'high', stop: 0.16, heavy: true, next: {} },
  shieldRush: { clip: 'shieldRush', armed: true, damage: 14, posture: 40, range: 0.86, reach: 1.6, arc: 150, lunge: 4, reaction: 'down', push: 8, lift: 2.4, side: 1, height: 'mid', stop: 0.15, heavy: true, leap: true, next: { light: 'shieldEdge', heavy: 'shieldSlam' } },

  // Pole: wide circles that catch everybody, a sweep along the floor, and a kick swung over its end.
  // Bat and axe. Slower than a sword, and nobody stays where he was.
  batSwing: { clip: 'batSwing', armed: true, damage: 12, posture: 19, range: 0.94, reach: 1.46, arc: 140, lunge: 1.7, reaction: 'turn', push: 4.2, lift: 0, side: 1, height: 'high', stop: 0.1, next: { light: 'batBack', heavy: 'batLow' } },
  batBack: { clip: 'batBack', armed: true, damage: 12, posture: 19, range: 0.94, reach: 1.46, arc: 140, lunge: 1.5, reaction: 'turn', push: 4, lift: 0, side: -1, height: 'high', stop: 0.1, next: { light: 'batLow', heavy: 'batOver' } },
  batLow: { clip: 'batLow', armed: true, damage: 11, posture: 22, range: 0.94, reach: 1.46, arc: 130, lunge: 1.5, reaction: 'leg', push: 2, lift: 0, side: 1, height: 'mid', stop: 0.1, next: { light: 'batOver', heavy: 'batHome' } },
  batOver: { clip: 'batOver', armed: true, damage: 21, posture: 38, range: 0.96, reach: 1.5, arc: 70, lunge: 2, reaction: 'down', push: 1.8, lift: 0.8, side: 1, height: 'high', stop: 0.17, heavy: true, next: {} },
  batHome: { clip: 'batHome', armed: true, damage: 25, posture: 46, range: 0.98, reach: 1.55, arc: 130, lunge: 2.1, reaction: 'down', push: 10.5, lift: 4, side: 1, height: 'high', stop: 0.22, heavy: true, next: {} },
  staffSwing: { clip: 'staffSwing', armed: true, damage: 9, posture: 14, range: 0.9, reach: 1.45, arc: 150, lunge: 1.7, reaction: 'turn', push: 3.4, lift: 0, side: 1, height: 'high', stop: 0.085, next: { light: 'staffBack', heavy: 'staffLow' } },
  staffBack: { clip: 'staffBack', armed: true, damage: 10, posture: 15, range: 0.9, reach: 1.45, arc: 160, lunge: 1.5, reaction: 'body', push: 3.4, lift: 0, side: -1, height: 'mid', stop: 0.09, next: { light: 'staffThrust', heavy: 'staffOver' } },
  staffThrust: { clip: 'staffThrust', armed: true, damage: 13, posture: 20, range: 1.0, reach: 1.7, arc: 46, lunge: 2.2, reaction: 'stagger', push: 6.4, lift: 0, side: 1, height: 'mid', stop: 0.11, heavy: true, next: { light: 'staffSpin', heavy: 'staffLow' } },
  staffLow: { clip: 'staffLow', armed: true, damage: 11, posture: 24, range: 0.9, reach: 1.45, arc: 180, lunge: 1.5, reaction: 'down', push: 2, lift: 1.6, side: 1, height: 'low', stop: 0.12, heavy: true, next: { light: 'staffBack', heavy: 'staffOver' } },
  staffSpin: { clip: 'staffSpin', armed: true, damage: 18, posture: 28, range: 0.9, reach: 1.55, arc: 330, lunge: 1.4, reaction: 'down', push: 7, lift: 2.2, side: 1, height: 'mid', stop: 0.15, heavy: true, next: {} },
  staffOver: { clip: 'staffOver', armed: true, damage: 18, posture: 36, range: 0.94, reach: 1.5, arc: 50, lunge: 1.9, reaction: 'down', push: 2, lift: 0.8, side: 1, height: 'high', stop: 0.16, heavy: true, next: { light: 'staffSwing', heavy: 'staffSpin' } },
  staffVault: { clip: 'staffVault', damage: 19, posture: 38, range: 1.06, reach: 1.8, arc: 90, lunge: 4, reaction: 'down', push: 9, lift: 2.8, side: 1, height: 'mid', stop: 0.17, heavy: true, leap: true, limb: 'footR', next: { light: 'staffBack', heavy: 'staffLow' } },

  // In Focus. A palm under the chin, a kick that empties his hand, a heel against the knee.
  aimHead: { clip: 'aimHead', aimed: 'head', damage: 20, posture: 70, range: 0.8, reach: 1.7, arc: 160, lunge: 3.8, reaction: 'stagger', push: 3, lift: 0, side: 1, height: 'high', stop: 0.15, heavy: true, unblockable: true, leap: true, limb: 'handR', next: { light: 'elbow', heavy: 'axekick' } },
  aimHand: { clip: 'aimHand', aimed: 'hand', damage: 10, posture: 34, range: 0.98, reach: 1.8, arc: 160, lunge: 3.6, reaction: 'turn', push: 2.2, lift: 0, side: -1, height: 'mid', stop: 0.13, heavy: true, unblockable: true, leap: true, limb: 'footR', next: { light: 'backfist', heavy: 'spinkick' } },
  aimLeg: { clip: 'aimLeg', aimed: 'leg', damage: 14, posture: 30, range: 0.98, reach: 1.8, arc: 160, lunge: 3.6, reaction: 'down', push: 1.6, lift: 0.7, side: 1, height: 'low', stop: 0.14, heavy: true, unblockable: true, leap: true, limb: 'footR', next: { light: 'knee', heavy: 'axekick' } },

  // The thug. Slow wind-ups that can be read, then a fast strike.
  thugStraight: { clip: 'thugStraight', damage: 9, posture: 24, range: 1.08, reach: 1.5, arc: 60, lunge: 1.5, reaction: 'head', push: 2.8, lift: 0, side: -1, height: 'high', stop: 0.07, limb: 'handR', next: {} },
  thugSwing: { clip: 'thugSwing', damage: 14, posture: 36, range: 0.9, reach: 1.45, arc: 120, lunge: 1.5, reaction: 'stagger', push: 3.8, lift: 0, side: -1, height: 'high', stop: 0.09, limb: 'handL', heavy: true, next: {} },
  thugKick: { clip: 'thugKick', damage: 16, posture: 0, range: 1.22, reach: 1.7, arc: 50, lunge: 2, reaction: 'down', push: 6, lift: 1.8, side: 1, height: 'mid', stop: 0.12, limb: 'footR', heavy: true, unblockable: true, next: {} },
  thugHook: { clip: 'thugHook', damage: 9, posture: 24, range: 0.84, reach: 1.42, arc: 110, lunge: 1.5, reaction: 'turn', push: 2.8, lift: 0, side: -1, height: 'high', stop: 0.08, limb: 'handL', next: {} },
  thugElbow: { clip: 'thugElbow', damage: 9, posture: 22, range: 0.76, reach: 1.38, arc: 100, lunge: 1.7, reaction: 'head', push: 2.4, lift: 0, side: 1, height: 'high', stop: 0.08, limb: 'elbowR', next: {} },
  thugBody: { clip: 'thugBody', damage: 8, posture: 24, range: 0.82, reach: 1.4, arc: 110, lunge: 1.3, reaction: 'body', push: 2, lift: 0, side: -1, height: 'mid', stop: 0.08, limb: 'handL', next: {} },
  thugKnee: { clip: 'thugKnee', damage: 11, posture: 28, range: 0.68, reach: 1.32, arc: 90, lunge: 1.5, reaction: 'body', push: 3, lift: 0, side: 1, height: 'mid', stop: 0.09, limb: 'kneeR', next: {} },
  thugUpper: { clip: 'thugUpper', damage: 13, posture: 32, range: 0.8, reach: 1.36, arc: 80, lunge: 1.4, reaction: 'stagger', push: 3.4, lift: 0, side: 1, height: 'high', stop: 0.1, limb: 'handR', heavy: true, next: {} },
  thugBack: { clip: 'thugBack', damage: 13, posture: 34, range: 0.98, reach: 1.52, arc: 110, lunge: 1.7, reaction: 'turn', push: 4, lift: 0, side: 1, height: 'high', stop: 0.1, limb: 'handR', heavy: true, next: {} },
  thugLow: { clip: 'thugLow', damage: 7, posture: 22, range: 1.02, reach: 1.56, arc: 110, lunge: 1.6, reaction: 'leg', push: 1.4, lift: 0, side: 1, height: 'mid', stop: 0.07, limb: 'footR', next: {} },
  thugPush: { clip: 'thugPush', damage: 9, posture: 34, range: 1.16, reach: 1.7, arc: 70, lunge: 1.9, reaction: 'stagger', push: 7.5, lift: 0, side: 1, height: 'mid', stop: 0.1, limb: 'footR', heavy: true, next: {} },
  thugRound: { clip: 'thugRound', damage: 15, posture: 38, range: 1.18, reach: 1.68, arc: 110, lunge: 1.9, reaction: 'stagger', push: 4.6, lift: 0, side: 1, height: 'high', stop: 0.11, limb: 'footR', heavy: true, next: {} },
  thugLeap: { clip: 'thugLeap', damage: 13, posture: 34, range: 1.02, reach: 1.62, arc: 70, lunge: 3.1, reaction: 'stagger', push: 5, lift: 0, side: -1, height: 'high', stop: 0.11, limb: 'handR', heavy: true, leap: true, next: {} },
  thugSweep: { clip: 'thugSweep', damage: 9, posture: 0, range: 1.04, reach: 1.56, arc: 140, lunge: 1.5, reaction: 'down', push: 1.6, lift: 1.4, side: 1, height: 'low', stop: 0.1, limb: 'footR', heavy: true, unblockable: true, next: {} },
  // With a hand weapon. Longer reach and more damage, so they start slower than his fists.
  thugSlash: { clip: 'thugSlash', armed: true, damage: 11, posture: 26, range: 0.92, reach: 1.36, arc: 110, lunge: 1.7, reaction: 'turn', push: 2.8, lift: 0, side: 1, height: 'high', stop: 0.09, next: {} },
  thugBackSlash: { clip: 'thugBackSlash', armed: true, damage: 11, posture: 26, range: 0.92, reach: 1.38, arc: 120, lunge: 1.6, reaction: 'body', push: 2.8, lift: 0, side: -1, height: 'mid', stop: 0.09, next: {} },
  thugChop: { clip: 'thugChop', armed: true, damage: 17, posture: 42, range: 0.98, reach: 1.42, arc: 50, lunge: 1.9, reaction: 'stagger', push: 3.4, lift: 0, side: 1, height: 'high', stop: 0.12, heavy: true, next: {} },
  thugStab: { clip: 'thugStab', armed: true, damage: 14, posture: 30, range: 1.02, reach: 1.5, arc: 44, lunge: 2.4, reaction: 'stagger', push: 3.6, lift: 0, side: 1, height: 'mid', stop: 0.1, heavy: true, next: {} },
  // From behind a shield. The charge cannot be blocked.
  thugBash: { clip: 'thugBash', armed: true, damage: 9, posture: 34, range: 0.96, reach: 1.42, arc: 80, lunge: 1.8, reaction: 'stagger', push: 5.2, lift: 0, side: 1, height: 'mid', stop: 0.1, heavy: true, next: {} },
  thugCharge: { clip: 'thugCharge', armed: true, damage: 14, posture: 0, range: 0.9, reach: 1.5, arc: 70, lunge: 4.2, reaction: 'down', push: 6.5, lift: 2, side: 1, height: 'mid', stop: 0.13, heavy: true, leap: true, unblockable: true, next: {} },
  // The catcher's pole. Long, and slow enough to walk in under.
  poleSwing: { clip: 'poleSwing', armed: true, damage: 10, posture: 28, range: 0.98, reach: 1.42, arc: 130, lunge: 1.5, reaction: 'turn', push: 3.4, lift: 0, side: 1, height: 'high', stop: 0.09, next: {} },
  poleBack: { clip: 'poleBack', armed: true, damage: 10, posture: 28, range: 0.98, reach: 1.42, arc: 130, lunge: 1.4, reaction: 'body', push: 3.4, lift: 0, side: -1, height: 'mid', stop: 0.09, next: {} },
  poleSweep: { clip: 'poleSweep', armed: true, damage: 9, posture: 0, range: 0.98, reach: 1.42, arc: 150, lunge: 1.3, reaction: 'down', push: 1.8, lift: 1.5, side: 1, height: 'low', stop: 0.1, heavy: true, unblockable: true, next: {} },
  poleThrust: { clip: 'poleThrust', armed: true, damage: 13, posture: 32, range: 1.05, reach: 1.5, arc: 34, lunge: 2.1, reaction: 'stagger', push: 5.4, lift: 0, side: 1, height: 'mid', stop: 0.1, heavy: true, next: {} },
  poleSlam: { clip: 'poleSlam', armed: true, damage: 16, posture: 44, range: 1, reach: 1.45, arc: 40, lunge: 1.8, reaction: 'stagger', push: 2.6, lift: 0, side: 1, height: 'high', stop: 0.12, heavy: true, next: {} },
  // Sluggers and loggers.
  batWide: { clip: 'batWide', armed: true, damage: 13, posture: 32, range: 0.96, reach: 1.42, arc: 130, lunge: 1.6, reaction: 'turn', push: 4.2, lift: 0, side: 1, height: 'high', stop: 0.1, next: {} },
  batReturn: { clip: 'batReturn', armed: true, damage: 12, posture: 30, range: 0.96, reach: 1.42, arc: 130, lunge: 1.5, reaction: 'body', push: 4, lift: 0, side: -1, height: 'mid', stop: 0.1, next: {} },
  batKnees: { clip: 'batKnees', armed: true, damage: 10, posture: 30, range: 0.96, reach: 1.42, arc: 130, lunge: 1.4, reaction: 'leg', push: 1.8, lift: 0, side: 1, height: 'mid', stop: 0.1, next: {} },
  batSlam: { clip: 'batSlam', armed: true, damage: 18, posture: 46, range: 0.98, reach: 1.45, arc: 44, lunge: 1.9, reaction: 'stagger', push: 2.8, lift: 0, side: 1, height: 'high', stop: 0.13, heavy: true, next: {} },
  batHomer: { clip: 'batHomer', armed: true, damage: 22, posture: 0, range: 0.98, reach: 1.5, arc: 120, lunge: 2.2, reaction: 'down', push: 9, lift: 3, side: 1, height: 'high', stop: 0.18, heavy: true, unblockable: true, next: {} },
  // Her own strikes, played back by a machine.
  copyJab: { clip: 'copyJab', damage: 8, posture: 22, range: 1.0, reach: 1.46, arc: 70, lunge: 1.7, reaction: 'head', push: 2.2, lift: 0, side: 1, height: 'high', stop: 0.06, limb: 'handL', next: {} },
  copyCross: { clip: 'copyCross', damage: 9, posture: 24, range: 1.02, reach: 1.5, arc: 70, lunge: 1.5, reaction: 'head', push: 2.8, lift: 0, side: -1, height: 'high', stop: 0.07, limb: 'handR', next: {} },
  copyHook: { clip: 'copyHook', damage: 10, posture: 26, range: 0.84, reach: 1.4, arc: 110, lunge: 1.4, reaction: 'turn', push: 3.2, lift: 0, side: -1, height: 'high', stop: 0.08, limb: 'handL', next: {} },
  copyElbow: { clip: 'copyElbow', damage: 9, posture: 24, range: 0.74, reach: 1.36, arc: 100, lunge: 1.7, reaction: 'head', push: 2.2, lift: 0, side: 1, height: 'high', stop: 0.08, limb: 'elbowR', next: {} },
  copyBody: { clip: 'copyBody', damage: 8, posture: 24, range: 0.8, reach: 1.38, arc: 110, lunge: 1.2, reaction: 'body', push: 1.8, lift: 0, side: -1, height: 'mid', stop: 0.08, limb: 'handL', next: {} },
  copyKnee: { clip: 'copyKnee', damage: 11, posture: 28, range: 0.66, reach: 1.3, arc: 90, lunge: 1.2, reaction: 'body', push: 2.6, lift: 0, side: 1, height: 'mid', stop: 0.09, limb: 'kneeR', next: {} },
  copyBack: { clip: 'copyBack', damage: 12, posture: 32, range: 0.98, reach: 1.52, arc: 110, lunge: 1.5, reaction: 'turn', push: 3.8, lift: 0, side: 1, height: 'high', stop: 0.1, limb: 'handR', heavy: true, next: {} },
  copyRound: { clip: 'copyRound', damage: 14, posture: 38, range: 1.18, reach: 1.68, arc: 110, lunge: 1.9, reaction: 'stagger', push: 4.6, lift: 0, side: 1, height: 'high', stop: 0.11, limb: 'footR', heavy: true, next: {} },
  copySpin: { clip: 'copySpin', damage: 17, posture: 44, range: 1.05, reach: 1.7, arc: 80, lunge: 1.8, reaction: 'down', push: 6.4, lift: 2.2, side: 1, height: 'mid', stop: 0.14, limb: 'footR', heavy: true, next: {} },
  copyUpper: { clip: 'copyUpper', damage: 13, posture: 34, range: 0.8, reach: 1.35, arc: 80, lunge: 1.4, reaction: 'stagger', push: 3.2, lift: 0, side: 1, height: 'high', stop: 0.1, limb: 'handR', heavy: true, next: {} },
  copyAxe: { clip: 'copyAxe', damage: 17, posture: 0, range: 1.02, reach: 1.6, arc: 60, lunge: 1.6, reaction: 'down', push: 1.4, lift: 0.8, side: 1, height: 'high', stop: 0.13, limb: 'footR', heavy: true, unblockable: true, next: {} },
  copySweep: { clip: 'copySweep', damage: 9, posture: 0, range: 1.02, reach: 1.56, arc: 140, lunge: 1.4, reaction: 'down', push: 1.6, lift: 1.4, side: 1, height: 'low', stop: 0.1, limb: 'footR', heavy: true, unblockable: true, next: {} },
  thugFlick: { clip: 'thugFlick', damage: 0, posture: 0, range: 9, reach: 0, arc: 0, lunge: 0, reaction: 'body', push: 1.6, lift: 0, side: 1, height: 'mid', stop: 0.05, effect: 'toss', next: {} },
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
  thugDodge: 1.55,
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
  /** The same between two men of a take, where five of them have to be enough. */
  takeHeal: 14,
  /** How often a man who is fresh and steady on his feet breaks a grab. */
  grabBreak: 0.4,
  /** Fighters face each other and step sideways inside this distance. */
  engageDistance: 4.2,
  minDistance: 0.74,
  /** Opponents keep this far from each other. */
  elbowRoom: 0.8,
  /** Blows this wide, in degrees, go through everyone in reach. The others take this share. */
  wideArc: 110,
  wideShare: 0.75,
  /** A shield covers this much to each side, in degrees, and lets heavy blows wear its bearer down faster. */
  shieldArc: 62,
  shieldHeavy: 1.5,
  /** A flying body this fast, in m/s, knocks over who it meets. Slower, it only makes him stumble. */
  bowlSpeed: 3.6,
  bowlDamage: 12,
  /** Seconds before she looks at someone else by herself. */
  switchDelay: 0.45,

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
  /** Share of an armed blow that goes through a guard of bare arms. */
  edgeThrough: 0.22,
  /** Share of its damage that a bullet keeps when a blade sends it back. */
  returned: 0.7,
  grabReach: 1.5,
  pickupReach: 1.5,
  catchReach: 2.1,
  throwSpeed: 17,
  /** How far ahead and how far down a dive kick finds him, in metres. */
  diveReach: 6.5,
  diveDrop: 5,

  /** Seconds of holding heavy at a sprint for a full charge, and what that adds. */
  chargeTime: 0.8,
  chargeKick: 0.35,
  chargePower: 0.7,
  /** Shares of his health below which he can be finished: always, and while stunned. */
  finishHealth: 0.3,
  finishStunned: 0.6,
  finishReach: 2,
  /** How often she uses the place for it, when there is something to use. */
  finishPlace: 0.7,
  /** What is left of his strength after a blow on the hand. */
  sore: 0.6,
  /** Seconds the two finisher buttons may be apart. */
  chord: 0.13,
};
