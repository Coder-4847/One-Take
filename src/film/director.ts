import { angleDelta, clamp, DEG, lerp, lerpAngle, seededRandom, smooth } from '../core/math';
import type { FilmBeat } from './recorder';

export interface P { x: number; y: number; z: number }
/** What the director may look at. Bodies are numbers, and hers is 0. */
export interface Footage {
  from: number;
  to: number;
  beats: readonly FilmBeat[];
  bodies: number;
  hips(body: number, t: number): P | null;
  foeAt(t: number): number;
  /** Loose boxes and stools. */
  things(t: number): P[];
  /** Moments when she was put somewhere else, after a fall into the street. */
  jumps: readonly number[];
}
/** How far one can go from a to b before a wall, as a part of the way. 1 is all of it. */
export type Probe = (a: P, b: P) => number;

export type Style = 'take' | 'cuts';
type Mood = 'open' | 'trade' | 'finish' | 'impact' | 'run' | 'group' | 'shoot';

/** One way to place the camera. Angles in degrees from the line between the two: 90 is the side, 180 behind her. */
interface Setup {
  yaw: number;
  distance: number;
  /** Above the floor: the camera, and what it looks at. */
  height: number;
  look: number;
  fov: number;
  /** Whom it looks at: 0 is her, 1 is him. */
  toward: number;
  /** Degrees it travels round them, and the part of the way it closes in. */
  drift: number;
  push: number;
  /** Where it fits, and how well. Lower is better. */
  for: Partial<Record<Mood, number>>;
}
export const SETUPS = {
  wide: { yaw: 72, distance: 5.6, height: 1.9, look: 0.95, fov: 34, toward: 0.5, drift: 14, push: 0.12, for: { open: 0, group: 0.3, run: 0.9, trade: 1.4 } },
  high: { yaw: 62, distance: 5, height: 3.7, look: 0.7, fov: 40, toward: 0.45, drift: 22, push: 0.1, for: { group: 0, open: 0.7, trade: 1.8, finish: 2.6, impact: 2.6 } },
  side: { yaw: 88, distance: 3.5, height: 1.2, look: 1.1, fov: 36, toward: 0.5, drift: 12, push: 0.1, for: { trade: 0, group: 0.8, finish: 0.9, open: 0.9, impact: 1.1 } },
  shoulder: { yaw: 152, distance: 3, height: 1.62, look: 1.18, fov: 40, toward: 0.42, drift: -12, push: 0.14, for: { shoot: 0, trade: 0.3, open: 0.6, group: 0.5, finish: 1.4, impact: 1.5 } },
  reverse: { yaw: 30, distance: 3, height: 1.4, look: 1.2, fov: 38, toward: 0.42, drift: 12, push: 0.16, for: { trade: 0.35, shoot: 0.3, impact: 0.8, finish: 1.3 } },
  low: { yaw: 58, distance: 2.75, height: 0.34, look: 1.12, fov: 46, toward: 0.5, drift: 18, push: 0.1, for: { impact: 0, finish: 0.35, trade: 0.7, shoot: 0.7 } },
  close: { yaw: 74, distance: 2.1, height: 1.42, look: 1.22, fov: 38, toward: 0.56, drift: 10, push: 0.16, for: { impact: 0.15, trade: 0.6, shoot: 0.8, finish: 1.1 } },
  orbit: { yaw: 66, distance: 3, height: 0.85, look: 1.02, fov: 40, toward: 0.5, drift: 58, push: 0.14, for: { finish: 0, impact: 0.9 } },
  // For running, the line is the way she goes.
  chase: { yaw: 158, distance: 3.7, height: 1.25, look: 1.15, fov: 46, toward: 0, drift: 14, push: 0, for: { run: 0 } },
  lead: { yaw: 24, distance: 3.9, height: 0.75, look: 1.1, fov: 42, toward: 0, drift: 20, push: 0.05, for: { run: 0.15 } },
  track: { yaw: 86, distance: 4.4, height: 1.05, look: 1, fov: 38, toward: 0, drift: 8, push: 0, for: { run: 0.1 } },
} satisfies Record<string, Setup>;
export type SetupName = keyof typeof SETUPS;

