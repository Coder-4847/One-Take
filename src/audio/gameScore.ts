import { clamp, damp } from '../core/math';
import { Synth } from './synth';
import { TUNES, type Tune, type TuneName } from './tunes';

const hz = (semitones: number) => 73.42 * 2 ** (semitones / 12);
/** How far ahead notes are handed to the browser, in seconds. */
const AHEAD = 0.16;

/** From which intensity each part of the band plays along. */
export const LAYERS = { arp: 0.04, bass: 0.16, kick: 0.2, hat: 0.3, wood: 0.34, snare: 0.42, clank: 0.45, lead: 0.56, tom: 0.64, high: 0.84 };

/**
 * Music that follows the fight. The tune never stops; what changes is how many of the band play.
 * New parts come in on a beat, so it always sounds meant.
 */
export class GameScore extends Synth {
  private tune: Tune;
  private step = 0;
  private when = 0;
  private bar = 0;
  /** What the fight asks for, what it has reached, and what is playing in this half bar. */
  private want = 0;
  private level = 0;
  private playing = 0;
  private readonly out: GainNode;
  private readonly tone: BiquadFilterNode;
  private accents = 0;
  private stopped = false;

  constructor(c: BaseAudioContext, to: AudioNode, noise: AudioBuffer, name: TuneName, at = c.currentTime + 0.08) {
    const tone = c.createBiquadFilter();
    super(c, tone, noise);
    this.tune = TUNES[name];
    this.tone = tone;
    tone.type = 'lowpass';
    tone.frequency.value = 16000;
    this.out = c.createGain();
    this.out.gain.setValueAtTime(0.0001, c.currentTime);
    this.out.gain.exponentialRampToValueAtTime(1, at + 1.2);
    tone.connect(this.out).connect(to);
    // An echo on the dotted eighth.
    const delay = c.createDelay(1.5), back = c.createGain(), dull = c.createBiquadFilter(), wet = c.createGain();
    delay.delayTime.value = Math.min(1.4, 45 / this.tune.bpm);
    back.gain.value = 0.34;
    dull.type = 'lowpass';
    dull.frequency.value = 2400;
    wet.gain.value = 0.5;
    delay.connect(dull).connect(back).connect(delay);
    dull.connect(wet).connect(tone);
    this.echo = delay;
    this.when = at;
  }

  /** Where the music stands now, from 0 to 1. */
  get intensity() {
    return this.playing;
  }

  /** Called every frame. `slow` is the speed of time: slow motion takes the music under water. */
  update(dt: number, want: number, slow = 1) {
    this.want = clamp(want, 0, 1);
    // It rises fast and settles slowly.
    this.level = damp(this.level, this.want, this.want > this.level ? 0.35 : 3.2, dt);
    const { c } = this;
    this.tone.frequency.setTargetAtTime(500 + 15500 * clamp((slow - 0.2) / 0.7, 0, 1) ** 2, c.currentTime, 0.05);
    if ((c as AudioContext).state !== 'running' || this.stopped) return;
    // After a hidden tab it goes on from now.
    if (this.when < c.currentTime - 0.3) this.when = c.currentTime + 0.05;
    this.fill(c.currentTime + AHEAD);
  }
  /** Writes notes up to this moment. */
  fill(until: number) {
    const sixteenth = 15 / this.tune.bpm;
    while (this.when < until) {
      if (this.step % 8 === 0) this.playing = this.level;
      const late = this.step % 4 === 2 ? (this.tune.swing ?? 0) * sixteenth * 2 : 0;
      this.play(this.step, this.when + late, sixteenth);
      this.when += sixteenth;
      if (++this.step === 16) {
        this.step = 0;
        this.bar++;
      }
    }
  }
  /** Sets the band at once, for a preview. */
  jump(level: number) {
    this.want = this.level = this.playing = level;
  }

  /** A knockout: the drums answer on the next eighth. */
  accent(big = false) {
    this.accents = Math.max(this.accents, big ? 2 : 1);
  }

