import { GROUPS, RAPIER, type World } from '../physics/physics';
import { angleDelta, clamp, DEG, remap, seededRandom } from '../core/math';
import type { Fighter } from './fighter';
import type { Beat } from './duets';
import { Gunplay } from './gunplay';
import { PLAIN, type Traits } from '../story/upgrades';
import { Stunt } from './stunt';
import type { Item, ItemSpawn } from './items';
import type { WeaponKind } from './weapons';
import { ARMED_OPENERS, ARMED_RUN, COMBAT, MOVES, OPENERS, type Move, type MoveName } from './moves';
import { Ragdoll } from './ragdoll';
import { Crowd, CROWD } from './crowd';
import { Foe } from './foe';
import { Take, type Door, type Role, type Plan } from './take';
import type { Nav } from './nav';
import type { Breakables } from '../world/breakables';
import { Parkour, type ZipLine } from '../player/parkour';
import { Falls } from './falls';
import { AIMED, Focus, FOCUS } from './focus';
import type { Post } from './take';
import { Heat } from './heat';
import type { HotSpot, LoadSpot, Ride as RideData, Step, TrapSpot } from '../world/stageTypes';
import { Chase } from './chase';
import { Ride } from './ride';
import { Traps } from './traps';
import { Cranes } from './cranes';

/** What the player pressed since the last tick, with movement already in world space. */
export interface Command {
  x: number;
  z: number;
  sprint: boolean;
  walk: boolean;
  jumpHeld: boolean;
  jump?: boolean;
  slide?: boolean;
  slideHeld?: boolean;
  light?: boolean;
  heavy?: boolean;
  dodge?: boolean;
  parry?: boolean;
  /** Parry is still held down. */
  guard?: boolean;
  /** F or the right trigger: fire, or throw what cannot fire. */
  shoot?: boolean;
  shootHeld?: boolean;
  /** E or RB: catch, disarm, throw a body, pick up. */
  grab?: boolean;
  /** Heavy is still held down, which charges a running attack. */
  heavyHeld?: boolean;
  /** Where the camera looks, for aiming without a target. */
  lookYaw?: number;
  lookPitch?: number;
  /** Middle click or the left trigger is held: slow time and aim. */
  focus?: boolean;
  /** Where the camera is, for aiming at one place on a body. */
  eye?: Spot;
}

export type GrabKind = 'finish' | 'catch' | 'disarm' | 'throw' | 'pick' | 'toss';

export interface Spot { x: number; y: number; z: number }
export type FightEvent =
  | ({ type: 'warn'; who: Fighter; move: Move } & Spot)
  /** Somebody touches a stove, or a pot of soup bursts and reaches `strength` metres. A boss changes for the `strength`th time. */
  | ({ type: 'spill' | 'phase'; who: Fighter; strength: number } & Spot)
  | ({ type: 'burn'; who: Fighter; strength: number; how: NonNullable<HotSpot['kind']> } & Spot)
  /** White powder from a fire extinguisher. `angle` is where it blows, and a cloud goes `strength` metres all round. */
  | ({ type: 'spray' | 'cloud'; who: Fighter; angle: number; strength: number } & Spot)
  | ({ type: 'swing'; who: Fighter; move: Move } & Spot)
  /** `angle` is the direction the force travels in. */
  | ({ type: 'hit'; who: Fighter; by: Fighter; move: Move; angle: number; counter: boolean; ko: boolean } & Spot)
  | ({ type: 'block' | 'parry'; who: Fighter; by: Fighter; move: Move; angle: number } & Spot)
  | ({ type: 'evade' | 'break' | 'slam' | 'ko' | 'rise' | 'leap' | 'enter' | 'focus' | 'saved'; who: Fighter; strength: number } & Spot)
  /** `ends` holds where each bullet stopped, and whether that was a surface. */
  | ({ type: 'shot'; who: Fighter; item: Item; ends: (Spot & { wall: boolean })[]; close: boolean; reaches: boolean; power: number; /** Who takes it, if it reaches. */ at?: Fighter; /** Aimed in Focus at the first of `ends`. */ aimed?: boolean } & Spot)
  | ({ type: 'take'; who: Fighter; item: Item; how: 'catch' | 'disarm' | 'kick' | 'scoop' } & Spot)
  | ({ type: 'toss' | 'pop'; who: Fighter; item: Item } & Spot)
  /** A moment inside a planned move for two. */
  | ({ type: 'beat'; who: Fighter; beat: Beat; ko: boolean; finisher: boolean } & Spot)
  | ({ type: 'clatter' | 'shatter' | 'stick' | 'snap'; who: Fighter; item: Item; strength: number } & Spot)
  /** A blade or a pan turns a bullet or a star away, in the direction of `angle`. */
  | ({ type: 'deflect'; who: Fighter; by: Fighter; item: Item; angle: number; back: boolean } & Spot)
  /** The train is about to brake (0) or does (1): forward, or to one side. */
  | ({ type: 'brake'; who: Fighter; strength: number; side: number } & Spot)
  /** A load on a crane: 0 warns, 1 lets go, 2 passes the middle of its lane. `side` is the end it goes to. */
  | ({ type: 'load'; who: Fighter; strength: number; load: number; side: number } & Spot)
  /** A low beam over the roof: 0 warns, 1 is on its way, -1 she went under it. */
  | ({ type: 'beam' | 'trap' | 'rustle' | 'cornered'; who: Fighter; strength: number } & Spot)
  /** The trigger clicks on an empty cell. */
  | ({ type: 'dry'; who: Fighter } & Spot);

/** `still` only stands there, `attack` never defends himself, `spar` is a real opponent. */
export type Partner = 'spar' | 'still' | 'attack';
type Buffered = 'light' | 'heavy' | 'dodge' | 'parry' | 'shoot' | 'grab';
const dt120 = 1 / 120;
/** What leaves her hand: shots, and what she throws. */
const THROWN = new Set(['thugAim', 'toss', 'flick', 'flickBack']);
const HEIGHT = { high: 1.5, mid: 1.1, low: 0.32 };

/**
 * The rules. Runs on the fixed simulation step and never touches the screen, so a whole fight can
 * be played out in a test.
 */
/** What going over the side costs a boss. */
const FALL_COSTS_BOSS = 70;

export class Fight {
  onEvent: (e: FightEvent) => void = () => {};
  /** Vaults, slides, walls and lines. */
  readonly parkour: Parkour;
  /** What happens below the roofs, or null where there is nowhere to fall. */
  readonly falls: Falls | null;
  knockouts = 0;
  /** False leaves the stage empty, for free running. */
  active = true;
  readonly foes: Foe[];
  /** The one she fights right now: the camera, her fists and her guns are on him. */
  target: Foe;
  readonly crowd: Crowd;
  readonly guns: Gunplay;
  readonly stunt: Stunt;
  readonly focus: Focus;
  readonly heat: Heat;
  readonly traps: Traps;
  readonly cranes: Cranes;
  readonly ride: Ride | null;
  readonly chase: Chase | null;
  /** They come out of the fog and go back into it. */
  ambush: boolean;
  /** Multiplies what she takes. Below 1 is easier. */
  ease = 1;
  /** What a knockout gives her back in a take. */
  heal: number = COMBAT.takeHeal;
  /** What she has learned between the scenes. */
  traits: Readonly<Traits> = PLAIN;
  /** Multiplies the time in which a parry counts. */
  lenient = 1;
  /** What the man on the training mat does. */
  partner: Partner = 'spar';
  /** On the training mat her next string begins with this one. */
  script: { button: 'light' | 'heavy'; name: MoveName } | null = null;
  /** She has already been saved in this take. */
  private saved = false;
  /** A line of opponents, or null when one man keeps getting up. */
  readonly take: Take | null;
  /** Someone new comes in. The game gives him his body here. */
  onEntrance: (role: Role, foe: Fighter) => void = () => {};
  /** Bodies left on the floor by the ones before him. */
  readonly remains: Ragdoll[] = [];
  readonly breakables: Breakables | null;
  /** Men of this group who are still to come through a door. */
  private coming: { role: Role; left: number }[] = [];
  /** Seconds since the last of a group went down. */
  private quiet = 0;
  private sinceSwitch = 9;
  private buffered: { what: Buffered; left: number } | null = null;
  private combo: { from: MoveName; left: number } | null = null;
  private sinceParry = 9;
  private dodgeWait = 0;
  /** Seconds since each finisher button went down. */
  private sinceQ = 9;
  private sinceE = 9;
  private opener: { name: MoveName; ago: number } | null = null;