export interface FilmShot {
  from: number;
  to: number;
  setup: SetupName;
  mood: Mood;
  /** Which side of the line, and where the line points, in radians. */
  side: 1 | -1;
  axis: number;
  foe: number;
  /** Closer than planned, because of a wall. */
  scale: number;
  /** How the picture gets here. A whip pan hides a jump in time, a swoop does not cut at all. */
  enter: 'open' | 'cut' | 'swoop' | 'whip';
  /** Seconds a swoop takes. The longer the way round, the more. */
  move: number;
}
/** Slow motion round a moment: `depth` is the speed of time at its slowest. */
export interface Ramp { t: number; depth: number; before: number; after: number }
export interface Film {
  style: Style;
  shots: FilmShot[];
  ramps: Ramp[];
  /** Game time and shot for every sixtieth of a second of film. */
  time: Float32Array;
  shot: Uint16Array;
  length: number;
  /** Film time of the last man going down. Null when there was none. */
  finale: number | null;
  /** How much is going on, 0 to 1, for the music. */
  intensity: (at: number) => number;
}
export interface View { position: P; lookAt: P; fov: number }

export const FILM = {
  /** Longest film, in seconds of game time. */
  target: 62,
  /** Shots are never shorter or longer than this. */
  shortest: 1.3,
  longest: 3.8,
  /** What is kept before and after something happens, and pauses that are left in. */
  before: 1,
  after: 0.9,
  pause: 1.5,
  /** Last pictures after the end. */
  tail: 1.7,
  /** Real seconds of the moves between two setups: the shortest, and more for half a turn. */
  swoop: 0.7,
  turn: 1.1,
  whip: 0.36,
  rate: 60,
};

/** Speed of time at a moment. */
export function speedAt(ramps: readonly Ramp[], t: number) {
  let speed = 1;
  for (const r of ramps) {
    const u = t - r.t;
    if (u < -r.before || u > r.after) continue;
    const k = u < 0 ? smooth(1 + u / r.before) : 1 - smooth(u / r.after);
    speed = Math.min(speed, lerp(1, r.depth, k));
  }
  return speed;
}

interface Scene { from: number; to: number }
function scenes(footage: Footage, beats: readonly FilmBeat[]): Scene[] {
  const out: Scene[] = [];
  for (const b of beats) {
    const from = Math.max(footage.from, (b.since ?? b.t) - FILM.before), to = Math.min(footage.to, b.t + FILM.after), last = out.at(-1);
    if (last && from - last.to < FILM.pause) last.to = Math.max(last.to, to);
    else out.push({ from, to });
  }
  return out;
}
const long = (list: Scene[]) => list.reduce((s, c) => s + c.to - c.from, 0);

/** Leaves out the least interesting things until the rest fits. The first and the last always stay. */
export function select(footage: Footage, target = FILM.target): Scene[] {
  let beats = [...footage.beats].filter((b) => b.t >= footage.from).sort((a, b) => a.t - b.t);
  if (!beats.length) return [{ from: Math.max(footage.from, footage.to - 14), to: footage.to }];
  const worth = (b: FilmBeat, i: number) => (i === 0 || i === beats.length - 1 ? 9 : b.weight);
  let list = scenes(footage, beats);
  while (beats.length > 2 && long(list) > target) {
    let weakest = 1;
    for (let i = 1; i < beats.length - 1; i++) if (worth(beats[i], i) < worth(beats[weakest], weakest)) weakest = i;
    beats = beats.filter((_, i) => i !== weakest);
    list = scenes(footage, beats);
  }
  // Something of only a moment gets a little more room.
  for (const [i, s] of list.entries()) {
    const room = Math.max(0, 2.1 - (s.to - s.from));
    s.from = Math.max(list[i - 1]?.to ?? footage.from, s.from - room);
  }
  const end = list.at(-1)!;
  end.to = Math.min(footage.to, end.to + FILM.tail);
  // Nothing films across a jump.
  return list.flatMap((s) => {
    const cuts = footage.jumps.filter((j) => j > s.from && j < s.to), out: Scene[] = [];
    let from = s.from;
    for (const j of cuts) {
      out.push({ from, to: j - 0.03 });
      from = j + 0.03;
    }
    out.push({ from, to: s.to });
    return out.filter((p) => !cuts.length || p.to - p.from > 0.8);
  });
}