  /** The last blow, or the last breath. The band stops and one chord stays. */
  end(won: boolean) {
    if (this.stopped) return;
    this.stopped = true;
    const { c, tune: { key } } = this, t = c.currentTime + 0.03;
    for (const s of this.live) try { s.stop(t + 0.25); } catch { /* It had not begun. */ }
    this.tone.frequency.cancelScheduledValues(t);
    this.tone.frequency.setValueAtTime(won ? 9000 : 1400, t);
    this.boom(t, 1);
    if (won) this.air(t, 2.2, 0.16, 0.004, ['highpass', 5200, 7400, 0.5]);
    for (const s of won ? [0, 7, 12, 16, 19, 26] : [0, 6, 12, 15]) for (const off of [-0.06, 0.06]) this.note('sawtooth', hz(12 + key + s + off), hz(12 + key + s + off), t, won ? 5 : 3.4, 0.032, 0.03, ['lowpass', won ? 2100 : 700, 200, 0.7], { far: 0.3 });
  }
  /** Fades away. */
  stop(seconds = 0.5) {
    this.stopped = true;
    const t = this.c.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, seconds / 3);
    for (const s of this.live) try { s.stop(t + seconds + 0.2); } catch { /* It had not begun. */ }
    if ('close' in this.c) setTimeout(() => this.out.disconnect(), (seconds + 0.6) * 1000);
  }

  // ---- The band

  private boom(t: number, g: number) {
    this.note('sine', 118, 34, t, 0.9, 0.7 * g);
    this.air(t, 0.16, 0.18 * g, 0.002, ['lowpass', 900, 120, 0.7]);
  }
  private kick(t: number, g: number) {
    this.note('sine', 158, 46, t, 0.22, 0.44 * g, 0.002);
    this.air(t, 0.02, 0.2 * g, 0.001, ['highpass', 2600, 1800, 0.7]);
  }
  private snare(t: number, g: number) {
    this.air(t, 0.2, 0.42 * g, 0.001, ['bandpass', 2700, 1500, 0.5], { far: 0.12 });
    this.note('triangle', 232, 148, t, 0.12, 0.22 * g, 0.001);
  }
  private melody(voice: Tune['voice'], semis: number, t: number, long: number, g: number) {
    const f = hz(semis), place = { far: 0.32, pan: 0.12 };
    if (voice === 'keys') {
      // An old electric piano: a round tone with a small bell that dies first.
      this.note('sine', f, f, t, long * 2.4, 0.2 * g, 0.004, undefined, place);
      this.note('triangle', f, f, t, long * 1.3, 0.09 * g, 0.003, undefined, place);
      this.note('sine', f * 4, f * 4, t, 0.32, 0.045 * g, 0.002, undefined, place);
    } else if (voice === 'pluck') {
      // A string that is picked: bright for an instant, then soft.
      this.note('sawtooth', f, f, t, 0.62, 0.19 * g, 0.002, ['lowpass', Math.min(7200, f * 9), f * 1.3, 1.6], place);
      this.note('triangle', f * 2.003, f * 2.003, t, 0.3, 0.07 * g, 0.002, undefined, place);
    } else if (voice === 'strings') for (const off of [-0.09, 0.08]) this.note('sawtooth', f * 2 ** (off / 12), f * 2 ** (off / 12), t, long * 1.5, 0.085 * g, 0.07, ['lowpass', 1500 + f, 700, 0.6], { far: 0.3, pan: off * 5 });
    else {
      for (const off of [-0.07, 0.07]) this.note('sawtooth', f * 2 ** (off / 12), f * 2 ** (off / 12), t, long * 1.15, 0.095 * g, 0.02, ['lowpass', 900 + f * 3, 420, 1.4], { far: 0.2, pan: off * 4 });
      this.note('square', f / 2, f / 2, t, long, 0.03 * g, 0.02, ['lowpass', 700, 300, 0.8]);
    }
  }

  private play(i: number, t: number, sixteenth: number) {
    const { tune, bar, playing: k } = this, { key, kit } = tune;
    const chord = tune.chords[bar % tune.chords.length], phrase = bar % 4, L = LAYERS, late = phrase === 3 && i >= 12;
    const hit = (line: string) => (line[i] === 'X' ? 1 : line[i] === 'x' ? 0.62 : 0);
    const grow = (from: number) => clamp(0.55 + (k - from) * 1.6, 0.55, 1);

    if (this.accents && i % 2 === 0) {
      this.boom(t, this.accents > 1 ? 1 : 0.7);
      this.air(t, this.accents > 1 ? 2 : 1.1, 0.2, 0.002, ['highpass', 5600, 7800, 0.5], { pan: 0.3 });
      this.accents = 0;
    }
    if (i === 0) {
      // Pads: three voices, slightly apart, that open up with the fight.
      for (const [n, s] of chord.slice(1, 4).entries()) for (const off of [-0.07, 0.07]) {
        const f = hz(12 + key + s + off);
        this.note('sawtooth', f, f, t, sixteenth * 17.5, 0.026 * (tune.pad ?? 1), sixteenth * 2.5, ['lowpass', 620 + k * 1900, 480, 0.5], { pan: (n - 1) * 0.5 + off * 2 });
      }
      this.note('sine', hz(key + chord[0] + (chord[0] < -3 ? 12 : 0)), hz(key + chord[0] + (chord[0] < -3 ? 12 : 0)), t, sixteenth * 16, 0.07, 0.05);
    }
    const a = tune.arp[i];
    if (a !== null && k >= L.arp - 0.05) {
      const f = hz(24 + key + chord[a]);
      this.note('triangle', f, f, t, 0.34, 0.085 * grow(L.arp), 0.003, ['lowpass', 1300 + k * 3800, 600, 1], { far: 0.4, pan: i % 4 < 2 ? -0.35 : 0.35 });
    }
    const b = tune.bass[(bar % 2) * 16 + i];
    if (b !== null && k >= L.bass) {
      const f = hz(key + chord[0] + b), low = f > 98 ? f / 2 : f;
      this.note('sawtooth', low, low, t, sixteenth * 1.7, 0.12 * grow(L.bass), 0.004, ['lowpass', 320 + k * 1900, 160, 3]);
      this.note('sine', low, low, t, sixteenth * 1.8, 0.12);
    }
    if (k >= L.kick && hit(kit.kick)) this.kick(t, hit(kit.kick) * grow(L.kick));
    if (k >= L.hat && hit(kit.hat)) this.air(t, i % 4 === 2 ? 0.075 : 0.032, 0.13 * hit(kit.hat) * grow(L.hat), 0.001, ['highpass', 7800, 8200, 0.7], { pan: 0.22 });
    if (k >= L.wood && hit(kit.wood)) this.note('sine', i % 3 ? 830 : 1110, i % 3 ? 800 : 1070, t, 0.07, 0.1 * grow(L.wood), 0.001, undefined, { pan: i % 3 ? -0.45 : 0.45, far: 0.2 });
    if (k >= L.snare && hit(kit.snare)) this.snare(t, hit(kit.snare) * grow(L.snare));
    if (k >= L.clank && hit(kit.clank)) for (const [f, g] of [[610, 0.05], [1490, 0.035], [2310, 0.02]]) this.note('triangle', f, f * 0.99, t, 0.22, g * hit(kit.clank) * 1.3, 0.001, undefined, { pan: -0.3, far: 0.3 });
    if (k >= L.tom && hit(kit.tom)) this.note('sine', 128 + (i % 5) * 16, 62, t, 0.3, 0.28 * hit(kit.tom) * grow(L.tom), 0.002, undefined, { pan: (i % 5) * 0.2 - 0.4 });
    // A roll into the next phrase.
    else if (late && k >= L.snare) this.note('sine', 210 - (i - 12) * 26, 70, t, 0.24, 0.24, 0.002, undefined, { pan: (i - 13.5) * 0.25 });
    if (i === 0 && phrase === 0 && k >= L.lead && bar) this.air(t, 1.5, 0.15, 0.002, ['highpass', 5200, 7600, 0.5], { pan: -0.25 });

    // In a quiet moment the melody only comes every other phrase.
    if (i % 2 === 0) {
      const at = ((bar * 8 + i / 2) % tune.lead.length + tune.lead.length) % tune.lead.length, n = tune.lead[at];
      const quiet = k < L.bass && Math.floor(bar / 4) % 2 === 1;
      if (n !== null && (k >= L.lead || quiet)) {
        let long = 2;
        for (let j = at + 1; j < tune.lead.length && tune.lead[j] === null && long < 8; j++) long += 2;
        this.melody(quiet && tune.voice === 'brass' ? 'keys' : tune.voice, 24 + key + n - (tune.voice === 'brass' ? 12 : 0), t, long * sixteenth, quiet ? 0.9 : grow(L.lead));
        if (k >= L.high) this.melody('strings', 36 + key + n - (tune.voice === 'brass' ? 12 : 0), t, long * sixteenth, 0.62);
      }
    }
  }
}
