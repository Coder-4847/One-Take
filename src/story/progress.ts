import type { Grade } from '../combat/take';
import { SCENES, type Scene } from './chapters';

const KEY = 'one-take/story';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'> | null;
export interface Done { grade: Grade; points: number }

export type Difficulty = 'easy' | 'normal' | 'hard';
/** What every strike against her is multiplied with. */
export const DIFFICULTY: Record<Difficulty, number> = { easy: 0.55, normal: 1, hard: 1.35 };
export const DIFFICULTIES: Record<Difficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
/** Health back for every knockout. */
export const HEAL: Record<Difficulty, number> = { easy: 24, normal: 18, hard: 12 };
/** Every defeat in a scene makes it a little kinder, up to a point. Hard stays hard. */
export const easeOf = (d: Difficulty, defeats: number) => DIFFICULTY[d] * (d === 'hard' ? 1 : 1 - Math.min(0.36, defeats * 0.12));

/** Which scenes are won, and how often she lost the one she is in. */
export class Progress {
  readonly won: Record<string, Done> = {};
  readonly defeats: Record<string, number> = {};

  constructor(private readonly storage: Storage) {
    try {
      const raw = JSON.parse(storage?.getItem(KEY) ?? '{}') as { won?: Record<string, Done>; defeats?: Record<string, number> };
      for (const { id } of SCENES) {
        const w = raw?.won?.[id], d = raw?.defeats?.[id];
        if (w && /^[SABCD]$/.test(w.grade) && typeof w.points === 'number') this.won[id] = { grade: w.grade, points: w.points };
        if (typeof d === 'number' && d > 0) this.defeats[id] = Math.min(Math.round(d), 99);
      }
    } catch {
      // Unreadable: the story starts from the beginning.
    }
  }

  /** The first scene that is not won yet, or the last one. */
  get next(): Scene {
    return SCENES.find((s) => !this.won[s.id]) ?? SCENES[SCENES.length - 1];
  }
  get complete() {
    return SCENES.every((s) => this.won[s.id]);
  }
  open(s: Scene) {
    const i = SCENES.indexOf(s);
    return i === 0 || !!this.won[s.id] || !!this.won[SCENES[i - 1].id];
  }
  finish(s: Scene, done: Done) {
    if (!(this.won[s.id]?.points > done.points)) this.won[s.id] = done;
    delete this.defeats[s.id];
    this.save();
  }
  fail(s: Scene) {
    this.defeats[s.id] = (this.defeats[s.id] ?? 0) + 1;
    this.save();
  }
  private save() {
    try {
      this.storage?.setItem(KEY, JSON.stringify({ won: this.won, defeats: this.defeats }));
    } catch {
      // Private windows may refuse. The scenes still follow each other.
    }
  }
}