/** Splits a scene just before something happens, never in the middle of it. */
function divide(scene: Scene, beats: readonly FilmBeat[]) {
  const cuts = [scene.from];
  const inside = beats.filter((b) => b.t > scene.from && b.t < scene.to);
  const points = inside.flatMap((b) => (b.kind === 'finish' ? [b.since! - 0.05, ...(b.t - b.since! > 1.75 ? [b.t - 0.42] : [])] : [b.t - (b.weight > 0.7 ? 0.42 : 0.24)]));
  // Nothing cuts into a finisher or a knockout.
  const held = inside.filter((b) => b.weight > 0.7).map((b) => [b.kind === 'finish' && b.t - b.since! <= 1.75 ? b.since! : b.t - 0.38, b.t + 0.7]);
  const allowed = (t: number) => held.every(([a, b]) => t <= a || t >= b);
  for (;;) {
    const from = cuts.at(-1)!;
    if (scene.to - from <= FILM.shortest * 2) break;
    const latest = Math.min(from + FILM.longest, scene.to - FILM.shortest);
    const open = points.filter((t) => t >= from + FILM.shortest && t <= latest && allowed(t));
    let next = open[0] ?? Math.min(from + 2.9, latest);
    if (!open.length) while (!allowed(next) && next < scene.to - FILM.shortest) next += 0.1;
    if (next > scene.to - FILM.shortest) break;
    cuts.push(next);
  }
  return cuts.map((from, i) => ({ from, to: cuts[i + 1] ?? scene.to }));
}

const add = (a: P, b: P, k = 1): P => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const flat = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);

/** Where they are, without the shaking of single steps. The film knows what comes next, so nothing lags. */
export function subject(footage: Footage, foe: number, t: number, toward: number) {
  let sum: P = { x: 0, y: 0, z: 0 }, gap = 0, n = 0;
  let last: P | null = null;
  for (let i = -4; i <= 4; i++) {
    const at = clamp(t + i * 0.09, footage.from, footage.to), her = footage.hips(0, at);
    if (!her) continue;
    // Put back after a fall: do not mix the two places.
    if (last && flat(last, her) > 1.2) { if (i > 0) break; sum = { x: 0, y: 0, z: 0 }; gap = n = 0; }
    last = her;
    // Before he comes in, the camera already waits where he will be.
    let him: P | null = null;
    if (foe > 0) for (const later of [0, 0.4, 0.8, 1.4, 2.2, 3.2]) if ((him = footage.hips(foe, at + later))) break;
    let p = her;
    if (him) {
      const d = flat(her, him), reach = Math.min(1, 4.5 / Math.max(d, 0.01));
      gap += Math.min(d, 6);
      p = { x: lerp(her.x, him.x, toward * reach), y: lerp(her.y, clamp(him.y, her.y - 0.9, her.y + 1), toward * 0.5), z: lerp(her.z, him.z, toward * reach) };
    }
    sum = add(sum, p);
    n++;
  }
  return n ? { p: { x: sum.x / n, y: sum.y / n, z: sum.z / n }, gap: gap / n } : { p: { x: 0, y: 1, z: 0 }, gap: 0 };
}

