import type { BoneName } from '../anim/skeleton';
import { angleDelta, clamp } from '../core/math';
import type { Command, Fight, FightEvent, Spot } from './fight';
import type { Foe } from './foe';
import type { Move, MoveName } from './moves';

/** Where a blow or a shot can be aimed while time is slow. */
export type Part = 'head' | 'hand' | 'leg';

/** Everything that decides how Focus fills and what it buys. */
export const FOCUS = {
  full: 99,
  /** A new take starts with one third. */
  start: 33,
  /** The least that is needed to begin. */
  least: 8,
  /** Speed of time while it is held, and while an aimed blow is on its way. */
  pace: 0.2,
  strikePace: 0.62,
  /** Drained per second of slowed time. Held at full, it lasts about seven real seconds. */
  drain: 70,
  /** Cost of an aimed blow, a single shot, and one round out of a burst. */
  blow: 22,
  shot: 17,
  burst: 6,
  /** Metres from which she can still get to him, and to which a gun can aim. */
  strikeReach: 4.4,
  range: 18,
  /** How far beside a part the view may point, in radians. */
  cone: 0.8,
  /** What a blow is worth: the first time, and then for each time she used it lately. */
  fresh: [1, 0.45, 0.12, 0],
  /** How many moves back "lately" goes. */
  memory: 9,
  /** Lost when she is hit. */
  hurt: 5,
  reads: 8,
  link: 3,
};

export const AIMED: Record<Part, MoveName> = { head: 'aimHead', hand: 'aimHand', leg: 'aimLeg' };
const PARTS: [Part, BoneName, number][] = [['head', 'head', 0.08], ['hand', 'handR', 0], ['hand', 'handL', 0], ['leg', 'shinL', -0.05], ['leg', 'shinR', -0.05]];

/** Turns a shot or a throw into one that lands on a certain place. */
export function aimedMove(move: Move, part: Part): Move {
  const base = { ...move, aimed: part, heavy: true, stop: Math.max(move.stop, 0.09) };
  if (part === 'head') return { ...base, damage: move.damage * 2.4, posture: move.posture + 45, reaction: 'stagger', height: 'high' };
  if (part === 'hand') return { ...base, damage: move.damage * 0.9, posture: move.posture + 22, reaction: 'turn', height: 'mid' };
  return { ...base, posture: move.posture + 10, reaction: 'down', height: 'low', push: 1.5, lift: 0.9 };
}

export interface Aim extends Spot { foe: Foe; part: Part }

/**
 * The meter that style fills, and what it is spent on. Different moves fill it, the same one again
 * is worth less each time. Held, it slows time so she can aim at the head, a hand or a leg.
 */
export class Focus {
  value = FOCUS.start;
  on = false;
  /** What she would hit right now. */
  aim: Aim | null = null;
  /** The last thing that filled it: how much, and whether they have seen it too often. */
  last = { gain: 0, stale: false, count: 0 };
  private readonly recent: string[] = [];
  private links = 0;

  constructor(private readonly fight: Fight) {}

  reset(full: boolean) {
    this.value = full ? FOCUS.full : Math.min(FOCUS.full, FOCUS.start + this.fight.traits.focus);
    this.on = false;
    this.aim = null;
    this.recent.length = 0;
    this.links = 0;
    this.last = { gain: 0, stale: false, count: 0 };
  }

  /** How fast time should run. */
  get pace() {
    const { mara } = this.fight;
    if (!this.on) return 1;
    return mara.state === 'attack' && mara.move!.aimed && !mara.struck ? FOCUS.strikePace : FOCUS.pace;
  }

  private add(amount: number, stale = false) {
    this.value = clamp(this.value + amount, 0, FOCUS.full);
    this.last = { gain: amount, stale, count: this.last.count + 1 };
  }

  /** What this move is worth now, compared with the first time. */
  freshness(name: string) {
    const times = this.recent.filter((r) => r === name).length;
    return FOCUS.fresh[Math.min(times, FOCUS.fresh.length - 1)];
  }
  private style(name: string, worth: number) {
    const k = this.freshness(name);
    this.recent.push(name);
    if (this.recent.length > FOCUS.memory) this.recent.shift();
    this.add(worth * k * this.fight.traits.style, k < 0.2);
  }

