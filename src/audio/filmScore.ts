import { clamp, lerp } from '../core/math';

export interface ScorePlan {
  length: number;
  /** When the last man goes down. The music lands there. */
  finale: number | null;
  /** 0 to 1. */
  intensity: (at: number) => number;
}
const STEPS = 16;
const hz = (semitones: number) => 73.42 * 2 ** (semitones / 12);
/** Root of every bar, in half tones above D. */
const ROOTS = [0, 0, -4, -2, 0, 0, 3, -2];
const BASS = [0, -1, 0, 0, 12, -1, 0, 7, 0, -1, 0, 0, 10, -1, 7, 5];
const LEAD = [24, 19, 27, 19, 31, 27, 24, 19, 26, 19, 27, 19, 31, 34, 31, 27];
const TOMS = [1, 0, 0, 0.5, 0, 0, 0.8, 0, 0.4, 0, 1, 0, 0, 0.7, 0.5, 0.8];

/** The tempo that puts the finale exactly on the first beat of a bar. */
export function fit(finale: number | null, wish = 122) {
  if (!finale || finale < 4) return { bpm: wish, bars: null };
  const bars = Math.max(1, Math.round((finale * wish) / 240));
  return { bpm: (bars * 240) / finale, bars };
}

/** Music for a film, played by code. It gets fuller with the fight, goes under water in slow motion, and stops on the last blow. */
export class FilmScore {
  private readonly out: GainNode;
  private readonly tone: BiquadFilterNode;
  private readonly live = new Set<AudioScheduledSourceNode>();
  private readonly step: number;
  private readonly bars: number | null;
  private next = 0;

  constructor(private readonly c: AudioContext, to: AudioNode, private readonly noise: AudioBuffer, private readonly plan: ScorePlan) {
    const { bpm, bars } = fit(plan.finale);
    this.step = 15 / bpm;
    this.bars = bars;
    this.out = c.createGain();
    this.out.gain.value = 0.62;
    this.tone = c.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 15000;
    this.tone.connect(this.out).connect(to);
  }

  /** Called every frame with film time. */
  update(at: number, speed: number, playing: boolean) {
    const { c } = this, now = c.currentTime;
    this.tone.frequency.setTargetAtTime(lerp(420, 15000, clamp((speed - 0.2) / 0.7, 0, 1) ** 2), now, 0.05);
    this.out.gain.setTargetAtTime(playing ? 0.62 * clamp((this.plan.length - at) / 1.2, 0, 1) : 0, now, 0.06);
    if (!playing || c.state !== 'running') return;
    // After a jump it goes on from there.
    if (Math.abs(this.next * this.step - at) > 0.6) this.next = Math.ceil(at / this.step);
    while (this.next * this.step < at + 0.12) {
      const when = now + Math.max(0, this.next * this.step - at);
      this.play(this.next++, when);
    }
  }
  stop() {
    this.out.gain.setTargetAtTime(0, this.c.currentTime, 0.08);
    for (const s of this.live) s.stop(this.c.currentTime + 0.4);
    setTimeout(() => this.out.disconnect(), 700);
  }

  private voice(source: AudioScheduledSourceNode, when: number, seconds: number, gain: number, attack: number, filter?: [BiquadFilterType, number, number, number]) {
    const { c } = this, g = c.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + seconds);
    if (filter) {
      const f = c.createBiquadFilter();
      f.type = filter[0];
      f.frequency.setValueAtTime(filter[1], when);
      f.frequency.exponentialRampToValueAtTime(filter[2], when + seconds);
      f.Q.value = filter[3];
      source.connect(f).connect(g);
    } else source.connect(g);
    g.connect(this.tone);
    source.start(when);
    source.stop(when + seconds + 0.02);
    this.live.add(source);
    source.onended = () => {
      this.live.delete(source);
      g.disconnect();
    };
  }
  private note(type: OscillatorType, from: number, to: number, when: number, seconds: number, gain: number, attack = 0.004, filter?: [BiquadFilterType, number, number, number]) {
    const o = this.c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, when);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, when + Math.min(seconds, 0.12));
    this.voice(o, when, seconds, gain, attack, filter);
  }
  private air(when: number, seconds: number, gain: number, attack: number, filter: [BiquadFilterType, number, number, number]) {
    const s = this.c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    this.voice(s, when, seconds, gain, attack, filter);
  }

  private play(n: number, when: number) {
    const { step } = this, bar = Math.floor(n / STEPS), i = n % STEPS, bars = this.bars ?? Infinity;
    if (bar >= bars) {
      // The last blow: one hit, and a chord that hangs in the air.
      if (n !== bars * STEPS) return;
      this.note('sine', 120, 36, when, 1.6, 0.95);
      this.air(when, 1.8, 0.3, 0.004, ['lowpass', 5000, 160, 0.7]);
      for (const s of [0, 7, 12, 14, 19, 24]) for (const off of [-0.05, 0.06]) this.note('sawtooth', hz(s + off), hz(s + off), when, 4.2, 0.055, 0.03, ['lowpass', 1500, 180, 0.8]);
      return;
    }
    const k = this.plan.intensity(n * step), root = ROOTS[bar % ROOTS.length], last = bars - bar;
    // Two beats of silence just before it.
    if (last === 1 && i >= 12) return;
    const opening = bar < 1;
    if (i % STEPS === 0) for (const s of [12, 19, 24]) this.note('sawtooth', hz(s + root), hz(s + root), when, step * 17, 0.03 + k * 0.012, 0.2, ['lowpass', 380 + k * 700, 300, 0.6]);
    if (!opening) {
      const b = BASS[i];
      if (b >= 0) {
        const f = hz(root + b - (b === 12 ? 12 : 0));
        this.note('sawtooth', f, f, when, step * 1.5, 0.17, 0.004, ['lowpass', 260 + k * 1500, 130, 5]);
        this.note('sine', f / (f > 90 ? 2 : 1), f / (f > 90 ? 2 : 1), when, step * 1.4, 0.2);
      }
    }
    if (i % 8 === 0 || (k > 0.4 && i % 4 === 0) || (k > 0.6 && i === 14)) this.note('sine', 150, 44, when, 0.26, 0.72);
    if (!opening && k > 0.32 && i % 8 === 4) {
      this.air(when, 0.19, 0.3, 0.002, ['bandpass', 1900, 900, 0.8]);
      this.note('triangle', 210, 120, when, 0.11, 0.24);
    }
    if (k > 0.26 && (i % 4 === 2 || k > 0.55)) this.air(when, i % 4 === 2 ? 0.09 : 0.035, i % 4 === 2 ? 0.075 : 0.045, 0.001, ['highpass', 7600, 7600, 0.7]);
    if (TOMS[i] && (bar % 4 === 3 || k > 0.62 || last <= 2)) this.note('sine', 128 + (i % 5) * 14, 66, when, 0.3, 0.34 * TOMS[i]);
    if (k > 0.5 || last <= 4) {
      const f = hz(root + LEAD[(i + bar * 3) % LEAD.length]);
      this.note('square', f, f, when, step * 1.2, 0.028 + k * 0.03, 0.003, ['lowpass', 1200 + k * 2600, 500, 2]);
    }
    if (last === 2 && i === 0) this.air(when, step * 27, 0.2, step * 25, ['bandpass', 400, 6500, 1.4]);
  }
}