/** The picture of one shot at a moment. */
export function frameShot(footage: Footage, shot: Pick<FilmShot, 'from' | 'to' | 'setup' | 'side' | 'axis' | 'foe' | 'scale'>, t: number): View {
  const s: Setup = SETUPS[shot.setup], u = clamp((t - shot.from) / (shot.to - shot.from), 0, 1);
  const { p, gap } = subject(footage, shot.foe, t, s.toward);
  const along = Math.abs(Math.sin(s.yaw * DEG));
  const distance = Math.max(s.distance, s.distance * 0.45 + gap * lerp(0.75, 1.1, along)) * (1 - s.push * smooth(u)) * shot.scale;
  const yaw = shot.axis + shot.side * (s.yaw + s.drift * (u - 0.5)) * DEG, floor = p.y - 0.92;
  return {
    position: { x: p.x + Math.sin(yaw) * distance, y: floor + s.height * lerp(1, shot.scale, 0.4), z: p.z + Math.cos(yaw) * distance },
    lookAt: { x: p.x, y: floor + s.look, z: p.z },
    fov: s.fov,
  };
}

function heading(footage: Footage, from: number, to: number) {
  const a = footage.hips(0, from), b = footage.hips(0, to);
  return a && b ? { angle: Math.atan2(b.x - a.x, b.z - a.z), way: flat(a, b) } : { angle: 0, way: 0 };
}