  constructor(
    private readonly world: World,
    readonly mara: Fighter,
    /** One man, or bodies for as many as can be there at the same time. */
    thugs: Fighter | Fighter[],
    readonly random = seededRandom(7),
    stage: { items?: readonly ItemSpawn[]; rounds?: readonly (WeaponKind | null)[]; doors?: readonly Door[]; loads?: readonly LoadSpot[]; breakables?: Breakables; shuffle?: () => number; zips?: readonly ZipLine[]; posts?: readonly Post[]; pit?: number; /** Without a take: how many stand on the stage. */ men?: number; /** Who comes in each group of a level. */ groups?: readonly Plan[]; /** The way round walls. */ nav?: Nav; hot?: readonly HotSpot[]; traps?: readonly TrapSpot[]; ride?: RideData; ambush?: boolean; chase?: readonly Step[]; exit?: readonly [number, number, number] } = {},
  ) {
    this.foes = [thugs].flat().map((f) => new Foe(f, random));
    this.target = this.foes[0];
    this.crowd = new Crowd(this);
    this.men = stage.men ?? 1;
    this.foes.forEach((f, i) => (f.present = i < this.men));
    this.parkour = new Parkour(world, mara, stage.zips);
    mara.body.onLand = (speed) => this.landed(speed);
    this.falls = stage.pit === undefined ? null : new Falls(world, this, stage.pit);
    this.take = stage.doors?.length || stage.posts?.length || stage.groups?.length ? new Take(stage.doors ?? [], stage.shuffle ?? random, stage.posts, stage.groups, stage.exit) : null;
    this.nav = stage.nav ?? null;
    if (stage.breakables) this.nav?.furnish(stage.breakables.list.filter((f) => f.kind === 'table' || f.kind === 'panel').slice(0, 250));
    this.breakables = stage.breakables ?? null;
    this.stunt = new Stunt(this, world);
    this.focus = new Focus(this);
    this.heat = new Heat(this, stage.hot ?? []);
    this.traps = new Traps(this, stage.traps ?? []);
    this.cranes = new Cranes(this, stage.loads ?? []);
    this.ride = stage.ride ? new Ride(world, this, stage.ride) : null;
    this.ambush = !!stage.ambush;
    this.chase = stage.chase && this.take ? new Chase(this, stage.chase, stage.breakables ?? null) : null;
    this.guns = new Gunplay(this, world, stage.items ?? [], stage.rounds ?? []);
  }

  private readonly nav: Nav | null;
  /** How many stand on the stage when there is no take. */
  men: number;
  /** Her opponent. */
  get thug() {
    return this.target.fighter;
  }
  get brain() {
    return this.target.brain;
  }
  /** What goes on in this man's head. */
  mind(f: Fighter) {
    return (this.foes.find((o) => o.fighter === f) ?? this.target).brain;
  }
  get alert() {
    return this.foes.some((f) => f.living && f.alert);
  }
  set alert(on: boolean) {
    for (const f of this.foes) f.alert = on && f.present;
  }
  /** Everyone she still has to deal with here. */
  get living() {
    return this.foes.filter((f) => f.living).length + this.coming.length;
  }
  private readonly nowhere = { x: 0, y: -60, z: 0 };
  /** Takes a man off the stage. */
  private vacate(f: Foe) {
    // What he carried goes with him.
    if (f.fighter.held) f.fighter.held.gone = true;
    f.fighter.reset();
    f.present = f.alert = false;
    f.role = null;
    f.entrance = null;
    f.bowled.clear();
    const { x, y, z } = this.nowhere;
    for (let i = 0; i < 2; i++) f.fighter.body.place(x + this.foes.indexOf(f) * 3, y, z, 0);
  }
  /** Ready to fight, on the stage. */
  private admit(f: Foe, wait: number) {
    f.present = true;
    f.turn = this.foes.filter((o) => o.living).length < 2;
    f.used = f.unseen = false;
    f.waited = this.random() * 1.5;
    f.taunt = 1.5 + this.random() * 3;
    f.brain.reset(wait);
  }

  reset() {
    this.mara.maxHealth = COMBAT.playerHealth + this.traits.health;
    this.mara.steady = this.traits.balance;
    this.mara.reset();
    this.saved = false;
    this.nav?.home({ x: this.mara.x, y: this.mara.y, z: this.mara.z });
    this.crowd.reset();
    this.heat.reset();
    this.traps.reset();
    this.ride?.reset();
    this.cranes.reset();
    this.chase?.reset();
    this.coming.length = 0;
    this.quiet = 0;
    for (const f of this.foes) this.vacate(f);
    this.target = this.foes[0];
    if (!this.take) this.foes.slice(0, this.men).forEach((f, i) => {
      f.fighter.reset();
      if (i) this.beside(f.fighter, this.foes[0].fighter, i, 1.7);
      this.admit(f, 1.6);
    });
    this.guns.reset();
    this.stunt.reset();
    this.focus.reset(!this.take);
    this.parkour.reset();
    this.falls?.reset();
    this.opener = null;
    this.sinceQ = this.sinceE = 9;
    this.knockouts = 0;
    this.buffered = this.combo = null;
    this.dodgeWait = 0;
    this.remains.length = 0;
    this.breakables?.reset();
    if (this.take) {
      this.take.reset();
      if (this.chase) {
        // He is the first man of the last group, and there from the start.
        const role = this.take.groups.at(-1)![0], foe = this.foes.at(-1)!;
        this.bring(role, null, 0, foe);
        this.chase.begin(foe, role);
      }
      this.cast();
    }
  }

  /** A place next to someone: left, right, further left. */
  private beside(f: Fighter, by: Fighter, i: number, gap: number) {
    const a = by.body.facing, side = (i % 2 ? 1 : -1) * gap * Math.ceil(i / 2);
    for (let k = 0; k < 2; k++) f.body.place(by.x + Math.cos(a) * side - Math.sin(a) * 0.7 * i, by.y, by.z - Math.sin(a) * side - Math.cos(a) * 0.7 * i, a);
  }

  /** The next group: on its marks, or through the doors one after the other. */
  private cast() {
    const { take } = this, group = take!.group;
    this.quiet = 0;
    this.coming.length = 0;
    if (!group[0].post) {
      // The very first man already stands there. Later groups come in.
      const early = take!.index === 0;
      if (early) this.bring(group[0], null, 0);
      this.coming = group.slice(early ? 1 : 0).map((role, i) => ({ role, left: early ? 2 + i * 1.2 : i * 0.8 }));
      return;
    }
    // Those she ran past stay behind.
    for (const f of this.foes) if (f.present && !f.away && f.fighter.state !== 'dead' && !(this.chase?.foe === f)) this.vacate(f);
    group.forEach((role, i) => (this.chase && take!.last && !i) || this.bring(role, null, i));
  }

  private bring(role: Role, door: Door | null, i: number, into?: Foe) {
    const foe = into ?? this.foes.find((f) => !f.present) ?? this.foes.find((f) => f.fighter.state === 'dead' && f.fighter.time > 0.5);
    if (!foe) return false;
    const { fighter } = foe;
    if (fighter.ragdoll) this.remains.push(fighter.ragdoll);
    fighter.reset();
    foe.bowled.clear();
    foe.role = role;
    foe.phase = 0;
    foe.stalks = this.ambush && (!role.phases || !!role.stalks);
    foe.next = null;
    foe.entrance = null;
    foe.alert = false;
    this.onEntrance(role, fighter);
    fighter.maxHealth = fighter.health = role.health;
    this.admit(foe, door ? 0.25 : 1.4);
    foe.brain.temper = role.temper;
    if (role.hold) this.guns.armoury.give(role.hold, fighter);
    if (!this.target.target) this.target = foe;
    if (role.post) {
      const { at, facing, area } = role.post, a = facing * DEG, side = i ? (i % 2 ? 1.5 : -1.5) : 0, back = i ? 1.1 : 0;
      const x = clamp(at[0] + Math.cos(a) * side - Math.sin(a) * back, area[0] + 0.6, area[2] - 0.6), z = clamp(at[2] - Math.sin(a) * side - Math.cos(a) * back, area[1] + 0.6, area[3] - 0.6);
      // Not inside the furniture.
      const n = this.nav?.at({ x, y: at[1], z }, 2) ?? -1, mark = n < 0 ? { x, y: at[1], z } : this.nav!.spot(n);
      for (let k = 0; k < 2; k++) fighter.body.place(mark.x, mark.y, mark.z, a);
      return true;
    }
    if (!door) return true;
    const angle = door.facing * DEG;
    // Twice, so he is not drawn sliding over from where the last one fell.
    for (let k = 0; k < 2; k++) fighter.body.place(...door.at, angle);
    foe.entrance = { angle, left: 0.62 };
    foe.alert = true;
    this.emit({ type: 'enter', who: fighter, strength: 1, ...this.spot(fighter, 1.2) });
    return true;
  }

  /** Lets in who is due, and calls the next group once this one is done. */
  private casting(dt: number) {
    const { take, mara } = this;
    if (!take || take.won || mara.state === 'dead') return;
    // Friends of the first man come when the fight has begun.
    if (take.index || this.alert) for (const c of this.coming) c.left -= dt;
    const due = this.coming[0];
    if (due && due.left <= 0) {
      const door = take.door(mara, this.foes.filter((f) => f.entrance).map((f) => f.fighter));
      if (door ? this.bring(due.role, door, 0) : this.leapIn(due.role)) this.coming.shift();
    }
    if (this.living || this.coming.length || take.last) return;
    this.quiet += dt;
    // The next ones are through the door before the last has stopped moving.
    if (this.quiet < (take.groups[take.index + 1][0].post ? 0.9 : 1.15) || this.stunt.name) return;
    take.index++;
    this.cast();
  }

  /** Where there are no doors, a man who is called jumps over from the far end. */
  private leapIn(role: Role) {
    const { mara, take } = this, post = take!.group.find((r) => r.phases)?.post;
    if (!post) return false;
    const [x0, z0, x1, z1] = post.area, far = mara.z > (z0 + z1) / 2 ? z0 + 0.9 : z1 - 0.9, x = (x0 + x1) / 2;
    const at: [number, number, number] = [x, post.at[1], far];
    if (!this.bring({ ...role, post: { ...post, at, facing: Math.atan2(mara.x - x, mara.z - far) / DEG } }, null, 0)) return false;
    const foe = this.foes.find((f) => f.role?.look === role.look && f.living && !f.alert);
    if (!foe) return true;
    const { fighter: f } = foe;
    for (let i = 0; i < 2; i++) f.body.place(f.x, f.y + 1.5, f.z, f.body.facing);
    foe.alert = true;
    this.emit({ type: 'enter', who: f, strength: 1, ...this.spot(f, 1.2) });
    return true;
  }

