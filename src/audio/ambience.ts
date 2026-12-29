import { Synth, type Filter } from './synth';

/** A steady sound: filtered noise that swells slowly by itself, or a hum. */
type Bed = { noise: Filter; gain: number; rate?: number; swell?: [seconds: number, share: number]; pan?: number } | { hum: number; gain: number };
type Moment = 'drip' | 'siren' | 'horn' | 'creak' | 'clink' | 'train' | 'steam' | 'gust' | 'voice' | 'thunder' | 'bell' | 'crackle' | 'fan' | 'sprinkler' | 'bird' | 'dog' | 'rails' | 'chime' | 'owl' | 'foghorn' | 'gull' | 'wave' | 'groan' | 'twig' | 'saw';
/** What a place sounds like when nobody moves. */
export interface Air { beds: readonly Bed[]; moments: readonly (readonly [Moment, every: number])[] }

const RAIN: Bed[] = [
  { noise: ['highpass', 3400, 3400, 0.5], gain: 0.03, pan: -0.3 }, { noise: ['highpass', 4200, 4200, 0.5], gain: 0.022, rate: 0.83, pan: 0.4 },
  { noise: ['bandpass', 700, 700, 0.6], gain: 0.036, rate: 0.6 }, { noise: ['lowpass', 190, 190, 0.6], gain: 0.06, rate: 0.5 },
];
const CITY: Bed[] = [{ noise: ['lowpass', 150, 150, 0.8], gain: 0.09, rate: 0.4, swell: [13, 0.4] }, { noise: ['bandpass', 420, 420, 0.8], gain: 0.014, rate: 0.7, swell: [7, 0.6] }];
/** Many people far away: bands of noise around the vowels, each swelling at its own pace. */
const PEOPLE: Bed[] = [[480, 2.3, -0.6], [720, 1.7, 0.5], [1080, 1.3, -0.2], [1650, 2.9, 0.3]].map(([f, s, pan], i) => ({ noise: ['bandpass', f, f, 3.4], gain: 0.03 / (1 + i * 0.5), rate: 0.7 + i * 0.13, swell: [s, 0.75], pan }) as Bed);
const NEON: Bed = { hum: 60, gain: 0.005 };

