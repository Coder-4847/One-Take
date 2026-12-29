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
  /** Not a man. It fights with her own moves, and electricity is bad for it. */
  machine?: boolean;
}
export type LookName = 'cook' | 'porter' | 'runner' | 'blade' | 'shooter' | 'spotter' | 'bruiser' | 'guard' | 'catcher' | 'boss' | 'collector'
  | 'dad' | 'jogger' | 'gardener' | 'slugger' | 'agent' | 'neighbour'
  | 'commuter' | 'skater' | 'officer' | 'cleaner' | 'conductor'
  | 'logger' | 'trapper' | 'stalker' | 'hunter'
  | 'docker' | 'lasher' | 'welder' | 'machine' | 'foreman';
/** A place on the way where one of them waits. `area` is the roof he stays on: x and z from, x and z to. */
export interface Post { at: [number, number, number]; facing: number; area: [number, number, number, number]; /** How many wait here. */ men?: number }
/** A boss changes when he has been brought down to this share of his health. */
export interface Phase { at: number; hold: WeaponKind; temper: Temper; /** Who comes to help him. */ calls?: LookName[]; /** Goes back into the fog between his strikes. */ stalks?: boolean; /** The beams on the line come faster. */ haste?: number }
export interface Role { look: LookName; health: number; hold: WeaponKind | null; temper: Temper; post?: Post; /** One of these is picked for every take. */ brings?: (WeaponKind | null)[]; /** Counts men who look the same. */ copy?: number; stalks?: boolean; phases?: Phase[] }
/** One group of a level: who comes, and where they wait. Without a place they come through the doors. */
export interface Plan { men: (LookName | 'any')[]; post?: Post }

export interface Door { at: [number, number, number]; facing: number }

/** Everyone who can turn up, by what he adds to a group. */
const CREW: Record<Exclude<LookName, 'boss' | 'collector' | 'neighbour' | 'conductor' | 'hunter' | 'foreman'>, Role> = {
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

  // Maple Loop. They only look like neighbours.
  dad: { look: 'dad', health: 72, hold: null, brings: ['wok', 'bottle', null], temper: { calm: 0.9, nimble: 0.75, force: 1.1 } },
  jogger: { look: 'jogger', health: 54, hold: null, brings: [null, null, 'knife'], temper: { calm: 0.5, nimble: 1.5 } },
  gardener: { look: 'gardener', health: 66, hold: 'pole', brings: ['pole', 'pole', 'knife'], temper: { calm: 0.8, nimble: 0.95 } },
  slugger: { look: 'slugger', health: 80, hold: 'bat', brings: ['bat'], temper: { calm: 0.8, nimble: 0.9, force: 1.05 } },
  // Halden's own people. They turn up everywhere.
  agent: { look: 'agent', health: 70, hold: 'pistol', brings: ['pistol', 'baton', 'laserpistol'], temper: { calm: 0.75, nimble: 1.15 } },

  // The last line of the night.
  commuter: { look: 'commuter', health: 60, hold: null, brings: ['bottle', 'knife', null], temper: { calm: 0.8, nimble: 0.9 } },
  skater: { look: 'skater', health: 54, hold: null, brings: ['shuriken', null, 'knife'], temper: { calm: 0.5, nimble: 1.45 } },
  officer: { look: 'officer', health: 78, hold: 'baton', brings: ['baton', 'shield', 'baton'], temper: { calm: 0.9, nimble: 0.75, force: 1.05 } },
  cleaner: { look: 'cleaner', health: 64, hold: 'extinguisher', brings: ['extinguisher'], temper: { calm: 0.85, nimble: 0.8 } },

  // Deadwood.
  logger: { look: 'logger', health: 98, hold: 'axe', brings: ['axe'], temper: { calm: 0.95, nimble: 0.55, tough: true, force: 1.1 } },
  trapper: { look: 'trapper', health: 66, hold: null, brings: ['knife', 'revolver', null], temper: { calm: 0.75, nimble: 1.05 } },
  stalker: { look: 'stalker', health: 58, hold: 'crossbow', brings: ['crossbow'], temper: { calm: 0.85, nimble: 1.2 } },

  // Freight. The night shift, and what they load.
  docker: { look: 'docker', health: 92, hold: 'wrench', brings: ['wrench', 'wrench', null], temper: { calm: 0.9, nimble: 0.65, tough: true, force: 1.05 } },
  lasher: { look: 'lasher', health: 62, hold: 'cargohook', brings: ['cargohook', 'cargohook', 'knife'], temper: { calm: 0.6, nimble: 1.35 } },
  welder: { look: 'welder', health: 68, hold: 'flaregun', brings: ['flaregun'], temper: { calm: 0.95, nimble: 0.7 } },
  machine: { look: 'machine', health: 96, hold: null, brings: [null], temper: { calm: 0.5, nimble: 0.95, tough: true, machine: true } },
};
/** Strangers of a level are drawn from the people of its own part of the world. */
const POOLS: LookName[][] = [
  ['cook', 'porter', 'runner', 'blade', 'shooter', 'spotter', 'bruiser', 'guard', 'catcher'],
  ['dad', 'jogger', 'gardener', 'slugger', 'agent'],
  ['commuter', 'skater', 'officer', 'cleaner', 'agent'],
  ['logger', 'trapper', 'stalker', 'agent'],
  ['docker', 'lasher', 'welder', 'agent'],
];
const HOME: Partial<Record<LookName, number>> = { neighbour: 1, conductor: 2, hunter: 3, foreman: 4, machine: 4 };
export function poolOf(men: readonly (LookName | 'any')[]) {
  const at = new Set<number>();
  for (const m of men) if (m !== 'any' && m !== 'agent') {
    const i = HOME[m] ?? POOLS.findIndex((p) => p.includes(m));
    if (i >= 0) at.add(i);
  }
  if (!at.size) at.add(men.includes('agent') ? 1 : 0);
  return [...new Set([...at].sort().flatMap((i) => POOLS[i]))];
}
const BOSS: Role = { look: 'boss', health: 135, hold: 'smg', brings: ['katana', 'smg', 'laserrifle', 'shotgun', 'rifle'], temper: { calm: 0.6, nimble: 1.25, tough: true, force: 1.3, patient: 0.8 } };

