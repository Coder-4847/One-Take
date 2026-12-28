import { angleDelta, smooth } from '../core/math';
import { GROUPS, RAPIER, type World } from '../physics/physics';
import { DUETS, sampleTrack, type Beat, type Duet, type DuetName, type TrackKey } from './duets';
import type { Fight } from './fight';
import type { Fighter } from './fighter';
import { MOVES, type Move } from './moves';
import { Ragdoll } from './ragdoll';

const JOIN = 0.16;

/** Plays a planned move with both bodies in step: takedowns and finishers. */
export class Stunt {
  name: DuetName | null = null;
  time = 0;
  released = false;
  /** Left and right swapped, when the other side has more room. */
  mirror = false;
  /** The direction she looked at the start. */
  heading = 0;
  private x = 0;
  private z = 0;
  private next = 0;
  private readonly offset = { mara: { x: 0, z: 0, facing: 0 }, thug: { x: 0, z: 0, facing: 0 } };
  private readonly used: DuetName[] = [];

  constructor(
    private readonly fight: Fight,
    private readonly world: World,
  ) {}

  get duet(): Duet | null {
    return this.name ? DUETS[this.name] : null;
  }

  reset() {
    this.name = null;
    this.used.length = 0;
  }

  /** The one from this list seen least recently that fits here. */
  pick(names: DuetName[]) {
    const fresh = [...names].sort((a, b) => this.used.lastIndexOf(a) - this.used.lastIndexOf(b));
    for (const n of fresh) for (const mirror of DUETS[n].gun || DUETS[n].armed ? [false] : [false, true]) if (this.fits(n, mirror)) return { name: n, mirror };
    return { name: fresh[fresh.length - 1], mirror: false };
  }

  private fits(name: DuetName, mirror: boolean) {
    const { mara, thug } = this.fight;
    const heading = mara.toward(thug).angle, y = thug.y + 0.9;
    const d = DUETS[name];
    const points = [...d.mara.track, ...d.thug.track];
    // Where he is thrown counts too.
    const fling = d.beats.find((b) => b.fling)?.fling;
    if (fling) {
      const end = d.thug.track[d.thug.track.length - 1];
      points.push([0, end[1] + fling[0] * 0.25, end[2] + fling[2] * 0.25, 0]);
    }
    for (const [, px, pz] of points) {
      const x = mirror ? -px : px, length = Math.hypot(x, pz);
      if (length < 0.1) continue;
      const w = { x: Math.cos(heading) * x + Math.sin(heading) * pz, z: -Math.sin(heading) * x + Math.cos(heading) * pz };
      const reach = length + 0.35;
      if (this.world.castRay(new RAPIER.Ray({ x: thug.x, y, z: thug.z }, { x: w.x / length, y: 0, z: w.z / length }), reach, true, undefined, GROUPS.groundQuery)) return false;
    }
    return true;
  }

  start(name: DuetName, mirror: boolean) {
    const { mara, thug } = this.fight;
    const d = DUETS[name];
    this.used.push(name);
    if (this.used.length > 12) this.used.shift();
    Object.assign(this, { name, mirror, time: 0, next: 0, released: false, x: thug.x, z: thug.z, heading: mara.toward(thug).angle });
    for (const [f, part] of [[mara, d.mara], [thug, d.thug]] as const) {
      f.enter('duet', part.clip, { mirror, fade: 0.05 });
      f.posture = 0;
      f.streak = 0;
      f.aiming = 0;
      f.slide.x = f.slide.z = 0;
      const at = this.place(part.track, 0), o = this.offset[f.name];
      o.x = f.x - at.x;
      o.z = f.z - at.z;
      o.facing = angleDelta(at.facing, f.body.facing);
    }
  }

  private place(track: TrackKey[], t: number) {
    const p = sampleTrack(track, t);
    if (this.mirror) {
      p.x = -p.x;
      p.facing = -p.facing;
    }
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    return { x: this.x + c * p.x + s * p.z, z: this.z - s * p.x + c * p.z, facing: this.heading + p.facing };
  }

