import { ClipSampler, parseClip, sampleData, type Clip, type Ease } from '../anim/clip';
import { channelDefault, mirrorPose, type ChannelName, type PoseData } from '../anim/pose';

const SAME_TIME = 0.004;
const MERGE_MS = 700;

/** The editor's document: one clip, a selected key, and undo. Knows nothing about the screen. */
export class ClipEdit {
  clip: Clip;
  sampler: ClipSampler;
  selected = 0;
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private lastEdit = { what: '', at: -Infinity };

  constructor(
    clip: Clip,
    private readonly changed: (clip: Clip) => void = () => {},
    private readonly now: () => number = () => performance.now(),
  ) {
    this.clip = parseClip(structuredClone(clip));
    this.sampler = new ClipSampler(this.clip);
  }

  /** Where keys may sit. Steps only store the left half, the right half is mirrored. */
  get keyLimit() {
    return this.clip.kind === 'steps' ? 0.5 : this.clip.duration;
  }
  /** Length of the timeline. */
  get length() {
    return this.clip.kind === 'steps' ? 1 : this.clip.duration;
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }
  get key() {
    return this.clip.keys[this.selected];
  }

  keyAt(t: number) {
    return this.clip.keys.findIndex((k) => Math.abs(k.t - t) < SAME_TIME * this.length);
  }

  /** Runs a change with undo. Quick repeats of the same change, like dragging, undo as one. */
  private edit(what: string, change: () => void) {
    const before = JSON.stringify(this.clip);
    const selected = this.selected;
    change();
    try {
      this.clip = parseClip(this.clip);
    } catch (error) {
      this.clip = JSON.parse(before) as Clip;
      this.selected = selected;
      throw error;
    }
    if (JSON.stringify(this.clip) === before) return;
    const at = this.now();
    if (what !== this.lastEdit.what || at - this.lastEdit.at > MERGE_MS) {
      this.undoStack.push(before);
      if (this.undoStack.length > 200) this.undoStack.shift();
    }
    this.lastEdit = { what, at };
    this.redoStack = [];
    this.refresh();
  }

  private refresh() {
    this.selected = Math.min(Math.max(this.selected, 0), this.clip.keys.length - 1);
    this.sampler = new ClipSampler(this.clip);
    this.changed(this.clip);
  }

  private step(from: string[], to: string[]) {
    const state = from.pop();
    if (!state) return;
    to.push(JSON.stringify(this.clip));
    this.clip = JSON.parse(state) as Clip;
    this.lastEdit = { what: '', at: -Infinity };
    this.refresh();
  }
  undo() {
    this.step(this.undoStack, this.redoStack);
  }
  redo() {
    this.step(this.redoStack, this.undoStack);
  }

  /** Selects the key at this time, creating one from the current motion when there is none. */
  ensureKey(t: number): number {
    const time = Math.min(Math.max(t, 0), this.keyLimit);
    const found = this.keyAt(time);
    if (found >= 0) return (this.selected = found);
    const pose = sampleData(this.sampler, time);
    this.edit('add key', () => {
      this.clip.keys.push({ t: round(time), pose });
      this.clip.keys.sort((a, b) => a.t - b.t);
    });
    return (this.selected = this.keyAt(round(time)));
  }

  setChannel(name: ChannelName, values: number[]) {
    this.edit(`${name}@${this.selected}`, () => {
      const v = values.map(round);
      const pose = this.key.pose;
      if (v.every((n, i) => n === channelDefault(name)[i])) delete pose[name];
      else pose[name] = v;
    });
  }

  setPose(pose: PoseData) {
    this.edit('pose', () => (this.key.pose = structuredClone(pose)));
  }
  mirrorKey() {
    this.setPose(mirrorPose(this.key.pose));
  }

  /** Copies one side of the body to the other, mirrored. */
  copySide(from: 'L' | 'R') {
    const other = from === 'L' ? 'R' : 'L';
    const flipped = mirrorPose(this.key.pose);
    const next = { ...this.key.pose };
    for (const c of Object.keys({ ...next, ...flipped }) as ChannelName[]) {
      if (!c.endsWith(other)) continue;
      if (flipped[c]) next[c] = flipped[c];
      else delete next[c];
    }
    this.setPose(next);
  }

  deleteKey() {
    if (this.clip.keys.length < 2) return false;
    this.edit('delete key', () => this.clip.keys.splice(this.selected, 1));
    return true;
  }

  /** Moves the selected key in time. It cannot pass its neighbours. */
  moveKey(t: number) {
    const { keys } = this.clip;
    const gap = SAME_TIME * 2 * this.length;
    const lo = this.selected > 0 ? keys[this.selected - 1].t + gap : 0;
    const hi = this.selected < keys.length - 1 ? keys[this.selected + 1].t - gap : this.keyLimit - (this.clip.kind === 'once' ? 0 : gap);
    if (hi < lo) return;
    this.edit('move key', () => (this.key.t = round(Math.min(Math.max(t, lo), hi))));
  }

  setEase(ease: Ease) {
    this.edit('ease', () => {
      if (ease === 'smooth') delete this.key.ease;
      else this.key.ease = ease;
    });
  }
  setGait(name: string, value: number) {
    this.edit(`gait ${name}`, () => ((this.clip.gait as unknown as Record<string, number>)[name] = round(value)));
  }

  /** Changes the length and stretches keys and events with it. */
  setDuration(seconds: number) {
    const next = Math.min(Math.max(seconds, 0.1), 20);
    this.edit('duration', () => {
      const scale = next / this.clip.duration;
      this.clip.duration = round(next);
      if (this.clip.kind === 'steps') return;
      for (const k of this.clip.keys) k.t = Math.min(round(k.t * scale), this.clip.duration);
      for (const e of Object.keys(this.clip.events ?? {})) this.clip.events![e] = round(this.clip.events![e] * scale);
    });
  }

  /** Replaces everything, for import and reset. Can be undone. */
  replace(clip: Clip) {
    const name = this.clip.name;
    this.edit('replace', () => (this.clip = { ...parseClip(structuredClone(clip)), name }));
  }
}

const round = (v: number) => Math.round(v * 1000) / 1000;