  /**
   * Who she fights. She stays with him until he is down, someone else is much closer, or the stick
   * and a button pick another. With a gun she takes whoever the camera looks at.
   */
  private look(dt: number, c: Command) {
    this.sinceSwitch += dt;
    const { mara, target } = this;
    if (this.stunt.name || !this.active) return;
    const men = this.foes.filter((f) => f.target && Math.abs(f.fighter.y - mara.y) < 6);
    if (!men.length || (men.length === 1 && men[0] === target)) return;
    const amount = Math.hypot(c.x, c.z), stick = Math.atan2(c.x, c.z);
    const to = (f: Foe) => mara.toward(f.fighter);
    const best = (score: (f: Foe) => number) => men.reduce((a, b) => (score(b) < score(a) ? b : a));
    const turn = (f: Foe) => {
      if (f === this.target) return;
      this.target = f;
      this.sinceSwitch = 0;
    };
    // Her guard goes up against whoever strikes next, wherever he stands.
    if (c.parry) {
      const next = men.filter((f) => f.fighter.state === 'attack' && !f.fighter.struck && f.fighter.moment('hit') - f.fighter.time < 0.5 && to(f).distance < f.fighter.move!.reach + 1.6);
      if (next.length) return turn(next.reduce((a, b) => (b.fighter.moment('hit') - b.fighter.time < a.fighter.moment('hit') - a.fighter.time ? b : a)));
    }
    if ((c.light || c.heavy || c.grab) && amount > 0.4) {
      const aimed = men.filter((f) => to(f).distance < 5 && Math.abs(angleDelta(stick, to(f).angle)) < 60 * DEG);
      if (aimed.length) return turn(aimed.reduce((a, b) => (this.pull(b, stick) < this.pull(a, stick) ? b : a)));
    }
    if (!target.target) return turn(best((f) => to(f).distance + Math.abs(angleDelta(mara.body.facing, to(f).angle)) * 0.5));
    if (mara.state !== 'free' || this.sinceSwitch < COMBAT.switchDelay) return;
    const { distance } = to(target);
    if (mara.ranged && c.lookYaw !== undefined && distance > 2.2) {
      const aim = (f: Foe) => Math.abs(angleDelta(c.lookYaw!, to(f).angle)) + to(f).distance * 0.03 + (this.guns.armoury.clear(mara, f.fighter) ? 0 : 1);
      const next = best(aim);
      if (aim(next) < aim(target) - 0.12) turn(next);
      return;
    }
    const near = best((f) => to(f).distance);
    if (to(near).distance < distance - (distance > COMBAT.engageDistance ? 0.4 : 1.5)) turn(near);
  }
  private pull(f: Foe, stick: number) {
    const { angle, distance } = this.mara.toward(f.fighter);
    return Math.abs(angleDelta(stick, angle)) + distance * 0.22;
  }

  /** Someone to fight is close enough that Mara faces them. */
  get engaged() {
    return this.active && this.alert && this.thug.standing && this.mara.standing && this.mara.toward(this.thug).distance < COMBAT.engageDistance
      && Math.abs(this.mara.y - this.thug.y) < 1.2;
  }

  /** Close, or in the sights of a gun. She can dodge instead of only sprinting. */
  get threatened() {
    return !!this.stunt.name || this.engaged || (this.active && this.foes.some((f) => f.alert && f.target && this.mara.toward(f.fighter).distance < (f.fighter.ranged ? 13 : COMBAT.engageDistance)));
  }

  /** He is nearly done and within reach: both hands end it. */
  get finishable() {
    const { mara, thug } = this;
    const left = thug.health / thug.maxHealth;
    return this.active && this.alert && thug.standing && mara.standing && thug.body.grounded && mara.body.grounded && thug.state !== 'dodge' && !this.floor(thug)
      && Math.abs(mara.y - thug.y) < 0.4 && mara.toward(thug).distance < COMBAT.finishReach
      && (left <= COMBAT.finishHealth + this.traits.finish || (thug.state === 'stunned' && left <= COMBAT.finishStunned));
  }
  private canFinish() {
    return this.finishable && (this.guns.canGrab() || this.mara.state === 'guard' || (this.mara.state === 'attack' && this.mara.time < 0.1));
  }
  private finish() {
    this.clearInput();
    const { mara, stunt } = this;
    this.focus.end();
    // A wall, a table or an edge next to him is better than anything she can do in the open.
    const place = stunt.places();
    const use = place.length && this.random() < COMBAT.finishPlace ? stunt.freshest(place) : null;
    if (use) return stunt.start(use.name, false, use);
    const own = mara.armed ? 'gun' : mara.melee ? ({ club: 'club', shield: 'ram', staff: 'club', bat: 'club', katana: 'cut', knife: 'cut' } as const)[mara.melee.style] : null;
    const pick = own && this.random() < 0.8 ? stunt.pick([own]) : stunt.pick(['finale', 'lock', 'exit']);
    stunt.start(pick.name, pick.mirror);
  }
  clearInput() {
    this.buffered = this.combo = null;
  }

  /** Starts one of a man's attacks, with the warning that goes with it. */
  sendThug(name: MoveName, lead = 0, foe = this.target) {
    const { fighter } = foe;
    fighter.attack(name, fighter.toward(this.mara).angle);
    lead -= this.crowd.began(foe, name, fighter.moment('hit') - lead);
    fighter.time = lead;
    if (fighter.action) fighter.action.time = lead;
    this.emit({ type: 'warn', who: fighter, move: MOVES[name], ...this.spot(fighter, 1.6) });
  }

  /** One man's turn to think. */
  private think(foe: Foe, dt: number) {
    const { mara } = this, { fighter: thug, brain } = foe;
    const { distance } = thug.toward(mara);
    if (foe.away) return;
    if (this.take?.won) {
      // The others have seen enough.
      foe.alert = false;
      Object.assign(thug.intent, { x: 0, z: 0 });
      delete thug.intent.face;
      return;
    }
    foe.lost = !!this.nav && !this.sees(thug, 1.15);
    if (foe.alert && !foe.entrance && this.freeHim(foe, dt)) return;
    if (foe.lost && foe.alert && !foe.entrance && thug.state === 'free') return this.search(foe, distance);
    if ((!foe.lost && distance < (thug.ranged ? 8 : 6)) || thug.health < thug.maxHealth) {
      if (!foe.alert) for (const f of this.foes) if (f.living) f.alert = true;
    } else if (distance > 13 && (!this.take || foe.role?.post) && !this.foes.some((f) => f !== foe && f.living && f.alert && f.fighter.toward(mara).distance < 13)) foe.alert = false;
    if (this.ambush && distance < 14 && !foe.lost) foe.alert = true;
    if (!foe.alert) {
      Object.assign(thug.intent, { x: 0, z: 0 });
      delete thug.intent.face;
    } else if (foe.entrance) {
      // Straight through the door before he starts to think.
      foe.entrance.left -= dt;
      const { angle, left } = foe.entrance;
      Object.assign(thug.intent, { x: Math.sin(angle), z: Math.cos(angle), sprint: false });
      delete thug.intent.face;
      if (left <= 0 || thug.state !== 'free') foe.entrance = null;
    } else if (!thug.limp && thug.state !== 'rise' && thug.state !== 'duet') {
      brain.open = this.partner !== 'spar';
      if (this.partner === 'still') {
        if (thug.state === 'free') Object.assign(thug.intent, { x: 0, z: 0, sprint: false, face: thug.toward(mara).angle });
        return;
      }
      brain.tick(dt, {
        me: thug, foe: mara,
        attack: (m, lead) => this.sendThug(m, lead, foe),
        guard: () => thug.enter('guard', thug.defence('block'), { fade: 0.06 }),
        parry: () => {
          thug.enter('guard', thug.defence('block'), { fade: 0.045 });
          thug.parryLeft = COMBAT.parryWindow;
        },
        dodge: (angle) => this.sidestep(thug, angle),
        armed: thug.ranged,
        star: !!thug.held?.weapon.stack,
        blade: !!thug.melee,
        shield: thug.melee?.style === 'shield',
        pole: thug.melee?.style === 'staff',
        bat: thug.melee?.style === 'bat',
        copy: !!brain.temper.machine && !thug.held,
        spray: !!thug.held?.weapon.shot?.spray,
        hold: foe.turn ? null : foe.hold,
        rush: foe.stalks || !!this.chase,
        mayAnswer: this.crowd.room(foe),
        sight: thug.ranged && this.guns.armoury.clear(thug, mara) && !this.guns.blockedByFriend(thug),
        empty: !!thug.held && !thug.ranged && !thug.melee,
        drop: () => this.guns.drop(thug, 1.2),
      });
      this.steer(foe);
      this.leash(foe);
      this.play(foe);
    }
  }

