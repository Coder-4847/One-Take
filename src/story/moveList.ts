import type { Fight, FightEvent } from '../combat/fight';
import type { MoveName } from '../combat/moves';
import type { Prompt } from '../input/bindings';

/** One thing to do in a drill: what to press, and how to tell that it was done. */
export interface Step {
  press: readonly Prompt[];
  /** Hold instead of tap. */
  hold?: boolean;
  /** The move that has to come out. */
  move?: MoveName | readonly MoveName[];
  event?: (e: FightEvent, f: Fight) => boolean;
  tick?: (f: Fight) => boolean;
}
export type PartnerNeed = 'still' | 'attack' | 'spar';
export interface Entry {
  id: string;
  name: string;
  text: string;
  steps: readonly Step[];
  /** What the partner has to do so it can be practised. Entries without one are only read. */
  drill?: PartnerNeed;
  /** Puts something in her hand first, or brings him close to the end. */
  setup?: 'katana' | 'knife' | 'weak' | 'pistol' | 'bat' | 'axe' | 'extinguisher' | 'crossbow' | 'cargohook' | 'flaregun';
}
export interface MoveGroup { name: string; entries: readonly Entry[] }

const L = (move: Step['move']): Step => ({ press: ['light'], move }), H = (move: Step['move']): Step => ({ press: ['heavy'], move });
const did = (type: FightEvent['type']) => (e: FightEvent, f: Fight) => e.type === type && e.who === f.mara;
const mine = (...names: string[]) => (e: FightEvent, f: Fight) => e.type === 'swing' && e.who === f.mara && names.includes(e.move.clip);

