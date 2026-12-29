import type { Fight, FightEvent } from '../combat/fight';
import type { Prompt } from '../input/bindings';

export type LessonName = 'move' | 'light' | 'heavy' | 'parry' | 'dodge' | 'throw' | 'finish' | 'pick' | 'focus' | 'burn' | 'sweep' | 'pot' | 'shield' | 'disarm' | 'run' | 'slide' | 'bat' | 'wall' | 'chase' | 'spray' | 'rail' | 'brace' | 'duck' | 'axe' | 'saw' | 'listen' | 'crossbow' | 'trap' | 'gust' | 'flare' | 'load' | 'edge' | 'machine' | 'shock';
interface Lesson {
  text: string;
  keys: readonly Prompt[];
  /** Only shown while it can be done. */
  when?: (f: Fight) => boolean;
  /** She just did it. */
  event?: (e: FightEvent, f: Fight) => boolean;
  tick?: (f: Fight) => boolean;
}

const near = (f: Fight, d: number) => f.active && f.mara.toward(f.thug).distance < d;
const holds = (f: Fight, style: string) => f.foes.some((o) => o.living && o.alert && o.fighter.melee?.style === style);
const gun = (f: Fight) => f.foes.some((o) => o.living && o.alert && !!o.fighter.held?.weapon.shot && o.fighter.held.ammo > 0);

export const LESSONS: Record<LessonName, Lesson> = {
  move: { text: 'Move, and look around.', keys: ['move', 'look'], tick: (f) => f.mara.body.speed > 2 },
  light: { text: 'Strike. Keep pressing for a combo.', keys: ['light'], event: (e, f) => e.type === 'hit' && e.by === f.mara && !e.move.heavy },
  heavy: { text: 'Heavy strikes break his balance. Mix them into a combo.', keys: ['heavy'], event: (e, f) => e.type === 'hit' && e.by === f.mara && !!e.move.heavy },
  parry: { text: 'Press just before he hits to parry. Hold it to block.', keys: ['parry'], when: (f) => near(f, 4), event: (e, f) => (e.type === 'parry' || e.type === 'block' || e.type === 'deflect') && e.who === f.mara },
  dodge: { text: 'A red flash cannot be blocked. Dodge it.', keys: ['sprint'], when: (f) => near(f, 4), tick: (f) => f.mara.state === 'dodge' },
  throw: { text: 'Take somebody down when he is close and off balance.', keys: ['grab'], when: (f) => near(f, 3), tick: (f) => !!f.stunt.name },
  finish: { text: 'When he is almost done, press both to finish him.', keys: ['parry', 'grab'], when: (f) => f.finishable, tick: (f) => !!f.stunt.duet?.finisher },
  pick: { text: 'Pick up a weapon. Press again to throw it.', keys: ['grab', 'shoot'], tick: (f) => !!f.mara.held },
  focus: { text: 'Focus slows time, so you can aim at a hand, a leg or the head.', keys: ['focus'], when: (f) => near(f, 7), tick: (f) => f.focus.on },
  burn: { text: 'Knock somebody into a fire.', keys: ['heavy', 'grab'], when: (f) => f.active, event: (e, f) => e.type === 'burn' && e.who !== f.mara },
  sweep: { text: 'His pole sweeps your legs. Dodge in close, he is weak there.', keys: ['sprint'], when: (f) => holds(f, 'staff'), event: (e, f) => e.type === 'evade' || (e.type === 'hit' && e.by === f.mara && e.who.melee?.style === 'staff') },
  pot: { text: 'Take a boiling pot from the stove and throw it.', keys: ['grab', 'shoot'], event: (e, f) => e.type === 'spill' && e.who === f.mara },
  shield: { text: 'Strikes bounce off a shield. Take him down, or get behind him.', keys: ['grab'], when: (f) => holds(f, 'shield'), event: (e, f) => e.type === 'hit' && e.by === f.mara && e.who.melee?.style === 'shield', tick: (f) => !!f.stunt.name && f.thug.melee?.style === 'shield' },
  disarm: { text: 'Get close to a gun and take it from him.', keys: ['grab'], when: gun, event: (e) => e.type === 'take' && e.how === 'disarm' },
  run: { text: 'Hold to sprint, then jump. You climb, vault and run along walls.', keys: ['sprint', 'jump'], tick: (f) => f.parkour.links >= 2 || f.parkour.best >= 2 },
  bat: { text: 'Pick up a bat. It swings wide and hits everybody in front of you.', keys: ['grab'], event: (e, f) => e.type === 'swing' && e.who === f.mara && f.mara.held?.kind === 'bat' },
  wall: { text: 'Fences, doors and thin walls break. Strike them, or throw somebody through.', keys: ['heavy', 'grab'], tick: (f) => !!f.breakables?.list.some((b) => b.kind === 'panel' && b.broken) },
  chase: { text: 'Stay on him. Sprint, and jump over what he runs through.', keys: ['sprint', 'jump'], when: (f) => !!f.chase?.on, event: (e) => e.type === 'cornered' },
  spray: { text: 'An extinguisher blinds everybody in front of it.', keys: ['grab', 'shoot'], event: (e, f) => e.type === 'spray' && e.who === f.mara },
  rail: { text: 'The rail under the yellow board is live. Send somebody down there.', keys: ['heavy', 'grab'], when: (f) => f.active, event: (e, f) => e.type === 'burn' && e.who !== f.mara },
  brace: { text: 'The brakes scream before they grip. Hold it to stay on your feet.', keys: ['parry'], event: (e, f) => e.type === 'brake' && e.strength > 0 && f.mara.state === 'guard' },
  duck: { text: 'Red lamps ahead mean a low beam. Get down before it comes.', keys: ['sprint', 'slide'], event: (e) => e.type === 'beam' && e.strength < 0 },
  axe: { text: 'An axe is slow, but it goes deep. The heavy blow takes him off his feet.', keys: ['grab', 'heavy'], event: (e, f) => e.type === 'swing' && e.who === f.mara && f.mara.held?.kind === 'axe' },
  saw: { text: 'The saws are running. Throw somebody across a table.', keys: ['heavy', 'grab'], when: (f) => f.active, event: (e, f) => e.type === 'burn' && e.who !== f.mara },
  listen: { text: 'Bushes rustle before somebody jumps out. Turn to them and parry.', keys: ['parry'], event: (e, f) => (e.type === 'parry' || e.type === 'evade') && e.who === f.mara },
  crossbow: { text: 'A crossbow bolt throws him back. Then it has to be loaded again.', keys: ['grab', 'shoot'], event: (e, f) => e.type === 'shot' && e.who === f.mara },
  trap: { text: 'A trap holds whoever steps into it. Drive somebody on to one.', keys: ['heavy', 'grab'], when: (f) => f.active, event: (e, f) => e.type === 'trap' && e.who !== f.mara },
  gust: { text: 'The wind draws breath before it hits. Hold it to stay on your feet.', keys: ['parry'], event: (e, f) => e.type === 'brake' && e.strength > 0 && f.mara.state === 'guard' },
  flare: { text: 'A flare is slow but it burns. Dodge it, then take the gun from him.', keys: ['sprint', 'grab'], when: gun, event: (e, f) => (e.type === 'evade' && e.who === f.mara) || (e.type === 'take' && e.how === 'disarm') },
  load: { text: 'When the horn sounds, leave the red lane. Or leave somebody else in it.', keys: ['sprint', 'grab'], event: (e, f) => e.type === 'load' && e.strength === 2 && !f.cranes.danger },
  edge: { text: 'There is no rail up here. Heavy blows and throws send them over the edge.', keys: ['heavy', 'grab'], when: (f) => f.active, tick: (f) => f.foes.some((o) => o.present && o.fighter.y < -1) },
  machine: { text: 'It copies your own combos, only slower. Parry, or mix in something new.', keys: ['parry'], event: (e, f) => (e.type === 'parry' || e.type === 'evade') && e.who === f.mara },
  shock: { text: 'Machines hate electricity. Pick up a shock baton.', keys: ['grab', 'light'], event: (e, f) => e.type === 'hit' && e.by === f.mara && e.by.melee?.sound === 'shock' },
  slide: { text: 'Slide at full speed, also into somebody’s legs.', keys: ['slide'], tick: (f) => f.parkour.kind === 'slide' },
};

