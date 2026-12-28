import { Quaternion } from 'three/webgpu';
import { BONE_NAMES } from '../anim/skeleton';
import { clamp, damp, lerp, smooth } from '../core/math';
import { direct, FILM, frameShot, speedAt, subject, swoop, type Film, type Footage, type P, type Probe, type Style, type View } from './director';
import type { Recorder } from './recorder';

/** What the film needs from the game while it runs. */
export interface Studio {
  props: readonly { position: { set(x: number, y: number, z: number): unknown }; quaternion: Quaternion }[];
  weapons: { show(list: Float32Array, next: Float32Array, k: number): void };
  /** Puts back everything that broke. */
  mend: () => void;
  probe: Probe;
}
const a = new Quaternion(), b = new Quaternion();
const wave = (t: number, f: number, o: number) => Math.sin(t * f + o) * 0.6 + Math.sin(t * f * 2.3 + o * 1.7) * 0.4;

/** Plays a recording back through the director's cameras. Has its own time, in real seconds. */
export class FilmPlayer {
  film!: Film;
  at = 0;
  /** Game time now, and how fast it runs. */
  t = 0;
  speed = 1;
  playing = true;
  readonly view: View = { position: { x: 0, y: 0, z: 0 }, lookAt: { x: 0, y: 0, z: 0 }, fov: 40 };
  /** Blur of a whip pan, 0 to 1. */
  smear = 0;
  roll = 0;
  private cue = 0;
  private shown = -1;
  private free = 1;

  constructor(readonly tape: Recorder, private readonly studio: Studio, private readonly range: { from: number; to: number }) {
    this.footage = this.cutFrom();
  }

  private readonly footage: Footage;
  private cutFrom(): Footage {
    const { tape, range } = this;
    return { ...range, beats: tape.beats.filter((x) => x.t >= range.from && x.t <= range.to), bodies: tape.bodies, hips: tape.hips.bind(tape), foeAt: tape.foeAt.bind(tape), things: tape.things.bind(tape), jumps: tape.jumps };
  }

  /** Cuts the film. `keep` stays at the same moment, for a change of style. */
  open(style: Style, keep = false) {
    const t = this.t;
    this.film = direct(this.footage, this.studio.probe, style);
    this.at = 0;
    if (keep) while (this.at < this.film.length - 1 && this.film.time[Math.floor(this.at * FILM.rate)] < t) this.at += 1 / FILM.rate;
    this.shown = -1;
    this.rewind();
    this.update(0);
  }
  get done() {
    return this.at >= this.film.length;
  }

  private rewind() {
    this.studio.mend();
    this.cue = 0;
    this.t = this.tape.from;
  }

  /** Returns the game time that passed. */
  update(dt: number) {
    const { film, tape } = this;
    if (this.playing) this.at = Math.min(film.length, this.at + dt);
    const i = Math.min(film.time.length - 1, Math.floor(this.at * FILM.rate)), shot = film.shot[i];
    const next = film.shot[i + 1] === shot ? film.time[i + 1] : film.time[i];
    const t = lerp(film.time[i], next, (this.at * FILM.rate) % 1), jumped = shot !== this.shown && (this.shown < 0 || film.shots[shot].from > film.shots[this.shown].to + 0.05);
    if (t < this.t - 0.001) this.rewind();
    // Sounds and sparks that were cut out stay out. What broke in between is broken.
    for (; this.cue < tape.cues.length && tape.cues[this.cue].t <= t; this.cue++) {
      const c = tape.cues[this.cue];
      if (c.state || (!jumped && this.playing)) c.run();
    }
    const passed = jumped ? 0 : Math.max(0, t - this.t);
    this.t = t;
    this.speed = speedAt(film.ramps, t);
    this.shown = shot;
    this.pose(t);
    this.look(shot, t);
    return passed;
  }

