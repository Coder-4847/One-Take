import type { BoneName } from '../anim/skeleton';
import type { ChannelName } from '../anim/pose';

export interface Slider {
  label: string;
  min: number;
  max: number;
  step: number;
}
export interface Part {
  channel: ChannelName;
  label: string;
  group: 'Body' | 'Left' | 'Right';
  /** Joint that shows and selects this part in the view. */
  joint: BoneName;
  /** How it is dragged in the view. */
  drag: 'turn' | 'move' | 'none';
  sliders: Slider[];
}

const deg = (label: string, max = 120): Slider => ({ label, min: -max, max, step: 1 });
const metres = (label: string, min: number, max: number): Slider => ({ label, min, max, step: 0.005 });
const turn = [deg('Bend'), deg('Twist'), deg('Lean')];

const side = (s: 'L' | 'R'): Part[] => {
  const group = s === 'L' ? 'Left' : 'Right';
  return [
    { channel: `clavi${s}`, label: 'Shoulder', group, joint: `clavi${s}`, drag: 'turn', sliders: turn },
    { channel: `arm${s}`, label: 'Upper arm', group, joint: `arm${s}`, drag: 'turn', sliders: [deg('Bend', 180), deg('Twist', 180), deg('Lift', 180)] },
    { channel: `elbow${s}`, label: 'Elbow', group, joint: `elbow${s}`, drag: 'turn', sliders: [deg('Bend', 150), deg('Twist', 150), deg('Side', 60)] },
    { channel: `hand${s}`, label: 'Wrist', group, joint: `hand${s}`, drag: 'turn', sliders: turn },
    {
      channel: `reach${s}`, label: 'Hand target', group, joint: `fingers${s}`, drag: 'move',
      sliders: [metres('Side', -1, 1), metres('Height', 0, 2.1), metres('Forward', -1, 1.2), { label: 'Strength', min: 0, max: 1, step: 0.05 }, deg('Elbow lift')],
    },
    { channel: `grip${s}`, label: 'Fist', group, joint: `tips${s}`, drag: 'none', sliders: [{ label: 'Close', min: 0, max: 1, step: 0.05 }] },
    {
      channel: `foot${s}`, label: 'Foot', group, joint: `foot${s}`, drag: 'move',
      sliders: [metres('Side', -1, 1), metres('Height', 0, 1.2), metres('Forward', -1, 1), deg('Heel', 85), deg('Turn', 180)],
    },
  ];
};

export const PARTS: Part[] = [
  { channel: 'move', label: 'Whole body', group: 'Body', joint: 'hips', drag: 'move', sliders: [metres('Side', -0.5, 0.5), metres('Height', -0.6, 0.3), metres('Forward', -0.5, 0.5)] },
  { channel: 'hips', label: 'Hips', group: 'Body', joint: 'hips', drag: 'turn', sliders: turn },
  { channel: 'spine', label: 'Waist', group: 'Body', joint: 'spine', drag: 'turn', sliders: turn },
  { channel: 'chest', label: 'Chest', group: 'Body', joint: 'chest', drag: 'turn', sliders: turn },
  { channel: 'neck', label: 'Neck', group: 'Body', joint: 'neck', drag: 'turn', sliders: turn },
  { channel: 'head', label: 'Head', group: 'Body', joint: 'head', drag: 'turn', sliders: turn },
  ...side('L'),
  ...side('R'),
  {
    channel: 'blade', label: 'Weapon', group: 'Right', joint: 'tipsR', drag: 'none',
    sliders: [metres('Side', -1, 1), metres('Height', -1, 1), metres('Forward', -1, 1), { label: 'Strength', min: 0, max: 1, step: 0.05 }, deg('Roll', 180)],
  },
  { channel: 'both', label: 'Left hand on handle', group: 'Left', joint: 'tipsL', drag: 'none', sliders: [{ label: 'Hold', min: 0, max: 1.6, step: 0.05 }] },
];

export const GAIT_SLIDERS: Record<string, Slider> = {
  cycle: { label: 'Stride length', min: 0.5, max: 5, step: 0.05 },
  duty: { label: 'Ground time', min: 0.1, max: 0.8, step: 0.005 },
  front: { label: 'Land in front', min: 0, max: 1, step: 0.01 },
  lift: { label: 'Foot lift', min: 0, max: 0.7, step: 0.005 },
  toeOff: { label: 'Push-off heel', min: 0, max: 85, step: 1 },
  heelStrike: { label: 'Landing toe', min: -20, max: 45, step: 1 },
  kick: { label: 'Back kick', min: 0, max: 80, step: 1 },
  width: { label: 'Feet apart', min: 0, max: 0.25, step: 0.002 },
};

