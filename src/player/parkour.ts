import type { Contact } from '../anim/contact';
import type { Fighter } from '../combat/fighter';
import { angleDelta, clamp, damp, lerp, lerpAngle, smooth } from '../core/math';
import { GROUPS, RAPIER, type World } from '../physics/physics';
import { BODY } from './movementConfig';
import { PARKOUR } from './parkourConfig';

export type ParkourKind = 'vault' | 'mount' | 'climb' | 'runup' | 'hang' | 'slide' | 'wallrun' | 'walljump' | 'zip' | 'roll';
export interface P3 { x: number; y: number; z: number }
export interface ZipLine { from: [number, number, number]; to: [number, number, number] }
export interface ParkourInput {
  x: number;
  z: number;
  sprint: boolean;
  /** Pressed on this tick. */
  jump?: boolean;
  slide?: boolean;
  grab?: boolean;
  slideHeld?: boolean;
  /** An opponent is within arm's length, so nothing starts by itself. */
  busy?: boolean;
}

interface Wall { x: number; z: number; nx: number; nz: number; distance: number }
/** `top` is the height of the walkable surface, `depth` how far it goes on before it drops. */
interface Ledge extends Wall { top: number; depth: number; beyond: number | null }
interface Leg { to: P3; time: number; clip: string; from?: P3; arc?: number; ease?: 'in' | 'out' | 'both' | 'none'; grip?: boolean; plant?: number; fade?: number }

const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
/** Height of the hands above the feet when she hangs. */
const HANG = 1.98;
const OUT = 0.36;

/**
 * Reads the world in front of her and turns it into moves. Short moves follow a planned path at the
 * speed she arrives with. Slides, wall runs, rolls and zip lines are steered every tick.
 */
export class Parkour {
  kind: ParkourKind | null = null;
  /** Whole-body tilt in radians: away from the wall during a wall run. */
  roll = 0;
  contacts: Contact[] = [];
  /** Moves linked in the current run, and the best so far. */
  links = 0;
  best = 0;
  onMove: (kind: ParkourKind, at: P3, links: number) => void = () => {};

  private time = 0;
  private legs: Leg[] = [];
  private leg = 0;
  private legTime = 0;
  private start: P3 = { x: 0, y: 0, z: 0 };
  private facing = 0;
  private turnFrom = 0;
  private exit = { x: 0, y: 0, z: 0 };
  private wall: Ledge | Wall | null = null;
  private speed = 0;
  private fall = 0;
  private along = 0;
  private side = 1;
  /** Vaults take turns, left hand then right. */
  private swap = true;
  private line: ZipLine | null = null;
  private wantJump = 0;
  private sinceLink = 9;
  /** The wall she last ran on. She has to touch something else before she can use it again. */
  private used: { nx: number; nz: number } | null = null;
  private airborne = 0;
  private wait = 0;
  private readonly capsule = new RAPIER.Capsule(0.4, BODY.radius - 0.04);

  constructor(private readonly world: World, private readonly me: Fighter, private readonly zips: readonly ZipLine[] = []) {}

  get active() {
    return this.kind !== null;
  }
  /** Her right arm is free for a gun. */
  get handFree() {
    return this.kind === 'slide' || this.kind === 'wallrun' || this.kind === 'zip';
  }
  /** Blows pass over or behind her. */
  get safe() {
    return this.kind !== null && this.kind !== 'hang';
  }
  get boost() {
    return 1 + Math.min(this.links, PARKOUR.linkMax) * PARKOUR.linkSpeed;
  }

  reset() {
    this.kind = null;
    this.contacts = [];
    this.links = this.best = this.roll = this.wantJump = this.airborne = this.wait = 0;
    this.sinceLink = 9;
    this.used = null;
    this.me.body.crouch(false);
  }

  /** Something else took over: a hit, an attack, a fall. */
  cancel() {
    if (!this.kind) return;
    this.kind = null;
    this.contacts = [];
    this.me.body.crouch(false);
  }

