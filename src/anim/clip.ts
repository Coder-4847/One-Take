import { clamp, lerp, saturate, smooth } from '../core/math';
import { CHANNELS, channelDefault, mirrorPose, type ChannelName, type PoseData } from './pose';

export type Ease = 'smooth' | 'in' | 'out' | 'linear';

export interface Key {
  /** Seconds for one-shot clips, 0 to 1 for steps, where 0 is the left foot landing. */
  t: number;
  pose: PoseData;
  /** Shape of the move into this key. `in` speeds up toward it, which gives hits their snap. */
  ease?: Ease;
}

/** How the feet travel in a moving clip. Kept as numbers so a planted foot can never slide. */
export interface Gait {
  /** Metres covered by two steps. */
  cycle: number;
  /** Share of the cycle a foot is on the ground. */
  duty: number;
  /** How much of the ground contact happens in front of the hips. */
  front: number;
  lift: number;
  /** Heel height at push-off and toe height at landing, in degrees. */
  toeOff: number;
  heelStrike: number;
  /** Extra backward foot fold during the swing, in degrees. */
  kick: number;
  width: number;
}

export interface Clip {
  name: string;
  kind: 'loop' | 'once' | 'steps';
  duration: number;
  keys: Key[];
  /** For steps: author the left step only, the right step is its mirror image. */
  gait?: Gait;
  /** Named moments in seconds, such as `hit` and `chain`. */
  events?: Record<string, number>;
}

const EASES: readonly Ease[] = ['smooth', 'in', 'out', 'linear'];
/** Speed of an impact, compared with the average on the way to it. 3 is the most that cannot overshoot. */
const STRIKE = 1.75;
/** Speed at a key, given the average before and after it. Zero where the movement turns round. */
const through = (a: number, b: number, impact: boolean) => {
  if (a * b <= 0) return 0;
  if (impact) return Math.sign(a) * Math.min(Math.abs(a) * STRIKE, Math.abs(b) * 3);
  return (2 * a * b) / (a + b);
};
/**
 * Seconds each part runs ahead of the hands and feet. Power starts in the hips and travels up,
 * so the body never turns round all at once.
 */
const LEAD: Partial<Record<ChannelName, number>> = {
  move: 0.02, hips: 0.034, spine: 0.026, chest: 0.018, neck: 0.03, head: 0.04, claviL: 0.01, claviR: 0.01, handL: -0.014, handR: -0.014, gripL: -0.01, gripR: -0.01, blade: -0.008,
};
const scratch = [0, 0, 0, 0, 0];

/** Anything that can receive sampled channels: a runtime pose, or plain data in the editor. */
export interface ChannelSink {
  setChannel(name: ChannelName, values: ArrayLike<number>): void;
}

/** Reads clips quickly by unpacking every key once. Rebuild it after editing the clip. */
export class ClipSampler {
  private readonly times: number[] = [];
  private readonly eases: Ease[] = [];
  private readonly values: Record<ChannelName, readonly number[]>[] = [];
  private readonly span: number;

  constructor(
    readonly clip: Clip,
    mirror = false,
    /** Lets the hips lead and the head look ahead. Off in the editor, where keys must show exactly. */
    private readonly overlap = false,
  ) {
    const steps = clip.kind === 'steps';
    const keys = [...clip.keys].sort((a, b) => a.t - b.t);
    const all = steps ? [...keys, ...keys.map((k) => ({ ...k, t: k.t + 0.5, pose: mirrorPose(k.pose) }))] : keys;
    this.span = steps ? 1 : clip.duration;
    for (const k of all) {
      this.times.push(k.t);
      this.eases.push(k.ease ?? 'smooth');
      const row = {} as Record<ChannelName, readonly number[]>;
      const pose = mirror ? mirrorPose(k.pose) : k.pose;
      for (const c of CHANNELS) row[c] = pose[c] ?? channelDefault(c);
      this.values.push(row);
    }
    if (overlap) for (const c of ['reachL', 'reachR', 'blade'] as const) this.holdReach(c);
  }

