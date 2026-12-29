import { angleDelta, DEG, smooth } from '../core/math';
import { GROUPS, RAPIER, type World } from '../physics/physics';
import { DUETS, sampleTrack, type Beat, type Duet, type DuetName, type Place, type TrackKey } from './duets';
import type { Fight } from './fight';
import type { Fighter } from './fighter';
import { MOVES, type Move } from './moves';
import { Ragdoll } from './ragdoll';

const JOIN = 0.16;
const PLACES: Record<Place, DuetName> = { wall: 'wall', table: 'table', edge: 'ledge' };
/** Something near him that a finisher can use: which way it is, and how far. */
export interface Setting { name: DuetName; heading: number; distance: number }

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

  /** Free height over the floor in a direction, or how far a surface is. */
  private ahead(angle: number, height: number, reach: number) {
    const { thug } = this.fight;
    const hit = this.world.castRay(new RAPIER.Ray({ x: thug.x, y: thug.y + height, z: thug.z }, { x: Math.sin(angle), y: 0, z: Math.cos(angle) }), reach, true, undefined, GROUPS.ragdollQuery);
    return hit ? { distance: hit.timeOfImpact, collider: hit.collider } : null;
  }

  /** What stands around him: walls to run him into, tables to put him through, edges to kick him over. */
  places(): Setting[] {
    const { mara, thug, breakables } = this.fight, front = mara.toward(thug).angle, out: Setting[] = [];
    for (const place of ['table', 'edge', 'wall'] as const) {
      const name = PLACES[place], { at = 1 } = DUETS[name];
      let best: Setting | null = null, least = 9;
      // She cannot swing him round further than this without it looking odd.
      for (let k = 0; k <= 5; k++) for (const s of k ? [1, -1] : [1]) {
        const heading = front + s * k * 14 * DEG, distance = this.find(place, heading, breakables);
        if (distance === null) continue;
        const cost = k * 0.12 + Math.abs(distance - at);
        if (Math.abs(distance - at) > 0.75 || cost >= least) continue;
        least = cost;
        best = { name, heading, distance };
      }
      if (best) out.push(best);
    }
    return out;
  }
  private find(place: Place, a: number, breakables: Fight['breakables']) {
    const { thug } = this.fight;
    const low = this.ahead(a, 0.5, 2), high = this.ahead(a, 1.5, 2);
    if (place === 'table') {
      const table = low && !high && breakables?.list.find((f) => f.kind === 'table' && !f.broken && f.collider?.handle === low.collider.handle);
      return table ? low.distance : null;
    }
    if (place === 'wall') {
      // Flat and as high as he is, and nothing in front of it. The same on both sides of him.
      if (!high || !low || Math.abs(high.distance - low.distance) > 0.12) return null;
      const sides = [-0.22, 0.22].map((s) => this.ahead(a + s, 1.5, 2.2));
      return sides.every((h) => h && Math.abs(h.distance * Math.cos(0.22) - high.distance) < 0.1) ? high.distance : null;
    }
    if (this.fight.falls === null || this.ahead(a, 0.95, 2.6)) return null;
    for (let r = 0.5; r <= 2.3; r += 0.15) {
      const down = this.world.castRay(new RAPIER.Ray({ x: thug.x + Math.sin(a) * r, y: thug.y + 0.95, z: thug.z + Math.cos(a) * r }, { x: 0, y: -1, z: 0 }), 3.5, true, undefined, GROUPS.ragdollQuery);
      if (!down) return r;
    }
    return null;
  }
  /** The one she has not used for the longest time. */
  freshest(list: Setting[]) {
    return [...list].sort((a, b) => this.used.lastIndexOf(a.name) - this.used.lastIndexOf(b.name))[0];
  }

  start(name: DuetName, mirror: boolean, setting?: Setting) {
    const { mara, thug } = this.fight;
    this.partner = thug;
    const d = DUETS[name];
    this.used.push(name);
    if (this.used.length > 12) this.used.shift();
    Object.assign(this, { name, mirror, time: 0, next: 0, released: false, x: thug.x, z: thug.z, heading: setting?.heading ?? mara.toward(thug).angle });
    if (setting) {
      // Slid along, so the wall or the table is where the move expects it.
      const shift = setting.distance - d.at!;
      this.x += Math.sin(this.heading) * shift;
      this.z += Math.cos(this.heading) * shift;
    }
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

  /** The man it began with. Somebody else may become the target meanwhile. */
  private partner: Fighter | null = null;

  /** Sets where a body has to go this tick. Its controller still stops at walls. */
  drive(f: Fighter, dt: number) {
    const d = this.duet!;
    const at = this.place(d[f.name].track, this.time), o = this.offset[f.name];
    const k = 1 - smooth(this.time / (d.join ?? JOIN));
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
    const { mara } = this.fight, thug = this.partner!;
    // One of them was torn out of it, by a bullet for example. Then it is over for both.
    if (mara.state !== 'duet' || (!this.released && thug.state !== 'duet')) {
      this.name = null;
      for (const f of [mara, thug]) if (f.state === 'duet') f.free();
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
    const { mara } = this.fight, thug = this.partner!;
    const { angle } = mara.toward(thug);
    const joint = thug.animator.rig.joints[b.at].p, s = Math.sin(thug.body.facing), c = Math.cos(thug.body.facing);
    const at = {
      x: thug.x + c * joint.x + s * joint.z - Math.sin(angle) * 0.1,
      y: thug.y + joint.y + (b.at === 'head' ? 0.06 : 0),
      z: thug.z - s * joint.x + c * joint.z - Math.cos(angle) * 0.1,
    };
    if (b.kind === 'shot') this.fight.guns.showpiece(at);
    const last = b.kind === 'release';
    const floor = this.fight.floor(thug);
    const damage = Math.min(b.damage, thug.health - (last ? floor : floor + 1));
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