/** The first boss. Everything he fights with hangs on his walls. */
const COLLECTOR: Role = {
  look: 'collector', health: 480, hold: 'pole', brings: ['pole'], temper: { calm: 0.9, nimble: 1, tough: true, force: 0.8, patient: 0.3 },
  phases: [
    { at: 0.68, hold: 'baton', temper: { calm: 0.75, nimble: 1.1, tough: true, force: 0.85, patient: 0.6 }, calls: ['runner', 'catcher'] },
    { at: 0.34, hold: 'katana', temper: { calm: 0.5, nimble: 1.35, tough: true, force: 0.95 } },
  ],
};
/** Chapter two: the man next door has been waiting for ten years. */
const NEIGHBOUR: Role = {
  look: 'neighbour', health: 500, hold: 'bat', brings: ['bat'], temper: { calm: 0.85, nimble: 1, tough: true, force: 0.8, patient: 0.4 },
  phases: [
    { at: 0.68, hold: 'knife', temper: { calm: 0.5, nimble: 1.55, tough: true, force: 0.85, patient: 0.5 }, calls: ['jogger', 'dad'] },
    { at: 0.34, hold: 'laserpistol', temper: { calm: 0.55, nimble: 1.4, tough: true, force: 0.9 } },
  ],
};
/** Chapter three: knows every beam on the line. */
const CONDUCTOR: Role = {
  look: 'conductor', health: 520, hold: 'shield', brings: ['shield'], temper: { calm: 0.85, nimble: 0.7, tough: true, force: 0.85, patient: 0.3 },
  phases: [
    { at: 0.68, hold: 'extinguisher', temper: { calm: 0.75, nimble: 1, tough: true, force: 0.85 }, calls: ['officer'] },
    { at: 0.34, hold: 'baton', temper: { calm: 0.5, nimble: 1.3, tough: true, force: 0.95 }, haste: 1.9 },
  ],
};
/** Chapter four: seen only when it is too late. */
const HUNTER: Role = {
  look: 'hunter', health: 520, hold: 'crossbow', brings: ['crossbow'], stalks: true, temper: { calm: 0.7, nimble: 1.3, tough: true, force: 0.85 },
  phases: [
    { at: 0.68, hold: 'axe', temper: { calm: 0.7, nimble: 1, tough: true, force: 0.9 }, calls: ['trapper'] },
    { at: 0.34, hold: 'knife', temper: { calm: 0.45, nimble: 1.5, tough: true, force: 1 }, stalks: true },
  ],
};
/** Chapter five, and the last: he only ever wanted the ship to leave on time. */
const FOREMAN: Role = {
  look: 'foreman', health: 560, hold: 'wrench', brings: ['wrench'], temper: { calm: 0.8, nimble: 0.8, tough: true, force: 0.85, patient: 0.3 },
  phases: [
    { at: 0.68, hold: 'flaregun', temper: { calm: 0.6, nimble: 1.1, tough: true, force: 0.85, patient: 0.5 }, calls: ['lasher', 'docker'] },
    { at: 0.34, hold: 'cargohook', temper: { calm: 0.45, nimble: 1.4, tough: true, force: 0.95 }, calls: ['machine'], haste: 1.7 },
  ],
};
const ROLES: Record<LookName, Role> = { ...CREW, boss: BOSS, collector: COLLECTOR, neighbour: NEIGHBOUR, conductor: CONDUCTOR, hunter: HUNTER, foreman: FOREMAN };
/** Everyone in a group, with those he will call. */
const withCalls = (men: readonly (LookName | 'any')[]) => men.flatMap((m) => [m, ...(m === 'any' ? [] : ROLES[m].phases ?? []).flatMap((p) => p.calls ?? [])]);

/** How many bodies of each kind a plan can need at most. */
export function bodies(plan?: readonly Plan[]): Record<LookName, number> {
  const out = { ...Object.fromEntries(Object.keys(ROLES).map((k) => [k, POOLS[0].includes(k as LookName) ? 1 : 0])), boss: 1 } as Record<LookName, number>;
  if (!plan) return out;
  const men = plan.flatMap((p) => withCalls(p.men)), named = men.filter((m) => m !== 'any');
  for (const look of Object.keys(out) as LookName[]) out[look] = named.filter((m) => m === look).length;
  // Strangers are first those who are not in the plan, then more of everybody.
  const list = poolOf(men);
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
