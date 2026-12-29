import { GROUPS, RAPIER, type World } from '../physics/physics';

type P = { x: number; y: number; z: number };
/** Metres between places, room a body needs, how tall he is, what he walks over, and the steps he can take up and down. */
export const NAV = { step: 0.4, radius: 0.32, head: 1.78, knee: 0.3, up: 0.4, down: 1.3 } as const;
interface Table { at: readonly [number, number, number]; size?: readonly [number, number, number]; turn?: number; broken: boolean }
const AROUND = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]] as const;

/**
 * Where a person can stand in a level, and the way from there to one goal. Everybody goes to the
 * same goal, so one search from it serves the whole group. Floors above each other are kept apart.
 */
export class Nav {
  private readonly floors: Float32Array[] = [];
  private readonly first: Int32Array;
  readonly count: number;
  private readonly cell: Int32Array;
  private readonly height: Float32Array;
  private readonly cost: Float32Array;
  private readonly w: number;
  private readonly d: number;
  private goal = -1;
  /** The table that stands on each place, counted from 1. */
  private readonly under: Uint8Array;
  private tables: readonly Table[] = [];

  constructor(private readonly world: World, private readonly half: { x: number; z: number }, top: number) {
    this.w = Math.floor((half.x * 2) / NAV.step);
    this.d = Math.floor((half.z * 2) / NAV.step);
    this.first = new Int32Array(this.w * this.d + 1);
    let n = 0;
    for (let i = 0; i < this.w * this.d; i++) {
      this.first[i] = n;
      const list = this.stand(this.x(i), this.z(i), top);
      this.floors.push(Float32Array.from(list));
      n += list.length;
    }
    this.first[this.w * this.d] = n;
    this.count = n;
    this.cell = new Int32Array(n);
    this.under = new Uint8Array(n);
    this.height = new Float32Array(n);
    this.cost = new Float32Array(n).fill(Infinity);
    this.floors.forEach((list, i) => list.forEach((y, k) => {
      this.cell[this.first[i] + k] = i;
      this.height[this.first[i] + k] = y;
    }));
  }

  /** Tables are walked round until they break. */
  furnish(tables: readonly Table[]) {
    this.tables = tables;
    tables.forEach((t, k) => {
      for (let n = 0; n < this.count; n++) {
        const c = this.cell[n];
        const dx = this.x(c) - t.at[0], dz = this.z(c) - t.at[2], a = ((t.turn ?? 0) * Math.PI) / 180;
        if (Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < t.size![0] / 2 + 0.28 && Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < t.size![2] / 2 + 0.28 && Math.abs(this.height[n] - t.at[1]) < 0.6) this.under[n] = k + 1;
      }
    });
  }

  private x(i: number) {
    return ((i % this.w) + 0.5) * NAV.step - this.half.x;
  }
  private z(i: number) {
    return (Math.floor(i / this.w) + 0.5) * NAV.step - this.half.z;
  }