  /** Runs once per tick before she moves. Returns true while a move is in charge of her body. */
  tick(dt: number, c: ParkourInput): boolean {
    const { me } = this, { body } = me;
    if (this.kind && me.state !== 'parkour') this.cancel();
    this.wantJump = c.jump ? PARKOUR.early : Math.max(0, this.wantJump - dt);
    this.wait = Math.max(0, this.wait - dt);
    this.airborne = body.grounded ? 0 : this.airborne + dt;
    if (body.grounded && !this.kind) this.used = null;
    this.sinceLink = this.kind ? 0 : this.sinceLink + dt;
    if (this.sinceLink > PARKOUR.linkTime || (!this.kind && body.grounded && body.speed < 1.5 && this.sinceLink > 0.5)) this.links = 0;
    if (!this.kind) {
      this.roll = 0;
      if (me.state === 'free') this.look(c);
      if (!this.kind) {
        // Nothing here to use, so it is a plain jump. A little early is fine, the body remembers it.
        if (c.jump && me.state === 'free') body.queueJump();
        return false;
      }
    }
    this.time += dt;
    this.contacts = [];
    if (this.legs.length) this.follow(dt, c);
    else if (this.kind === 'slide') this.slide(dt, c);
    else if (this.kind === 'wallrun') this.wallRun(dt, c);
    else if (this.kind === 'zip') this.zip(dt, c);
    else if (this.kind === 'roll') this.rolling(dt, c);
    else if (this.kind === 'hang') this.hanging(dt, c);
    return true;
  }

  // ---- choosing

  private look(c: ParkourInput) {
    const { me } = this, { body } = me, { velocity: v } = body;
    const amount = Math.hypot(c.x, c.z);
    const speed = body.speed;
    if (c.grab || (!body.grounded && this.airborne > 0.12 && this.wait <= 0)) {
      const zip = this.nearZip(c.grab ? 1.5 : 0.85);
      if (zip) return this.startZip(zip.line, zip.t);
    }
    if (amount < 0.3) return;
    const dir = { x: c.x / amount, z: c.z / amount };
    const jump = this.wantJump > 0;

    if (body.grounded) {
      if (c.slide && speed > 3.6) return this.startSlide(dir);
      const auto = c.sprint && speed > 5.2 && !c.busy;
      if (!auto && !jump) return;
      const reach = jump ? 0.75 + speed * 0.17 : 0.55 + speed * 0.1;
      const wall = this.ahead(dir, reach, [0.45, 0.95]);
      if (wall) {
        const facingIt = -(wall.nx * dir.x + wall.nz * dir.z);
        const ledge = facingIt > 0.45 ? this.ledge(wall, me.y + (jump ? PARKOUR.runUpHeight : PARKOUR.vaultHeight)) : null;
        const h = ledge ? ledge.top - me.y : 99;
        if (ledge && h > 0.36 && h <= PARKOUR.vaultHeight) return this.over(ledge, dir);
        if (ledge && jump && facingIt > 0.6 && h <= PARKOUR.runUpHeight && !c.busy) return this.climb(ledge);
      } else if (auto) {
        // Something hangs at head height with room underneath.
        const high = this.ahead(dir, 0.7 + speed * 0.12, [1.25, 1.6]);
        if (high && this.gap(dir, high.distance)) return this.startSlide(dir);
      }
      return;
    }

    // In the air.
    if (this.airborne < 0.04 && v.y > 4) return;
    const front = this.ahead(dir, 0.62, [0.3, 0.9, 1.5, 1.95]);
    if (front && v.y < 4.5 && this.wait <= 0) {
      const facingIt = -(front.nx * dir.x + front.nz * dir.z);
      const ledge = facingIt > 0.55 ? this.ledge(front, me.y + HANG + 0.32) : null;
      const h = ledge ? ledge.top - me.y : 0;
      // Just short of the edge she still gets over it.
      if (ledge && h > 0.25 && h <= 1.25) return this.over(ledge, dir, true);
      if (ledge && h > 1.25) return this.climb(ledge);
    }
    if (speed > 3.6 && this.airborne > 0.05) {
      for (const s of [1, -1]) {
        const vx = v.x / speed, vz = v.z / speed;
        // Her left is +x when she faces +z.
        const out = { x: vz * s * 0.94 + vx * 0.34, z: -vx * s * 0.94 + vz * 0.34 };
        const wall = this.ahead(out, 0.86, [0.5, 1.5]);
        if (!wall || !this.tall(wall)) continue;
        const into = wall.nx * vx + wall.nz * vz;
        if (into < -0.86 || into > 0.3 || wall.nx * dir.x + wall.nz * dir.z > 0.45) continue;
        if (this.used && this.used.nx * wall.nx + this.used.nz * wall.nz > 0.85) continue;
        return this.startWallRun(wall, s);
      }
    }
    if (jump && front && this.tall(front)) return this.wallJump(front, null);
  }