export const MOVE_LIST: readonly MoveGroup[] = [
  {
    name: 'Strings',
    entries: [
      { id: 'classic', name: 'The classic', text: 'Straight lines, ending in a kick that turns all the way round.', drill: 'still', steps: [L('jab'), L('cross'), L('hook'), L('spinkick')] },
      { id: 'lift', name: 'Pick him up', text: 'Two straights, then an uppercut that takes him off his feet.', drill: 'still', steps: [L('jab'), L('cross'), H('uppercut')] },
      { id: 'low', name: 'High, then low', text: 'He looks at your hands while his legs go.', drill: 'still', steps: [L('jab'), H('sweep')] },
      { id: 'clinch', name: 'In close', text: 'Elbow, body, knee, and a fist on the way out.', drill: 'still', steps: [L('elbow'), L('bodyhook'), L('knee'), L('backfist')] },
      { id: 'axe', name: 'The axe', text: 'He bends over the body blow. The heel comes down on him.', drill: 'still', steps: [L('elbow'), L('bodyhook'), H('axekick')] },
      { id: 'turn', name: 'Full turn', text: 'A round kick, a back fist, and a push that sends him into the furniture.', drill: 'still', steps: [H('roundhouse'), L('backfist'), H('pushkick')] },
      { id: 'legs', name: 'From the ground up', text: 'Leg, fist, hook, then the kick everybody waits for.', drill: 'still', steps: [H('legkick'), L('cross'), L('hook'), H('roundhouse'), H('spinkick')] },
      { id: 'endless', name: 'No cut', text: 'The back fist leads into the elbow again, so it never has to end.', drill: 'still', steps: [L('elbow'), L('bodyhook'), L('knee'), L('backfist'), L('elbow'), L('bodyhook'), H('axekick')] },
    ],
  },
  {
    name: 'On the run',
    entries: [
      { id: 'superman', name: 'Flying punch', text: 'Sprint at him and strike.', drill: 'still', steps: [{ press: ['sprint'], hold: true, tick: (f) => f.mara.body.speed > 5.6 }, L('superman')] },
      { id: 'flyingknee', name: 'Flying knee', text: 'Sprint and tap heavy.', drill: 'still', steps: [{ press: ['sprint'], hold: true, tick: (f) => f.mara.body.speed > 5.6 }, H('flyingknee')] },
      { id: 'flyingkick', name: 'Flying kick', text: 'Sprint, hold heavy until her foot glows, let go. Nothing stops it.', drill: 'still', steps: [{ press: ['sprint'], hold: true, tick: (f) => f.mara.body.speed > 5.6 }, { press: ['heavy'], hold: true, move: 'flyingkick' }] },
      { id: 'slide', name: 'Slide', text: 'At full speed, through his legs.', drill: 'still', steps: [{ press: ['sprint'], hold: true, tick: (f) => f.mara.body.speed > 5.6 }, { press: ['slide'], event: mine('slide') }] },
      { id: 'dive', name: 'Dive kick', text: 'Jump toward him and strike in the air.', drill: 'still', steps: [{ press: ['jump'], tick: (f) => !f.mara.body.grounded }, L('divekick')] },
    ],
  },
  {
    name: 'Defence',
    entries: [
      { id: 'parry', name: 'Parry', text: 'Press just before he hits. It opens him, and the next blow does more.', drill: 'attack', steps: [{ press: ['parry'], event: did('parry') }] },
      { id: 'counter', name: 'Parry and counter', text: 'Strike at once after the parry.', drill: 'attack', steps: [{ press: ['parry'], event: did('parry') }, { press: ['heavy'], event: (e, f) => e.type === 'hit' && e.by === f.mara && e.counter }] },
      { id: 'dodge', name: 'Dodge', text: 'The only answer to a red flash. Time slows when it was close.', drill: 'attack', steps: [{ press: ['sprint'], event: did('evade'), tick: (f) => f.mara.state === 'dodge' && f.thug.state === 'attack' && f.thug.struck }] },
      { id: 'block', name: 'Block', text: 'Hold it. It costs balance, and a red flash goes through.', drill: 'attack', steps: [{ press: ['parry'], hold: true, event: did('block') }] },
    ],
  },
  {
    name: 'Hands on',
    entries: [
      { id: 'throw', name: 'Take down', text: 'Close to him. What she does depends on what stands around.', drill: 'still', steps: [{ press: ['grab'], tick: (f) => !!f.stunt.name }] },
      { id: 'finish', name: 'Finish', text: 'Both at once when he is almost done.', drill: 'still', setup: 'weak', steps: [{ press: ['parry', 'grab'], tick: (f) => !!f.stunt.duet?.finisher }] },
      { id: 'disarm', name: 'Disarm', text: 'Close to somebody who aims at her.', steps: [{ press: ['grab'] }] },
      { id: 'catch', name: 'Catch', text: 'When a gun flies through the air.', steps: [{ press: ['grab'] }] },
    ],
  },
  {
    name: 'Weapons',
    entries: [
      { id: 'shoot', name: 'Shoot', text: 'She turns to him by herself. Shots fit between two punches.', drill: 'still', setup: 'pistol', steps: [{ press: ['shoot'], event: (e, f) => e.type === 'shot' && e.who === f.mara }] },
      { id: 'throwit', name: 'Throw it', text: 'Anything in her hand that does not shoot flies.', drill: 'still', setup: 'knife', steps: [{ press: ['shoot'], event: (e, f) => e.type === 'toss' && e.who === f.mara }] },
      { id: 'katana', name: 'Four cuts', text: 'Down, back, up, and all the way round.', drill: 'still', setup: 'katana', steps: [L(['katanaCut', 'katanaRise', 'katanaBack']), L(['katanaBack', 'katanaSpin', 'katanaRise']), L(['katanaRise', 'katanaSpin'])] },
      { id: 'bat', name: 'Home run', text: 'Wide swings that hit everybody in front of her. The heavy one sends him flying.', drill: 'still', setup: 'bat', steps: [L(['batSwing', 'batBack']), L(['batBack', 'batLow']), H(['batHome', 'batOver'])] },
      { id: 'axe-over', name: 'Timber', text: 'Slow, from high above, and he goes down.', drill: 'still', setup: 'axe', steps: [H(['batOver', 'batHome'])] },
      { id: 'spray', name: 'White out', text: 'The extinguisher blinds whoever stands in front of it. Thrown, it bursts.', drill: 'still', setup: 'extinguisher', steps: [{ press: ['shoot'], hold: true, event: did('spray') }] },
      { id: 'bolt', name: 'One bolt', text: 'Hits hard, loads slowly.', drill: 'still', setup: 'crossbow', steps: [{ press: ['shoot'], event: (e, f) => (e.type === 'shot' || e.type === 'toss') && e.who === f.mara }] },
      { id: 'hook', name: 'Longshore', text: 'The cargo hook is short and quick, and it bites.', drill: 'still', setup: 'cargohook', steps: [{ press: ['light'], event: (e, f) => e.type === 'hit' && e.by === f.mara && !!e.move.armed }, { press: ['light'], event: (e, f) => e.type === 'hit' && e.by === f.mara && !!e.move.armed }] },
      { id: 'flare', name: 'Light him up', text: 'One flare. It burns him and everybody next to him.', drill: 'still', setup: 'flaregun', steps: [{ press: ['shoot'], event: (e, f) => (e.type === 'shot' || e.type === 'toss') && e.who === f.mara }] },
      { id: 'return', name: 'Send it back', text: 'Parry a bullet with a blade in her hand.', steps: [{ press: ['parry'] }] },
    ],
  },
  {
    name: 'Focus',
    entries: [
      { id: 'focus', name: 'Slow time', text: 'Different moves fill it, the same move again and again does not.', drill: 'still', steps: [{ press: ['focus'], hold: true, tick: (f) => f.focus.on }] },
      { id: 'aimed', name: 'Pick a spot', text: 'Look at his head, a hand or a leg, then strike or shoot.', drill: 'still', steps: [{ press: ['focus'], hold: true, tick: (f) => f.focus.on }, { press: ['light'], event: (e, f) => e.type === 'hit' && e.by === f.mara && !!e.move.aimed }] },
    ],
  },
  {
    name: 'Getting around',
    entries: [
      { id: 'duck', name: 'Duck', text: 'On a train roof, when the lamps turn red. A slide does it too.', steps: [{ press: ['sprint'] }] },
      { id: 'through', name: 'Straight through', text: 'Fences, glass and thin walls break when she strikes them, or when somebody flies into them.', steps: [{ press: ['heavy'] }] },
      { id: 'vault', name: 'Climb and vault', text: 'Run at something and jump. Hold it to climb higher.', steps: [{ press: ['sprint'], hold: true }, { press: ['jump'] }] },
      { id: 'wallrun', name: 'Run along a wall', text: 'Jump beside a wall at full speed. Jump again to leave it.', steps: [{ press: ['sprint'], hold: true }, { press: ['jump'] }, { press: ['jump'] }] },
      { id: 'zip', name: 'Slide down a line', text: 'Jump and take hold of it.', steps: [{ press: ['jump'] }, { press: ['grab'] }] },
    ],
  },
];
export const ENTRIES = MOVE_LIST.flatMap((g) => g.entries);
export const DRILLS = ENTRIES.filter((e) => e.drill);
export const findEntry = (id: string) => ENTRIES.find((e) => e.id === id) ?? null;