  /** Heights at which somebody can stand here, from the top down. */
  private stand(x: number, z: number, top: number) {
    const out: number[] = [];
    const body = new RAPIER.Capsule((NAV.head - NAV.knee) / 2 - NAV.radius, NAV.radius);
    for (let y = top, tries = 0; tries < 12 && y > -0.05; tries++) {
      const hit = this.world.castRayAndGetNormal(new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), y + 0.5, false, undefined, GROUPS.ragdollQuery);
      if (!hit) break;
      const at = y - hit.timeOfImpact;
      // From inside a solid the ray meets its underside first.
      if (hit.normal.y > 0.66 && !this.world.intersectionWithShape({ x, y: at + (NAV.head + NAV.knee) / 2, z }, { x: 0, y: 0, z: 0, w: 1 }, body, undefined, GROUPS.ragdollQuery)) out.push(at);
      y = at - 0.01;
    }
    return out;
  }

  /** The place nearest to a point, on about its height. `linked` leaves out places without a way to the goal. */
  at(p: P, reach = 1.2, linked = false): number {
    const cx = Math.floor((p.x + this.half.x) / NAV.step), cz = Math.floor((p.z + this.half.z) / NAV.step), r = Math.ceil(reach / NAV.step);
    let best = -1, least = Infinity;
    for (let j = cz - r; j <= cz + r; j++) for (let i = cx - r; i <= cx + r; i++) {
      if (i < 0 || j < 0 || i >= this.w || j >= this.d) continue;
      const c = j * this.w + i;
      for (let n = this.first[c]; n < this.first[c + 1]; n++) {
        const far = Math.hypot(this.x(c) - p.x, this.z(c) - p.z) + Math.abs(this.height[n] - p.y) * 2.5;
        if (far < least && far < reach + 0.6 && (!linked || this.cost[n] < Infinity)) {
          least = far;
          best = n;
        }
      }
    }
    return best;
  }
  spot(n: number): P {
    return { x: this.x(this.cell[n]), y: this.height[n], z: this.z(this.cell[n]) };
  }

  private main: Uint8Array | null = null;
  /** Remembers every place from which this point can be reached. The rest are holes and roofs nobody walks off. */
  home(p: P) {
    if (this.main) return;
    this.aim(p);
    this.main = Uint8Array.from(this.cost, (c) => (c < Infinity ? 1 : 0));
  }
  /** Null while somebody here can walk to everybody else. Otherwise the nearest place where he can. */
  rescue(p: P): P | null {
    if (!this.main) return null;
    const here = this.at(p, 0.9);
    if (here >= 0 && this.main[here]) return null;
    let best = -1, least = 7;
    for (let n = 0; n < this.count; n++) {
      if (!this.main[n]) continue;
      const c = this.cell[n], far = Math.hypot(this.x(c) - p.x, this.z(c) - p.z) + Math.abs(this.height[n] - p.y) * 0.5;
      if (far < least) {
        least = far;
        best = n;
      }
    }
    return best < 0 ? null : this.spot(best);
  }

  /** Measures the way to a goal from everywhere. */
  aim(p: P) {
    const goal = this.at(p);
    if (goal < 0 || goal === this.goal) return;
    this.goal = goal;
    this.cost.fill(Infinity);
    this.cost[goal] = 0;
    // Steps cost 2 and 3, so three buckets stand in for a sorted queue.
    const rings: number[][] = [[goal], [], [], []];
    for (let c = 0, idle = 0; idle < 4; c++) {
      const ring = rings[c % 4];
      if (!ring.length) {
        idle++;
        continue;
      }
      idle = 0;
      rings[c % 4] = [];
      for (const n of ring) if (this.cost[n] === c) this.each(n, true, (m, step) => {
        if (c + step >= this.cost[m]) return;
        this.cost[m] = c + step;
        rings[(c + step) % 4].push(m);
      });
    }
  }

  /** Every place one step away. `back` looks for where somebody could have come from. */
  private each(n: number, back: boolean, visit: (m: number, step: number) => void) {
    const c = this.cell[n], x = c % this.w, z = Math.floor(c / this.w), y = this.height[n];
    let open = 0;
    AROUND.forEach(([dx, dz], k) => {
      const i = x + dx, j = z + dz;
      if (i < 0 || j < 0 || i >= this.w || j >= this.d) return;
      // Corners are not cut.
      if (k > 3 && !((open & (1 << (dx > 0 ? 0 : 2))) && (open & (1 << (dz > 0 ? 1 : 3))))) return;
      const o = j * this.w + i;
      for (let m = this.first[o]; m < this.first[o + 1]; m++) {
        const rise = back ? y - this.height[m] : this.height[m] - y;
        if (rise > NAV.up || rise < -NAV.down || (this.under[m] && !this.tables[this.under[m] - 1].broken)) continue;
        if (k < 4) open |= 1 << k;
        visit(m, k > 3 ? 3 : 2);
      }
    });
  }

  /** The direction to walk from here, or null when there is no way. */
  way(from: P): number | null {
    let n = this.at(from, 0.9);
    if (n < 0 || !Number.isFinite(this.cost[n])) return null;
    for (let k = 0; k < 3; k++) {
      let best = n;
      this.each(n, false, (m) => {
        if (this.cost[m] < this.cost[best]) best = m;
      });
      // Nobody cuts across the side of a stair. He goes to its foot first, and then up.
      if (k && this.height[best] - this.height[n] > 0.12) break;
      n = best;
    }
    const to = this.spot(n);
    return Math.hypot(to.x - from.x, to.z - from.z) < 0.1 ? null : Math.atan2(to.x - from.x, to.z - from.z);
  }
  /** Metres to the goal on foot. Infinity when there is no way. */
  distance(from: P) {
    const n = this.at(from, 0.9);
    return n < 0 ? Infinity : (this.cost[n] / 2) * NAV.step;
  }
  /** Square metres of floor from which the goal can be reached. */
  get area() {
    return this.cost.reduce((s, c) => s + (Number.isFinite(c) ? 1 : 0), 0) * NAV.step * NAV.step;
  }
}
