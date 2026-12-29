import { Vector3 } from 'three/webgpu';
import type { ActionView } from '../anim/actions';
import type { Animator } from '../anim/animator';
import type { ClipLibrary } from '../anim/library';
import type { MoveIntent, PlayerController } from '../player/playerController';
import type { Item } from './items';
import { COMBAT, MOVES, type Move, type MoveName } from './moves';
import type { Ragdoll } from './ragdoll';

/**
 * free: can do anything. attack, dodge, guard: her own choice. parry: just turned a hit away.
 * parkour: vaulting, sliding, running along a wall. hit, stunned, recoil: cannot act. duet: in a planned move for two. down: limp. rise: getting up, cannot be hit. dead: limp for good.
 */
export type FighterState = 'free' | 'attack' | 'dodge' | 'guard' | 'parry' | 'hit' | 'stunned' | 'recoil' | 'down' | 'rise' | 'dead' | 'duet' | 'parkour';

let nextId = 1;

/** One body in the fight: its health, what it is doing, and how that moves it. */
export class Fighter {
  health: number;
  posture = 0;
  state: FighterState = 'free';
  /** Seconds in the current state. */
  time = 0;
  moveName: MoveName | null = null;
  action: ActionView | null = null;
  /** The strike of the current move has already been judged. */
  struck = false;
  /** Seconds of parry left. */
  parryLeft = 0;
  /** Multiplies how fast balance comes back. */
  steady = 1;
  /** Seconds the counter bonus lasts. */
  counter = 0;
  /** Speed from being hit or dodging, dying off quickly. */
  readonly slide = { x: 0, z: 0 };
  /** World direction locked in for the current action. */
  aim = 0;
  lunged = 0;
  ragdoll: Ragdoll | null = null;
  readonly intent: MoveIntent = { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false };
  readonly tilt = { x: 0, z: 0 };
  postureWait = 0;
  held: Item | null = null;
  /** Seconds the gun stays up, and until the next shot may leave it. */
  aiming = 0;
  shotWait = 0;
  /** Where the gun points, as a world direction. */
  gunYaw = 0;
  gunPitch = 0;
  /** 0 to 1 while a beam weapon fills up under a held trigger, or null. */
  cell: number | null = null;
  /** 0 to 1 while winding up a running attack, or null. */
  charge: number | null = null;
  /** Makes the current move hit harder and carry further. */
  power = 1;
  /** Shots already fired in this attack. */
  fired = 0;
  /** Hits taken without a chance to act, so nobody can be juggled forever. */
  streak = 0;
  /** Goes down on the spot instead of stepping aside. */
  ducks = false;
  /** Seconds a clip plays on although she is free to do anything, like the kick off a wall. */
  flourish = 0;
  /** His hand was hit. He strikes with less force. */
  sore = false;

  constructor(
    readonly name: 'mara' | 'thug',
    readonly body: PlayerController,
    /** The body he is seen in. A new man brings his own. */
    public animator: Animator,
    readonly clips: ClipLibrary,
    public maxHealth: number,
  ) {
    this.health = maxHealth;
  }

  get move(): Move | null {
    return this.moveName ? MOVES[this.moveName] : null;
  }
  get x() {
    return this.body.current.x;
  }
  get y() {
    return this.body.current.y;
  }
  get z() {
    return this.body.current.z;
  }
  get limp() {
    return this.state === 'down' || this.state === 'dead';
  }
  /** Can be aimed at and hit. */
  get standing() {
    return !this.limp && this.state !== 'rise' && this.state !== 'duet';
  }
  get acting() {
    return this.state !== 'free';
  }

  enter(state: FighterState, clip: string | null, o: { mirror?: boolean; fade?: number } = {}) {
    this.state = state;
    this.time = 0;
    this.ducks = false;
    this.struck = false;
    this.lunged = this.fired = 0;
    this.power = 1;
    this.charge = null;
    this.flourish = 0;
    if (state !== 'attack') this.moveName = null;
    this.tilt.x = this.tilt.z = 0;
    this.action = clip ? { id: nextId++, clip, mirror: !!o.mirror, time: 0, fade: o.fade ?? 0.07 } : null;
  }

  free() {
    this.enter('free', null);
  }

  /** Plays a clip while he stays free to do anything. */
  perform(clip: string) {
    this.action = { id: nextId++, clip, mirror: false, time: 0, fade: 0.2 };
    this.time = 0;
    this.flourish = this.duration;
  }

  attack(name: MoveName, aim: number, power = 1) {
    this.enter('attack', MOVES[name].clip, { fade: /^(thug|pole|copy)/.test(name) ? 0.14 : 0.07 });
    this.moveName = name;
    this.aim = aim;
    this.power = power;
    this.aiming = 0;
  }

