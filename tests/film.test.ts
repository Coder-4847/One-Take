import { beforeAll, describe, expect, it } from 'vitest';
import { Object3D } from 'three/webgpu';
import { initPhysics, TICK } from '../src/physics/physics';
import { angleDelta } from '../src/core/math';
import { direct, FILM, frameShot, select, speedAt, type Footage, type P, type Style } from '../src/film/director';
import { Recorder, type FilmBeat } from '../src/film/recorder';
import { FilmPlayer } from '../src/film/player';
import { fit } from '../src/audio/filmScore';
import { arena } from './arena';

beforeAll(() => initPhysics());
const open = () => 1;

/** Two people who move about and hit each other for a while. */
function footage(seconds = 40, beats?: FilmBeat[], more: Partial<Footage> = {}): Footage {
  const list = beats ?? Array.from({ length: Math.floor(seconds / 1.3) }, (_, i): FilmBeat => ({ t: 1 + i * 1.3, kind: i % 9 === 8 ? 'ko' : 'hit', weight: i % 9 === 8 ? 0.9 : 0.3 + (i % 4) * 0.12, foe: 1 }));
  return {
    from: 0, to: seconds, beats: list, bodies: 3, jumps: [], things: () => [], foeAt: () => 1,
    hips: (b, t) => (b === 0 ? { x: Math.sin(t * 0.4) * 2, y: 0.95, z: 0 } : b === 1 ? { x: Math.sin(t * 0.4) * 2 + 0.3, y: 0.95, z: 1.5 } : null),
    ...more,
  };
}

describe('the director', () => {
  for (const style of ['take', 'cuts'] as Style[]) it(`makes shots of a sensible length, without repeating itself (${style})`, () => {
    const film = direct(footage(), open, style);
    expect(film.shots.length).toBeGreaterThan(8);
    film.shots.forEach((s, i) => {
      expect(s.to - s.from).toBeGreaterThan(FILM.shortest - 0.05);
      expect(s.to - s.from).toBeLessThan(FILM.longest + 2);
      if (i) expect(s.setup).not.toBe(film.shots[i - 1].setup);
      expect(s.enter).toBe(i === 0 ? 'open' : style === 'cuts' ? 'cut' : film.shots[i - 1].to === s.from ? 'swoop' : 'whip');
    });
    expect(new Set(film.shots.map((s) => s.setup)).size).toBeGreaterThan(4);
  });

  it('stays on one side of the line between the two', () => {
    const f = footage(), film = direct(f, open, 'cuts');
    const side = (i: number) => { const s = film.shots[i], v = frameShot(f, s, s.from); return Math.sign(angleDelta(s.axis, Math.atan2(v.position.x - v.lookAt.x, v.position.z - v.lookAt.z))); };
    let crossed = 0;
    for (let i = 1; i < film.shots.length; i++) if (side(i) !== side(i - 1) && film.shots[i].setup !== 'wide' && film.shots[i].setup !== 'high' && film.shots[i].from === film.shots[i - 1].to) crossed++;
    expect(crossed).toBeLessThanOrEqual(film.shots.length * 0.12);
  });

  it('keeps a long fight short, with its first and its last moment', () => {
    const f = footage(240), list = select(f), last = f.beats.at(-1)!;
    expect(list.reduce((s, c) => s + c.to - c.from, 0)).toBeLessThan(FILM.target + 4);
    expect(list[0].from).toBeLessThanOrEqual(f.beats[0].t);
    expect(list.at(-1)!.to).toBeGreaterThan(last.t);
  });

  it('never cuts into a knockout, and slows time for the last one most', () => {
    const f = footage(), film = direct(f, open, 'cuts');
    for (const b of f.beats.filter((x) => x.kind === 'ko')) for (const s of film.shots) if (film.shots.indexOf(s)) expect(s.from > b.t - 0.36 && s.from < b.t + 0.65, `${b.t}`).toBe(false);
    const kos = f.beats.filter((b) => b.kind === 'ko'), at = (b: FilmBeat) => speedAt(film.ramps, b.t + 0.05);
    expect(at(kos.at(-1)!)).toBeLessThan(at(kos[0]));
    expect(at(kos[0])).toBeLessThan(0.4);
    expect(film.finale).toBeGreaterThan(0);
    expect(film.finale).toBeLessThan(film.length);
  });

  it('puts the camera where there is room', () => {
    // A wall one metre beside them.
    const wall = (a: P, b: P) => (b.x > 3.2 ? Math.max(0.05, (3.2 - a.x) / (b.x - a.x)) : 1);
    const f = footage(30, undefined, { hips: (b) => (b === 0 ? { x: 2.2, y: 0.95, z: 0 } : b === 1 ? { x: 2.2, y: 0.95, z: 1.5 } : null) }), film = direct(f, wall, 'cuts');
    const beyond = film.shots.filter((s) => frameShot(f, s, (s.from + s.to) / 2).position.x > 3.25);
    expect(beyond).toEqual([]);
    expect(film.shots.filter((s) => s.scale < 0.6).length).toBeLessThan(film.shots.length * 0.2);
  });

  it('does not film across a fall into the street', () => {
    const film = direct(footage(30, undefined, { jumps: [11.2] }), open, 'take');
    expect(film.shots.some((s) => s.from < 11.2 && s.to > 11.2)).toBe(false);
    expect(film.shots.find((s) => s.from > 11.2)!.enter).toBe('whip');
  });

  it('copes with a take in which nothing happened', () => {
    const film = direct(footage(6, []), open, 'take');
    expect(film.length).toBeGreaterThan(2);
    expect(film.finale).toBe(null);
  });
});

