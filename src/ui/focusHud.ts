import type { Part } from '../combat/focus';

const NAMES: Record<Part, string> = { head: 'Head', hand: 'Hand', leg: 'Leg' };
/** One place that can be aimed at, in pixels. */
export interface Spotmark { x: number; y: number; part: Part; chosen: boolean }
export interface FocusView {
  playing: boolean;
  /** 0 to 1. */
  full: number;
  on: boolean;
  gain: { gain: number; stale: boolean; count: number };
  marks: Spotmark[];
}

/** The Focus meter in three parts under her health, and the places she can aim at while it is held. */
export class FocusHud {
  private readonly meter = document.createElement('div');
  private readonly note = document.createElement('div');
  private readonly field = document.createElement('div');
  private readonly rings: HTMLElement[] = [];
  private count = 0;
  private left = 0;

  constructor(parent: HTMLElement, bars: HTMLElement) {
    this.meter.className = 'focus';
    this.meter.setAttribute('role', 'meter');
    this.meter.setAttribute('aria-label', 'Focus');
    this.meter.append(...Array.from({ length: 3 }, () => document.createElement('i')));
    this.note.className = 'stale';
    this.note.textContent = 'Seen that one';
    bars.append(this.meter, this.note);
    this.field.className = 'aims';
    this.field.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 5; i++) {
      const ring = document.createElement('div');
      ring.append(document.createElement('span'));
      this.rings.push(ring);
      this.field.append(ring);
    }
    parent.append(this.field);
  }

  update(dt: number, v: FocusView) {
    [...this.meter.children].forEach((c, i) => {
      const k = Math.min(1, Math.max(0, v.full * 3 - i));
      (c as HTMLElement).style.setProperty('--full', k.toFixed(3));
      c.classList.toggle('whole', k >= 1);
    });
    this.meter.classList.toggle('on', v.on);
    if (v.gain.count < this.count) this.count = v.gain.count;
    if (v.gain.count > this.count) {
      this.count = v.gain.count;
      if (v.gain.stale) this.left = 1.2;
      else if (v.gain.gain > 5) {
        this.left = 0;
        this.meter.classList.remove('beat');
        void this.meter.offsetWidth;
        this.meter.classList.add('beat');
      }
    }
    this.left -= dt;
    this.note.classList.toggle('on', v.playing && this.left > 0);
    this.field.classList.toggle('on', v.playing && v.on);
    this.rings.forEach((r, i) => {
      const m = v.marks[i];
      r.classList.toggle('on', !!m);
      if (!m) return;
      r.classList.toggle('chosen', m.chosen);
      r.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
      if (m.chosen) r.firstElementChild!.textContent = NAMES[m.part];
    });
  }
}
