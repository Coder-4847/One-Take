import type { Fight, FightEvent } from '../combat/fight';
import type { Device } from '../input/input';

export type LessonName = 'move' | 'light' | 'heavy' | 'parry' | 'dodge' | 'throw' | 'finish' | 'pick' | 'focus' | 'burn' | 'sweep' | 'pot' | 'shield' | 'disarm' | 'run' | 'slide';
interface Lesson {
  text: string;
  keys: Record<Device, readonly string[]>;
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
  move: { text: 'Move, and look around.', keys: { keyboard: ['W A S D', 'Mouse'], gamepad: ['Left stick', 'Right stick'] }, tick: (f) => f.mara.body.speed > 2 },
  light: { text: 'Strike. Keep pressing for a combo.', keys: { keyboard: ['Left click'], gamepad: ['X'] }, event: (e, f) => e.type === 'hit' && e.by === f.mara && !e.move.heavy },
  heavy: { text: 'Heavy strikes break his balance. Mix them into a combo.', keys: { keyboard: ['Right click'], gamepad: ['Y'] }, event: (e, f) => e.type === 'hit' && e.by === f.mara && !!e.move.heavy },
  parry: { text: 'Press just before he hits to parry. Hold it to block.', keys: { keyboard: ['Q'], gamepad: ['LB'] }, when: (f) => near(f, 4), event: (e, f) => (e.type === 'parry' || e.type === 'block' || e.type === 'deflect') && e.who === f.mara },
  dodge: { text: 'A red flash cannot be blocked. Dodge it.', keys: { keyboard: ['Shift'], gamepad: ['B'] }, when: (f) => near(f, 4), tick: (f) => f.mara.state === 'dodge' },
  throw: { text: 'Take somebody down when he is close and off balance.', keys: { keyboard: ['E'], gamepad: ['RB'] }, when: (f) => near(f, 3), tick: (f) => !!f.stunt.name },
  finish: { text: 'When he is almost done, press both to finish him.', keys: { keyboard: ['Q', 'E'], gamepad: ['LB', 'RB'] }, when: (f) => f.finishable, tick: (f) => !!f.stunt.duet?.finisher },
  pick: { text: 'Pick up a weapon. Press again to throw it.', keys: { keyboard: ['E', 'F'], gamepad: ['RB', 'RT'] }, tick: (f) => !!f.mara.held },
  focus: { text: 'Focus slows time, so you can aim at a hand, a leg or the head.', keys: { keyboard: ['Middle click'], gamepad: ['LT'] }, when: (f) => near(f, 7), tick: (f) => f.focus.on },
  burn: { text: 'Knock somebody into a fire.', keys: { keyboard: ['Right click', 'E'], gamepad: ['Y', 'RB'] }, when: (f) => f.active, event: (e, f) => e.type === 'burn' && e.who !== f.mara },
  sweep: { text: 'His pole sweeps your legs. Dodge in close, he is weak there.', keys: { keyboard: ['Shift'], gamepad: ['B'] }, when: (f) => holds(f, 'staff'), event: (e, f) => e.type === 'evade' || (e.type === 'hit' && e.by === f.mara && e.who.melee?.style === 'staff') },
  pot: { text: 'Take a boiling pot from the stove and throw it.', keys: { keyboard: ['E', 'F'], gamepad: ['RB', 'RT'] }, event: (e, f) => e.type === 'spill' && e.who === f.mara },
  shield: { text: 'Strikes bounce off a shield. Take him down, or get behind him.', keys: { keyboard: ['E'], gamepad: ['RB'] }, when: (f) => holds(f, 'shield'), event: (e, f) => e.type === 'hit' && e.by === f.mara && e.who.melee?.style === 'shield', tick: (f) => !!f.stunt.name && f.thug.melee?.style === 'shield' },
  disarm: { text: 'Get close to a gun and take it from him.', keys: { keyboard: ['E'], gamepad: ['RB'] }, when: gun, event: (e) => e.type === 'take' && e.how === 'disarm' },
  run: { text: 'Hold to sprint, then jump. You climb, vault and run along walls.', keys: { keyboard: ['Shift', 'Space'], gamepad: ['B', 'A'] }, tick: (f) => f.parkour.links >= 2 || f.parkour.best >= 2 },
  slide: { text: 'Slide at full speed, also into somebody’s legs.', keys: { keyboard: ['C'], gamepad: ['B'] }, tick: (f) => f.parkour.kind === 'slide' },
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