  /** Puts every body, weapon and box where it was. */
  pose(t: number) {
    const { tape, studio } = this, i = tape.index(t), one = tape.frames[i], two = tape.frames[i + 1] ?? one;
    const k = two.t > one.t ? clamp((t - one.t) / (two.t - one.t), 0, 1) : 0;
    tape.rigs.forEach((rig, n) => {
      const p = one.place[n];
      rig.root.visible = !!p;
      if (!p) return;
      let q = two.place[n] ?? p, r = two.bones[n] ?? one.bones[n]!;
      const s = one.bones[n]!;
      if (Math.hypot(q[0] - p[0], q[2] - p[2]) > 1.2) {
        q = p;
        r = s;
      }
      rig.root.position.set(lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k));
      rig.root.quaternion.fromArray(p, 3).slerp(a.fromArray(q, 3), k);
      rig.joints.hips.bone.position.set(lerp(p[7], q[7], k), lerp(p[8], q[8], k), lerp(p[9], q[9], k));
      BONE_NAMES.forEach((name, j) => rig.joints[name].bone.quaternion.copy(a.fromArray(s, j * 4).normalize()).slerp(b.fromArray(r, j * 4).normalize(), k));
      rig.root.updateMatrixWorld(true);
    });
    studio.props.forEach((m, n) => {
      m.position.set(lerp(one.props[n * 7], two.props[n * 7], k), lerp(one.props[n * 7 + 1], two.props[n * 7 + 1], k), lerp(one.props[n * 7 + 2], two.props[n * 7 + 2], k));
      m.quaternion.fromArray(one.props, n * 7 + 3).slerp(a.fromArray(two.props, n * 7 + 3), k);
    });
    studio.weapons.show(one.weapons, two.weapons, k);
  }

  private look(index: number, t: number) {
    const { film, view } = this, { shots } = film, shot = shots[index], footage = this.footage;
    // Seconds of film since this shot began, and until it ends.
    let first = Math.floor(this.at * FILM.rate), last = first;
    const reach = Math.ceil(Math.max(shot.move, FILM.whip) * FILM.rate);
    for (let n = 0; n < reach && film.shot[first - 1] === index; n++) first--;
    for (let n = 0; n < reach && film.shot[last + 1] === index; n++) last++;
    const since = this.at - first / FILM.rate, left = (last + 1) / FILM.rate - this.at;
    let v = frameShot(footage, shot, t), turn = 0;
    this.smear = 0;
    if (shot.enter === 'swoop' && film.shot[first - 1] === index - 1 && since < shot.move) {
      const from = shots[index - 1], centre = subject(footage, shot.foe, t, 0.5).p;
      // The old setup goes on for as long as the camera leaves it.
      v = swoop(frameShot(footage, { ...from, to: from.to }, t), v, centre, since / shot.move);
    } else if (shot.enter === 'whip' && since < FILM.whip) {
      const u = 1 - since / FILM.whip;
      turn = -1.35 * u * u;
      this.smear = u;
    }
    if (shots[index + 1]?.enter === 'whip' && left < FILM.whip) {
      const u = 1 - left / FILM.whip;
      turn = 1.35 * u * u;
      this.smear = u;
    }
    // Held by hand, and shaken by heavy blows.
    let shake = 0;
    for (const x of footage.beats) if (x.t <= t && t - x.t < 0.45 && x.weight > 0.35) shake = Math.max(shake, x.weight * (1 - (t - x.t) / 0.45) ** 2);
    const hand = (o: number) => wave(this.at, 1.1, o) * 0.016 + wave(this.at, 31, o) * 0.05 * shake;
    const dx = v.lookAt.x - v.position.x, dz = v.lookAt.z - v.position.z, c = Math.cos(turn), s = Math.sin(turn), d = Math.hypot(dx, dz);
    // A post or a rail that passes by must not make the picture jump.
    const room = this.studio.probe(v.lookAt, v.position), free = (this.free = since < 0.02 && shot.enter !== 'swoop' ? room : damp(this.free, room, room < this.free ? 0.09 : 0.3, 1 / FILM.rate));
    const p: P = { x: lerp(v.lookAt.x, v.position.x, free), y: lerp(v.lookAt.y, v.position.y, free), z: lerp(v.lookAt.z, v.position.z, free) };
    view.position = p;
    view.lookAt = { x: p.x + dx * c + dz * s + hand(1) * d * 0.4, y: v.lookAt.y + hand(2) * d * 0.4, z: p.z - dx * s + dz * c + hand(3) * d * 0.4 };
    // It leans in a little while time is slow.
    view.fov = v.fov - (1 - this.speed) * 4;
    this.roll = wave(this.at, 0.7, 5) * 0.006 + wave(this.at, 27, 6) * 0.012 * shake + turn * 0.04;
  }

  /** Distance to what is filmed, for the lens. */
  get focus() {
    const { position: p, lookAt: l } = this.view;
    return Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z);
  }
  /** 0 at black, 1 in the open. */
  get light() {
    return smooth(clamp((this.at - 0.5) / 1.1, 0, 1)) * smooth(clamp((this.film.length - this.at) / 0.9, 0, 1));
  }
}
