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
/** A place on the way where one of them waits. `area` is the roof he stays on: x and z from, x and z to. */
export interface Post { at: [number, number, number]; facing: number; area: [number, number, number, number] }
export interface Role { look: LookName; health: number; hold: WeaponKind | null; temper: Temper; post?: Post; /** One of these is picked for every take. */ brings?: (WeaponKind | null)[] }

export interface Door { at: [number, number, number]; facing: number }

const CREW: Role[] = [
  { look: 'cook', health: 72, hold: null, brings: ['wok', 'knife', null], temper: { calm: 0.9, nimble: 0.75, force: 1.15 } },
  { look: 'runner', health: 64, hold: null, brings: ['shuriken', 'knife', null], temper: { calm: 0.55, nimble: 1.35, force: 1.1 } },
  { look: 'shooter', health: 70, hold: 'pistol', brings: ['pistol', 'revolver', 'laserpistol'], temper: { calm: 0.8, nimble: 0.9, force: 1.15 } },
  { look: 'bruiser', health: 122, hold: null, brings: ['baton', null], temper: { calm: 0.95, nimble: 0.6, tough: true, force: 1.45 } },
];
const BOSS: Role = { look: 'boss', health: 140, hold: 'smg', brings: ['katana', 'smg', 'laserrifle', 'shotgun', 'rifle'], temper: { calm: 0.6, nimble: 1.25, tough: true, force: 1.35 } };

export type Grade = 'D' | 'C' | 'B' | 'A' | 'S';
export interface Result { won: boolean; down: number; of: number; seconds: number; hits: number; moves: number; points: number; grade: Grade; flow?: number }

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
  /** Men she ran past instead of fighting. */
  passed = 0;
  /** Longest line of parkour moves, and falls into the street. */
  flow = 0;
  falls = 0;
  /** Seconds since it was won or lost. */
  since = 0;

  constructor(
    readonly doors: readonly Door[],
    private readonly random: () => number,
    /** With posts they wait along a route, one each, and the boss at the end of it. */
    private readonly posts: readonly Post[] = [],
  ) {
    this.reset();
  }

  reset() {
    const crew = [...CREW];
    for (let i = crew.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [crew[i], crew[j]] = [crew[j], crew[i]];
    }
    // The first man comes with empty hands, so the take opens with fists.
    if (crew[0].hold) [crew[0], crew[1]] = [crew[1], crew[0]];
    this.cast = [...crew, BOSS].map((r, i) => ({ ...r, hold: i && r.brings ? r.brings[Math.floor(this.random() * r.brings.length)] : null }));
    if (this.posts.length) {
      const line = [...this.cast.slice(0, this.posts.length - 1), this.cast[this.cast.length - 1]];
      this.cast = line.map((r, i) => ({ ...r, post: this.posts[i] }));
    }
    this.passed = this.flow = this.falls = 0;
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
    else if (fight.alert || (this.posts.length && fight.mara.body.speed > 0.5) || this.seconds > 0) this.seconds += dt;
    if (fight.parkour.best > this.flow) this.flow = fight.parkour.best;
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
    const run = this.posts.length > 0;
    // On a route the way counts too: links in one flow, and staying out of the street.
    const points = this.won ? Math.max(0, score(this.seconds, this.lost, this.moves.size, this.reads + (run ? this.flow * 1.4 : 0), run ? ROUTE : ROOM) - this.passed * 14 - this.falls * 5) : 0;
    return { won: this.won, down: this.won ? down : fight.knockouts, of: this.cast.length, seconds: this.seconds, hits: this.hits, moves: this.moves.size, points, grade: grade(points), flow: run ? this.flow : undefined };
  }
}

/** 0 to 100. Not getting hit and not repeating yourself count most, then pace and reading him. */
interface Par { moves: number; quick: number; slow: number; reads: number }
const ROOM: Par = { moves: 19, quick: 70, slow: 180, reads: 22 };
const ROUTE: Par = { moves: 19, quick: 75, slow: 200, reads: 22 };
export function score(seconds: number, lost: number, moves: number, reads: number, par: Par = ROOM) {
  return Math.round(36 * clamp(1 - lost / 120, 0, 1) + 32 * clamp(moves / par.moves, 0, 1) + 16 * clamp(1 - (seconds - par.quick) / (par.slow - par.quick), 0, 1) + 16 * clamp(reads / par.reads, 0, 1));
}
export function grade(points: number): Grade {
  return points >= 86 ? 'S' : points >= 70 ? 'A' : points >= 52 ? 'B' : points >= 34 ? 'C' : 'D';
}