  private seeking = 0;
  /** Nothing solid between him and her at this height. */
  private sees(f: Fighter, y: number) {
    const { mara } = this, d = { x: mara.x - f.x, y: mara.y - f.y, z: mara.z - f.z };
    return !this.world.castRay(new RAPIER.Ray({ x: f.x, y: f.y + y, z: f.z }, d), 1, true, undefined, GROUPS.ragdollQuery);
  }
  /** A man who was thrown behind something walks off it, or is put back where he can fight. True while he is busy with that. */
  private freeHim(foe: Foe, dt: number) {
    const { fighter: f } = foe;
    if (!this.nav || f.state !== 'free' || !f.body.grounded) return false;
    const before = foe.stranded;
    foe.stranded += dt;
    // Looking takes a while, so it is done four times a second.
    if (Math.floor(before * 4) !== Math.floor(foe.stranded * 4)) foe.wayOut = this.nav.rescue({ x: f.x, y: f.y, z: f.z });
    if (!foe.wayOut) {
      if (foe.stranded > 0.5) foe.stranded = 0;
      return false;
    }
    // She may have climbed up to him. Then he fights where he stands.
    if (f.toward(this.mara).distance < 2 && Math.abs(f.y - this.mara.y) < 0.6) return false;
    const to = foe.wayOut;
    if (foe.stranded > 2.4) {
      f.body.place(to.x, to.y, to.z, f.body.facing);
      foe.stranded = 0;
      foe.wayOut = null;
      return false;
    }
    const d = Math.hypot(to.x - f.x, to.z - f.z) || 1;
    f.flourish = 0;
    Object.assign(f.intent, { x: (to.x - f.x) / d, z: (to.z - f.z) / d, sprint: false });
    delete f.intent.face;
    return true;
  }
  /** Behind a wall he does not fight, he comes round it. */
  private search(foe: Foe, distance: number) {
    const { fighter: f } = foe, way = this.nav!.way({ x: f.x, y: f.y, z: f.z });
    f.flourish = 0;
    if (way === null) return void Object.assign(f.intent, { x: 0, z: 0 });
    Object.assign(f.intent, { x: Math.sin(way), z: Math.cos(way), sprint: distance > 8 });
    delete f.intent.face;
  }

  /** While he waits he now and then plays to the crowd. Any reason to move ends it. */
  private play(foe: Foe) {
    const { fighter: f } = foe, { intent } = f, still = f.state === 'free' && !foe.turn;
    if (f.flourish > 0) {
      const { distance } = f.toward(this.mara);
      if (!still || distance < 2.3) {
        f.flourish = 0;
        f.action = null;
      } else intent.x = intent.z = 0;
      return;
    }
    if (!still || foe.taunt > 0 || foe.unseen || f.ranged || f.health < f.maxHealth * 0.4 || Math.hypot(intent.x, intent.z) > 0.5) return;
    foe.taunt = 5 + this.random() * 6;
    const list = f.melee ? ['tauntPoint'] : ['tauntCome', 'tauntPoint', 'tauntRoll'];
    f.perform(list[Math.floor(this.random() * list.length)]);
  }

  tick(dt: number, command: Command) {
    const { mara } = this;
    mara.advance(dt);
    this.focus.tick(dt, command);
    if (!this.focus.on) this.look(dt, command);
    const steered = this.move(dt, command);
    this.playMara(dt, command);
    if (this.active && this.take?.group[0].post) this.passBy();
    if (this.nav && (this.seeking -= dt) <= 0) {
      this.seeking = 0.2;
      this.nav.aim(mara.body.current);
    }
    if (this.active) {
      this.crowd.tick(dt, command.lookYaw);
      for (const f of this.foes) if (f.present) {
        f.fighter.advance(dt);
        this.think(f, dt);
      }
    }
    this.guns.tick(dt, command);
    this.stunt.tick(dt);
    for (const r of this.remains) if (r.speed > 0.02) r.tick(dt);
    this.ride?.tick(dt);
    this.cranes.tick(dt);
    this.chase?.tick(dt);
    const men = this.active ? this.foes.filter((f) => f.present) : [];
    this.progress(mara);
    this.drive(mara, this.thug, dt);
    if (mara.limp) this.fall(mara, dt);
    else if (!steered) mara.body.tick(dt, mara.intent);
    for (const foe of men) {
      const f = foe.fighter;
      this.progress(f);
      this.drive(f, mara, dt);
      this.brink(foe);
      if (f.limp) this.fall(f, dt, foe);
      else f.body.tick(dt, f.intent);
    }
    if (this.active) {
      this.separate(men);
      this.strike(mara);
      for (const { fighter } of men) this.strike(fighter);
      this.bowl(men);
      this.wreck();
    }
    this.heat.tick(dt);
    this.traps.tick();
    this.change();
    this.casting(dt);
    this.take?.tick(dt, this);
    this.falls?.tick(dt);
  }

  /** A boss cannot be brought lower than this before he has changed. */
  floor(f: Fighter) {
    const foe = this.foes.find((o) => o.fighter === f), next = foe?.role?.phases?.[foe.phase];
    return next ? next.at * f.maxHealth : 0;
  }
  /** Brought down to his limit he goes to the floor, and gets up as somebody else. */
  private change() {
    for (const foe of this.foes) {
      const { fighter: f, role } = foe, next = role?.phases?.[foe.phase];
      if (!next || !foe.living || f.state === 'duet' || f.health > next.at * f.maxHealth + 0.01) continue;
      foe.phase++;
      foe.next = next;
      if (f.held) {
        f.held.gone = true;
        f.held = null;
      }
      if (!f.limp) this.throwDown(f, { ...MOVES.pushkick, push: 5 }, this.mara.toward(f).angle);
      for (const [i, r] of (this.take?.called.get(foe.phase - 1) ?? []).entries()) this.coming.push({ role: r, left: 1.4 + i * 1.1 });
      this.emit({ type: 'phase', who: f, strength: foe.phase, ...this.spot(f, 1) });
    }
  }

  private readonly stick = { x: 0, z: 0 };
  /** Parkour goes first. While it moves her, nothing else does. */
  private move(dt: number, c: Command) {
    const { mara, thug, parkour } = this;
    this.stick.x = c.x;
    this.stick.z = c.z;
    const wasGrab = !!c.grab && !mara.body.grounded || (!!c.grab && !this.engaged);
    const took = parkour.tick(dt, { x: c.x, z: c.z, sprint: c.sprint, jump: c.jump, slide: c.slide, slideHeld: c.slideHeld, grab: wasGrab, busy: this.engaged && mara.toward(thug).distance < 2.2 });
    // The press that caught the line is used up.
    if (parkour.kind === 'zip' && c.grab) c.grab = false;
    if (parkour.kind === 'slide' && this.active) for (const { target, fighter } of this.foes) {
      if (!target || Math.abs(mara.y - fighter.y) > 0.5 || fighter.state === 'dodge') continue;
      const { angle, distance } = mara.toward(fighter);
      if (distance > MOVES.slidekick.reach || Math.abs(angleDelta(mara.body.facing, angle)) > 70 * DEG) continue;
      const at = { x: fighter.x, y: fighter.y + 0.3, z: fighter.z };
      this.alert = true;
      this.emit({ type: 'swing', who: mara, move: MOVES.slidekick, ...at });
      this.hurt(mara, fighter, 'slidekick', MOVES.slidekick, angle, at);
    }
    return took;
  }

  /** Told when her feet meet the ground again, before the game hears of it. */
  onLand?: (speed: number, rolled: boolean) => void;
  private landed(speed: number) {
    const rolled = this.parkour.landed(speed, this.stick);
    if (rolled) this.mara.body.landSoftly();
    this.onLand?.(speed, rolled);
  }

  /** A group that was left behind on another roof is out of the picture. */
  private passBy() {
    const { mara, take } = this, next = take!.groups[take!.index + 1]?.[0].post;
    const here = this.foes.filter((f) => f.living);
    if (!next || !here.length || this.stunt.name || here.some((f) => f.alert || f.fighter.limp)) return;
    const near = Math.hypot(next.at[0] - mara.x, next.at[2] - mara.z);
    if (near > 13 || Math.abs(next.at[1] - mara.y) > 3 || here.some((f) => mara.toward(f.fighter).distance < 15)) return;
    take!.index++;
    take!.passed += here.length;
    this.cast();
  }

  /** His own steps, lunges and dodges stop at the edge. Being hit over it does not. */
  private brink({ role, fighter: f }: Foe) {
    const area = role?.post?.area, { drive } = f.intent;
    if (!area || !drive || ['hit', 'stunned', 'recoil', 'duet'].includes(f.state)) return;
    for (const [axis, from, to] of [['x', area[0], area[2]], ['z', area[1], area[3]]] as const) {
      const at = f[axis] + drive[axis] * 0.05;
      if ((at > to && drive[axis] > 0) || (at < from && drive[axis] < 0)) drive[axis] = 0;
    }
  }

  /** He knows where his roof ends. */
  private leash({ role, fighter: f }: Foe) {
    const area = role?.post?.area;
    if (!area) return;
    const { intent } = f, ahead = 0.7;
    for (const [axis, from, to] of [['x', area[0], area[2]], ['z', area[1], area[3]]] as const) {
      const at = f[axis];
      if ((at + ahead > to && intent[axis] > 0) || (at - ahead < from && intent[axis] < 0)) intent[axis] = 0;
    }
  }

  /** Leads him round furniture instead of into it. */
  private steer(foe: Foe) {
    const { fighter: f } = foe, { intent } = f, amount = Math.hypot(intent.x, intent.z);
    if (f.state !== 'free' || amount < 0.2) return;
    let want = Math.atan2(intent.x, intent.z);
    if (this.nav) {
      const to = f.toward(this.mara);
      // Tables and counters: he sees her over them, but has to walk round.
      if (to.distance > 1.3 && Math.abs(angleDelta(want, to.angle)) < 1.2 && !this.sees(f, 0.42)) {
        const way = this.nav.way({ x: f.x, y: f.y, z: f.z });
        if (way !== null) {
          intent.x = Math.sin(way) * amount;
          intent.z = Math.cos(way) * amount;
          want = way;
        }
      }
    }
    const open = (angle: number) => !this.world.castRay(new RAPIER.Ray({ x: f.x, y: f.y + 0.42, z: f.z }, { x: Math.sin(angle), y: 0, z: Math.cos(angle) }), 1.05, true, undefined, GROUPS.cameraQuery);
    if (open(want)) return;
    for (const off of [35, 65, 95, 125]) for (const side of [foe.way, -foe.way]) {
      const angle = want + side * off * DEG;
      if (!open(angle)) continue;
      foe.way = side;
      intent.x = Math.sin(angle) * amount;
      intent.z = Math.cos(angle) * amount;
      return;
    }
  }

