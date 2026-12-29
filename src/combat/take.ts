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
  /** Lets the others go first, as long as there are others. */
  patient?: number;
}
export type LookName = 'cook' | 'porter' | 'runner' | 'blade' | 'shooter' | 'spotter' | 'bruiser' | 'guard' | 'catcher' | 'boss' | 'collector';
/** A place on the way where one of them waits. `area` is the roof he stays on: x and z from, x and z to. */
export interface Post { at: [number, number, number]; facing: number; area: [number, number, number, number]; /** How many wait here. */ men?: number }
/** A boss changes when he has been brought down to this share of his health. */
export interface Phase { at: number; hold: WeaponKind; temper: Temper; /** Who comes to help him. */ calls?: LookName[] }
export interface Role { look: LookName; health: number; hold: WeaponKind | null; temper: Temper; post?: Post; /** One of these is picked for every take. */ brings?: (WeaponKind | null)[]; /** Counts men who look the same. */ copy?: number; phases?: Phase[] }
/** One group of a level: who comes, and where they wait. Without a place they come through the doors. */
export interface Plan { men: (LookName | 'any')[]; post?: Post }

export interface Door { at: [number, number, number]; facing: number }

/** Everyone who can turn up, by what he adds to a group. */
const CREW: Record<Exclude<LookName, 'boss' | 'collector'>, Role> = {
  // Plain fighters.
  cook: { look: 'cook', health: 62, hold: null, brings: ['wok', 'knife', null], temper: { calm: 0.9, nimble: 0.75, force: 1.05 } },
  porter: { look: 'porter', health: 60, hold: null, brings: ['bottle', null], temper: { calm: 0.8, nimble: 0.8 } },
  // Quick, hard to pin down.
  runner: { look: 'runner', health: 52, hold: null, brings: ['shuriken', 'knife', null], temper: { calm: 0.55, nimble: 1.35 } },
  blade: { look: 'blade', health: 64, hold: 'katana', brings: ['katana'], temper: { calm: 0.7, nimble: 1.25, force: 1.05 } },
  // Shoot from the back.
  shooter: { look: 'shooter', health: 56, hold: 'pistol', brings: ['pistol', 'revolver', 'laserpistol'], temper: { calm: 0.8, nimble: 0.9 } },
  spotter: { look: 'spotter', health: 52, hold: 'smg', brings: ['smg', 'rifle'], temper: { calm: 0.9, nimble: 0.8 } },
  // Hard to move.
  bruiser: { look: 'bruiser', health: 108, hold: null, brings: ['baton', null], temper: { calm: 0.95, nimble: 0.6, tough: true, force: 1.35 } },
  guard: { look: 'guard', health: 66, hold: 'shield', brings: ['shield'], temper: { calm: 1, nimble: 0.45, force: 1.05 } },
  // Keeps her at the end of his pole.
  catcher: { look: 'catcher', health: 70, hold: 'pole', brings: ['pole'], temper: { calm: 0.85, nimble: 0.8 } },
};
const BOSS: Role = { look: 'boss', health: 135, hold: 'smg', brings: ['katana', 'smg', 'laserrifle', 'shotgun', 'rifle'], temper: { calm: 0.6, nimble: 1.25, tough: true, force: 1.3, patient: 0.8 } };

/** The first boss. Everything he fights with hangs on his walls. */
const COLLECTOR: Role = {
  look: 'collector', health: 480, hold: 'pole', brings: ['pole'], temper: { calm: 0.9, nimble: 1, tough: true, force: 0.8, patient: 0.3 },
  phases: [
    { at: 0.68, hold: 'baton', temper: { calm: 0.75, nimble: 1.1, tough: true, force: 0.85, patient: 0.6 }, calls: ['runner', 'catcher'] },
    { at: 0.34, hold: 'katana', temper: { calm: 0.5, nimble: 1.35, tough: true, force: 0.95 } },
  ],
};
const ROLES: Record<LookName, Role> = { ...CREW, boss: BOSS, collector: COLLECTOR };
/** Everyone in a group, with those he will call. */
const withCalls = (men: readonly (LookName | 'any')[]) => men.flatMap((m) => [m, ...(m === 'any' ? [] : ROLES[m].phases ?? []).flatMap((p) => p.calls ?? [])]);