  /** A hand target that is switched off waits where it is used next, or was used last, so the hand never darts off to nowhere. */
  private holdReach(c: 'reachL' | 'reachR' | 'blade') {
    const used = this.values.map((v) => v[c][3] > 0);
    this.values.forEach((row, i) => {
      if (used[i]) return;
      const near = used[i - 1] ? i - 1 : used[i + 1] ? i + 1 : -1;
      if (near < 0) return;
      const [x, y, z, , swing] = this.values[near][c];
      row[c] = [x, y, z, 0, swing];
    });
  }

  /**
   * One-shot moves never stop at a key unless something turns round there. Every key passes its
   * speed on to the next stretch, and values never go beyond a key, so poses stay as authored.
   * A key with ease `in` is an impact: it is reached at more than twice the average speed.
   */
  private flow(i: number, s: number, c: ChannelName) {
    const { times, values, eases } = this;
    const last = times.length - 1;
    const h = times[i + 1] - times[i], s2 = s * s, s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = 3 * s2 - 2 * s3, h11 = s3 - s2;
    const a = values[i][c], b = values[i + 1][c];
    const before = i > 0 ? values[i - 1][c] : a, after = i + 1 < last ? values[i + 2][c] : b;
    for (let e = 0; e < a.length; e++) {
      const here = (b[e] - a[e]) / h;
      let m1: number, m2: number;
      if (i > 0) m1 = through((a[e] - before[e]) / (times[i] - times[i - 1]), here, eases[i] === 'in');
      else m1 = eases[1] === 'out' ? here * 1.2 : 0;
      if (eases[i + 1] === 'in') m2 = here * STRIKE;
      else m2 = i + 1 < last ? through(here, (after[e] - b[e]) / (times[i + 2] - times[i + 1]), false) : 0;
      scratch[e] = h00 * a[e] + h10 * h * m1 + h01 * b[e] + h11 * h * m2;
    }
  }

  /** `t` is in seconds, or cycle position for steps. */
  sample<T extends ChannelSink>(t: number, out: T): T {
    const { times, values, span } = this;
    if (this.clip.kind === 'once') {
      const last = times.length - 1;
      for (const c of CHANNELS) {
        const x = clamp(t + (this.overlap ? (LEAD[c] ?? 0) : 0), times[0], times[last]);
        let i = Math.max(last - 1, 0);
        while (i > 0 && times[i] > x) i--;
        if (last === 0) out.setChannel(c, values[0][c]);
        else {
          this.flow(i, saturate((x - times[i]) / (times[i + 1] - times[i])), c);
          out.setChannel(c, scratch);
        }
      }
      return out;
    }
    const n = times.length;
    const x = ((t % span) + span) % span;
    let i = n - 1;
    while (i > 0 && times[i] > x) i--;
    if (n === 1) {
      for (const c of CHANNELS) out.setChannel(c, values[0][c]);
      return out;
    }

    // Loops flow through their keys on a curve, so nothing stops at a key.
    const at = (k: number) => {
      const w = ((k % n) + n) % n;
      return { t: times[w] + Math.floor(k / n) * span, v: values[w] };
    };
    // Before the first key we are still in the segment that wraps around.
    const base = x < times[0] ? -1 : i;
    const k0 = at(base - 1), k1 = at(base), k2 = at(base + 1), k3 = at(base + 2);
    const h = k2.t - k1.t || 1e-6;
    const s = saturate((x - k1.t) / h), s2 = s * s, s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
    for (const c of CHANNELS) {
      const a = k0.v[c], b = k1.v[c], d = k2.v[c], f = k3.v[c];
      for (let e = 0; e < b.length; e++) {
        const m1 = ((d[e] - a[e]) / (k2.t - k0.t || 1e-6)) * h;
        const m2 = ((f[e] - b[e]) / (k3.t - k1.t || 1e-6)) * h;
        scratch[e] = h00 * b[e] + h10 * m1 + h01 * d[e] + h11 * m2;
      }
      out.setChannel(c, scratch);
    }
    return out;
  }
}

/** Reads a clip as plain editable numbers. */
export function sampleData(sampler: ClipSampler, t: number): PoseData {
  const pose: PoseData = {};
  sampler.sample(t, {
    setChannel(name, values) {
      const list = Array.from({ length: channelDefault(name).length }, (_, i) => Math.round(values[i] * 1000) / 1000);
      // Channels at their default stay out of the file, which keeps it short.
      if (list.some((v, i) => Math.abs(v - channelDefault(name)[i]) > 5e-4)) pose[name] = list;
    },
  });
  return pose;
}