  /** A named moment of the current clip, or its end. */
  moment(name: 'hit' | 'chain' | 'free') {
    if (!this.action) return 0;
    const clip = this.clips.get(this.action.clip);
    return clip.events?.[name] ?? clip.duration;
  }
  get duration() {
    return this.action ? this.clips.get(this.action.clip).duration : 0;
  }

  /** Carries a gun with rounds left. */
  get armed() {
    return !!this.held?.weapon.shot && this.held.ammo > 0;
  }

  /** What the hand weapon he or she holds is like, if it is one. */
  get melee() {
    return this.held?.weapon.melee ?? null;
  }
  /** Can hurt from a distance: a loaded gun, or stars to throw. */
  get ranged() {
    return this.armed || (!!this.held?.weapon.stack && this.held.ammo > 0);
  }
  /** Metres the weapon adds to a strike made with it. */
  reachWith(move: Move) {
    return move.armed ? this.melee?.length ?? 0 : 0;
  }
  /** The fighting stance that goes with what is in the hand. */
  get stance() {
    const style = this.melee?.style;
    return style ? `${style}Guard` : this.name === 'thug' ? 'brawl' : 'guard';
  }
  /** Blocks and parries are made with the weapon. Knives and clubs share theirs. */
  defence(clip: 'block' | 'parry' | 'blockHit') {
    const style = this.melee?.style;
    if (!style) return clip;
    if (style === 'shield') return clip === 'parry' ? 'shieldParry' : 'shieldBlock';
    return `${style === 'katana' || style === 'staff' || style === 'bat' ? style : 'club'}${clip === 'parry' ? 'Parry' : 'Block'}`;
  }

  /** Behind a shield that is up. It is not while he strikes, or when he has lost his balance. */
  get shielded() {
    return this.melee?.style === 'shield' && (['free', 'guard', 'parry'].includes(this.state) || (this.state === 'attack' && this.time < this.moment('hit') - 0.12));
  }

  /** Still points the gun for a moment after the last round. */
  get armedOrSpent() {
    return !!this.held?.weapon.shot;
  }

  /** Direction and distance to someone else. */
  toward(other: { x: number; z: number }) {
    const dx = other.x - this.x, dz = other.z - this.z;
    return { angle: Math.atan2(dx, dz), distance: Math.hypot(dx, dz) };
  }

  advance(dt: number) {
    this.time += dt;
    if (this.action) this.action.time = this.time;
    if (this.flourish > 0 && (this.flourish -= dt) <= 0) this.action = null;
    this.parryLeft = Math.max(0, this.parryLeft - dt);
    this.counter = Math.max(0, this.counter - dt);
    this.aiming = Math.max(0, this.aiming - dt);
    this.shotWait = Math.max(0, this.shotWait - dt);
    const keep = Math.pow(2, -dt / 0.075);
    this.slide.x *= keep;
    this.slide.z *= keep;
    if (this.postureWait > 0) this.postureWait -= dt;
    else if (this.state !== 'stunned') this.posture = Math.max(0, this.posture - COMBAT.postureRegen * this.steady * dt);
    if (this.state === 'free') this.streak = Math.max(0, this.streak - dt * 2);
  }

  reset() {
    this.health = this.maxHealth;
    this.posture = this.parryLeft = this.counter = this.postureWait = this.streak = this.aiming = this.shotWait = 0;
    this.held = null;
    this.sore = false;
    this.cell = null;
    this.slide.x = this.slide.z = 0;
    this.ragdoll = null;
    this.free();
    this.body.respawn();
  }

  /** Puts the body where the ragdoll came to rest and starts getting up from there. */
  rise() {
    const r = this.ragdoll;
    if (!r) return this.free();
    const up = r.faceUp;
    const P = r.points;
    const head = P.neck.p, hips = P.hips.p;
    const facing = up ? Math.atan2(hips.x - head.x, hips.z - head.z) : Math.atan2(head.x - hips.x, head.z - hips.z);
    // The clips lie with the hips a little behind the centre.
    const x = hips.x + Math.sin(facing) * 0.1, z = hips.z + Math.cos(facing) * 0.1;
    this.body.place(x, this.body.current.y, z, facing);
    this.body.previous = this.body.current;
    const { root } = this.animator.rig;
    root.position.set(x, this.body.current.y, z);
    root.rotation.set(0, facing, 0);
    r.apply(1);
    const rest = new Vector3().copy(this.animator.rig.joints.hips.bone.position);
    this.animator.snap({ x, y: this.y, z, facing, speed: 0, verticalSpeed: 0, turnSpeed: 0, grounded: true, state: 'idle', lookYaw: facing, lookPitch: 0 });
    this.animator.carry(rest, 0.46);
    this.ragdoll = null;
    this.slide.x = this.slide.z = 0;
    this.enter('rise', up ? 'riseBack' : 'riseFront', { fade: 0 });
  }
}