export const AIRS = {
  rainStreet: { beds: [...RAIN, ...CITY, NEON], moments: [['drip', 2.5], ['siren', 40], ['horn', 23], ['thunder', 55]] },
  street: { beds: [...CITY, ...PEOPLE.slice(0, 2), NEON], moments: [['siren', 45], ['horn', 19], ['voice', 9]] },
  bar: { beds: [...RAIN.slice(2), ...PEOPLE, NEON, { noise: ['highpass', 2600, 2600, 0.6], gain: 0.007 }], moments: [['clink', 6], ['steam', 9], ['fan', 14]] },
  kitchen: { beds: [{ noise: ['highpass', 3000, 3000, 0.6], gain: 0.022, swell: [3.1, 0.5] }, { noise: ['lowpass', 260, 260, 0.8], gain: 0.07, rate: 0.6 }, { hum: 50, gain: 0.006 }], moments: [['clink', 3], ['steam', 4], ['drip', 6]] },
  hall: { beds: [{ hum: 100, gain: 0.005 }, { noise: ['lowpass', 210, 210, 0.8], gain: 0.07, rate: 0.4, swell: [17, 0.3] }], moments: [['drip', 3], ['creak', 12], ['horn', 40]] },
  boiler: { beds: [{ hum: 50, gain: 0.012 }, { noise: ['lowpass', 170, 170, 1.4], gain: 0.16, rate: 0.5, swell: [2.2, 0.35] }, { noise: ['bandpass', 1900, 1900, 0.8], gain: 0.01 }], moments: [['steam', 5], ['creak', 7], ['drip', 5]] },
  room: { beds: [{ noise: ['lowpass', 240, 240, 0.7], gain: 0.05, rate: 0.4 }, NEON], moments: [['creak', 14], ['clink', 13]] },
  yard: { beds: [...RAIN, { noise: ['lowpass', 120, 120, 0.9], gain: 0.13, rate: 0.35, swell: [11, 0.4] }], moments: [['train', 38], ['horn', 21], ['creak', 9], ['thunder', 48]] },
  roofs: { beds: [...RAIN, { noise: ['bandpass', 300, 300, 0.9], gain: 0.05, rate: 0.5, swell: [6, 0.7] }], moments: [['gust', 7], ['siren', 28], ['thunder', 45], ['horn', 26]] },
  home: { beds: [{ noise: ['highpass', 3600, 3600, 0.5], gain: 0.009 }, { noise: ['lowpass', 230, 230, 0.7], gain: 0.05, rate: 0.4, swell: [12, 0.4] }, { hum: 60, gain: 0.003 }], moments: [['crackle', 0.5], ['train', 60], ['drip', 11]] },
  suburb: { beds: [{ noise: ['bandpass', 5200, 5200, 9], gain: 0.02, swell: [2.4, 0.7], pan: 0.4 }, { noise: ['bandpass', 4400, 4400, 11], gain: 0.016, swell: [3.1, 0.7], pan: -0.5 }, { noise: ['lowpass', 260, 260, 0.6], gain: 0.045, rate: 0.5, swell: [9, 0.5] }], moments: [['sprinkler', 11], ['bird', 5], ['dog', 24], ['horn', 60]] },
  house: { beds: [{ hum: 60, gain: 0.004 }, { noise: ['lowpass', 220, 220, 0.7], gain: 0.045, rate: 0.4 }], moments: [['creak', 11], ['bird', 17], ['clink', 20], ['fan', 15]] },
  screens: { beds: [{ hum: 120, gain: 0.006 }, { noise: ['highpass', 6200, 6200, 0.6], gain: 0.008 }, { noise: ['lowpass', 200, 200, 0.8], gain: 0.08, rate: 0.4 }, ...PEOPLE.slice(1, 3)], moments: [['fan', 7], ['voice', 6], ['creak', 18]] },
  station: { beds: [{ hum: 100, gain: 0.007 }, { noise: ['lowpass', 170, 170, 0.9], gain: 0.11, rate: 0.4, swell: [12, 0.5] }, PEOPLE[0]], moments: [['chime', 26], ['train', 30], ['drip', 6], ['voice', 14]] },
  tunnel: { beds: [{ noise: ['lowpass', 150, 150, 1.1], gain: 0.15, rate: 0.35, swell: [8, 0.5] }, { noise: ['bandpass', 420, 420, 1.4], gain: 0.02, swell: [5, 0.7] }], moments: [['drip', 2], ['train', 24], ['creak', 13], ['crackle', 0.8]] },
  train: { beds: [{ noise: ['lowpass', 140, 140, 1.2], gain: 0.26, rate: 0.5, swell: [1.4, 0.2] }, { noise: ['bandpass', 640, 640, 0.9], gain: 0.03, swell: [3.4, 0.5] }, { hum: 75, gain: 0.006 }], moments: [['rails', 1.1], ['creak', 6], ['clink', 9]] },
  trainRoof: { beds: [{ noise: ['bandpass', 480, 480, 0.6], gain: 0.12, swell: [2.6, 0.45] }, { noise: ['highpass', 2400, 2400, 0.5], gain: 0.03, swell: [1.7, 0.5] }, { noise: ['lowpass', 130, 130, 1.1], gain: 0.22, rate: 0.5 }], moments: [['rails', 1.1], ['gust', 4], ['creak', 9]] },
  forest: { beds: [{ noise: ['bandpass', 520, 520, 0.5], gain: 0.035, swell: [8, 0.8], pan: -0.4 }, { noise: ['bandpass', 1300, 1300, 0.6], gain: 0.012, swell: [5.5, 0.8], pan: 0.5 }, { noise: ['lowpass', 160, 160, 0.7], gain: 0.04, rate: 0.4 }], moments: [['owl', 23], ['twig', 7], ['gust', 12], ['bird', 31], ['creak', 19]] },
  creek: { beds: [{ noise: ['bandpass', 1500, 1500, 0.7], gain: 0.045, swell: [1.3, 0.25] }, { noise: ['bandpass', 640, 640, 1.1], gain: 0.04, rate: 0.8, swell: [0.9, 0.3] }, { noise: ['lowpass', 200, 200, 0.7], gain: 0.04, rate: 0.4 }], moments: [['owl', 27], ['twig', 9], ['drip', 3], ['gust', 16]] },
  mill: { beds: [{ hum: 50, gain: 0.014 }, { noise: ['bandpass', 1900, 1900, 5], gain: 0.03, swell: [3.6, 0.6] }, { noise: ['lowpass', 180, 180, 0.9], gain: 0.08, rate: 0.5 }], moments: [['saw', 8], ['creak', 7], ['twig', 12]] },
  cabin: { beds: [{ noise: ['lowpass', 230, 230, 0.7], gain: 0.05, rate: 0.4, swell: [7, 0.5] }, { noise: ['bandpass', 520, 520, 0.6], gain: 0.012, swell: [8, 0.8] }], moments: [['crackle', 0.4], ['creak', 8], ['owl', 34], ['gust', 15]] },
  blaze: { beds: [{ noise: ['lowpass', 320, 320, 0.8], gain: 0.14, rate: 0.6, swell: [1.9, 0.4] }, { noise: ['bandpass', 1100, 1100, 0.7], gain: 0.035, swell: [1.1, 0.5] }], moments: [['crackle', 0.12], ['twig', 1.6], ['gust', 8], ['creak', 6]] },
  quay: { beds: [...RAIN, { noise: ['lowpass', 210, 210, 0.7], gain: 0.12, rate: 0.4, swell: [6.4, 0.7] }, { noise: ['bandpass', 420, 420, 0.7], gain: 0.05, swell: [4.3, 0.7], pan: 0.4 }], moments: [['wave', 6], ['groan', 11], ['foghorn', 38], ['gust', 8], ['gull', 21], ['bell', 34]] },
  gale: { beds: [...RAIN, { noise: ['bandpass', 380, 380, 0.7], gain: 0.13, swell: [3.7, 0.6], pan: -0.3 }, { noise: ['bandpass', 760, 760, 1.6], gain: 0.03, swell: [2.6, 0.8], pan: 0.4 }, { noise: ['lowpass', 150, 150, 0.9], gain: 0.16, rate: 0.35, swell: [7, 0.6] }], moments: [['wave', 4], ['groan', 6], ['gust', 5], ['foghorn', 44]] },
  bilge: { beds: [{ hum: 42, gain: 0.014 }, { noise: ['lowpass', 130, 130, 1.1], gain: 0.2, rate: 0.35, swell: [6, 0.5] }, { hum: 120, gain: 0.004 }], moments: [['groan', 5], ['wave', 9], ['drip', 3], ['steam', 13], ['foghorn', 50]] },
  freezer: { beds: [{ hum: 50, gain: 0.012 }, { noise: ['bandpass', 900, 900, 0.7], gain: 0.03, swell: [9, 0.3] }, { noise: ['lowpass', 170, 170, 0.9], gain: 0.1, rate: 0.5 }], moments: [['fan', 5], ['clink', 9], ['creak', 10], ['steam', 12]] },
  stage: { beds: [{ noise: ['lowpass', 180, 180, 0.7], gain: 0.05, rate: 0.4 }, { hum: 50, gain: 0.003 }], moments: [['creak', 16]] },
} satisfies Record<string, Air>;
export type AirName = keyof typeof AIRS;

