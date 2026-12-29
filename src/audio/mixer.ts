import { seededRandom } from '../core/math';

export type Bus = 'effects' | 'music' | 'ambience' | 'ui';
export interface Levels { master: number; effects: number; music: number; ambience: number }
/** How a place answers: seconds of echo, how much of it, and how dull it is. */
export interface Echo { seconds: number; amount: number; dull: number }
export const ECHOES = {
  street: { seconds: 1.3, amount: 0.16, dull: 2600 },
  room: { seconds: 0.55, amount: 0.2, dull: 4200 },
  tiles: { seconds: 0.95, amount: 0.3, dull: 6400 },
  hall: { seconds: 1.9, amount: 0.3, dull: 3400 },
  open: { seconds: 1.7, amount: 0.1, dull: 1700 },
  tunnel: { seconds: 2.6, amount: 0.36, dull: 2300 },
  car: { seconds: 0.4, amount: 0.24, dull: 3600 },
} satisfies Record<string, Echo>;

/** The sound of an empty place after a clap, worked out: early walls first, then a tail that gets duller. */
export function answer(c: BaseAudioContext, { seconds, dull }: Echo) {
  const n = Math.floor(c.sampleRate * seconds), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch), random = seededRandom(31 + ch);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, cut = Math.min(0.95, (dull * (1 - t * 0.75) * 6.28) / c.sampleRate);
      low += ((random() * 2 - 1) - low) * cut;
      d[i] = low * (1 - t) ** 3.2;
    }
    for (const ms of [11, 19, 29, 43]) {
      const i = Math.floor(((ms + ch * 3) / 1000) * c.sampleRate);
      if (i < n) d[i] += 0.5 * (ch ? -1 : 1);
    }
  }
  return b;
}

/** Everything that is heard comes together here. One volume for each kind of sound, and the echo of the place. */
export class Mixer {
  context: AudioContext | null = null;
  noise: AudioBuffer | null = null;
  private buses: Record<Bus, GainNode> | null = null;
  private master: GainNode | null = null;
  private wet: GainNode | null = null;
  private room: ConvolverNode | null = null;
  private duckGain: GainNode | null = null;
  private echo: Echo = ECHOES.street;
  private levels: Levels = { master: 0.7, effects: 1, music: 0.7, ambience: 0.8 };
  /** Called once, when there is sound at all. */
  onReady: (() => void)[] = [];

  /** Browsers only allow sound after a click or key press, so this runs when play starts. */
  start() {
    try {
      if (!this.context) {
        const c = new AudioContext();
        this.context = c;
        this.noise = noiseOf(c);
        this.wire(c, c.destination);
        for (const f of this.onReady.splice(0)) f();
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
    } catch {
      // No sound device. The game is still playable.
      this.context = null;
      this.buses = null;
    }
  }

  wire(c: BaseAudioContext, to: AudioNode) {
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.ratio.value = 10;
    limit.attack.value = 0.002;
    limit.release.value = 0.16;
    this.master = c.createGain();
    this.master.connect(limit).connect(to);
    this.duckGain = c.createGain();
    this.duckGain.connect(this.master);
    const bus = () => c.createGain();
    this.buses = { effects: bus(), music: bus(), ambience: bus(), ui: bus() };
    this.buses.effects.connect(this.master);
    this.buses.ui.connect(this.master);
    this.buses.ambience.connect(this.duckGain);
    this.buses.music.connect(this.duckGain);
    this.room = c.createConvolver();
    this.wet = c.createGain();
    this.buses.effects.connect(this.room).connect(this.wet).connect(this.master);
    this.place(this.echo);
    this.set(this.levels);
  }

  bus(name: Bus) {
    return this.buses?.[name] ?? null;
  }
  /** The echo itself, for sounds that are mostly echo. */
  get tail(): AudioNode | null {
    return this.room;
  }
  get running() {
    return this.context?.state === 'running';
  }

  /** The echo of the place she is in. */
  place(echo: Echo) {
    this.echo = echo;
    if (!this.room || !this.context) return;
    this.room.buffer = answer(this.context, echo);
    this.wet!.gain.value = echo.amount;
  }

  set(levels: Levels) {
    this.levels = levels;
    if (!this.buses || !this.context) return;
    const t = this.context.currentTime, to = (g: GainNode, v: number) => g.gain.setTargetAtTime(v * v, t, 0.02);
    to(this.master!, levels.master);
    to(this.buses.effects, levels.effects);
    to(this.buses.music, levels.music);
    to(this.buses.ambience, levels.ambience);
    this.buses.ui.gain.value = 0.8;
  }

  /** Music and surroundings step back while something matters more. 1 is their full strength. */
  duck(share: number) {
    if (this.duckGain && this.context) this.duckGain.gain.setTargetAtTime(share, this.context.currentTime, 0.09);
  }
  /** Everything falls silent, as on pause in another window. */
  hush(on: boolean) {
    if (!this.context) return;
    void (on ? this.context.suspend() : this.context.resume()).catch(() => {});
  }
}

export function noiseOf(c: BaseAudioContext) {
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0), random = seededRandom(5);
  for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
  return b;
}