/** Teaches one thing at a time, while it is useful, and moves on once she has done it. */
export class Lessons {
  private readonly left: LessonName[];
  private shown = 0;
  private gap = 2.5;
  /** Counts down the moment in which a lesson shows that it was done. */
  private praise = 0;
  current: LessonName | null = null;
  done = false;

  constructor(private readonly fight: Fight, names: readonly LessonName[]) {
    this.left = [...names];
  }

  private learn(name: LessonName) {
    this.left.splice(this.left.indexOf(name), 1);
    if (this.current !== name) return;
    this.done = true;
    this.praise = 0.9;
  }
  on(e: FightEvent) {
    for (const n of [...this.left]) if (LESSONS[n].event?.(e, this.fight)) this.learn(n);
  }
  tick(dt: number) {
    for (const n of [...this.left]) if (LESSONS[n].tick?.(this.fight)) this.learn(n);
    if (this.done) {
      if ((this.praise -= dt) > 0) return;
      this.done = false;
      this.current = null;
      this.gap = 1.2;
      return;
    }
    if (this.current) {
      this.shown += dt;
      const fits = LESSONS[this.current].when?.(this.fight) ?? true;
      // Long enough. It comes back later, after the others.
      if (this.shown > 14 || (!fits && this.shown > 3)) {
        const [n] = this.left.splice(this.left.indexOf(this.current), 1);
        this.left.push(n);
        this.current = null;
        this.gap = this.left.length > 1 ? 1.5 : 9;
      }
      return;
    }
    if ((this.gap -= dt) > 0) return;
    this.current = this.left.find((n) => LESSONS[n].when?.(this.fight) ?? true) ?? null;
    this.shown = 0;
  }
}