/** The place itself, heard. */
export class Ambience extends Synth {
  private readonly next: number[];
  private readonly out: GainNode;
  constructor(c: BaseAudioContext, to: AudioNode, noise: AudioBuffer, private readonly air2: Air, echo: AudioNode | null = null, private readonly random: () => number = Math.random) {
    const out = c.createGain();
    super(c, out, noise);
    this.out = out;
    this.echo = echo;
    out.gain.setValueAtTime(0.0001, c.currentTime);
    out.gain.exponentialRampToValueAtTime(1, c.currentTime + 2);
    out.connect(to);
    for (const b of air2.beds) this.bed(b);
    this.next = air2.moments.map(([, every]) => c.currentTime + every * (0.3 + random()));
  }

  private bed(b: Bed) {
    const { c } = this, g = c.createGain();
    g.gain.value = b.gain;
    if ('hum' in b) {
      for (const [k, share] of [[1, 1], [2, 0.6], [3, 0.25], [5, 0.1]]) {
        const o = c.createOscillator(), low = c.createGain();
        o.frequency.value = b.hum * k;
        low.gain.value = share;
        o.connect(low).connect(g);
        o.start();
        this.live.add(o);
      }
      g.connect(this.out);
      return;
    }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), p = c.createStereoPanner();
    s.buffer = this.noise;
    s.loop = true;
    s.playbackRate.value = b.rate ?? 1;
    [f.type, f.frequency.value, , f.Q.value] = b.noise;
    p.pan.value = b.pan ?? 0;
    s.connect(f).connect(g).connect(p).connect(this.out);
    s.start(c.currentTime, this.random());
    this.live.add(s);
    if (b.swell) {
      const o = c.createOscillator(), depth = c.createGain();
      o.frequency.value = 1 / b.swell[0];
      depth.gain.value = b.gain * b.swell[1];
      o.connect(depth).connect(g.gain);
      o.start();
      this.live.add(o);
    }
  }

  /** Called every frame. */
  update() {
    const { c } = this, now = c.currentTime;
    this.air2.moments.forEach(([what, every], i) => {
      if (now < this.next[i]) return;
      this.next[i] = now + every * (0.45 + this.random() * 1.1);
      this.moment(what, now + 0.02);
    });
  }
  stop(seconds = 0.6) {
    const t = this.c.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, seconds / 3);
    for (const s of this.live) try { s.stop(t + seconds * 1.5); } catch { /* Already over. */ }
  }

  private moment(what: Moment, t: number) {
    const r = this.random, pan = r() * 1.6 - 0.8, far = 0.5, at = { pan, far }, v = 0.85 + r() * 0.3;
    switch (what) {
      case 'drip': return this.note('sine', 1500 * v, 900 * v, t, 0.07, 0.03, 0.001, undefined, at);
      case 'siren':
        for (let k = 0; k < 5; k++) {
          this.note('triangle', 620, 760, t + k * 1.1, 0.6, 0.006, 0.08, ['lowpass', 900, 900, 1], at);
          this.note('triangle', 760, 610, t + k * 1.1 + 0.55, 0.6, 0.006, 0.08, ['lowpass', 900, 900, 1], at);
        }
        return;
      case 'horn':
        for (const f of [311, 392]) this.note('sawtooth', f * v, f * v, t, 0.3 + r() * 0.5, 0.007, 0.03, ['lowpass', 700, 600, 1], at);
        return;
      case 'creak': return this.note('sawtooth', 92 * v, 140 * v, t, 0.5 + r() * 0.5, 0.02, 0.12, ['bandpass', 520 * v, 900, 7], at);
      case 'clink':
        for (const f of [2300, 3650]) this.note('triangle', f * v, f * v * 0.99, t, 0.2, 0.011, 0.001, undefined, at);
        return r() < 0.4 ? this.note('triangle', 2700 * v, 2680 * v, t + 0.11, 0.16, 0.008, 0.001, undefined, at) : undefined;
      case 'train':
        this.air(t, 9, 0.07, 4, ['lowpass', 260, 180, 0.9], at);
        for (let k = 0; k < 11; k++) for (const d of [0, 0.14]) this.air(t + 1.5 + k * 0.62 + d, 0.09, 0.035 * Math.sin(((k + 1) / 12) * Math.PI), 0.004, ['bandpass', 380, 260, 1.6], at);
        return;
      case 'steam': return this.air(t, 0.8 + r(), 0.022, 0.15, ['highpass', 2600, 4600, 0.6], at);
      case 'gust': return this.air(t, 3 + r() * 2, 0.06, 1.3, ['bandpass', 260 * v, 520 * v, 1.6], { pan });
      case 'voice': {
        // Two or three syllables from round the corner. No words.
        const f = r() < 0.5 ? 128 : 205;
        for (let k = 0, at0 = t; k < 2 + r() * 3; k++, at0 += 0.14 + r() * 0.12) this.note('sawtooth', f * (0.9 + r() * 0.35), f * (0.85 + r() * 0.3), at0, 0.17, 0.011, 0.03, ['bandpass', 520 + r() * 700, 480 + r() * 500, 3.2], at);
        return;
      }
      case 'thunder':
        this.air(t, 5, 0.17, 0.5, ['lowpass', 170, 60, 0.7], at);
        return this.air(t + 0.7, 3.4, 0.1, 0.3, ['lowpass', 240, 80, 0.7], { pan: -pan, far });
      case 'bell':
        for (const [f, g] of [[196, 0.03], [392, 0.016], [587, 0.01]]) this.note('sine', f, f, t, 4, g, 0.004, undefined, at);
        return;
      case 'sprinkler':
        for (let k = 0; k < 26; k++) this.air(t + k * 0.13, 0.07, 0.013 * Math.sin(((k + 1) / 27) * Math.PI), 0.004, ['bandpass', 3400 + k * 40, 2600, 1.4], at);
        return;
      case 'bird': {
        const f = 2300 + r() * 1500;
        for (let k = 0, n = 2 + Math.floor(r() * 4); k < n; k++) this.note('sine', f * (1 + (k % 2) * 0.18), f * (0.86 + r() * 0.3), t + k * (0.11 + r() * 0.05), 0.08, 0.008, 0.01, undefined, at);
        return;
      }
      case 'dog':
        for (let k = 0; k < 2 + r() * 2; k++) this.note('sawtooth', 340 * v, 170 * v, t + k * 0.34, 0.13, 0.016, 0.008, ['bandpass', 760, 420, 2.2], at);
        return;
      // Wheels over a joint: two axles, then two more.
      case 'rails':
        for (const d of [0, 0.13, 0.42, 0.55]) this.air(t + d, 0.08, 0.05 * v, 0.003, ['bandpass', 300, 190, 1.5], { pan: pan * 0.3 });
        return;
      case 'chime':
        for (const [k, f] of [659, 523, 587, 392].entries()) this.note('sine', f, f, t + k * 0.42, 1.3, 0.016, 0.004, undefined, at);
        return;
      case 'owl':
        for (const [d, l] of [[0, 0.22], [0.5, 0.14], [0.72, 0.5]]) this.note('sine', 372 * v, 330 * v, t + d, l, 0.02, 0.05, undefined, at);
        return;
      case 'twig': return this.air(t, 0.03, 0.05 * v, 0.001, ['bandpass', 1700 * v, 900, 2.2], at);
      case 'saw': return this.note('sawtooth', 210, 640 * v, t, 1.5, 0.009, 0.3, ['bandpass', 1700, 2900, 4], at);
      case 'crackle': return this.air(t, 0.012, 0.012, 0.001, ['highpass', 2600, 2200, 0.8], { pan });
      // A ship out there, one note and its shadow.
      case 'foghorn':
        for (const [f, g] of [[87, 0.05], [130.8, 0.026], [88.2, 0.04]]) this.note('sawtooth', f, f * 0.985, t, 3.2, g, 0.25, ['lowpass', 330, 240, 0.9], at);
        return;
      case 'gull':
        for (let k = 0, n = 2 + r() * 3; k < n; k++) this.note('sawtooth', 1150 * v, 760 * v, t + k * 0.3, 0.24, 0.007, 0.04, ['bandpass', 1700, 1200, 3], at);
        return;
      case 'wave':
        this.air(t, 2.6, 0.09, 0.5, ['lowpass', 420, 150, 0.7], at);
        return this.air(t + 0.35, 2.2, 0.024, 0.2, ['highpass', 1500, 2600, 0.5], at);
      case 'groan': return this.note('sawtooth', 58 * v, 71 * v, t, 1.7 + r(), 0.035, 0.5, ['bandpass', 300 * v, 480, 9], at);
      case 'fan': return this.air(t, 2.4, 0.012, 1, ['bandpass', 900, 700, 1.2], at);
    }
  }
}