export function mixGait(a: Gait, b: Gait, t: number): Gait {
  const out = { ...a };
  for (const k of Object.keys(a) as (keyof Gait)[]) out[k] = lerp(a[k], b[k], t);
  return out;
}

/** Foot channel (x, y, z, pitch, yaw) for a leg whose own cycle position is `p`. Side is +1 for left. */
export function gaitFoot(g: Gait, p: number, side: number, out: number[]): boolean {
  const stride = g.duty * g.cycle;
  const front = stride * g.front, back = front - stride;
  out[0] = side * g.width;
  out[4] = side * 5;
  if (p < g.duty) {
    const u = p / g.duty;
    out[1] = 0;
    out[2] = lerp(front, back, u);
    out[3] = -g.heelStrike * (1 - saturate(u / 0.22)) + g.toeOff * Math.pow(saturate((u - 0.42) / 0.58), 1.7);
    return true;
  }
  const u = (p - g.duty) / (1 - g.duty);
  // Leaves and lands at ground speed, so the foot never snaps.
  const v = -(1 - g.duty) * g.cycle * 0.55;
  const u2 = u * u, u3 = u2 * u;
  out[2] = (2 * u3 - 3 * u2 + 1) * back + (u3 - 2 * u2 + u) * v + (3 * u2 - 2 * u3) * front + (u3 - u2) * v;
  // Peels off and settles without a jerk, highest a little before the middle.
  const arc = Math.sin(Math.PI * Math.pow(u, 0.8));
  out[1] = g.lift * arc * lerp(arc, 1, 0.3);
  out[3] = lerp(g.toeOff, -g.heelStrike, smooth(u * 1.15)) + g.kick * Math.sin(Math.PI * Math.min(u * 1.25, 1));
  return false;
}

const isNumbers = (v: unknown, length: number): v is number[] =>
  Array.isArray(v) && v.length === length && v.every((n) => typeof n === 'number' && Number.isFinite(n));

/** Checks a clip from a file or from saved edits. Returns a clean copy, or throws with the reason. */
export function parseClip(raw: unknown): Clip {
  const r = raw as Partial<Clip> | null;
  if (!r || typeof r !== 'object' || typeof r.name !== 'string') throw new Error('This is not a clip.');
  const bad = (why: string) => new Error(`Clip "${r.name}": ${why}`);
  if (r.kind !== 'loop' && r.kind !== 'once' && r.kind !== 'steps') throw bad('unknown kind.');
  if (typeof r.duration !== 'number' || !(r.duration > 0)) throw bad('duration must be above zero.');
  if (!Array.isArray(r.keys) || r.keys.length === 0) throw bad('it has no keys.');
  const limit = r.kind === 'steps' ? 0.5 : r.duration;
  const keys = r.keys.map((k, i): Key => {
    if (typeof k?.t !== 'number' || k.t < 0 || k.t > limit + 1e-6) throw bad(`key ${i + 1} is outside the clip.`);
    const pose: PoseData = {};
    for (const [c, v] of Object.entries(k.pose ?? {})) {
      if (!CHANNELS.includes(c as ChannelName)) throw bad(`key ${i + 1} has an unknown part "${c}".`);
      if (!isNumbers(v, channelDefault(c as ChannelName).length)) throw bad(`key ${i + 1} has bad numbers for "${c}".`);
      pose[c as ChannelName] = [...v];
    }
    return { t: k.t, pose, ...(k.ease && EASES.includes(k.ease) ? { ease: k.ease } : {}) };
  });
  keys.sort((a, b) => a.t - b.t);
  if (r.kind === 'steps') {
    const names: (keyof Gait)[] = ['cycle', 'duty', 'front', 'lift', 'toeOff', 'heelStrike', 'kick', 'width'];
    if (!r.gait || !names.every((n) => Number.isFinite(r.gait![n]))) throw bad('its gait is incomplete.');
    if (r.gait.duty < 0.05 || r.gait.duty > 0.95 || r.gait.cycle <= 0) throw bad('its gait is out of range.');
  }
  return {
    name: r.name, kind: r.kind, duration: r.duration, keys,
    ...(r.gait ? { gait: { ...r.gait } } : {}),
    ...(r.events ? { events: { ...r.events } } : {}),
  };
}