  /** The nearest upright surface in a direction, felt out at several heights. */
  private ahead(dir: { x: number; z: number }, reach: number, heights: readonly number[], from: P3 = this.me): Wall | null {
    let best: Wall | null = null;
    for (const h of heights) {
      const hit = this.world.castRayAndGetNormal(new RAPIER.Ray({ x: from.x, y: from.y + h, z: from.z }, { x: dir.x, y: 0, z: dir.z }), reach + BODY.radius, true, undefined, GROUPS.cameraQuery);
      if (!hit || hit.timeOfImpact < 1e-3 || Math.abs(hit.normal.y) > 0.3) continue;
      const flat = Math.hypot(hit.normal.x, hit.normal.z);
      if (!best || hit.timeOfImpact < best.distance) best = { x: from.x + dir.x * hit.timeOfImpact, z: from.z + dir.z * hit.timeOfImpact, nx: hit.normal.x / flat, nz: hit.normal.z / flat, distance: hit.timeOfImpact };
    }
    return best;
  }

  private down(x: number, y: number, z: number, reach: number) {
    const hit = this.world.castRayAndGetNormal(new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), reach, true, undefined, GROUPS.cameraQuery);
    return hit && hit.timeOfImpact > 1e-3 && hit.normal.y > 0.8 ? y - hit.timeOfImpact : null;
  }

  /** The top of a wall, if there is one she can stand on or go over below `limit`. */
  private ledge(w: Wall, limit: number): Ledge | null {
    const at = (d: number) => ({ x: w.x - w.nx * d, z: w.z - w.nz * d });
    const p = at(0.14), top = this.down(p.x, limit + 0.12, p.z, limit + 0.12 - this.me.y);
    if (top === null) return null;
    let depth = 3, beyond: number | null = null;
    for (let d = 0.3; d < 2; d += 0.15) {
      const q = at(d), y = this.down(q.x, top + 0.5, q.z, 6);
      if (y === null || y < top - 0.3) {
        depth = d;
        const land = at(d + 0.5);
        beyond = this.down(land.x, top + 0.5, land.z, 6);
        break;
      }
    }
    return { ...w, top, depth, beyond };
  }

  private free(x: number, y: number, z: number) {
    return !this.world.intersectionWithShape({ x, y: y + 0.95, z }, UPRIGHT, this.capsule, undefined, GROUPS.cameraQuery);
  }

  /** High enough to run along: still wall a good way above her head. */
  private tall(w: Wall) {
    const { me } = this;
    return !!this.world.castRay(new RAPIER.Ray({ x: w.x + w.nx * 0.3, y: me.y + 2.5, z: w.z + w.nz * 0.3 }, { x: -w.nx, y: 0, z: -w.nz }), 0.6, true, undefined, GROUPS.cameraQuery);
  }

  /** Room to slide through below something. */
  private gap(dir: { x: number; z: number }, distance: number) {
    const { me } = this;
    for (const h of [0.3, 0.62, 0.86]) if (this.world.castRay(new RAPIER.Ray({ x: me.x, y: me.y + h, z: me.z }, { x: dir.x, y: 0, z: dir.z }), distance + 1.6, true, undefined, GROUPS.cameraQuery)) return false;
    return true;
  }

  /** The wall may be hidden behind a pipe or a sill, so her facing is what counts when she passes along it. */
  private begin(kind: ParkourKind, clip: string, o: { mirror?: boolean; fade?: number } = {}) {
    const fresh = this.kind !== kind;
    this.kind = kind;
    this.time = this.leg = this.legTime = 0;
    this.legs = [];
    this.wantJump = 0;
    this.me.enter('parkour', clip, o);
    if (fresh && kind !== 'hang') {
      this.links++;
      this.best = Math.max(this.best, this.links);
      this.onMove(kind, { x: this.me.x, y: this.me.y, z: this.me.z }, this.links);
    }
  }

  /** Hands her back to ordinary movement. */
  private end(x: number, y: number, z: number, grounded = false) {
    const { me } = this, { body } = me;
    this.kind = null;
    this.contacts = [];
    this.legs = [];
    this.roll = 0;
    body.crouch(false);
    if (!grounded) body.launch(x, y, z);
    me.free();
  }

  // ---- planned paths

  private plan(kind: ParkourKind, legs: Leg[], facing: number, exit: P3, mirror = false) {
    this.begin(kind, legs[0].clip, { mirror, fade: legs[0].fade ?? 0.07 });
    this.legs = legs;
    this.start = { x: this.me.x, y: this.me.y, z: this.me.z };
    this.turnFrom = this.me.body.facing;
    this.facing = facing;
    this.exit = exit;
  }

  private follow(dt: number, c: ParkourInput) {
    const { me } = this, leg = this.legs[this.leg];
    this.legTime += dt;
    const u = clamp(this.legTime / leg.time, 0, 1);
    const k = leg.ease === 'in' ? u * u * (1.6 - 0.6 * u) : leg.ease === 'out' ? 1 - (1 - u) * (1 - u) * (1 + 0.4 * u) : leg.ease === 'both' ? smooth(u) : u;
    const a = this.start, b = leg.to;
    const facing = lerpAngle(this.turnFrom, this.facing, smooth(clamp(this.time / 0.14, 0, 1)));
    me.body.carry(dt, lerp(a.x, b.x, k), lerp(a.y, b.y, k) + (leg.arc ?? 0) * 4 * u * (1 - u), lerp(a.z, b.z, k), facing);
    if (me.action) me.action.time = u * me.duration;
    if (leg.grip) this.holdLedge(this.leg === this.legs.length - 1 ? 1 - smooth(clamp((u - 0.45) / 0.3, 0, 1)) : smooth(clamp(u / 0.6, 0, 1)));
    if (leg.plant) {
      // One hand on top, from just before she is over it until just after.
      const w = this.wall as Ledge, s = me.action?.mirror ? -1 : 1, d = Math.min(w.depth * 0.5, 0.35);
      const weight = smooth(clamp((u - leg.plant + 0.34) / 0.16, 0, 1)) * (1 - smooth(clamp((u - leg.plant - 0.08) / 0.16, 0, 1)));
      this.contacts.push({ limb: s > 0 ? 'handL' : 'handR', x: w.x - w.nx * d - w.nz * 0.3 * s, y: w.top + 0.04, z: w.z - w.nz * d + w.nx * 0.3 * s, weight, grip: true });
    }
    if (u < 1) return;
    this.start = { ...b };
    this.legTime = 0;
    this.leg++;
    const next = this.legs[this.leg];
    if (!next) {
      const { exit } = this;
      return this.end(exit.x, exit.y, exit.z);
    }
    // At the edge she waits for you, unless you are already pushing on.
    if (this.kind === 'climb' && next.clip === 'pullup' && !this.toward(c)) return this.startHang();
    me.enter('parkour', next.clip, { fade: next.fade ?? 0.06 });
  }

  private toward(c: ParkourInput) {
    const w = this.wall!;
    return -(w.nx * c.x + w.nz * c.z) > 0.3;
  }

  private holdLedge(weight: number) {
    const w = this.wall as Ledge;
    for (const [limb, s] of [['handL', 1], ['handR', -1]] as const) {
      // Her left is to the right of the wall's normal.
      this.contacts.push({ limb, x: w.x - w.nx * 0.05 - w.nz * 0.2 * s, y: w.top + 0.03, z: w.z - w.nz * 0.05 + w.nx * 0.2 * s, weight, grip: true });
    }
  }

  /** Over it when it is narrow, onto it when it is not. */
  private over(l: Ledge, dir: { x: number; z: number }, late = false) {
    const { me } = this, speed = clamp(me.body.speed, 5, 9);
    // Straight over, but bent a little toward where she was going.
    let x = -l.nx * 0.75 + dir.x * 0.25, z = -l.nz * 0.75 + dir.z * 0.25;
    const n = Math.hypot(x, z);
    x /= n;
    z /= n;
    const facing = Math.atan2(x, z), rise = l.top - me.y;
    this.wall = l;
    const near = l.distance;
    if (l.depth <= PARKOUR.vaultDepth && !late) {
      const far = near + l.depth + 0.42, low = l.beyond === null ? -9 : l.beyond - me.y;
      const to = { x: me.x + x * far, z: me.z + z * far };
      const level = low > -0.6 && low < 0.5;
      if (this.free(to.x, Math.max(level ? l.beyond! : l.top - 0.2, me.y), to.z)) {
        const mid = near + l.depth * 0.5, over = Math.max(0.12, rise - 0.42);
        const time = clamp(far / (speed * 1.02), 0.3, 0.72);
        const end = level ? l.beyond! : l.top - 0.35;
        const legs: Leg[] = [
          { to: { x: to.x, y: end, z: to.z }, time, clip: rise < 0.75 ? 'hurdle' : 'vault', plant: rise < 0.75 ? undefined : mid / far, arc: Math.max(0.1, me.y + over + 0.06 - lerp(me.y, end, mid / far)), fade: 0.05 },
        ];
        const keep = far / time;
        return this.plan('vault', legs, facing, { x: x * keep, y: level ? 0 : -0.8, z: z * keep }, (this.swap = !this.swap));
      }
    }
    const inside = near + Math.min(0.42, l.depth * 0.6);
    const to = { x: me.x + x * inside, y: l.top, z: me.z + z * inside };
    if (!this.free(to.x, to.y, to.z)) return;
    const keep = Math.min(speed, 6);
    this.plan('mount', [{ to, time: clamp(0.2 + rise * 0.14, 0.24, 0.42), clip: 'mount', ease: 'out', fade: 0.05 }], facing, { x: x * keep, y: 0, z: z * keep });
  }

  private climb(l: Ledge) {
    const { me } = this;
    const facing = Math.atan2(-l.nx, -l.nz);
    const on = { x: l.x - l.nx * 0.42, y: l.top, z: l.z - l.nz * 0.42 };
    if (!this.free(on.x, on.y, on.z)) return;
    this.wall = l;
    const hang = { x: l.x + l.nx * OUT, y: Math.max(l.top - HANG, Math.min(me.y + 0.12, l.top - 1.2)), z: l.z + l.nz * OUT };
    const legs: Leg[] = [];
    const h = l.top - me.y;
    if (me.body.grounded && h > PARKOUR.climbHeight) {
      const foot = { x: l.x + l.nx * 0.46, y: me.y + 0.45, z: l.z + l.nz * 0.46 };
      const reach = Math.max(Math.hypot(foot.x - me.x, foot.z - me.z), 0.2);
      legs.push({ to: foot, time: clamp(reach / 7, 0.08, 0.22), clip: 'runup', fade: 0.08 });
      legs.push({ to: hang, time: 0.16 + (hang.y - foot.y) * 0.13, clip: 'runup2', ease: 'out', grip: false });
    } else {
      const d = Math.hypot(hang.x - me.x, hang.y - me.y, hang.z - me.z);
      legs.push({ to: hang, time: clamp(d / 7.5, 0.1, 0.32), clip: 'grabledge', ease: 'out', grip: true, fade: 0.07 });
    }
    const pull = clamp(0.34 + (l.top - hang.y - 1.2) * 0.16, 0.34, 0.5);
    legs.push({ to: { x: l.x + l.nx * (OUT - 0.04), y: l.top - 0.42, z: l.z + l.nz * (OUT - 0.04) }, time: pull * 0.62, clip: 'pullup', ease: 'in', grip: true });
    legs.push({ to: on, time: pull * 0.62, clip: 'pullup2', ease: 'out', grip: true, fade: 0.05 });
    const speed = 3.6;
    this.plan(h > PARKOUR.climbHeight && me.body.grounded ? 'runup' : 'climb', legs, facing, { x: -l.nx * speed, y: 0, z: -l.nz * speed });
  }

  private startHang() {
    this.begin('hang', 'hang', { fade: 0.1 });
  }
  private hanging(dt: number, c: ParkourInput) {
    const { me } = this, l = this.wall as Ledge, { current } = me.body;
    me.body.carry(dt, current.x, current.y, current.z, Math.atan2(-l.nx, -l.nz));
    this.holdLedge(1);
    if (this.time < 0.12) return;
    if (this.toward(c) || this.wantJump > 0) {
      const away = l.nx * c.x + l.nz * c.z > 0.4;
      if (away) return this.wallJump(l, null);
      const saved = this.links;
      this.climb(l);
      this.links = saved;
      return;
    }
    if (l.nx * c.x + l.nz * c.z > 0.5 || c.slide) {
      this.wait = 0.4;
      this.end(l.nx * 1.2, -0.5, l.nz * 1.2);
    }
  }

  // ---- slide

  private startSlide(dir: { x: number; z: number }) {
    const { me } = this;
    this.begin('slide', 'slide', { fade: 0.08 });
    this.speed = Math.max(PARKOUR.slideSpeed, me.body.speed * 1.12);
    this.along = Math.atan2(dir.x, dir.z);
    me.body.crouch(true);
  }
  private roof() {
    const { me } = this;
    return !!this.world.castShape({ x: me.x, y: me.y + 0.5, z: me.z }, UPRIGHT, { x: 0, y: 1, z: 0 }, new RAPIER.Ball(0.27), 0, 1.0, true, undefined, GROUPS.cameraQuery);
  }
  private slide(dt: number, c: ParkourInput) {
    const { me } = this, amount = Math.hypot(c.x, c.z), roof = this.roof();
    if (amount > 0.3) this.along += clamp(angleDelta(this.along, Math.atan2(c.x, c.z)), -1.1 * dt, 1.1 * dt);
    this.speed = Math.max(this.speed - PARKOUR.slideDrag * dt, roof ? 4.2 : 0);
    Object.assign(me.intent, { x: 0, z: 0, sprint: false, faceHalfLife: 0.03, face: this.along, drive: { x: Math.sin(this.along) * this.speed, z: Math.cos(this.along) * this.speed } });
    const was = me.body.grounded;
    me.body.tick(dt, me.intent);
    // Over the edge of a roof she simply flies on.
    if (was && !me.body.grounded && !roof) return this.end(Math.sin(this.along) * this.speed, 0.5, Math.cos(this.along) * this.speed);
    if (roof) return;
    if (this.wantJump > 0 && this.time > 0.14) {
      this.end(me.body.velocity.x, 0, me.body.velocity.z, true);
      return me.body.queueJump();
    }
    const blocked = this.time > 0.1 && me.body.speed < this.speed * 0.4;
    if (blocked || this.speed < 4.6 || (this.time > PARKOUR.slideMin && !c.slideHeld) || (c.x * Math.sin(this.along) + c.z * Math.cos(this.along) < -0.3 && this.time > 0.2)) this.end(0, 0, 0, true);
  }

  // ---- walls

  private startWallRun(w: Wall, side: number) {
    const { me } = this, { velocity: v } = me.body;
    this.wall = w;
    this.side = side;
    // Along the wall, the way she is already going.
    const t = v.x * -w.nz + v.z * w.nx > 0 ? 1 : -1;
    this.along = Math.atan2(-w.nz * t, w.nx * t);
    this.speed = Math.max(PARKOUR.wallRunSpeed, me.body.speed);
    this.fall = Math.max(PARKOUR.wallRunLift, Math.min(v.y, 5));
    this.used = { nx: w.nx, nz: w.nz };
    this.begin('wallrun', 'wallrun', { mirror: side < 0, fade: 0.09 });
  }
  private wallRun(dt: number, c: ParkourInput) {
    const { me } = this;
    let w = this.wall!;
    const into = this.ahead({ x: -w.nx, z: -w.nz }, 0.75, [0.6, 1.3]);
    this.roll = damp(this.roll, this.side * 0.44, 0.05, dt);
    this.fall -= PARKOUR.wallRunGravity * dt;
    if (this.wantJump > 0 && this.time > 0.1) return this.wallJump(w, this.along);
    const fx = Math.sin(this.along), fz = Math.cos(this.along);
    const away = c.x * w.nx + c.z * w.nz > 0.75, stopped = this.time > 0.15 && Math.hypot(c.x, c.z) < 0.2;
    if (!into || this.time > PARKOUR.wallRunTime || away || stopped) return this.end(fx * this.speed + w.nx * 0.8, Math.max(this.fall, into ? -1 : 1.6), fz * this.speed + w.nz * 0.8);
    this.wall = w = into;
    // Pulled in until her feet touch, and no further.
    const pull = clamp((into.distance - 0.4) * 9, -2, 3);
    const landed = me.body.glide(dt, fx * this.speed - w.nx * pull, this.fall, fz * this.speed - w.nz * pull, this.along);
    if (landed) return this.end(0, 0, 0, true);
    if (me.body.speed < 2.5) {
      // The wall turned a corner. A ledge up there may still be in reach.
      this.wait = 0;
      return this.end(w.nx, this.fall, w.nz);
    }
    if (me.body.velocity.y > 0 || this.time > 0.2) {
      const front = this.ahead({ x: fx, z: fz }, 0.55, [0.3, 0.9, 1.5]);
      const l = front && this.ledge(front, me.y + HANG);
      if (l && l.top - me.y > 0.25) return l.top - me.y < 1.25 ? this.over(l, { x: fx, z: fz }, true) : this.climb(l);
    }
  }
  /** Kicks off a wall: straight back from a fall, or out and onward from a run. */
  private wallJump(w: Wall, along: number | null) {
    const { me } = this, c = PARKOUR;
    let x = w.nx * c.wallJumpOut, z = w.nz * c.wallJumpOut;
    if (along !== null) {
      x += Math.sin(along) * c.wallJumpAlong;
      z += Math.cos(along) * c.wallJumpAlong;
    }
    this.used = { nx: w.nx, nz: w.nz };
    this.wall = w;
    this.begin('walljump', 'walljump', { mirror: along !== null ? this.side < 0 : false, fade: 0.04 });
    this.kind = null;
    this.wait = 0.1;
    me.body.launch(x, c.wallJumpUp, z);
    me.body.facing = along === null ? Math.atan2(x, z) : lerpAngle(along, Math.atan2(x, z), 0.5);
    // The kick plays on while she flies like in any other jump.
    me.state = 'free';
    me.flourish = 0.34;
  }

  // ---- landing and lines

  /** Asked on every landing. A fast one with speed left turns into a roll. */
  landed(speed: number, c: { x: number; z: number }) {
    const { me } = this;
    if (speed < PARKOUR.rollFrom || me.state !== 'free' || Math.hypot(c.x, c.z) < 0.3) return false;
    this.begin('roll', 'roll', { fade: 0.05 });
    this.along = Math.atan2(c.x, c.z);
    this.speed = clamp(me.body.speed, PARKOUR.rollSpeed, 9);
    me.body.crouch(true);
    return true;
  }
  private rolling(dt: number, c: ParkourInput) {
    const { me } = this;
    if (Math.hypot(c.x, c.z) > 0.3) this.along += clamp(angleDelta(this.along, Math.atan2(c.x, c.z)), -3 * dt, 3 * dt);
    Object.assign(me.intent, { x: 0, z: 0, sprint: false, faceHalfLife: 0.03, face: this.along, drive: { x: Math.sin(this.along) * this.speed, z: Math.cos(this.along) * this.speed } });
    me.body.tick(dt, me.intent);
    if (this.time > me.duration - 0.06 && !this.roof()) this.end(me.body.velocity.x, -0.5, me.body.velocity.z, me.body.grounded);
  }

  /** The closest zip line her hands can reach, and how far along it that is. */
  nearZip(reach: number) {
    const { me } = this;
    let best: { line: ZipLine; t: number; distance: number } | null = null;
    for (const line of this.zips) {
      const [ax, ay, az] = line.from, dx = line.to[0] - ax, dy = line.to[1] - ay, dz = line.to[2] - az;
      const t = clamp(((me.x - ax) * dx + (me.y + 2 - ay) * dy + (me.z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
      const distance = Math.hypot(ax + dx * t - me.x, (ay + dy * t - me.y - 2.1) * 0.8, az + dz * t - me.z);
      if (t < 0.85 && distance < reach && (!best || distance < best.distance)) best = { line, t, distance };
    }
    return best;
  }
  private startZip(line: ZipLine, t: number) {
    const { me } = this, { velocity: v } = me.body;
    const dx = line.to[0] - line.from[0], dy = line.to[1] - line.from[1], dz = line.to[2] - line.from[2], n = Math.hypot(dx, dy, dz);
    this.begin('zip', 'zip', { fade: 0.12 });
    this.line = line;
    this.fall = t * n;
    this.speed = Math.max(PARKOUR.zipStart, (v.x * dx + v.z * dz) / n);
    this.start = { x: me.x, y: me.y, z: me.z };
  }
  private zip(dt: number, c: ParkourInput) {
    const { me } = this, { from, to } = this.line!;
    const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], n = Math.hypot(dx, dy, dz);
    this.speed = Math.min(PARKOUR.zipSpeed, this.speed + (PARKOUR.zipPull * -dy * dt) / n * 1.6);
    this.fall += this.speed * dt;
    const t = this.fall / n, facing = Math.atan2(dx, dz);
    const sway = Math.sin(this.time * 3.1) * 0.05 * Math.min(1, this.time);
    // The line sags under her, most in the middle.
    const p = { x: from[0] + dx * t, y: from[1] + dy * t - Math.sin(Math.PI * clamp(t, 0, 1)) * 0.5, z: from[2] + dz * t };
    const k = smooth(clamp(this.time / 0.2, 0, 1));
    me.body.carry(dt, lerp(this.start.x + (p.x - this.start.x) * k, p.x, k) + Math.cos(facing) * sway, lerp(this.start.y, p.y - HANG - 0.1, k), lerp(this.start.z + (p.z - this.start.z) * k, p.z, k) - Math.sin(facing) * sway, lerpAngle(me.body.facing, facing, 1 - Math.pow(2, -dt / 0.05)));
    this.roll = sway * -1.4;
    this.contacts.push({ limb: 'handL', x: p.x, y: p.y, z: p.z, weight: k, grip: true });
    if (t < 1 && !((this.wantJump > 0 || c.slide) && this.time > 0.25)) return;
    const hop = this.wantJump > 0 && t < 1;
    this.wait = 0.6;
    this.wantJump = 0;
    this.end((dx / n) * this.speed * 0.8, hop ? 5 : (dy / n) * this.speed * 0.5, (dz / n) * this.speed * 0.8);
  }
}
