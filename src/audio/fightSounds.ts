/** Impact sounds made in code. A small set for judging hits; the full soundtrack is a later phase. */
export class FightSounds {
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private level = 0.7;

  /** Browsers only allow sound after a click or key press, so this runs when play starts. */
  start() {
    try {
      if (!this.context) {
        const c = (this.context = new AudioContext());
        const limit = c.createDynamicsCompressor();
        limit.threshold.value = -10;
        limit.ratio.value = 8;
        this.out = c.createGain();
        this.out.connect(limit).connect(c.destination);
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.volume = this.level;
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
    } catch {
      // No sound device. The game is still playable.
      this.context = null;
    }
  }

  set volume(v: number) {
    this.level = v;
    if (this.out) this.out.gain.value = v * v;
  }

  /** Filtered noise with a fast attack: air, cloth and slaps. */
  private hiss(type: BiquadFilterType, from: number, to: number, q: number, gain: number, seconds: number, attack = 0.002) {
    const c = this.context;
    if (!c || !this.out || c.state !== 'running') return;
    const t = c.currentTime;
    const src = c.createBufferSource(), filter = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    src.connect(filter).connect(g).connect(this.out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + seconds + 0.02);
  }

  /** A falling tone: the weight behind a hit, or a ring of metal. */
  private tone(type: OscillatorType, from: number, to: number, gain: number, seconds: number) {
    const c = this.context;
    if (!c || !this.out || c.state !== 'running') return;
    const t = c.currentTime;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(g).connect(this.out);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  private vary = (v: number) => v * (0.92 + Math.random() * 0.16);

  swing(heavy: boolean) {
    this.hiss('bandpass', this.vary(heavy ? 500 : 900), heavy ? 220 : 380, 1.6, heavy ? 0.5 : 0.3, heavy ? 0.2 : 0.12, 0.03);
  }
  hit(power: number) {
    this.hiss('lowpass', this.vary(3200 + power * 1500), 260, 0.7, 0.75 + power * 0.4, 0.07 + power * 0.05);
    this.tone('sine', this.vary(190 - power * 50), 44, 0.7 + power * 0.5, 0.12 + power * 0.14);
    if (power > 0.5) this.hiss('bandpass', this.vary(1500), 700, 2.5, 0.5, 0.045);
  }
  block() {
    this.hiss('lowpass', this.vary(1100), 200, 0.8, 0.7, 0.08);
    this.tone('triangle', this.vary(210), 90, 0.35, 0.08);
  }
  parry() {
    this.hiss('highpass', 3800, 2600, 0.7, 0.4, 0.05);
    for (const [f, g] of [[1180, 0.2], [1770, 0.14], [2890, 0.08]]) this.tone('triangle', this.vary(f), f * 0.985, g, 0.42);
    this.tone('sine', 150, 60, 0.5, 0.12);
  }
  /** Two different cues, so a kick can be told from a punch without looking. */
  warn(unblockable: boolean) {
    if (unblockable) {
      this.tone('sawtooth', 210, 130, 0.12, 0.32);
      this.tone('square', 105, 70, 0.09, 0.32);
    } else this.tone('triangle', 1500, 1900, 0.05, 0.09);
  }
  slam(speed: number) {
    const k = Math.min(speed / 8, 1);
    this.tone('sine', 95, 34, 0.7 + k * 0.5, 0.26);
    this.hiss('lowpass', 700, 120, 0.7, 0.5 + k * 0.4, 0.2);
  }
  break() {
    this.tone('triangle', 520, 120, 0.4, 0.4);
    this.hiss('bandpass', 2200, 400, 1, 0.5, 0.3);
  }
  step(speed: number) {
    const k = Math.min(speed / 8, 1);
    this.hiss('lowpass', this.vary(420 + k * 300), 110, 0.8, 0.05 + k * 0.1, 0.06);
  }
}