  /** Sets where a body has to go this tick. Its controller still stops at walls. */
  drive(f: Fighter, dt: number) {
    const d = this.duet!;
    const at = this.place(d[f.name].track, this.time), o = this.offset[f.name];
    const k = 1 - smooth(this.time / JOIN);
    const vx = (at.x + o.x * k - f.x) / dt, vz = (at.z + o.z * k - f.z) / dt;
    const limit = Math.min(1, 14 / (Math.hypot(vx, vz) || 1));
    f.intent.sprint = false;
    f.intent.drive = { x: vx * limit, z: vz * limit };
    f.intent.face = at.facing + o.facing * k;
    f.intent.faceHalfLife = 1e-4;
  }

  tick(dt: number) {
    const d = this.duet;
    if (!d) return;
    const { mara, thug } = this.fight;
    if (mara.state !== 'duet') {
      // Only possible after he has left her hands.
      this.name = null;
      if (thug.state === 'duet') thug.free();
      return;
    }
    this.time += dt;
    while (this.next < d.beats.length && this.time >= d.beats[this.next].t) this.play(d, d.beats[this.next++]);
    if (this.name && this.time >= mara.moment('free')) {
      this.name = null;
      mara.free();
    }
  }

  private play(d: Duet, b: Beat) {
    const { mara, thug } = this.fight;
    const { angle } = mara.toward(thug);
    const joint = thug.animator.rig.joints[b.at].p, s = Math.sin(thug.body.facing), c = Math.cos(thug.body.facing);
    const at = {
      x: thug.x + c * joint.x + s * joint.z - Math.sin(angle) * 0.1,
      y: thug.y + joint.y + (b.at === 'head' ? 0.06 : 0),
      z: thug.z - s * joint.x + c * joint.z - Math.cos(angle) * 0.1,
    };
    if (b.kind === 'shot') this.fight.guns.showpiece(at);
    const last = b.kind === 'release';
    const damage = last ? b.damage : Math.min(b.damage, thug.health - 1);
    if (damage > 0) thug.health = Math.max(0, thug.health - damage);
    const ko = last && (d.finisher || thug.health <= 0);
    if (ko) thug.health = 0;
    const move: Move = { ...MOVES.grab, damage: Math.min(b.damage, 24), stop: b.stop, heavy: true, height: b.at === 'head' ? 'high' : 'mid', lift: b.fling?.[1] ?? 0, armed: d.armed };
    // Letting go without a blow makes no sound of its own. The floor does that.
    if (b.kind !== 'shot' && (b.limb || (!last && b.damage > 4) || (last && d.armed && b.stop > 0.1))) this.fight.emit({ type: 'hit', who: thug, by: mara, move: { ...move, effect: undefined }, angle, counter: false, ko, ...at });
    this.fight.emit({ type: 'beat', who: thug, beat: b, ko, finisher: d.finisher, ...at });
    if (!last) {
      if (damage > 0) thug.animator.flinch(b.at.endsWith('L') ? 0.4 : -0.4, b.at === 'head' ? -0.9 : 0.6, 0.55);
      return;
    }

    this.released = true;
    const [fx, up, fz] = b.fling!;
    const x = this.mirror ? -fx : fx, hs = Math.sin(this.heading), hc = Math.cos(this.heading);
    const v = this.fight.atFriend(thug, { x: hc * x + hs * fz, y: up, z: -hs * x + hc * fz });
    thug.enter('down', null);
    this.fight.guns.pop(thug);
    const r = (thug.ragdoll = new Ragdoll(thug.animator.rig, this.world, v, thug.animator.momentum));
    const flat = Math.hypot(v.x, v.z) || 1;
    if (b.spin) r.spin(v.x / flat, v.z / flat, b.spin);
    r.onSlam = (speed, p) => this.fight.emit({ type: 'slam', who: thug, strength: speed, x: p.x, y: p.y, z: p.z });
    if (ko) this.fight.countKnockout(mara, thug);
  }
}