/** Chooses camera places: what suits the moment, sees both, has no wall in the way, and is not the same again. */
export function direct(footage: Footage, probe: Probe, style: Style, target = FILM.target, seed = 7): Film {
  const dice = seededRandom(seed), list = select(footage, target), shots: FilmShot[] = [];
  const beats = footage.beats, lastOut = [...beats].reverse().find((b) => b.kind === 'finish' || b.kind === 'ko');
  for (const [s, scene] of list.entries()) {
    const parts = divide(scene, beats);
    for (const [i, part] of parts.entries()) {
      const inside = beats.filter((b) => b.t > part.from && b.t < part.to), main = inside.reduce<FilmBeat | null>((a, b) => (!a || b.weight > a.weight ? b : a), null);
      const running = heading(footage, part.from, part.to), mid = (part.from + part.to) / 2;
      let foe = main && main.foe > 0 ? main.foe : footage.foeAt(mid);
      const her = footage.hips(0, mid), him = foe > 0 ? footage.hips(foe, mid) : null;
      if (!him || !her || flat(her, him) > 11 || Math.abs(him.y - her.y) > 4) foe = -1;
      const near = her ? Array.from({ length: footage.bodies - 1 }, (_, k) => footage.hips(k + 1, mid)).filter((p) => p && p.y > her.y - 0.35 && flat(p, her) < 5).length : 0;
      const mood: Mood = foe < 0 || (main?.kind === 'move' && running.way > 2.5) ? 'run'
        : main?.kind === 'finish' ? (part.from > main.since! + 0.4 ? 'impact' : 'finish') : main?.kind === 'ko' ? 'impact' : main?.kind === 'shot' ? 'shoot'
          : i === 0 && s % 2 === 0 ? 'open' : near > 1 && dice() < 0.5 ? 'group' : 'trade';
      const line = mood === 'run' && running.way > 0.8 ? running.angle : him && her ? Math.atan2(him.x - her.x, him.z - her.z) : heading(footage, part.from - 1, part.to + 1).angle;
      const before = shots.at(-1);
      let best: FilmShot | null = null, least = Infinity;
      for (const [name, setup] of Object.entries(SETUPS) as [SetupName, Setup][]) {
        const liking = setup.for[mood];
        for (const side of [1, -1] as const) {
          const shot: FilmShot = { ...part, setup: name, mood, side, axis: line, foe: mood === 'run' ? -1 : foe, scale: 1, enter: 'cut', move: 0 };
          // How close the walls let it be, over the whole shot.
          const times = [0.05, 0.3, 0.55, 0.8, 1].map((u) => lerp(part.from, part.to, u));
          for (const t of times) {
            const v = frameShot(footage, shot, t);
            shot.scale = Math.min(shot.scale, probe(v.lookAt, v.position));
          }
          let cost = liking ?? 4.6;
          if (shot.scale < 0.98) cost += (1 - shot.scale) * 5;
          if (shot.scale < 0.6) cost += 4;
          shot.scale = Math.max(shot.scale, 0.42);
          for (const t of times) cost += hidden(footage, probe, shot, t) * 1.3;
          if (before) {
            for (const [k, old] of shots.slice(-3).reverse().entries()) if (old.setup === name) cost += [2.4, 1, 0.5][k];
            // The camera stays on its side of the line, so left stays left. A wide picture or a jump in time may change it.
            const a = frameShot(footage, before, before.to), b = frameShot(footage, shot, part.from);
            if (i > 0 && before.foe === shot.foe && !['wide', 'high'].includes(name)) {
              const was = Math.sin(Math.atan2(a.position.x - a.lookAt.x, a.position.z - a.lookAt.z) - line), is = Math.sin(Math.atan2(b.position.x - b.lookAt.x, b.position.z - b.lookAt.z) - line);
              if (was * is < 0) cost += 2;
            }
            // Two nearly equal pictures after each other look like a mistake.
            if (i > 0 && flat(a.position, b.position) < 1 && Math.abs(a.position.y - b.position.y) < 0.8) cost += 1;
            // Without cuts the camera has to travel there.
            if (i > 0 && style === 'take') {
              const c = subject(footage, shot.foe, part.from, 0.5).p, old = frameShot(footage, before, part.from).position, now = b.position;
              const arc = Math.abs(angleDelta(Math.atan2(old.x - c.x, old.z - c.z), Math.atan2(now.x - c.x, now.z - c.z))) / Math.PI;
              cost += arc * 2 + (arc > 0.6 ? 1.5 : 0);
              // It has to be there before the next move begins.
              const wish = FILM.swoop + FILM.turn * arc;
              shot.move = Math.min(wish, (part.to - part.from) * 0.9);
              cost += (wish - shot.move) * 2;
              // A way through a wall is no way. If it is the best all the same, a whip pan hides it.
              const from = frameShot(footage, before, part.from), way = Math.min(...[0.25, 0.4, 0.55, 0.7, 0.85].map((k) => { const v = swoop(from, b, c, k); return probe(v.lookAt, v.position); }));
              cost += (1 - way) * 2.5;
              if (way < 0.72) shot.enter = 'whip';
            }
          }
          cost += dice() * 0.35;
          if (cost >= least) continue;
          least = cost;
          best = shot;
        }
      }
      best!.enter = !before ? 'open' : style === 'cuts' ? 'cut' : i > 0 && best!.enter !== 'whip' ? 'swoop' : 'whip';
      shots.push(best!);
    }
  }

  const ramps: Ramp[] = [];
  for (const b of [...beats].sort((a, c) => c.weight - a.weight)) {
    const last = b === lastOut, gap = b.kind === 'finish' || b.kind === 'ko' ? 0.9 : 3.2;
    if (b.weight < 0.5 && b.kind !== 'move') break;
    if (b.kind === 'move' ? b.weight < 0.36 : b.weight < 0.5) continue;
    if (ramps.some((r) => Math.abs(r.t - b.t) < gap)) continue;
    ramps.push(last ? { t: b.t + 0.05, depth: 0.16, before: 0.32, after: 1.05 } : b.weight > 0.7 ? { t: b.t + 0.04, depth: 0.26, before: 0.2, after: 0.5 } : { t: b.t + 0.03, depth: 0.42, before: 0.14, after: 0.3 });
  }
  return schedule(footage, { style, shots, ramps }, lastOut?.t ?? null);
}