  /** Bodies that fly, fall or stumble take the set with them. */
  private wreck() {
    const { breakables } = this;
    if (!breakables) return;
    for (const f of [this.mara, ...this.foes.filter((o) => o.present).map((o) => o.fighter)]) {
      const speed = Math.hypot(f.slide.x, f.slide.z);
      if (f.ragdoll && f.ragdoll.speed > 1.6) for (const n of ['chest', 'crown', 'footL', 'footR'] as const) {
        const { p, last } = f.ragdoll.points[n], v = p.distanceTo(last) / dt120;
        if (v <= 1.6) continue;
        breakables.impact(p, v, Math.atan2(p.x - last.x, p.z - last.z));
        // Loose things in the way are knocked aside.
        const near = this.world.projectPoint(p, true, undefined, GROUPS.propQuery), body = near?.collider.parent();
        if (body && Math.hypot(near!.point.x - p.x, near!.point.y - p.y, near!.point.z - p.z) < 0.16) {
          body.applyImpulseAtPoint({ x: (p.x - last.x) * 28, y: 0.12, z: (p.z - last.z) * 28 }, near!.point, true);
        }
      } else if (f.state === 'attack' && f.move!.leap && f.body.speed > 4) {
        // Flying feet go straight through.
        breakables.shove(f, f.body.speed, f.body.facing);
      } else if (speed > 3 && (f.state === 'hit' || f.state === 'stunned')) {
        const angle = Math.atan2(f.slide.x, f.slide.z);
        // Into a table hard enough and he goes over with it.
        if (breakables.shove(f, speed, angle) && f.state === 'hit') this.throwDown(f, { ...MOVES.pushkick, push: speed, lift: 1.6 }, angle);
      }
    }
  }

  // ---- Mara's choices

  private playMara(dt: number, c: Command) {
    const { mara } = this;
    mara.body.boost = this.parkour.boost;
    this.sinceParry += dt;
    this.dodgeWait -= dt;
    this.sinceQ = c.parry ? 0 : this.sinceQ + dt;
    this.sinceE = c.grab ? 0 : this.sinceE + dt;
    if (this.opener) this.opener.ago += dt;
    if (this.combo && (this.combo.left -= dt) <= 0) this.combo = null;
    const pressed: Buffered | null = c.dodge ? 'dodge' : c.parry ? 'parry' : c.grab ? 'grab' : c.shoot ? 'shoot' : c.heavy ? 'heavy' : c.light ? 'light' : null;
    if (pressed) this.buffered = { what: pressed, left: COMBAT.buffer };
    else if (this.buffered && (this.buffered.left -= dt) <= 0) this.buffered = null;

    // Both finisher buttons, in either order. The first one waits a moment for the second.
    if (this.finishable) {
      if (this.sinceQ <= COMBAT.chord && this.sinceE <= COMBAT.chord && this.canFinish()) return this.finish();
      if (this.buffered?.what === 'grab' && this.sinceE < COMBAT.chord) return;
    }

    const { intent } = mara;
    Object.assign(intent, { x: c.x, z: c.z, sprint: c.sprint, walk: c.walk, jumpHeld: c.jumpHeld });
    delete intent.face;
    if (this.runUp(dt, c)) return;
    if (this.engaged && !c.sprint) intent.face = mara.toward(this.thug).angle;
    else if (mara.aiming > 0 && mara.armed) {
      // On the run she twists and shoots. She only turns round for what is behind her.
      const moving = Math.hypot(c.x, c.z) > 0.3;
      if (!moving || Math.abs(angleDelta(Math.atan2(c.x, c.z), mara.gunYaw)) > 95 * DEG) intent.face = mara.gunYaw;
    }

    if (mara.state === 'down' && mara.time > 0.55 && (pressed || mara.time > 1.15) && mara.ragdoll!.speed < 2.5) {
      mara.rise();
      this.emit({ type: 'rise', who: mara, strength: 0, ...this.spot(mara, 0.4) });
      return;
    }
    // Automatic guns keep firing while the button is held.
    if (c.shootHeld && mara.armed && mara.held!.weapon.shot!.auto && mara.aiming > 0 && !this.buffered && this.guns.canShoot()) this.guns.shoot();
    const want = this.buffered?.what;
    const strikes = want === 'light' || want === 'heavy';
    if (strikes && (!mara.body.grounded || this.parkour.active) && this.dive()) return;
    if (want && (mara.body.grounded || want === 'shoot') && this.canStart(want)) {
      this.buffered = null;
      this.start(want, c);
      return;
    }
    if (mara.state === 'guard' && !c.guard && mara.time > 0.26) mara.free();
    // Walking out of a finished punch feels better than waiting for it.
    const stick = Math.hypot(c.x, c.z) > 0.4;
    if (mara.state === 'attack' && stick && !want && mara.time > mara.moment('chain') + 0.08) this.endAttack();
    if (mara.state === 'parry' && stick && mara.time > 0.2) mara.free();
  }

  /** Out of the air, or out of any parkour move with him in front: down onto him, foot first. */
  private dive() {
    const { mara, thug, parkour } = this;
    if (!this.active || !thug.standing || !(mara.state === 'free' || (mara.state === 'parkour' && parkour.kind !== 'hang' && parkour.kind !== 'climb'))) return false;
    const { angle, distance } = mara.toward(thug), drop = mara.y - thug.y;
    if (distance > COMBAT.diveReach || distance < 0.9 || drop > COMBAT.diveDrop || drop < -0.7) return false;
    if (Math.abs(angleDelta(mara.body.facing, angle)) > 100 * DEG && !(mara.body.speed < 2)) return false;
    this.clearInput();
    parkour.cancel();
    this.alert = true;
    mara.attack('divekick', angle);
    const time = mara.moment('hit'), move = MOVES.divekick, g = mara.body.gravity;
    // The arc ends in front of his chest at the moment of the strike.
    const speed = clamp((distance - move.range) / time, 0, 15), rise = (0.25 - drop) / time + 0.5 * g * time;
    Object.assign(mara.intent, { x: 0, z: 0 });
    mara.body.facing = angle;
    mara.body.launch(Math.sin(angle) * speed, clamp(rise, -9, 8.5), Math.cos(angle) * speed);
    this.emit({ type: 'leap', who: mara, strength: 1.4, ...this.spot(mara, 0.6) });
    return true;
  }

  /** Attacks out of a sprint. Holding heavy winds up, letting go leaps. */
  private runUp(dt: number, c: Command) {
    const { mara } = this;
    const running = mara.state === 'free' && mara.body.grounded && c.sprint && mara.body.speed > 5.6;
    const leap = (name: MoveName, power = 1) => {
      const { angle, distance } = mara.toward(this.thug);
      const ahead = this.active && this.thug.standing && distance < MOVES[name].lunge * power + 1.6 && Math.abs(angleDelta(mara.body.facing, angle)) < 55 * DEG;
      this.clearInput();
      mara.attack(name, ahead ? angle : mara.body.facing, power);
      this.emit({ type: 'leap', who: mara, strength: power, ...this.spot(mara, 0.1) });
      return true;
    };
    if (mara.charge !== null) {
      mara.charge = Math.min(1, mara.charge + dt / (COMBAT.chargeTime * this.traits.charge));
      if (!running) mara.charge = null;
      else if (!c.heavyHeld) return leap(mara.charge < COMBAT.chargeKick ? 'flyingknee' : 'flyingkick', 1 + mara.charge * COMBAT.chargePower);
      this.buffered = null;
      return false;
    }
    if (!running) return false;
    if (this.buffered?.what === 'light') return leap((mara.melee && ARMED_RUN[mara.melee.style]) || 'superman');
    if (this.buffered?.what === 'heavy') {
      this.buffered = null;
      mara.charge = 0;
    }
    return false;
  }

  /** A quick step in a world direction, with the body leaning into it. */
  sidestep(f: Fighter, angle: number) {
    f.enter('dodge', 'dodge', { fade: 0.05 });
    f.aim = angle;
    f.streak = 0;
    const local = angleDelta(f.body.facing, angle);
    f.tilt.x = Math.sin(local) * 0.42;
    f.tilt.z = Math.cos(local) * 0.3;
  }

  private canStart(what: Buffered) {
    const { mara } = this;
    const t = mara.time;
    if (what === 'shoot') return this.guns.canShoot();
    if (what === 'grab') return this.guns.canGrab();
    if (what === 'dodge' && this.dodgeWait > 0) return false;
    switch (mara.state) {
      case 'free':
      case 'parry':
        return true;
      case 'guard':
        return what !== 'parry' && t > 0.1;
      case 'dodge':
        return what !== 'dodge' && t > 0.24;
      case 'attack': {
        // Defence can interrupt the start of a move and everything after the strike.
        if (what === 'dodge' || what === 'parry') return t < 0.07 || t > mara.moment('hit') + 0.07;
        return t >= mara.moment('chain') && (!!mara.move!.next[what] || t > mara.moment('chain') + 0.1);
      }
      case 'duet':
        // Once he has left her hands she may move on.
        return this.stunt.released && t > mara.moment('free') - 0.3;
      case 'recoil':
        return (what === 'dodge' || what === 'parry') && t > 0.25;
      default:
        return false;
    }
  }

