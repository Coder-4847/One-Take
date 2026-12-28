import type { Bone, Group } from 'three/webgpu';
import { BONE_NAMES, type Rig } from '../anim/skeleton';
import type { FightEvent } from '../combat/fight';
import type { Fighter } from '../combat/fighter';
import { clamp } from '../core/math';

/** Something worth a picture. `weight` runs from 0 to 1, `foe` is the body it happened to. */
export interface FilmBeat {
  t: number;
  kind: 'hit' | 'ko' | 'finish' | 'shot' | 'parry' | 'move' | 'break' | 'hurt';
  weight: number;
  foe: number;
  /** For a finisher: when it began. */
  since?: number;
}
/** One picture: every visible body, weapon and loose box. Unchanged ones are shared with the picture before. */
export interface Frame {
  t: number;
  /** Root position and rotation, then the hips' position. Null when the body is not in the picture. */
  place: (Float32Array | null)[];
  bones: (Int16Array | null)[];
  weapons: Float32Array;
  props: Float32Array;
  /** The man she is dealing with. */
  foe: number;
}
/** Something that happened once: a sound, sparks, a table that breaks. `state` runs even when the film skips it. */
interface Cue { t: number; run: () => void; state: boolean }

const RATE = 1 / 62;
/** Longest recording in seconds. Older pictures make room. */
const KEEP = 300;
const SHORT = 32767;

const same = (a: ArrayLike<number> | null | undefined, b: ArrayLike<number>, slack = 0) => {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < b.length; i++) if (Math.abs(a[i] - b[i]) > slack) return false;
  return true;
};
/** Places are reused by the fight, so a cue keeps its own. */
const keep = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(keep);
  if (!v || typeof v !== 'object') return v;
  if ('clone' in v && typeof v.clone === 'function') return v.clone();
  const { x, y, z, wall } = v as { x: number; y: number; z: number; wall?: boolean };
  return { x, y, z, wall };
};

/** Writes down everything that was seen and heard, in game time, so it can be filmed again from anywhere. */
export class Recorder {
  readonly frames: Frame[] = [];
  readonly cues: Cue[] = [];
  readonly beats: FilmBeat[] = [];
  readonly jumps: number[] = [];
  /** Off while a film plays, so it does not record itself. */
  on = true;
  now = 0;
  private finishing: { since: number } | null = null;

  constructor(readonly rigs: readonly Rig[], private readonly props: readonly Group['children'][number][]) {}

  clear() {
    this.frames.length = this.cues.length = this.beats.length = this.jumps.length = 0;
    this.now = 0;
    this.finishing = null;
  }
  get from() {
    return this.frames[0]?.t ?? 0;
  }
  get to() {
    return this.frames.at(-1)?.t ?? 0;
  }

  /** Calls to these methods still happen, and are written down. */
  tape<T extends object>(target: T, methods: readonly (keyof T)[]): T {
    const wrapped = new Map<PropertyKey, unknown>();
    for (const name of methods) {
      const method = target[name] as (...args: unknown[]) => unknown;
      wrapped.set(name, (...args: unknown[]) => {
        if (this.on) {
          const kept = args.map(keep);
          this.cue(() => method.apply(target, kept));
        }
        return method.apply(target, args);
      });
    }
    return new Proxy(target, {
      get: (t, name) => {
        if (wrapped.has(name)) return wrapped.get(name);
        const v = Reflect.get(t, name, t);
        return typeof v === 'function' ? v.bind(t) : v;
      },
      set: (t, name, value) => Reflect.set(t, name, value, t),
    });
  }
  cue(run: () => void, state = false) {
    if (this.on) this.cues.push({ t: this.now, run, state });
  }

  /** Index of a body. */
  body(f: Fighter) {
    return this.rigs.indexOf(f.animator.rig);
  }
  private beat(kind: FilmBeat['kind'], weight: number, who: Fighter | null, since?: number) {
    if (this.on) this.beats.push({ t: this.now, kind, weight: clamp(weight, 0, 1), foe: who ? this.body(who) : -1, since });
  }

  /** What the director will want to know about. */
  note(e: FightEvent, mara: Fighter, stunt: { name: string | null; finisher: boolean }) {
    if (e.type === 'hit') {
      if (e.who === mara) this.beat('hurt', 0.25 + e.move.damage / 60, e.by);
      else if (!stunt.name) this.beat('hit', 0.18 + e.move.damage / 45 + (e.counter ? 0.15 : 0) + (e.move.aimed ? 0.25 : 0), e.who);
    } else if (e.type === 'beat') {
      if (!this.finishing) this.finishing = { since: Math.max(0, this.now - e.beat.t) };
      if (e.beat.kind !== 'release') return;
      this.beat('finish', e.finisher ? 1 : 0.8, e.who, this.finishing.since);
      this.finishing = null;
    } else if (e.type === 'ko') this.beat('ko', 0.9, e.who === mara ? null : e.who);
    else if (e.type === 'shot' && e.who === mara) this.beat('shot', e.reaches ? 0.4 : 0.15, e.at ?? null);
    else if (e.type === 'parry' && e.who === mara) this.beat('parry', 0.45, e.by);
    else if (e.type === 'deflect' && e.who === mara && e.back) this.beat('parry', 0.6, null);
    else if (e.type === 'evade' && e.who === mara) this.beat('parry', 0.3, null);
    else if (e.type === 'take' && (e.how === 'disarm' || e.how === 'catch')) this.beat('parry', 0.55, null);
  }
  moved(kind: string, links: number) {
    this.beat('move', (kind === 'roll' || kind === 'mount' ? 0.12 : 0.26) + Math.min(links, 6) * 0.03, null);
  }
  broke() {
    this.beat('break', 0.5, null);
  }

