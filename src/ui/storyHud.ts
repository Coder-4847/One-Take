import { label, type Device } from '../input/bindings';
import { LESSONS, type LessonName } from '../story/lessons';
import type { Caption } from '../story/scenePlay';

const make = (tag: string, className: string, parent: HTMLElement) => {
  const e = document.createElement(tag);
  e.className = className;
  parent.append(e);
  return e;
};

export interface StoryView {
  playing: boolean;
  caption: Caption | null;
  lesson: LessonName | null;
  done: boolean;
  goal: string;
  device: Device;
  /** Where to go, in pixels. `edge` when it lies outside the picture, with the angle to it. */
  way: { x: number; y: number; metres: number; edge: number | null } | null;
}

/** What is said, what to try next, and the way. */
export class StoryHud {
  private readonly root: HTMLElement;
  private readonly caption: HTMLElement;
  private readonly lesson: HTMLElement;
  private readonly goal: HTMLElement;
  private readonly way: HTMLElement;
  private readonly far: HTMLElement;
  private said: Caption | null = null;
  private taught = '';
  private aim = '';
  private goalLeft = 0;

  constructor(parent: HTMLElement) {
    this.root = make('div', 'story', parent);
    this.goal = make('div', 'goal', this.root);
    this.lesson = make('div', 'lesson', this.root);
    this.lesson.setAttribute('role', 'status');
    this.caption = make('div', 'caption', this.root);
    this.caption.setAttribute('role', 'log');
    this.way = make('div', 'way', this.root);
    this.far = make('span', '', this.way);
  }

  update(dt: number, v: StoryView) {
    this.root.classList.toggle('on', v.playing);
    if (v.caption !== this.said) {
      this.said = v.caption;
      if (v.caption) {
        const who = document.createElement('b');
        who.textContent = v.caption.who;
        this.caption.replaceChildren(who, v.caption.text);
      }
      this.caption.classList.toggle('on', !!v.caption);
    }
    const taught = v.lesson ? `${v.lesson} ${LESSONS[v.lesson].keys.map((p) => label(p, v.device)).join()}` : '';
    if (taught !== this.taught) {
      this.taught = taught;
      if (v.lesson) {
        const l = LESSONS[v.lesson];
        this.lesson.replaceChildren(...l.keys.map((p) => Object.assign(document.createElement('kbd'), { textContent: label(p, v.device) })), Object.assign(document.createElement('span'), { textContent: l.text }));
      }
      this.lesson.classList.toggle('on', !!v.lesson);
    }
    this.lesson.classList.toggle('done', v.done);
    // The goal shows when it is new, and whenever there is a way to go.
    if (v.goal !== this.aim) {
      this.aim = v.goal;
      this.goal.textContent = v.goal;
      this.goalLeft = 7;
    }
    if (v.playing) this.goalLeft -= dt;
    this.goal.classList.toggle('on', this.goalLeft > 0 || !!v.way);
    this.way.classList.toggle('on', !!v.way);
    if (v.way) {
      this.way.style.transform = `translate(${v.way.x.toFixed(1)}px, ${v.way.y.toFixed(1)}px)`;
      this.way.classList.toggle('edge', v.way.edge !== null);
      this.way.style.setProperty('--to', `${(v.way.edge ?? 180).toFixed(1)}deg`);
      this.far.textContent = `${Math.round(v.way.metres)} m`;
    }
  }
}