  private start(what: Buffered, c: Command) {
    if ((what === 'light' || what === 'heavy') && this.aimed()) return;
    if (what === 'light' || what === 'heavy') this.brain.pressed(what);
    if (what === 'shoot') return this.guns.shoot();
    if (what === 'grab') return this.guns.grab();
    const { mara, thug } = this;
    const amount = Math.hypot(c.x, c.z);
    const stick = Math.atan2(c.x, c.z);
    const to = mara.toward(thug);
    const near = this.active && thug.standing && to.distance < 4;

    if (what === 'dodge') {
      if (this.ride?.near) {
        this.ride.duck(mara);
        this.dodgeWait = 0.25;
        this.combo = null;
        return;
      }
      const away = near ? to.angle + Math.PI : mara.body.facing + Math.PI;
      this.sidestep(mara, amount > 0.3 ? stick : away);
      this.dodgeWait = mara.duration + 0.1;
      this.combo = null;
      return;
    }
    if (what === 'parry') {
      mara.enter('guard', mara.defence('block'), { fade: 0.045 });
      mara.parryLeft = this.sinceParry > 0.42 ? (COMBAT.parryWindow + this.traits.parry) * this.lenient : COMBAT.mashWindow;
      this.sinceParry = 0;
      this.combo = null;
      return;
    }
    const from = mara.moveName ?? this.combo?.from;
    // A string goes on only with the same thing in the hand it began with.
    const next = from && MOVES[from].next[what], chained = next && (!MOVES[next].armed || mara.melee) ? next : undefined;
    // Aim where the stick points, unless that is roughly at the opponent anyway.
    const aim = near && (amount < 0.3 || Math.abs(angleDelta(stick, to.angle)) < 75 * DEG) ? to.angle : amount > 0.3 ? stick : mara.body.facing;
    mara.attack(chained || this.open(what, near && amount > 0.4 ? Math.abs(angleDelta(stick, to.angle)) / DEG : null), aim);
    this.combo = null;
  }

  /** In Focus a strike goes where she aims, from further away than any other. */
  private aimed() {
    const { mara, focus } = this, { aim } = focus;
    if (!focus.on || !aim) return false;
    const { angle, distance } = mara.toward(aim.foe.fighter);
    if (distance > FOCUS.strikeReach || Math.abs(aim.foe.fighter.y - mara.y) > 0.9) return false;
    focus.strike();
    mara.attack(AIMED[aim.part], angle);
    this.combo = null;
    return true;
  }

  /** Picks how a new string begins. `off` is how far the stick points away from him, in degrees. */
  private open(what: 'light' | 'heavy', off: number | null) {
    const way = off === null ? 'none' : off < 50 ? 'toward' : off < 125 ? 'side' : 'away';
    const recent = this.opener && this.opener.ago < 3 ? this.opener.name : null;
    const { melee } = this.mara;
    const list = (melee ? ARMED_OPENERS[melee.style] : OPENERS)[what][way];
    const name = this.script?.button === what && !melee ? this.script.name : list.find((n) => n !== recent) ?? list[0];
    this.opener = { name, ago: 0 };
    return name;
  }

  /** Remembers the current string, so a shot or a catch in the middle does not break it. */
  keepCombo(seconds: number) {
    const from = this.mara.moveName ?? this.combo?.from;
    if (from) this.combo = { from, left: seconds };
  }

  endAttack(seconds = 0.3) {
    this.keepCombo(seconds);
    this.mara.free();
  }

  // ---- shared by both

  /** Ends states whose clip has run out. */
  private progress(f: Fighter) {
    const t = f.time;
    switch (f.state) {
      case 'attack':
        if (t >= f.duration) f === this.mara ? this.endAttack() : f.free();
        break;
      case 'hit':
      case 'rise':
        if (t < f.moment('free')) break;
        if (f.state === 'rise') {
          if (f !== this.mara) this.mind(f).stoodUp();
          else this.crowd.spare(0.6);
        }
        f.free();
        break;
      case 'dodge':
      case 'parry':
      case 'recoil':
        if (t >= f.duration) f.free();
        break;
      case 'stunned':
        if (t >= (f === this.mara ? COMBAT.playerStunSeconds : COMBAT.stunSeconds)) {
          f.posture = 0;
          f.free();
        }
        break;
    }
  }

  /** Turns the current action into movement. */
  private drive(f: Fighter, foe: Fighter, dt: number) {
    const { intent, slide } = f;
    delete intent.drive;
    if (f.state === 'duet') return this.stunt.drive(f, dt);
    const to = f.toward(foe);
    if (f.state === 'free') {
      if (f.melee?.style === 'shield' && f !== this.mara) intent.faceHalfLife = 0.24;
      else delete intent.faceHalfLife;
      // Closing in is done at a run, circling at a step.
      intent.pace = remap(to.distance, 1.9, 3.2);
      if (Math.hypot(slide.x, slide.z) > 0.6) intent.drive = { ...slide };
      return;
    }
    intent.faceHalfLife = 0.06;
    intent.sprint = false;
    intent.drive = { ...slide };
    if (f.state === 'attack') {
      const move = f.move!, hit = f.moment('hit');
      const mine = f === this.mara;
      const aimed = this.active && foe.standing && Math.abs(angleDelta(f.aim, to.angle)) < 80 * DEG && to.distance < Math.max(4, move.lunge * f.power + 1.6);
      // He stops tracking shortly before the strike, which is what makes sidestepping work.
      if (aimed && f.time < hit - (mine ? 0.02 : move.effect === 'shoot' ? COMBAT.aimLock : 0.13)) f.aim = to.angle;
      intent.face = f.aim;
      intent.faceHalfLife = mine ? 0.025 : 0.06;
      const from = mine ? 0.02 : hit * 0.5;
      if (f.time >= from && f.time < hit) {
        const left = Math.max(hit - f.time, dt);
        const need = aimed ? to.distance - move.range - f.reachWith(move) : (move.leap ? move.lunge * 0.85 : 0.35) - f.lunged;
        const speed = clamp(clamp(need, 0, move.lunge * f.power - f.lunged) / left, 0, move.leap ? 15 : mine ? 9 : 7);
        f.lunged += speed * dt;
        intent.drive.x += Math.sin(f.aim) * speed;
        intent.drive.z += Math.cos(f.aim) * speed;
      }
    } else if (f.state === 'dodge') {
      const k = f.ducks ? 0 : clamp(1 - f.time / 0.3, 0, 1);
      const speed = (((f === this.mara || f.ranged ? COMBAT.dodgeDistance : COMBAT.thugDodge) * 2) / 0.3) * k * 0.98;
      intent.drive.x += Math.sin(f.aim) * speed;
      intent.drive.z += Math.cos(f.aim) * speed;
      if (f !== this.mara || this.engaged) intent.face = to.angle;
    } else if (f.state === 'rise') {
      delete intent.face;
      if (f.time > 0.45 && this.active) {
        intent.face = to.angle;
        intent.faceHalfLife = 0.12;
      }
    } else if (this.active && foe.standing) {
      intent.face = to.angle;
      intent.faceHalfLife = f.state === 'hit' ? 0.03 : 0.06;
    }
  }

