import type { LevelData, PartData } from '../level/format';

export type Pick = { kind: 'part'; index: number } | { kind: 'group'; index: number } | { kind: 'start' };

/** The level being built, with every step back and forward. */
export class LevelDoc {
  private readonly past: string[] = [];
  private readonly future: string[] = [];
  private last = { key: '', at: 0 };
  onChange: () => void = () => {};

  constructor(public level: LevelData, private readonly now: () => number = () => performance.now()) {}

  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }

  /** One step. Steps with the same name in quick succession count as one, so dragging a slider is one undo. */
  change(edit: (level: LevelData) => void, key = '') {
    const before = JSON.stringify(this.level), next = JSON.parse(before) as LevelData;
    edit(next);
    if (JSON.stringify(next) === before) return;
    const joined = key !== '' && key === this.last.key && this.now() - this.last.at < 900 && this.past.length > 0;
    if (!joined) {
      this.past.push(before);
      if (this.past.length > 200) this.past.shift();
    }
    this.future.length = 0;
    this.last = { key, at: this.now() };
    this.level = next;
    this.onChange();
  }
  /** Another level altogether. There is no step back from it, because the old one is kept on its own. */
  replace(level: LevelData) {
    this.past.length = this.future.length = 0;
    this.last.key = '';
    this.level = level;
    this.onChange();
  }
  undo() {
    this.step(this.past, this.future);
  }
  redo() {
    this.step(this.future, this.past);
  }
  private step(from: string[], to: string[]) {
    const state = from.pop();
    if (!state) return;
    to.push(JSON.stringify(this.level));
    this.level = JSON.parse(state) as LevelData;
    this.last.key = '';
    this.onChange();
  }

  part(index: number, set: Partial<PartData>, key = '') {
    this.change((l) => Object.assign(l.parts[index], set), key && `${key} ${index}`);
  }
}