/** How much of the two is behind a wall or another man. 0 is a clear view. */
function hidden(footage: Footage, probe: Probe, shot: FilmShot, t: number) {
  const { position: c } = frameShot(footage, shot, t);
  let out = 0;
  for (const body of [0, shot.foe]) {
    if (body < 0) continue;
    const p = footage.hips(body, t);
    if (!p) continue;
    const at = { x: p.x, y: p.y + 0.3, z: p.z };
    if (probe(at, c) < 0.97) out += 1;
    for (let o = 0; o < footage.bodies; o++) {
      if (o === body || (o === 0 && body === shot.foe) || o === shot.foe) continue;
      const q = footage.hips(o, t);
      if (!q || q.y < p.y - 0.4) continue;
      const dx = at.x - c.x, dz = at.z - c.z, l = dx * dx + dz * dz, k = l ? ((q.x - c.x) * dx + (q.z - c.z) * dz) / l : 0;
      const close = Math.hypot(q.x - c.x, q.z - c.z);
      // A back or a pair of legs right in front of the lens.
      if (close < 0.7 || (close < 1.7 && k > 0.02)) out += 1.6 - close * 0.5;
      // Only as long as he stands higher than the view passes over him.
      else if (k > 0.05 && k < 0.92 && lerp(c.y, at.y, k) < q.y + 0.85 && Math.hypot(c.x + dx * k - q.x, c.z + dz * k - q.z) < 0.38) out += 0.7;
    }
  }
  for (const q of footage.things(t)) {
    const body = footage.hips(shot.foe > 0 ? shot.foe : 0, t) ?? footage.hips(0, t);
    if (!body) break;
    const dx = body.x - c.x, dy = body.y - c.y, dz = body.z - c.z, l = dx * dx + dy * dy + dz * dz, k = l ? ((q.x - c.x) * dx + (q.y - c.y) * dy + (q.z - c.z) * dz) / l : 0;
    // What stands near the lens hides more than what stands near them.
    if (k > 0 && k < 0.85 && Math.hypot(c.x + dx * k - q.x, c.y + dy * k - q.y, c.z + dz * k - q.z) < 0.6 - k * 0.3) out += 0.8 * (1.3 - k);
  }
  return out;
}

function schedule(footage: Footage, { style, shots, ramps }: Pick<Film, 'style' | 'shots' | 'ramps'>, end: number | null): Film {
  const time: number[] = [], shot: number[] = [];
  let finale: number | null = null;
  shots.forEach((s, i) => {
    let t = s.from;
    while (t < s.to) {
      if (end !== null && finale === null && t >= end) finale = time.length / FILM.rate;
      time.push(t);
      shot.push(i);
      t += speedAt(ramps, t) / FILM.rate;
    }
  });
  const length = time.length / FILM.rate;
  const intensity = (at: number) => {
    const t = time[clamp(Math.round(at * FILM.rate), 0, time.length - 1)];
    let sum = 0.18;
    for (const b of footage.beats) if (Math.abs(b.t - t) < 4) sum += b.weight * 0.17 * (1 - Math.abs(b.t - t) / 4);
    // It grows toward the end whatever happens.
    return clamp(sum + 0.25 * (at / length), 0, 1);
  };
  return { style, shots, ramps, time: Float32Array.from(time), shot: Uint16Array.from(shot), length, finale, intensity };
}

/** From one setup to the next in one move, round the people and not through them. */
export function swoop(a: View, b: View, centre: P, k: number): View {
  const e = smooth(k), polar = (p: P) => ({ r: Math.hypot(p.x - centre.x, p.z - centre.z), a: Math.atan2(p.x - centre.x, p.z - centre.z) });
  const pa = polar(a.position), pb = polar(b.position), r = lerp(pa.r, pb.r, e), angle = lerpAngle(pa.a, pb.a, e);
  const far = Math.abs(angleDelta(pa.a, pb.a)) / Math.PI;
  return {
    position: { x: centre.x + Math.sin(angle) * r, y: lerp(a.position.y, b.position.y, e) + Math.sin(Math.PI * e) * 0.25 * far, z: centre.z + Math.cos(angle) * r },
    lookAt: { x: lerp(a.lookAt.x, b.lookAt.x, e), y: lerp(a.lookAt.y, b.lookAt.y, e), z: lerp(a.lookAt.z, b.lookAt.z, e) },
    fov: lerp(a.fov, b.fov, e),
  };
}