/** The small sounds of the menus. */
export class UiSounds extends Synth {
  private get now() {
    return this.c.currentTime + 0.004;
  }
  move() { this.note('triangle', 520, 500, this.now, 0.045, 0.05, 0.001); }
  accept() {
    this.note('triangle', 392, 392, this.now, 0.09, 0.09, 0.001);
    this.note('triangle', 587, 587, this.now + 0.055, 0.2, 0.09, 0.001);
  }
  back() { this.note('triangle', 440, 300, this.now, 0.12, 0.08, 0.001); }
  no() { this.note('square', 150, 128, this.now, 0.14, 0.045, 0.002, ['lowpass', 700, 400, 0.8]); }
  /** Something earned or bought. */
  gain() {
    for (const [k, f] of [440, 587, 698, 880].entries()) this.note('triangle', f, f, this.now + k * 0.075, 0.5, 0.1, 0.002);
    this.air(this.now, 0.5, 0.03, 0.2, ['highpass', 5000, 8000, 0.6]);
  }
  /** A drill step that was right. */
  tick(step: number) { this.note('triangle', 587 * 2 ** ([0, 3, 5, 7, 10, 12][Math.min(step, 5)] / 12), 587 * 2 ** ([0, 3, 5, 7, 10, 12][Math.min(step, 5)] / 12), this.now, 0.16, 0.1, 0.001); }
}
