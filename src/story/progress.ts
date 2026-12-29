import type { Grade } from '../combat/take';
import { SCENES, type Scene } from './chapters';
import { before, findUpgrade, traitsOf, UPGRADES, type Upgrade } from './upgrades';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'> & Partial<Pick<globalThis.Storage, 'removeItem'>> | null;
export interface Done { grade: Grade; points: number }

export type Difficulty = 'easy' | 'normal' | 'hard';
/** What every strike against her is multiplied with. */
export const DIFFICULTY: Record<Difficulty, number> = { easy: 0.55, normal: 1, hard: 1.35 };
export const DIFFICULTIES: Record<Difficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
/** Health back for every knockout. */
export const HEAL: Record<Difficulty, number> = { easy: 24, normal: 18, hard: 12 };
/** Every defeat in a scene makes it a little kinder, up to a point. Hard stays hard. */
export const easeOf = (d: Difficulty, defeats: number) => DIFFICULTY[d] * (d === 'hard' ? 1 : 1 - Math.min(0.36, defeats * 0.12));

export interface Stats { takes: number; knockouts: number; seconds: number }
/** One saved game. This is also what a save file holds. */
export interface Save {
  game: 'one-take';
  format: 2;
  won: Record<string, Done>;
  defeats: Record<string, number>;
  upgrades: string[];
  jacket: string;
  /** Moves she has practised. */
  drills: string[];
  stats: Stats;
  /** The credits have been seen. */
  credits: boolean;
  /** Milliseconds since 1970 when it was last written. 0 for a new one. */
  at: number;
}
export const SLOTS = 3;
const OLD = 'one-take/story', CURRENT = 'one-take/slot', keyOf = (slot: number) => `one-take/save-${slot}`;
const count = (v: unknown, most: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(v, most) : 0);
const names = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length < 40))].slice(0, 200) : []);

/** Reads whatever is there and keeps what makes sense. */
export function parseSave(raw: unknown): Save {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Save, unknown>>;
  const wins = (r.won ?? {}) as Record<string, Done>, lost = (r.defeats ?? {}) as Record<string, unknown>, stats = (r.stats ?? {}) as Partial<Record<keyof Stats, unknown>>;
  const save: Save = {
    game: 'one-take', format: 2, won: {}, defeats: {}, upgrades: [], jacket: typeof r.jacket === 'string' ? r.jacket.slice(0, 40) : 'rust', drills: names(r.drills),
    stats: { takes: Math.round(count(stats.takes, 1e7)), knockouts: Math.round(count(stats.knockouts, 1e7)), seconds: count(stats.seconds, 1e9) }, credits: r.credits === true, at: count(r.at, 1e14),
  };
  for (const { id } of SCENES) {
    const w = wins[id], d = lost[id];
    if (w && /^[SABCD]$/.test(w.grade) && typeof w.points === 'number' && Number.isFinite(w.points)) save.won[id] = { grade: w.grade, points: Math.max(0, Math.min(100, Math.round(w.points))) };
    if (typeof d === 'number' && d > 0) save.defeats[id] = Math.min(Math.round(d), 99);
  }
  // Bought in order, and never more than was earned.
  const wanted = names(r.upgrades);
  let left = earnedOf(save.won);
  for (const u of UPGRADES) {
    const first = before(u);
    if (!wanted.includes(u.id) || u.cost > left || (first && !save.upgrades.includes(first.id))) continue;
    save.upgrades.push(u.id);
    left -= u.cost;
  }
  return save;
}
/** Every scene pays its best take once, so playing it again only pays when it goes better. */
const earnedOf = (won: Save['won']) => Object.values(won).reduce((sum, w) => sum + w.points, 0);

/** The game she is in: which scenes are won, what she has learned, and the other two saves. */
export class Progress {
  slot = 1;
  private save!: Save;

  constructor(private readonly storage: Storage) {
    const slot = Number(this.read(CURRENT));
    if (slot >= 1 && slot <= SLOTS) this.slot = Math.round(slot);
    // Saves from before there were three of them.
    const old = this.read(OLD);
    if (old && !this.read(keyOf(1))) {
      this.save = parseSave(this.json(old));
      const now = this.slot;
      this.slot = 1;
      this.store();
      this.slot = now;
    }
    this.save = this.load(this.slot) ?? parseSave(null);
  }