/** How many bodies of each kind a plan can need at most. */
export function bodies(plan?: readonly Plan[]): Record<LookName, number> {
  const out = { ...Object.fromEntries(Object.keys(CREW).map((k) => [k, 1])), boss: 1, collector: 0 } as Record<LookName, number>;
  if (!plan) return out;
  const men = plan.flatMap((p) => withCalls(p.men)), named = men.filter((m) => m !== 'any');
  for (const look of Object.keys(out) as LookName[]) out[look] = named.filter((m) => m === look).length;
  // Strangers are first those who are not in the plan, then more of everybody.
  const list = Object.keys(CREW) as LookName[];
  let free = men.length - named.length;
  for (const look of list) if (free > 0 && !out[look]) out[look] = 1;
  free -= list.filter((l) => !named.includes(l)).length;
  for (let i = 0; free > 0; i++, free--) out[list[i % list.length]]++;
  return out;
}

/** How many come together, one number for each group. The boss is the last man of the last one. */
const ROOM_GROUPS = [1, 2, 3, 3];

export type Grade = 'D' | 'C' | 'B' | 'A' | 'S';
export interface Result { won: boolean; down: number; of: number; seconds: number; hits: number; moves: number; points: number; grade: Grade; flow?: number }

/**
 * One take: groups of opponents, one after the other, in a new order every time. Keeps count of
 * what the end card shows.
 */