  /** Nobody stands inside anybody else. */
  private separate(men: Foe[]) {
    if (this.stunt.name) return this.makeRoom(men);
    const bodies = [this.mara, ...men.map((f) => f.fighter)].filter((f) => !f.limp);
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (Math.abs(a.y - b.y) > 1.5) continue;
      const { angle, distance } = a.toward(b);
      const gap = (i ? COMBAT.elbowRoom : COMBAT.minDistance) - distance;
      if (gap <= 0) continue;
      const x = Math.sin(angle) * gap * 0.5, z = Math.cos(angle) * gap * 0.5;
      a.body.nudge(-x, -z);
      b.body.nudge(x, z);
      if (i) this.collide(a, b, angle);
    }
  }
  /** Someone who was sent flying on his feet staggers whoever he runs into. */
  private collide(a: Fighter, b: Fighter, angle: number) {
    for (const [f, o, way] of [[a, b, angle], [b, a, angle + Math.PI]] as const) {
      const speed = f.slide.x * Math.sin(way) + f.slide.z * Math.cos(way);
      if (f.state !== 'hit' || speed < 3 || !o.standing || o.state === 'hit') continue;
      this.hurt(this.mara, o, null, { ...MOVES.pushkick, clip: 'bowl', damage: 4, posture: 24, push: speed * 0.7, stop: 0.03, heavy: false }, way, this.spot(o, 1.2));
    }
  }
  /** During a planned move the others keep clear of it. */
  private makeRoom(men: Foe[]) {
    for (const { fighter: f } of men) {
      if (f.limp || f.state === 'duet') continue;
      const { angle, distance } = this.mara.toward(f);
      if (distance < 1.7) f.body.nudge(Math.sin(angle) * 0.02, Math.cos(angle) * 0.02);
    }
  }

  /** A body in the air is a weapon too. */
  private bowl(men: Foe[]) {
    for (const foe of men) {
      const r = foe.fighter.ragdoll;
      if (!r || foe.fighter.time > 1.4) {
        if (!r) foe.bowled.clear();
        continue;
      }
      const { p, last } = r.points.chest, vx = (p.x - last.x) / dt120, vz = (p.z - last.z) / dt120, speed = Math.hypot(vx, vz);
      if (speed < 2) continue;
      for (const { fighter: o, target } of men) {
        if (!target || foe.bowled.has(o) || o.state === 'dodge') continue;
        const dx = o.x - p.x, dz = o.z - p.z;
        if (Math.hypot(dx, dz) > 0.62 || p.y - o.y > 1.9 || p.y < o.y - 0.2 || dx * vx + dz * vz < 0) continue;
        foe.bowled.add(o);
        const down = speed > COMBAT.bowlSpeed, angle = Math.atan2(vx, vz);
        this.hurt(this.mara, o, null, { ...MOVES.pushkick, clip: 'bowl', damage: COMBAT.bowlDamage * (down ? 1 : 0.5), posture: 50, reaction: down ? 'down' : 'stagger', push: speed * 0.75, lift: 1.4, height: p.y - o.y < 0.6 ? 'low' : 'mid', stop: 0.06 }, angle, this.spot(o, clamp(p.y - o.y, 0.3, 1.4)));
        r.push({ x: -vx * 0.35, y: 0.4, z: -vz * 0.35 });
      }
    }
  }
  /** Bends a throw toward another man, if one is roughly in its way. */
  atFriend(f: Fighter, v: Spot) {
    const way = Math.atan2(v.x, v.z), speed = Math.hypot(v.x, v.z);
    const near = this.foes
      .filter((o) => o.target && o.fighter !== f)
      .map((o) => ({ ...f.toward(o.fighter) }))
      .filter((o) => o.distance < 4.6 && Math.abs(angleDelta(way, o.angle)) < 65 * DEG)
      .sort((a, b) => a.distance - b.distance)[0];
    if (!near) return v;
    const fast = Math.max(speed, clamp(near.distance * 1.9, 3.5, 6.5));
    return { x: Math.sin(near.angle) * fast, y: v.y, z: Math.cos(near.angle) * fast };
  }

  /** Judges a strike on the tick it lands. A wide one goes through everyone in reach. */
  private strike(f: Fighter) {
    if (f.state !== 'attack' || f.struck || f.time < f.moment('hit')) return;
    const { mara } = this, move = f.move!, mine = f === mara, foe = mine ? this.thug : mara;
    if (move.effect === 'shoot') {
      if (this.guns.thugFire(f)) f.struck = true;
      return;
    }
    f.struck = true;
    if (move.effect === 'toss') return this.guns.release(f);
    if (move.effect === 'disarm') return this.guns.disarm(f, foe, move);
    if (move.effect === 'grab') return this.guns.grabBody(f, foe, move);
    const y = move.reaction === 'leg' ? 0.5 : HEIGHT[move.height];
    this.emit({ type: 'swing', who: f, move, ...this.spot(f, y) });
    const before = f.held?.ammo;
    this.judge(f, foe, move, y);
    if (mine && move.arc >= COMBAT.wideArc) for (const o of this.foes) {
      if (f.state !== 'attack') break;
      if (o.fighter !== foe && o.target) this.judge(f, o.fighter, { ...move, damage: move.damage * COMBAT.wideShare, stop: 0 }, y);
    }
    // Boards, panes and thin walls in the way of it give, too.
    if (this.breakables) this.breakables.blow({ x: f.x, y: f.y + y, z: f.z }, f.body.facing, move.reach + 0.12, move.heavy || move.leap ? 2 : 1);
    // However many it hit, it was one blow.
    if (f.held && before !== undefined && f.held.ammo < before) f.held.ammo = before - 1;
  }

  private judge(f: Fighter, foe: Fighter, move: Move, y: number) {
    const name = f.moveName!;
    const { angle, distance } = f.toward(foe);
    const level = move.clip === 'divekick' ? 1.6 : 0.9;
    if (!foe.standing || distance > move.reach + f.reachWith(move) || Math.abs(angleDelta(f.body.facing, angle)) > (move.arc / 2) * DEG || Math.abs(f.y - foe.y) > level) return;
    // Walls stop fists too.
    if (this.nav && distance > 0.7 && !this.sees(f === this.mara ? foe : f, 1.15)) return;
    if (foe === this.mara && this.parkour.safe) {
      this.emit({ type: 'evade', who: foe, strength: 0, ...this.spot(foe, 0.8) });
      return;
    }
    if (move.height === 'low' && !foe.body.grounded) return;

    const at = { x: foe.x - Math.sin(angle) * 0.16, y: foe.y + y, z: foe.z - Math.cos(angle) * 0.16 };
    const facing = Math.abs(angleDelta(foe.body.facing, angle + Math.PI)) < 100 * DEG;
    if (foe.state === 'dodge' && !move.aimed && foe.time > COMBAT.dodgeSafeFrom && foe.time < COMBAT.dodgeSafeTo) {
      foe.counter = COMBAT.counterTime;
      this.emit({ type: 'evade', who: foe, strength: 0, ...at });
      return;
    }
    // A well-timed parry turns to where the blow comes from.
    if (foe === this.mara && foe.state === 'guard' && foe.parryLeft > 0 && !move.unblockable) return this.parried(f, foe, move, angle, at);
    if (this.shieldStops(f, foe, move, angle, at)) return;
    if (foe.state === 'guard' && facing && !move.unblockable) {
      if (foe !== this.mara && (foe.parryLeft > 0 || this.mind(foe).ready(!!move.heavy))) return this.deflected(f, foe, move, angle, at);
      return this.blocked(f, foe, name, angle, at);
    }
    const { melee } = f;
    if (!move.armed || !melee) return this.hurt(f, foe, name, move, angle, at);
    this.hurt(f, foe, name, { ...move, damage: move.damage * melee.force, posture: move.posture * melee.heft }, angle, at);
    if (f === this.mara) this.guns.wear(f);
  }

  /** A raised shield takes what comes from the front. Heavy blows wear his arm down until it drops. */
  shieldStops(f: Fighter, foe: Fighter, move: Move, angle: number, at: Spot) {
    if (foe === this.mara || !foe.shielded || move.unblockable || move.height === 'low') return false;
    if (Math.abs(angleDelta(foe.body.facing, angle + Math.PI)) > COMBAT.shieldArc * DEG) return false;
    foe.slide.x += Math.sin(angle) * move.push * 0.5;
    foe.slide.z += Math.cos(angle) * move.push * 0.5;
    this.emit({ type: 'block', who: foe, by: f, move, angle, ...at });
    foe.animator.flinch(0, -0.3, move.heavy ? 1 : 0.4);
    const own = f.melee && move.armed ? f.melee.heft : 1;
    if (!this.strain(foe, move.posture * own * (move.heavy ? COMBAT.shieldHeavy : 0.7)) && foe.state === 'free' && move.heavy) foe.enter('guard', foe.defence('blockHit'), { fade: 0.03 });
    return true;
  }

  parried(f: Fighter, foe: Fighter, move: Move, angle: number, at: Spot) {
    foe.enter('parry', foe.defence('parry'), { mirror: move.side > 0 && !foe.melee, fade: 0.02 });
    if (foe === this.mara) this.target = this.foes.find((o) => o.fighter === f) ?? this.target;
    foe.counter = COMBAT.counterTime;
    foe.posture = Math.max(0, foe.posture - 25);
    f.slide.x -= Math.sin(angle) * 2.4;
    f.slide.z -= Math.cos(angle) * 2.4;
    this.emit({ type: 'parry', who: foe, by: f, move, angle: angle + Math.PI, ...at });
    this.mind(f).shaken(0.8);
    // A gun flies out of the hand at once. What he swings, he holds on to until he is half beaten.
    if (!f.melee || f.posture > 55) this.guns.pop(f);
    if (!this.strain(f, COMBAT.parryPosture)) f.enter('recoil', 'recoil', { mirror: !!move.limb?.endsWith('L'), fade: 0.02 });
  }

  /** The thug has read her and knocks the strike aside. She is open, but can defend before his answer lands. */
  private deflected(f: Fighter, foe: Fighter, move: Move, angle: number, at: Spot) {
    foe.enter('parry', foe.defence('parry'), { mirror: move.side > 0 && !foe.melee, fade: 0.02 });
    f.enter('recoil', 'recoil', { fade: 0.02 });
    f.slide.x -= Math.sin(angle) * 1.6;
    f.slide.z -= Math.cos(angle) * 1.6;
    this.mind(foe).deflected();
    this.emit({ type: 'parry', who: foe, by: f, move, angle: angle + Math.PI, ...at });
  }

  private blocked(f: Fighter, foe: Fighter, name: MoveName, angle: number, at: Spot) {
    const move = MOVES[name];
    foe.slide.x += Math.sin(angle) * move.push * 0.7;
    foe.slide.z += Math.cos(angle) * move.push * 0.7;
    this.emit({ type: 'block', who: foe, by: f, move, angle, ...at });
    if (foe !== this.mara) this.mind(foe).blockedHit(name);
    foe.animator.flinch(0, -0.3, move.heavy ? 1 : 0.5);
    // Bare arms do not stop all of a blade.
    if (move.armed && !foe.melee) foe.health = Math.max(1, foe.health - move.damage * COMBAT.edgeThrough);
    // Heavy blows go through a guard that has been worn down.
    if (!this.strain(foe, move.posture * (move.heavy ? 1.3 : 1)) && foe.action) {
      const held = foe.time;
      foe.enter('guard', foe.defence('blockHit'), { fade: 0.02 });
      foe.time = Math.min(held, 0.05);
      foe.action!.time = 0;
    }
  }

  /** Takes health and balance, and picks the reaction. Shots pass no name, because fists are learned separately. */
  hurt(f: Fighter, foe: Fighter, name: MoveName | null, move: Move, angle: number, at: Spot) {
    const counter = f.counter > 0;
    f.counter = 0;
    const stunned = foe.state === 'stunned';
    const aim = f === this.mara && THROWN.has(move.clip) ? this.traits.aim : 1;
    const damage = move.damage * aim * f.power * (f !== this.mara ? (this.mind(f).temper.force ?? 1) * (f.sore ? COMBAT.sore : 1) : 1) * (foe === this.mara ? this.ease : 1) * (counter ? COMBAT.counterDamage + (f === this.mara ? this.traits.counter : 0) : 1) * (stunned ? COMBAT.stunDamage : 1);
    // A shock goes straight through steel.
    const short = foe !== this.mara && !!this.mind(foe).temper.machine && !!move.armed && f.melee?.sound === 'shock';
    foe.health = Math.max(this.floor(foe), foe.health - damage * (short ? 1.7 : 1));
    if (short) move = { ...move, posture: move.posture * 2.4, heavy: true };
    if (foe === this.mara && foe.health <= 0 && this.traits.lastStand && !this.saved && this.take) {
      this.saved = true;
      foe.health = this.traits.lastStand;
      this.emit({ type: 'saved', who: foe, strength: 1, ...this.spot(foe, 1.2) });
    }
    foe.streak++;
    const ko = foe.health <= 0;
    // A committed kick shrugs off light hits.
    const armoured = !ko && foe.state === 'attack' && (!!foe.move!.unblockable || (foe !== this.mara && !!this.mind(foe).temper.tough)) && !move.heavy;
    if (f === this.mara && foe !== f) {
      const drawn = this.heat.draw(foe, move, angle);
      if (drawn.more > 1) {
        ({ angle } = drawn);
        move = { ...move, push: Math.max(move.push, 4) * drawn.more };
      }
    }
    this.emit({ type: 'hit', who: foe, by: f, move, angle, counter, ko, ...at });
    const local = angleDelta(foe.body.facing, angle);
    foe.animator.flinch(Math.sin(local) * 0.5 + move.side * 0.5, Math.cos(local), armoured ? 0.5 : move.heavy ? 0.9 : 0.6);
    if (foe !== this.mara) {
      const mind = this.mind(foe);
      // The ones who are watching learn too.
      if (name && !move.aimed) for (const o of this.foes) if (o.fighter === foe || (o.living && o.alert)) o.brain.sawHit(name);
      mind.shaken(move.aimed === 'hand' ? 1.5 : 0.45);
      if (move.aimed === 'hand') {
        foe.sore = true;
        this.guns.pop(foe);
      }
    } else this.crowd.spare(CROWD.mercy);
    if (armoured) return;
    if (ko) return this.knockout(f, foe, move, angle);

    foe.slide.x = Math.sin(angle) * move.push * f.power;
    foe.slide.z = Math.cos(angle) * move.push * f.power;
    if (move.reaction === 'down' || (stunned && move.heavy)) return this.throwDown(foe, move, angle, f.power);
    if (this.strain(foe, move.posture * (counter ? 1.5 : 1)) || move.reaction === 'flinch') return;
    const clip = ({ head: 'hitHead', body: 'hitBody', turn: 'hitTurn', leg: 'hitLeg', stagger: 'stagger' } as const)[move.reaction as 'head'];
    foe.enter('hit', clip, { mirror: move.side < 0, fade: 0.012 });
    // Skip the first instant of the clip, so hit-stop freezes on the impact and not before it.
    foe.time = 0.03;
  }

  /** Takes balance away. Returns true when that breaks the fighter's stance. */
  strain(f: Fighter, amount: number) {
    f.posture = Math.min(COMBAT.posture, f.posture + amount);
    f.postureWait = COMBAT.postureDelay;
    if (f.posture < COMBAT.posture || f.state === 'stunned') return false;
    f.enter('stunned', 'stunned', { fade: 0.12 });
    this.emit({ type: 'break', who: f, strength: 1, ...this.spot(f, 1.5) });
    return true;
  }

  throwDown(f: Fighter, move: Move, angle: number, power = 1) {
    const push = Math.max(move.push, 2.4) * power, lift = Math.max(move.lift, 1.2);
    const x = Math.sin(angle), z = Math.cos(angle);
    f.enter('down', null);
    if (f !== this.mara) this.guns.pop(f);
    else this.crowd.spare(CROWD.mercyUp + 0.8);
    const r = (f.ragdoll = new Ragdoll(f.animator.rig, this.world, { x: x * push * 0.62, y: lift, z: z * push * 0.62 }, f.animator.momentum));
    r.onSlam = (speed, at) => this.emit({ type: 'slam', who: f, strength: speed, x: at.x, y: at.y, z: at.z });
    if (move.height === 'low') {
      // Legs go one way, shoulders the other.
      const sx = Math.cos(angle), sz = -Math.sin(angle);
      r.push({ x: sx * 5.5, y: 1.6, z: sz * 5.5 }, 'footL', 0.9);
      r.push({ x: -sx * 2.6 + x, y: 0, z: -sz * 2.6 + z }, 'neck', 0.8);
    } else if (move.height === 'mid') r.push({ x: x * push * 0.35, y: 0.5, z: z * push * 0.35 }, 'chest', 0.6);
    else r.push({ x: x * push * 0.9, y: lift * 0.4, z: z * push * 0.9 }, 'crown', 0.6);
  }

  /** Over the edge and gone. */
  lost(f: Fighter) {
    if (f.state === 'dead') return;
    if (this.haul(f)) return;
    f.health = 0;
    if (!f.ragdoll) this.throwDown(f, { ...MOVES.pushkick, push: 2 }, f.body.facing);
    this.countKnockout(this.mara, f);
  }

  /** A boss who goes over the side catches hold, and pulls himself up again. It costs him. */
  private haul(f: Fighter) {
    const { role } = this.foes.find((o) => o.fighter === f)!, area = role?.post?.area;
    const left = Math.max(f.health - FALL_COSTS_BOSS, this.floor(f));
    if (!area || !role.phases || left <= 0) return false;
    const at = f.ragdoll?.points.hips.p ?? { x: f.x, z: f.z };
    const x = clamp(at.x, area[0] + 0.7, area[2] - 0.7), z = clamp(at.z, area[1] + 0.7, area[3] - 0.7);
    f.ragdoll = null;
    f.free();
    for (let i = 0; i < 2; i++) f.body.place(x, role.post!.at[1], z, f.toward(this.mara).angle);
    f.slide.x = f.slide.z = 0;
    f.health = left;
    f.enter('rise', 'riseFront', { fade: 0.05 });
    return true;
  }

  private knockout(f: Fighter, foe: Fighter, move: Move, angle: number) {
    this.throwDown(foe, move, angle, f.power);
    this.countKnockout(this.mara === foe ? f : this.mara, foe);
  }

  countKnockout(f: Fighter, foe: Fighter) {
    foe.state = 'dead';
    // The ones next to him think twice.
    for (const o of this.foes) if (o.target && foe !== this.mara && o.fighter.toward(foe).distance < 3) o.brain.startled();
    if (f === this.mara) {
      this.knockouts++;
      f.health = Math.min(f.maxHealth, f.health + (this.take ? this.heal + this.traits.heal : COMBAT.knockoutHeal / this.men));
      f.posture = 0;
    }
    // When a boss goes down it is over, whoever is left.
    if (this.take && f === this.mara && this.take.last && !this.chase?.on && (!this.living || this.foes.find((o) => o.fighter === foe)?.role?.phases)) {
      this.coming.length = 0;
      if (this.take.exit) this.take.open = true;
      else this.take.won = true;
    }
    this.emit({ type: 'ko', who: foe, strength: 1, ...this.spot(foe, 1) });
  }

  /** Moves a limp body, and lets the thug get up again. */
  private fall(f: Fighter, dt: number, foe?: Foe) {
    const r = f.ragdoll!;
    r.tick(dt);
    const { x, y, z } = r.points.hips.p;
    const ray = new RAPIER.Ray({ x, y: y + 0.25, z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, 3, true, undefined, GROUPS.ragdollQuery);
    f.body.place(x, hit ? y + 0.25 - hit.timeOfImpact : f.y, z);
    if (!foe || (this.take && f.state === 'dead')) return;
    const wait = f.state === 'dead' ? 3.4 : 1.3;
    if (f.time < wait || (r.speed > 0.6 && f.time < wait + 1.5)) return;
    if (f.state === 'dead') {
      f.health = f.maxHealth;
      this.admit(foe, 1.8);
      this.guns.nextRound(f);
    } else foe.brain.shaken(1.5);
    f.posture = f.streak = 0;
    f.rise();
    if (foe.next) {
      this.guns.armoury.give(foe.next.hold, f);
      foe.brain.temper = foe.next.temper;
      foe.stalks = this.ambush && !!foe.next.stalks;
      if (this.ride) this.ride.haste = foe.next.haste ?? 1;
      this.cranes.haste = foe.next.haste ?? 1;
      foe.next = null;
    }
    this.emit({ type: 'rise', who: f, strength: 0, ...this.spot(f, 0.4) });
  }

  spot(f: Fighter, height: number): Spot {
    return { x: f.x, y: f.y + height, z: f.z };
  }
  emit(e: FightEvent) {
    this.take?.note(e, this);
    this.focus?.note(e);
    if (this.breakables) {
      if (e.type === 'shot') for (const end of e.ends) this.breakables.line(e, end);
      else if (e.type === 'slam') this.breakables.impact(e, e.strength * 0.8, 0);
    }
    this.onEvent(e);
  }
}