  note(e: FightEvent) {
    const { mara } = this.fight;
    switch (e.type) {
      case 'hit':
        if (e.who === mara) this.value = Math.max(0, this.value - FOCUS.hurt);
        // What was paid for with Focus does not fill it again.
        else if (e.by === mara && !e.move.aimed && e.move.clip !== 'grab' && e.move.clip !== 'bowl') this.style(e.move.clip === 'thugAim' ? `shot ${mara.held?.kind}` : e.move.clip, clamp(2.5 + e.move.damage * 0.4, 0, 10));
        break;
      case 'parry':
      case 'evade':
        if (e.who === mara) this.add(FOCUS.reads);
        break;
      case 'deflect':
        if (e.who === mara && e.back) this.add(FOCUS.reads);
        break;
      case 'take':
        if (e.how === 'catch' || e.how === 'disarm') this.style(e.how, FOCUS.reads);
        break;
      case 'beat':
        if (e.beat.kind === 'release') this.style(this.fight.stunt.name ?? 'takedown', 10);
        break;
    }
  }

  private pay(cost: number) {
    this.value = Math.max(0, this.value - cost);
  }
  /** An aimed blow begins. */
  strike() {
    this.pay(FOCUS.blow);
  }
  /** An aimed shot or throw leaves her hand. Null when she is not aiming. */
  shoot(auto: boolean) {
    if (!this.on || !this.aim) return null;
    this.pay(auto ? FOCUS.burst : FOCUS.shot);
    return this.aim;
  }

  private place(foe: Foe, bone: BoneName, up: number): Spot {
    const { fighter: f } = foe, p = f.animator.rig.joints[bone].p, s = Math.sin(f.body.facing), c = Math.cos(f.body.facing);
    return { x: f.x + c * p.x + s * p.z, y: f.y + p.y + up, z: f.z - s * p.x + c * p.z };
  }
  /** All places on one man that can be aimed at. */
  parts(foe: Foe) {
    return PARTS.map(([part, bone, up]) => ({ part, ...this.place(foe, bone, up) }));
  }

  /** The part closest to the middle of the picture. */
  private pick(c: Command): Aim | null {
    const { fight } = this, { mara } = fight;
    const eye = c.eye ?? fight.spot(mara, 1.6), yaw = c.lookYaw ?? mara.body.facing, pitch = c.lookPitch ?? 0;
    let best: Aim | null = null, least = FOCUS.cone;
    for (const foe of fight.foes) {
      if (!foe.target || mara.toward(foe.fighter).distance > FOCUS.range || Math.abs(foe.fighter.y - mara.y) > 6 || !fight.guns.armoury.clear(mara, foe.fighter)) continue;
      for (const { part, x, y, z } of this.parts(foe)) {
        const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, flat = Math.hypot(dx, dz);
        const off = Math.hypot(angleDelta(yaw, Math.atan2(dx, dz)), angleDelta(pitch, Math.atan2(dy, flat)));
        // It holds on to what it has, so the mark does not flicker between two places.
        const score = off - (this.aim?.foe === foe ? (this.aim.part === part ? 0.03 : 0.01) : 0);
        if (score >= least) continue;
        least = score;
        best = { foe, part, x, y, z };
      }
    }
    return best;
  }

  tick(dt: number, c: Command) {
    const { fight } = this, { mara, parkour } = fight;
    const able = fight.active && ['free', 'attack', 'dodge', 'guard', 'parry', 'parkour'].includes(mara.state) && !fight.stunt.name;
    const busy = mara.state === 'attack' && !!mara.move!.aimed && !mara.struck;
    if (parkour.links > this.links && fight.alert) this.add(FOCUS.link);
    this.links = parkour.links;
    if (!this.on) {
      if (!c.focus || !able || this.value < FOCUS.least) return;
      this.aim = this.pick(c);
      if (!this.aim) return;
      this.on = true;
      fight.emit({ type: 'focus', who: mara, strength: 1, ...fight.spot(mara, 1.2) });
    }
    if (!busy) this.value = Math.max(0, this.value - FOCUS.drain * dt);
    if (!able || (!busy && (!c.focus || this.value <= 0))) return this.end();
    if (busy) return;
    this.aim = this.pick(c);
    if (this.aim) fight.target = this.aim.foe;
  }

  end() {
    if (!this.on) return;
    this.on = false;
    this.aim = null;
    this.fight.emit({ type: 'focus', who: this.fight.mara, strength: 0, ...this.fight.spot(this.fight.mara, 1.2) });
  }
}