export class Take {
  groups: Role[][] = [];
  /** The group she is fighting. */
  index = 0;
  seconds = 0;
  hits = 0;
  lost = 0;
  /** Reads: parries, dodged strikes, finishers and takedowns. */
  reads = 0;
  readonly moves = new Set<string>();
  won = false;
  /** Everybody is down, and the way out is free. */
  open = false;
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
    /** With posts they wait along a route, one group each, and the boss at the end of it. */
    private readonly posts: readonly Post[] = [],
    /** Or a group for group plan, as a level gives it. */
    private readonly plan?: readonly Plan[],
    /** Where she has to go when nobody is left. */
    readonly exit?: readonly [number, number, number],
  ) {
    this.reset();
  }

  /** Everyone, in order. */
  get cast() {
    return [...this.groups.flat(), ...[...this.called.values()].flat()];
  }
  get group() {
    return this.groups[this.index];
  }
  get last() {
    return this.index === this.groups.length - 1;
  }

  reset() {
    this.groups = this.plan ? this.planned(this.plan) : this.mixed();
    this.passed = this.flow = this.falls = 0;
    this.index = this.seconds = this.hits = this.lost = this.reads = this.since = 0;
    this.moves.clear();
    this.won = this.open = false;
  }

  /** The groups of a level, with somebody new in every open place. */
  private planned(plan: readonly Plan[]): Role[][] {
    const free = Object.entries(bodies(plan)).flatMap(([look, n]) => Array<LookName>(n).fill(look as LookName));
    for (const m of plan.flatMap((p) => withCalls(p.men))) if (m !== 'any') free.splice(free.indexOf(m), 1);
    const seen = new Map<LookName, number>();
    this.called.clear();
    const groups = plan.map(({ men, post }, g) => men.map((m, i) => {
      const look = m === 'any' ? free.splice(Math.floor(this.random() * free.length), 1)[0] : m, copy = seen.get(look) ?? 0;
      const role = ROLES[look];
      seen.set(look, copy + 1);
      // The first man comes with empty hands, so a take opens with fists. A sword fighter keeps his sword.
      const opens = g === 0 && i === 0 && role.brings!.includes(null);
      return { ...role, post, copy, hold: opens ? null : role.brings![Math.floor(this.random() * role.brings!.length)] };
    }));
    for (const { men } of plan) for (const m of men) if (m !== 'any') for (const [k, p] of (ROLES[m].phases ?? []).entries()) {
      this.called.set(k, (p.calls ?? []).map((look) => {
        const copy = seen.get(look) ?? 0, role = ROLES[look];
        seen.set(look, copy + 1);
        return { ...role, copy, hold: role.brings![Math.floor(this.random() * role.brings!.length)] };
      }));
    }
    return groups;
  }

  /** Who a boss calls at each of his changes. */
  readonly called = new Map<number, Role[]>();

  /** The usual mix, for places without a plan. */
  private mixed(): Role[][] {
    const sizes = this.posts.length ? this.posts.map((p) => p.men ?? 1) : ROOM_GROUPS;
    const pick = <T>(list: T[]) => list.splice(Math.floor(this.random() * list.length), 1)[0];
    const { cook, porter, runner, blade, shooter, spotter, bruiser, guard } = CREW;
    // Every group mixes: never two guns, two swords or two heavy men side by side.
    const kinds = [[cook, porter], [runner, blade], [shooter, spotter], [bruiser, guard]];
    const line: Role[][] = [];
    let opening = true;
    for (const [g, size] of sizes.entries()) {
      const group: Role[] = [];
      const open = kinds.filter((k) => k.length), boss = g === sizes.length - 1;
      for (let i = 0; i < size - (boss ? 1 : 0); i++) {
        // The first man is a plain one with empty hands, so the take opens with fists.
        const from = opening ? kinds[0] : open.length ? pick(open) : kinds.find((k) => k.length);
        opening = false;
        if (from?.length) group.push(pick(from));
      }
      if (boss) group.push(BOSS);
      line.push(group);
    }
    return line.map((group, g) => group.map((r) => ({ ...r, post: this.posts[g], hold: g && r.brings ? r.brings[Math.floor(this.random() * r.brings.length)] : null })));
  }

  /** A way in that is not right next to her, and that nobody is walking through. */
  door(from: { x: number; z: number }, busy: readonly { x: number; z: number }[] = []) {
    const free = this.doors.filter((d) => !busy.some((b) => Math.hypot(d.at[0] - b.x, d.at[2] - b.z) < 1.3));
    const far = free.filter((d) => Math.hypot(d.at[0] - from.x, d.at[2] - from.z) > 3.4);
    const list = far.length ? far : free;
    return list.length ? list[Math.floor(this.random() * list.length)] : null;
  }

  tick(dt: number, fight: Fight) {
    if (this.won || fight.mara.state === 'dead') this.since += dt;
    else if (fight.alert || (this.posts.length && fight.mara.body.speed > 0.5) || this.seconds > 0) this.seconds += dt;
    if (this.open && !this.won && Math.hypot(fight.mara.x - this.exit![0], fight.mara.z - this.exit![2]) < 1.3 && Math.abs(fight.mara.y - this.exit![1]) < 1.6) this.won = true;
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
    const run = this.posts.length > 0;
    // Fewer men are beaten sooner, and leave less room to show off.
    // A boss counts as several.
    const men = this.cast.length + this.cast.filter((r) => r.phases).length * 4;
    const share = this.plan ? clamp(men / 9, 0.12, 1.6) : 1;
    const par = run ? ROUTE : { moves: Math.max(4, ROOM.moves * Math.min(1, share)), quick: ROOM.quick * share, slow: ROOM.slow * share, reads: Math.max(3, ROOM.reads * share) };
    // On a route the way counts too: links in one flow, and staying out of the street.
    const points = this.won ? Math.max(0, score(this.seconds, this.lost, this.moves.size, this.reads + (run ? this.flow * 1.4 : 0), par) - this.passed * 14 - this.falls * 5) : 0;
    return { won: this.won, down: fight.knockouts, of: this.cast.length, seconds: this.seconds, hits: this.hits, moves: this.moves.size, points, grade: grade(points), flow: run ? this.flow : undefined };
  }
}

/** 0 to 100. Not getting hit and not repeating yourself count most, then pace and reading him. */
interface Par { moves: number; quick: number; slow: number; reads: number }
const ROOM: Par = { moves: 22, quick: 90, slow: 230, reads: 26 };
const ROUTE: Par = { moves: 22, quick: 95, slow: 240, reads: 26 };
export function score(seconds: number, lost: number, moves: number, reads: number, par: Par = ROOM) {
  return Math.round(36 * clamp(1 - lost / 150, 0, 1) + 32 * clamp(moves / par.moves, 0, 1) + 16 * clamp(1 - (seconds - par.quick) / (par.slow - par.quick), 0, 1) + 16 * clamp(reads / par.reads, 0, 1));
}
export function grade(points: number): Grade {
  return points >= 86 ? 'S' : points >= 70 ? 'A' : points >= 52 ? 'B' : points >= 34 ? 'C' : 'D';
}