describe('the recording', () => {
  it('shows every body again where it was, runs cues once and mends what broke', () => {
    const a = arena({ gap: 1.4 }), rigs = [a.mara.animator.rig, a.thug.animator.rig], tape = new Recorder(rigs, []);
    for (const r of rigs) r.root.visible = true;
    const heard: number[] = [], sounds = tape.tape({ hit: (n: number) => void heard.push(n) }, ['hit']);
    a.fight.onEvent = (e) => { tape.note(e, a.mara, { name: a.fight.stunt.name, finisher: false }); if (e.type === 'hit') sounds.hit(Math.round(tape.now * 1000)); };
    const truth: { t: number; hand: P }[] = [], bone = new Object3D();
    let broken = false;
    for (let i = 0; i < 6 / TICK; i++) {
      tape.now += TICK;
      a.step(i % 40 === 0 ? { light: true } : {});
      if (i === 300) { broken = true; tape.cue(() => (broken = true), true); }
      if (i % 2) continue;
      tape.sample(new Float32Array(0), 1);
      if (i % 90 === 0) { rigs[0].root.updateMatrixWorld(true); bone.position.setFromMatrixPosition(rigs[0].joints.handR.bone.matrixWorld); truth.push({ t: tape.now, hand: { ...bone.position } }); }
    }
    expect(tape.beats.some((b) => b.kind === 'hit')).toBe(true);
    const live = [...heard];
    expect(live.length).toBeGreaterThan(1);
    const player = new FilmPlayer(tape, { props: [], weapons: { show: () => {} }, mend: () => (broken = false), probe: open }, { from: tape.from, to: tape.to });
    tape.on = false;
    player.open('take');
    expect(broken).toBe(false);
    for (const { t, hand } of truth) {
      player.pose(t);
      bone.position.setFromMatrixPosition(rigs[0].joints.handR.bone.matrixWorld);
      expect(Math.hypot(bone.position.x - hand.x, bone.position.y - hand.y, bone.position.z - hand.z)).toBeLessThan(0.02);
    }
    heard.length = 0;
    const count = tape.cues.length;
    while (!player.done) player.update(1 / 60);
    expect(broken).toBe(true);
    expect(tape.cues.length).toBe(count);
    expect(new Set(heard).size).toBe(heard.length);
    expect(heard.every((h) => live.includes(h))).toBe(true);
    // Each view stays sane all the way.
    expect(Number.isFinite(player.view.position.x + player.view.fov)).toBe(true);
  });
});

describe('the music', () => {
  it('lands on the last blow with a whole bar, at a tempo close to what it should be', () => {
    for (const t of [12.3, 31, 47.7, 66]) {
      const { bpm, bars } = fit(t);
      expect(bars! * (240 / bpm)).toBeCloseTo(t, 5);
      expect(Math.abs(bpm - 122)).toBeLessThan(12);
    }
  });
});
