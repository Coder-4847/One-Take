import type { Fight, FightEvent } from '../combat/fight';
import type { Vec3 } from '../world/stageTypes';
import type { Line, Scene } from './chapters';
import { Lessons } from './lessons';

export interface Caption { who: string; text: string }
/** Long enough to read it twice. */
export const readingTime = (text: string) => 1.6 + text.length * 0.055;

/** What goes on in a scene besides the fight: who says what, what she learns, and where to go. */
export class ScenePlay {
  caption: Caption | null = null;
  readonly lessons: Lessons;
  private readonly queue: { line: Caption; wait: number }[] = [];
  private left = 0;
  private group = 0;
  private opened = false;
  private won = false;

  constructor(private readonly fight: Fight, readonly scene: Scene) {
    this.lessons = new Lessons(fight, scene.lessons ?? []);
    this.reset();
  }

  /** A new take of the same scene. What she has learned stays learned, and the first line is not said again. */
  reset(first = true) {
    this.queue.length = 0;
    this.caption = null;
    this.left = this.group = 0;
    this.opened = this.won = false;
    if (first) this.say(this.scene.says.start, 1.4);
  }
  private say(line: Line | undefined, wait = 0.5) {
    if (!line) return;
    const [who, text] = typeof line === 'string' ? ['Mara', line] : line;
    this.queue.push({ line: { who, text }, wait });
  }
  on(e: FightEvent) {
    this.lessons.on(e);
    if (e.type === 'phase') {
      // What a boss says now matters more than what was still to be said.
      this.queue.length = 0;
      this.left = 0;
      this.say(this.scene.says.phases?.[e.strength], 0.7);
    }
  }

  tick(dt: number) {
    const { take, mara } = this.fight, { says } = this.scene;
    if (!take) return;
    this.lessons.tick(dt);
    if (take.index !== this.group) {
      this.group = take.index;
      this.say(says.groups?.[this.group], 0.9);
    }
    if (take.open && !this.opened) {
      this.opened = true;
      this.say(says.open, 0.8);
    }
    if (take.won && !this.won) {
      this.won = true;
      this.queue.length = 0;
      this.say(says.won, 1);
    }
    if (mara.state === 'dead') {
      this.queue.length = 0;
      this.caption = null;
      return;
    }
    if (this.left > 0) {
      if ((this.left -= dt) <= 0) this.caption = null;
      return;
    }
    const next = this.queue[0];
    if (next && (next.wait -= dt) <= 0) {
      this.queue.shift();
      this.caption = next.line;
      this.left = readingTime(next.line.text);
    }
  }

  get goal() {
    return this.fight.take?.open ? 'Get out' : this.scene.goal;
  }
  /** Where to go when nobody is near: to the way out, or to those who wait further on. */
  get way(): Vec3 | null {
    const { take, mara, foes } = this.fight;
    if (!take || take.won || mara.state === 'dead') return null;
    if (take.open) return [take.exit![0], take.exit![1] + 1, take.exit![2]];
    if (this.fight.threatened || foes.some((f) => f.living && f.alert)) return null;
    const waits = foes.filter((f) => f.living).map((f) => f.fighter).sort((a, b) => mara.toward(a).distance - mara.toward(b).distance)[0];
    return waits && mara.toward(waits).distance > 7 ? [waits.x, waits.y + 1.4, waits.z] : null;
  }
}