export const CLIP_LABELS: Record<string, string> = {
  idle: 'Idle', walk: 'Walk', run: 'Run', sprint: 'Sprint', plant: 'Plant and turn', rise: 'Jump up', fall: 'Falling',
  guard: 'Guard', jab: 'Jab', cross: 'Cross', hook: 'Hook', uppercut: 'Uppercut', roundhouse: 'Roundhouse', spinkick: 'Spin kick', sweep: 'Sweep',
  elbow: 'Elbow', bodyhook: 'Body hook', knee: 'Knee', backfist: 'Spinning backfist', legkick: 'Leg kick', pushkick: 'Push kick', axekick: 'Axe kick',
  hurdle: 'Hurdle', vault: 'Vault', mount: 'Step up', runup: 'Run up: step', runup2: 'Run up: reach', grabledge: 'Catch a ledge', hang: 'Hang', pullup: 'Pull up', pullup2: 'Climb over', slide: 'Slide', wallrun: 'Wall run', walljump: 'Wall jump', zip: 'Zip line', roll: 'Roll', divekick: 'Dive kick',
  superman: 'Leaping punch', flyingknee: 'Flying knee', flyingkick: 'Flying kick',
  overMara: 'Over the top: Mara', overThug: 'Over the top: thug', hipMara: 'Hip throw: Mara', hipThug: 'Hip throw: thug', kneesMara: 'Clinch: Mara', kneesThug: 'Clinch: thug',
  finaleMara: 'Last word: Mara', finaleThug: 'Last word: thug', lockMara: 'Broken wing: Mara', lockThug: 'Broken wing: thug', gunMara: 'Close-up: Mara', gunThug: 'Close-up: thug',
  parry: 'Parry', block: 'Block', blockHit: 'Block hit', dodge: 'Dodge', duck: 'Duck', hitHead: 'Hit: head', hitBody: 'Hit: body', hitTurn: 'Hit: turned', hitLeg: 'Hit: leg', stagger: 'Stagger', recoil: 'Parried',
  toss: 'Throw item', disarm: 'Disarm', grab: 'Body throw', kickup: 'Kick up gun', catch: 'Catch',
  stunned: 'Stunned', riseBack: 'Get up: back', riseFront: 'Get up: front', brawl: 'Thug stance', thugStraight: 'Thug punch', thugSwing: 'Thug swing', thugKick: 'Thug kick', thugAim: 'Thug aim',
  thugHook: 'Thug hook', thugElbow: 'Thug elbow', thugBody: 'Thug body hook', thugKnee: 'Thug knee', thugUpper: 'Thug uppercut', thugBack: 'Thug backfist',
  thugLow: 'Thug leg kick', thugPush: 'Thug push kick', thugRound: 'Thug roundhouse', thugLeap: 'Thug leap', thugSweep: 'Thug sweep',
  katanaGuard: 'Katana: guard', katanaCut: 'Katana: cut', katanaBack: 'Katana: return cut', katanaRise: 'Katana: rising cut', katanaSpin: 'Katana: spinning cut', katanaOver: 'Katana: overhead', katanaThrust: 'Katana: thrust', katanaDash: 'Katana: running cut', katanaBlock: 'Katana: block', katanaParry: 'Katana: parry',
  knifeGuard: 'Knife: guard', knifeSlash: 'Knife: slash', knifeBack: 'Knife: return slash', knifeStab: 'Knife: stab', knifeSpin: 'Knife: spin', knifeLunge: 'Knife: lunge',
  clubGuard: 'Club: guard', clubSwing: 'Club: swing', clubBack: 'Club: backhand', clubLow: 'Club: low', clubUp: 'Club: upswing', clubOver: 'Club: overhead', clubBlock: 'Club: block', clubParry: 'Club: parry',
  batGuard: 'Bat: guard', batSwing: 'Bat: swing', batBack: 'Bat: return swing', batLow: 'Bat: knees', batOver: 'Bat: overhead', batHome: 'Bat: home run', batBlock: 'Bat: block', batParry: 'Bat: parry',
  batWide: 'Slugger swing', batReturn: 'Slugger return swing', batKnees: 'Slugger knees', batSlam: 'Slugger overhead', batHomer: 'Slugger home run',
  staffGuard: 'Pole: guard', staffSwing: 'Pole: swing', staffBack: 'Pole: return swing', staffLow: 'Pole: leg sweep', staffSpin: 'Pole: spin', staffOver: 'Pole: overhead', staffThrust: 'Pole: thrust', staffVault: 'Pole: vault kick', staffBlock: 'Pole: block', staffParry: 'Pole: parry',
  poleSwing: 'Catcher swing', poleBack: 'Catcher return swing', poleSweep: 'Catcher leg sweep', poleThrust: 'Catcher thrust', poleSlam: 'Catcher overhead',
  flick: 'Throw star', flickBack: 'Throw star: back', thugSlash: 'Thug slash', thugBackSlash: 'Thug backhand slash', thugChop: 'Thug chop', thugStab: 'Thug stab', thugFlick: 'Thug throws a star',
  shieldGuard: 'Shield stance', shieldBlock: 'Shield block', shieldParry: 'Shield parry', shieldBash: 'Shield bash', shieldEdge: 'Shield rim', shieldSlam: 'Shield slam', shieldRush: 'Shield rush', thugBash: 'Guard bash', thugCharge: 'Guard charge',
  tauntCome: 'Taunt: come on', tauntPoint: 'Taunt: point', tauntRoll: 'Taunt: neck roll',
  aimHead: 'Aimed: palm to the chin', aimHand: 'Aimed: kick to the hand', aimLeg: 'Aimed: heel to the knee',
  wallMara: 'Into the wall: Mara', wallThug: 'Into the wall: thug', tableMara: 'Through the table: Mara', tableThug: 'Through the table: thug',
  ledgeMara: 'Mind the gap: Mara', ledgeThug: 'Mind the gap: thug', ramMara: 'Riot act: Mara',
  cutMara: 'One cut: Mara', cutThug: 'One cut: thug', clubMara: 'Home run: Mara', clubThug: 'Home run: thug',
};
export const CLIP_ORDER = Object.keys(CLIP_LABELS);