  sample(weapons: Float32Array, foe: number) {
    const last = this.frames.at(-1);
    if (!this.on || (last && this.now - last.t < RATE)) return;
    const place: Frame['place'] = [], bones: Frame['bones'] = [];
    this.rigs.forEach((rig, i) => {
      // She hides only when the game camera is inside her head. The film has its own.
      if (!rig.root.visible && i > 0) {
        place.push(null);
        bones.push(null);
        return;
      }
      const { position: p, quaternion: q } = rig.root, h = rig.joints.hips.bone.position;
      const at = Float32Array.of(p.x, p.y, p.z, q.x, q.y, q.z, q.w, h.x, h.y, h.z);
      const turns = new Int16Array(BONE_NAMES.length * 4);
      BONE_NAMES.forEach((name, k) => {
        const b: Bone = rig.joints[name].bone, r = b.quaternion;
        turns[k * 4] = r.x * SHORT;
        turns[k * 4 + 1] = r.y * SHORT;
        turns[k * 4 + 2] = r.z * SHORT;
        turns[k * 4 + 3] = r.w * SHORT;
      });
      const wasAt = last?.place[i], was = last?.bones[i];
      place.push(same(wasAt, at, 1e-5) ? wasAt! : at);
      bones.push(same(was, turns, 1) ? was! : turns);
    });
    const was = last?.place[0], is = place[0]!;
    if (was && Math.hypot(was[0] - is[0], was[2] - is[2]) > 1.2) this.jumps.push((last!.t + this.now) / 2);
    const props = new Float32Array(this.props.length * 7);
    this.props.forEach(({ position: p, quaternion: q }, i) => props.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], i * 7));
    this.frames.push({
      t: this.now, place, bones, foe,
      weapons: same(last?.weapons, weapons, 1e-5) ? last!.weapons : weapons,
      props: same(last?.props, props, 1e-5) ? last!.props : props,
    });
    if (this.now - this.from > KEEP + 10) this.forget(this.now - KEEP);
  }
  private forget(before: number) {
    this.frames.splice(0, this.frames.findIndex((f) => f.t >= before));
    this.beats.splice(0, this.beats.findIndex((b) => b.t >= before));
    // What broke long ago stays broken.
    const old = this.cues.findIndex((c) => c.t >= before);
    if (old > 0) this.cues.unshift(...this.cues.splice(0, old).filter((c) => c.state));
  }

  /** The last picture at or before a moment. */
  index(t: number) {
    const { frames } = this;
    let lo = 0, hi = frames.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (frames[m].t <= t) lo = m;
      else hi = m - 1;
    }
    return lo;
  }

  /** Middle of a body at a moment. Null when it is not in the picture. */
  hips(body: number, t: number) {
    const i = this.index(t), a = this.frames[i], b = this.frames[i + 1] ?? a;
    const p = a?.place[body], q = b?.place[body] ?? p;
    if (!p) return null;
    const k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
    const one = worldHips(p), two = worldHips(q!);
    // Someone who was put somewhere else did not travel there.
    if (Math.hypot(two.x - one.x, two.z - one.z) > 1.2) return one;
    return { x: one.x + (two.x - one.x) * k, y: one.y + (two.y - one.y) * k, z: one.z + (two.z - one.z) * k };
  }
  things(t: number) {
    const p = this.frames[this.index(t)]?.props ?? [];
    return Array.from({ length: p.length / 7 }, (_, i) => ({ x: p[i * 7], y: p[i * 7 + 1], z: p[i * 7 + 2] }));
  }
  get bodies() {
    return this.rigs.length;
  }
  foeAt(t: number) {
    return this.frames[this.index(t)]?.foe ?? -1;
  }
}

/** Root position plus the turned hips. */
function worldHips(p: Float32Array) {
  const [x, y, z, qx, qy, qz, qw, hx, hy, hz] = p;
  const tx = 2 * (qy * hz - qz * hy), ty = 2 * (qz * hx - qx * hz), tz = 2 * (qx * hy - qy * hx);
  return { x: x + hx + qw * tx + qy * tz - qz * ty, y: y + hy + qw * ty + qz * tx - qx * tz, z: z + hz + qw * tz + qx * ty - qy * tx };
}
