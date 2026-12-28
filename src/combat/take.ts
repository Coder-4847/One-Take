import type { Fight, FightEvent } from './fight';
import type { WeaponKind } from './weapons';
import { clamp } from '../core/math';

/** How a man fights. 1 is ordinary. */
export interface Temper {
  /** Length of the pauses between his strings. */
  calm: number;
  /** How often he slips, parries or blocks. */
  nimble: number;
  /** Finishes his own strike even when a light one lands on him. */
  tough?: boolean;
  /** Multiplies the damage of his strikes. */
  force?: number;
}
export type LookName = 'cook' | 'runner' | 'shooter' | 'bruiser' | 'boss';
export interface Role { look: LookName; health: number; hold: WeaponKind | null; temper: Temper }

export interface Door { at: [number, number, number]; facing: number }

const CREW: Role[] = [
  { look: 'cook', health: 72, hold: null, temper: { calm: 0.9, nimble: 0.75, force: 1.15 } },
  { look: 'runner', health: 64, hold: null, temper: { calm: 0.55, nimble: 1.35, force: 1.1 } },
  { look: 'shooter', health: 70, hold: 'pistol', temper: { calm: 0.8, nimble: 0.9, force: 1.15 } },
  { look: 'bruiser', health: 122, hold: null, temper: { calm: 0.95, nimble: 0.6, tough: true, force: 1.45 } },
];
const BOSS: Role = { look: 'boss', health: 140, hold: 'smg', temper: { calm: 0.6, nimble: 1.25, tough: true, force: 1.35 } };

export type Grade = 'D' | 'C' | 'B' | 'A' | 'S';
export interface Result { won: boolean; down: number; of: number; seconds: number; hits: number; moves: number; points: number; grade: Grade }

/**
 * One take: a line of opponents who come in one after the other, in a new order every time.
 * Keeps count of what the end card shows.
 */
export class Take {
  cast: Role[] = [];
  index = 0;
  seconds = 0;
  hits = 0;
  lost = 0;
  /** Reads: parries, dodged strikes, finishers and takedowns. */
  reads = 0;
  readonly moves = new Set<string>();
  won = false;
  /** Seconds since it was won or lost. */
  since = 0;
  private weaponCount = 0;

  constructor(
    readonly doors: readonly Door[],
    private readonly random: () => number,
  ) {
    this.reset();
  }

  reset() {
    const crew = [...CREW];
    for (let i = crew.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [crew[i], crew[j]] = [crew[j], crew[i]];
    }
    // The first man never has a gun, so the take opens with fists.
    if (crew[0].hold) [crew[0], crew[1]] = [crew[1], crew[0]];
    this.weaponCount = Math.floor(this.random() * 2);
    this.cast = [...crew.map((r) => ({ ...r })), { ...BOSS, hold: this.weaponCount ? 'shotgun' : 'smg' }];
    this.index = this.seconds = this.hits = this.lost = this.reads = this.since = 0;
    this.moves.clear();
    this.won = false;
  }

  get role() {
    return this.cast[this.index];
  }
  get last() {
    return this.index === this.cast.length - 1;
  }

  /** The way in that is not right next to her. */
  door(from: { x: number; z: number }) {
    const far = this.doors.filter((d) => Math.hypot(d.at[0] - from.x, d.at[2] - from.z) > 3.4);
    const list = far.length ? far : this.doors;
    return list[Math.floor(this.random() * list.length)];
  }

  tick(dt: number, fight: Fight) {
    if (this.won || fight.mara.state === 'dead') this.since += dt;
    else if (fight.alert) this.seconds += dt;
  }

  note(e: FightEvent, fight: Fight) {
    const { mara } = fight;
    if (e.type === 'hit') {
      if (e.who === mara) {
        this.hits++;
        this.lost += e.move.damage;
      } else if (e.by === mara) this.moves.add(e.move.clip === 'thugAim' ? `shot ${mara.held?.kind ?? ''}` : e.move.clip);
    } else if ((e.type === 'parry' || e.type === 'evade') && e.who === mara) this.reads++;
    else if (e.type === 'beat' && e.beat.kind === 'release') {
      this.moves.add(fight.stunt.name ?? 'takedown');
      this.reads += 1.5;
    }
  }

  result(fight: Fight): Result {
    const down = Math.min(this.index + (this.won ? 1 : 0), this.cast.length);
    const points = this.won ? score(this.seconds, this.lost, this.moves.size, this.reads) : 0;
    return { won: this.won, down: this.won ? down : fight.knockouts, of: this.cast.length, seconds: this.seconds, hits: this.hits, moves: this.moves.size, points, grade: grade(points) };
  }
}

/** 0 to 100. Not getting hit and not repeating yourself count most, then pace and reading him. */
export function score(seconds: number, lost: number, moves: number, reads: number) {
  return Math.round(36 * clamp(1 - lost / 120, 0, 1) + 32 * clamp(moves / 19, 0, 1) + 16 * clamp(1 - (seconds - 70) / 110, 0, 1) + 16 * clamp(reads / 22, 0, 1));
}
export function grade(points: number): Grade {
  return points >= 86 ? 'S' : points >= 70 ? 'A' : points >= 52 ? 'B' : points >= 34 ? 'C' : 'D';
}