  private read(key: string) {
    try {
      return this.storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  private write(key: string, value: string | null) {
    try {
      if (value === null) this.storage?.removeItem?.(key);
      else this.storage?.setItem(key, value);
      return true;
    } catch {
      // Private windows may refuse. The scenes still follow each other.
      return false;
    }
  }
  private json(text: string | null): unknown {
    try {
      return JSON.parse(text ?? 'null');
    } catch {
      return null;
    }
  }
  private store() {
    this.save.at = Date.now();
    return this.write(keyOf(this.slot), JSON.stringify(this.save));
  }

  get won(): Readonly<Save['won']> { return this.save.won; }
  get defeats(): Readonly<Save['defeats']> { return this.save.defeats; }
  get stats(): Readonly<Stats> { return this.save.stats; }
  get upgrades(): readonly string[] { return this.save.upgrades; }
  get drills(): readonly string[] { return this.save.drills; }
  get jacket() { return this.save.jacket; }
  get credits() { return this.save.credits; }

  /** The first scene that is not won yet, or the last one. */
  get next(): Scene {
    return SCENES.find((s) => !this.won[s.id]) ?? SCENES[SCENES.length - 1];
  }
  get complete() {
    return SCENES.every((s) => this.won[s.id]);
  }
  get begun() {
    return Object.keys(this.won).length > 0;
  }
  open(s: Scene) {
    const i = SCENES.indexOf(s);
    return i === 0 || !!this.won[s.id] || !!this.won[SCENES[i - 1].id];
  }
  /** Returns the points this take added. */
  finish(s: Scene, done: Done) {
    const before = this.save.won[s.id]?.points ?? 0, better = !this.save.won[s.id] || done.points > before;
    if (better) this.save.won[s.id] = { grade: done.grade, points: done.points };
    delete this.save.defeats[s.id];
    this.store();
    return better ? done.points - before : 0;
  }
  fail(s: Scene) {
    this.save.defeats[s.id] = (this.save.defeats[s.id] ?? 0) + 1;
    this.store();
  }
  /** Adds up what happened in a take, won or lost. */
  count(more: Partial<Stats>) {
    for (const k of Object.keys(more) as (keyof Stats)[]) this.save.stats[k] += more[k] ?? 0;
    this.store();
  }

  // ---- Upgrades

  get earned() {
    return earnedOf(this.save.won);
  }
  get points() {
    return this.earned - this.save.upgrades.reduce((sum, id) => sum + (findUpgrade(id)?.cost ?? 0), 0);
  }
  get traits() {
    return traitsOf(this.save.upgrades);
  }
  has(u: Upgrade) {
    return this.save.upgrades.includes(u.id);
  }
  /** Why it cannot be learned now, or null when it can. */
  closed(u: Upgrade): string | null {
    const first = before(u);
    if (first && !this.has(first)) return `Needs ${first.name}`;
    return u.cost > this.points ? `${u.cost - this.points} points missing` : null;
  }
  buy(u: Upgrade) {
    if (this.has(u) || this.closed(u)) return false;
    this.save.upgrades.push(u.id);
    this.store();
    return true;
  }
  /** Gives all points back, so she can choose again. */
  forget() {
    this.save.upgrades = [];
    this.store();
  }

  wear(jacket: string) {
    this.save.jacket = jacket;
    this.store();
  }
  practised(drill: string) {
    if (this.save.drills.includes(drill)) return false;
    this.save.drills.push(drill);
    this.store();
    return true;
  }
  sawCredits() {
    this.save.credits = true;
    this.store();
  }

  // ---- The three saves

  private load(slot: number): Save | null {
    const text = this.read(keyOf(slot));
    return text ? parseSave(this.json(text)) : null;
  }
  /** What is in each of them. Null is empty. */
  get slots() {
    return Array.from({ length: SLOTS }, (_, i) => this.load(i + 1));
  }
  use(slot: number) {
    this.slot = slot;
    this.write(CURRENT, String(slot));
    this.save = this.load(slot) ?? parseSave(null);
  }
  /** Empties a save. */
  clear(slot: number) {
    this.write(keyOf(slot), null);
    if (slot === 1) this.write(OLD, null);
    if (slot === this.slot) this.save = parseSave(null);
  }
  file(slot: number) {
    return JSON.stringify(this.load(slot) ?? parseSave(null), null, 1);
  }
  /** Puts a save file into a slot. False when it is something else. */
  import(slot: number, text: string) {
    const raw = this.json(text) as Partial<Save> | null;
    if (raw?.game !== 'one-take' || typeof raw.won !== 'object') return false;
    const save = parseSave(raw), now = this.slot, mine = this.save;
    this.slot = slot;
    this.save = save;
    const kept = this.store();
    this.slot = now;
    if (slot !== now) this.save = mine;
    return kept;
  }
}
