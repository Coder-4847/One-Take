import type { WeaponKind } from '../combat/weapons';
import type { Mixer } from './mixer';

/** What she and the others walk on. */
export type Floor = 'stone' | 'tiles' | 'wood' | 'metal' | 'wet' | 'earth';

/** Sounds of the fight, made in code. Each is built in layers and comes from where it happens. */
export class FightSounds {
  floor: Floor = 'stone';
  private context: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  /** Five places from left to right. */
  private seats: AudioNode[] = [];
  private seat = 2;
  /** Things further away are quieter and duller. */
  private near = 1;

  constructor(mixer: Mixer) {
    mixer.onReady.push(() => {
      const c = (this.context = mixer.context!), to = mixer.bus('effects')!;
      this.noise = mixer.noise;
      this.seats = [-0.7, -0.35, 0, 0.35, 0.7].map((v) => {
        const p = c.createStereoPanner();
        p.pan.value = v;
        p.connect(to);
        return p;
      });
    });
  }

  /** Where the next sounds come from: -1 left to 1 right, and metres away. */
  place(side: number, metres: number) {
    this.seat = Math.round((Math.max(-1, Math.min(1, side)) + 1) * 2);
    this.near = 1 / (1 + Math.max(0, metres - 3) * 0.07);
  }
  private get out() {
    return this.seats[this.seat] ?? null;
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
    g.gain.exponentialRampToValueAtTime(gain * this.near, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    src.connect(filter).connect(g).connect(this.out);
    src.start(t, Math.random() * 1.5);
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
    g.gain.exponentialRampToValueAtTime(gain * this.near, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(g).connect(this.out);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  private vary = (v: number) => v * (0.92 + Math.random() * 0.16);

  swing(heavy: boolean) {
    this.hiss('bandpass', this.vary(heavy ? 500 : 900), heavy ? 220 : 380, 1.6, heavy ? 0.5 : 0.3, heavy ? 0.2 : 0.12, 0.03);
  }
  hit(power: number, height: 'high' | 'mid' | 'low' = 'mid') {
    // Layers: the slap on top, the body in the middle, and weight below that arrives a touch later.
    const take = Math.random();
    if (power > 0.45) this.later(0.012, () => this.tone('sine', this.vary(82), 30, 0.55 + power * 0.7, 0.2 + power * 0.18));
    if (power > 0.7) this.hiss('bandpass', this.vary(420), 140, 1.4, 0.9, 0.13);
    this.hiss('lowpass', this.vary(3200 + power * 1500), 260, 0.7, 0.75 + power * 0.4, 0.07 + power * 0.05);
    this.tone('sine', this.vary(190 - power * 50), 44, 0.7 + power * 0.5, 0.12 + power * 0.14);
    if (power > 0.5) this.hiss('bandpass', this.vary(1500), 700, 2.5, 0.5, 0.045);
    // A head snaps, a belly thuds, a leg slaps.
    if (height === 'high') this.hiss('bandpass', this.vary(2500), 1500, 3, 0.32 + power * 0.25, 0.028, 0.001);
    else if (height === 'mid') this.tone('triangle', this.vary(118), 58, 0.4 + power * 0.2, 0.13);
    else this.hiss('bandpass', this.vary(1150), 640, 1.6, 0.55, 0.05, 0.001);
    // Cloth goes with it, never twice the same.
    this.later(0.03 + take * 0.03, () => this.hiss('bandpass', 1700 + take * 1900, 900, 0.9, 0.09 + power * 0.08, 0.09 + take * 0.06, 0.02));
  }
  /** She breathes out as she strikes. Only on the hard ones. */
  breath(power: number) {
    this.hiss('bandpass', this.vary(1250), 780, 2.2, 0.07 + power * 0.07, 0.13 + power * 0.06, 0.018);
    this.hiss('bandpass', this.vary(2700), 2100, 3, 0.03 + power * 0.03, 0.1, 0.014);
  }
  /** Air rising while a running attack is charged. Called again and again as it grows. */
  charge(amount: number) {
    this.hiss('bandpass', 300 + amount * 900, 380 + amount * 1200, 3, 0.05 + amount * 0.1, 0.12, 0.05);
  }
  /** Pushing off the floor. */
  leap() {
    this.tone('sine', 120, 50, 0.4, 0.12);
    this.hiss('bandpass', 380, 1100, 1.2, 0.5, 0.26, 0.08);
  }
  /** The moment everything slows down for a finisher. */
  finish() {
    this.tone('sine', 62, 27, 1, 0.9);
    this.hiss('lowpass', 900, 90, 0.8, 0.5, 0.6);
  }
  /** Bone and cloth: a joint forced the wrong way. */
  crack() {
    this.hiss('highpass', 2600, 1400, 1, 0.6, 0.03);
    this.later(0.025, () => this.hiss('bandpass', 1700, 700, 4, 0.7, 0.05));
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
  /** Each gun has its own crack, body and tail. */
  shot(kind: WeaponKind, distance: number, power = 1) {
    const near = 1 / (1 + distance * 0.09);
    // The bang rolls off the walls. A big gun rolls longer.
    const roll = { shotgun: 0.9, revolver: 0.8, rifle: 0.55, pistol: 0.45, smg: 0.2 }[kind as string];
    if (roll) this.later(0.05, () => this.hiss('lowpass', this.vary(900), 90, 0.6, 0.34 * roll * near, 0.35 + roll * 0.7, 0.03));
    if (kind === 'crossbow') {
      this.tone('triangle', this.vary(190), 74, 0.7 * near, 0.13);
      this.tone('sawtooth', this.vary(420), 180, 0.12 * near, 0.05);
      this.hiss('bandpass', this.vary(2600), 5200, 3, 0.4 * near, 0.16, 0.012);
      return this.later(0.55, () => this.hiss('bandpass', 1700, 1200, 4, 0.3 * near, 0.04));
    }
    if (kind === 'laserpistol') {
      // A falling chirp with a fizz on top.
      this.tone('sawtooth', this.vary(2300), 260, 0.2 * near, 0.13);
      this.tone('sine', this.vary(1500), 180, 0.45 * near, 0.11);
      return this.hiss('highpass', 5200, 2600, 0.8, 0.3 * near, 0.09, 0.001);
    }
    if (kind === 'laserrifle') {
      const k = 0.35 + power * 0.65;
      this.tone('sawtooth', 1500 + power * 900, 70, 0.32 * near * k, 0.3 + power * 0.25);
      this.tone('sine', 420, 32, 1.1 * near * k, 0.36 + power * 0.2);
      this.hiss('bandpass', 5200, 700, 0.8, 0.8 * near * k, 0.34 + power * 0.2, 0.002);
      return this.later(0.16, () => this.hiss('highpass', 6500, 5200, 0.7, 0.14 * near * k, 0.7, 0.02));
    }
    if (kind === 'revolver') {
      this.hiss('highpass', this.vary(2000), 700, 0.6, 1.1 * near, 0.06, 0.0008);
      this.hiss('lowpass', this.vary(3400), 120, 0.7, 1.15 * near, 0.32, 0.0008);
      this.tone('sine', this.vary(170), 34, 1.15 * near, 0.24);
      return this.later(0.22, () => this.hiss('bandpass', 3200, 2500, 5, 0.3 * near, 0.025));
    }
    if (kind === 'rifle') {
      this.hiss('highpass', this.vary(2100), 800, 0.7, 0.9 * near, 0.045, 0.0008);
      this.hiss('lowpass', this.vary(2300), 170, 0.8, 0.8 * near, 0.13, 0.0008);
      return this.tone('triangle', this.vary(210), 52, 0.6 * near, 0.08);
    }
    if (kind === 'pistol') {
      this.hiss('highpass', this.vary(2400), 900, 0.6, 0.95 * near, 0.05, 0.0008);
      this.hiss('lowpass', this.vary(2600), 160, 0.8, 0.9 * near, 0.19, 0.0008);
      this.tone('triangle', this.vary(260), 48, 0.8 * near, 0.11);
    } else if (kind === 'smg') {
      this.hiss('bandpass', this.vary(2700), 1100, 0.9, 0.85 * near, 0.045, 0.0008);
      this.hiss('lowpass', this.vary(1500), 220, 0.8, 0.55 * near, 0.08, 0.0008);
      this.tone('square', this.vary(170), 70, 0.22 * near, 0.045);
    } else {
      this.hiss('lowpass', this.vary(4200), 110, 0.6, 1.3 * near, 0.42, 0.0008);
      this.hiss('highpass', this.vary(1700), 500, 0.5, 0.8 * near, 0.08, 0.0008);
      this.tone('sine', this.vary(120), 28, 1.3 * near, 0.34);
      // The pump.
      this.later(0.3, () => this.hiss('bandpass', 1500, 1000, 3, 0.35 * near, 0.05));
      this.later(0.42, () => this.hiss('bandpass', 2100, 1500, 3, 0.4 * near, 0.045));
    }
  }
  /** Steel through the air: thinner and higher than a fist, with a whistle on the long ones. */
  slash(long: boolean) {
    this.hiss('bandpass', this.vary(long ? 1300 : 2100), long ? 3600 : 4400, 2.6, long ? 0.42 : 0.28, long ? 0.17 : 0.09, 0.025);
    if (long) this.tone('sine', this.vary(1700), 2300, 0.025, 0.14);
  }
  /** What a hand weapon sounds like when it lands. */
  strike(kind: 'blade' | 'club' | 'pan' | 'shock', power: number) {
    if (kind === 'blade') {
      this.hiss('highpass', this.vary(4800), 2200, 0.8, 0.55 + power * 0.3, 0.07);
      this.hiss('bandpass', this.vary(1500), 480, 2, 0.6 * power, 0.13, 0.004);
      this.tone('sine', this.vary(130), 42, 0.45 + power * 0.4, 0.13);
      this.tone('triangle', this.vary(3100), 2950, 0.045, 0.3);
    } else if (kind === 'pan') {
      for (const [f, g, s] of [[392, 0.34, 0.9], [1043, 0.2, 0.6], [1890, 0.12, 0.4], [2760, 0.07, 0.3]]) this.tone('triangle', f * (0.98 + Math.random() * 0.04), f * 0.985, g * (0.6 + power * 0.5), s);
      this.hit(power * 0.8);
    } else {
      this.hit(power);
      this.tone('triangle', this.vary(620), 300, 0.16, 0.07);
      if (kind === 'shock') for (const t of [0, 0.035, 0.075, 0.12]) this.later(t, () => this.hiss('bandpass', this.vary(5200), 3000, 6, 0.42, 0.022));
    }
  }
  /** Steel on steel, or a bullet leaving a blade. */
  deflect(back: boolean) {
    for (const [f, g] of [[2350, 0.2], [3520, 0.13], [4730, 0.07]]) this.tone('triangle', this.vary(f), f * 0.97, g, back ? 0.7 : 0.25);
    this.hiss('highpass', 6000, 3400, 0.8, 0.45, 0.06);
    if (back) this.later(0.03, () => this.tone('sine', 2900, 700, 0.14, 0.24));
  }
  /** A point goes into wood, plaster or a man. */
  stick() {
    this.hiss('bandpass', this.vary(2600), 900, 2, 0.45, 0.04);
    this.tone('triangle', this.vary(340), 160, 0.24, 0.06);
    this.tone('triangle', this.vary(2700), 2600, 0.05, 0.22);
  }
  flick() {
    this.hiss('bandpass', this.vary(2800), 5200, 4, 0.34, 0.1, 0.012);
  }
  snap() {
    this.crack();
    for (const f of [1900, 2800, 3700]) this.tone('triangle', this.vary(f), f * 0.7, 0.12, 0.3);
  }
  /** A blade leaving where it lay. */
  draw() {
    this.hiss('bandpass', 2400, 6200, 5, 0.3, 0.2, 0.05);
    this.tone('sine', 2600, 3500, 0.035, 0.34);
  }
  /** The rifle's cell filling up. Called again and again. */
  fill(amount: number) {
    this.tone('sawtooth', 130 + amount * 620, 150 + amount * 700, 0.035 + amount * 0.03, 0.09);
    if (amount >= 1) this.tone('sine', 1240, 1260, 0.05, 0.09);
  }
  private later(seconds: number, play: () => void) {
    const { seat, near } = this;
    setTimeout(() => {
      Object.assign(this, { seat, near });
      play();
    }, seconds * 1000);
  }
  /** Aim settles on her: a rising, thin tone, unlike any melee cue. */
  aimed() {
    this.tone('sine', 620, 1240, 0.07, 0.5);
  }
  take(catching: boolean) {
    this.hiss('bandpass', this.vary(catching ? 2600 : 1900), 1200, 3, 0.45, 0.04);
    this.later(0.05, () => this.tone('square', this.vary(900), 620, 0.05, 0.03));
  }
  empty() {
    this.hiss('bandpass', 3400, 2600, 5, 0.35, 0.02);
  }
  clatter(speed: number) {
    const k = Math.min(speed / 7, 1);
    this.tone('triangle', this.vary(720), 420, 0.06 + k * 0.12, 0.06);
    this.hiss('bandpass', this.vary(2300), 1300, 3, 0.1 + k * 0.25, 0.05);
  }
  shatter() {
    this.hiss('highpass', 5200, 3200, 0.7, 0.7, 0.2);
    for (const f of [2700, 3900, 5100]) this.tone('triangle', this.vary(f), f * 0.8, 0.07, 0.16);
  }

  /** Wood giving way under a body. */
  timber() {
    this.hiss('lowpass', 1900, 160, 0.8, 1.1, 0.22);
    this.tone('triangle', 170, 52, 0.7, 0.2);
    for (const t of [0.04, 0.09, 0.17, 0.26]) this.later(t, () => this.hiss('bandpass', this.vary(1300), 500, 3, 0.45, 0.05));
  }
  /** Steel wheels on steel: the train is about to brake. */
  screech(now: boolean) {
    if (!now) {
      this.hiss('bandpass', 2300, 2900, 12, 0.24, 1.15, 0.3);
      this.hiss('bandpass', 3700, 3300, 14, 0.12, 1.1, 0.4);
      return;
    }
    this.tone('sine', 70, 28, 1, 0.55);
    this.hiss('lowpass', 900, 130, 0.8, 0.9, 0.5);
    for (const t of [0.06, 0.16, 0.24]) this.later(t, () => this.hiss('bandpass', this.vary(900), 420, 3, 0.4, 0.07));
  }
  /** Two notes of a horn, far ahead. */
  horn() {
    for (const [f, g] of [[277, 0.12], [349, 0.1], [415, 0.07]]) this.tone('sawtooth', f, f * 0.985, g, 0.9);
    this.hiss('bandpass', 700, 620, 2, 0.12, 0.9, 0.05);
  }
  /** A crane lets everybody know. */
  klaxon() {
    for (const t of [0, 0.42]) this.later(t, () => {
      for (const [f, g] of [[196, 0.16], [247, 0.12]]) this.tone('sawtooth', f, f * 0.96, g, 0.3);
      this.hiss('bandpass', 620, 540, 3, 0.1, 0.3, 0.02);
    });
  }
  /** Tons of steel on a wet cable. */
  creak() {
    this.tone('sawtooth', this.vary(88), 142, 0.09, 0.9);
    this.hiss('bandpass', this.vary(760), 1240, 11, 0.26, 0.8, 0.2);
  }
  /** Wind: first it draws breath, then it hits. */
  squall(now: boolean) {
    if (!now) return this.hiss('bandpass', 280, 900, 2.4, 0.5, 1.3, 0.8);
    this.hiss('bandpass', 1100, 240, 1.1, 1.3, 1.5, 0.08);
    this.hiss('lowpass', 420, 120, 0.8, 1, 1.1, 0.05);
    this.tone('sine', 62, 34, 0.5, 0.7);
  }
  /** Lightning somewhere behind the clouds, `far` seconds ago. */
  thunder(far: number) {
    this.later(far, () => {
      if (far < 1) this.hiss('highpass', 1900, 700, 0.7, 0.34, 0.24, 0.004);
      this.hiss('lowpass', 340, 60, 0.7, 1.1 - far * 0.3, 3.4, 0.05);
      this.tone('sine', 54, 26, 0.45, 1.8);
    });
  }
  /** Something big goes by overhead. */
  whoosh() {
    this.hiss('lowpass', 1500, 190, 0.7, 1.1, 0.42, 0.09);
    this.tone('sine', 92, 40, 0.7, 0.36);
  }
  /** Iron jaws. */
  trap() {
    this.hiss('highpass', 3400, 1700, 1.4, 0.8, 0.05, 0.001);
    for (const [f, g] of [[640, 0.3], [1510, 0.2], [2230, 0.12]]) this.tone('triangle', this.vary(f), f * 0.9, g, 0.3);
    this.tone('sine', 130, 50, 0.7, 0.12);
  }
  /** Somebody moves in the undergrowth. */
  rustle() {
    for (const t of [0, 0.09, 0.2, 0.27]) this.later(t, () => this.hiss('bandpass', this.vary(3300), 2200, 1.1, 0.26, 0.1, 0.03));
  }
  /** A board takes a kick and holds. */
  knockWood() {
    this.tone('triangle', this.vary(150), 70, 0.6, 0.13);
    this.hiss('bandpass', this.vary(1100), 420, 2.4, 0.5, 0.06);
  }
  /** A whole pane, not just a bottle. */
  pane() {
    this.hiss('highpass', 5200, 2600, 0.6, 0.9, 0.12, 0.001);
    for (const t of [0, 0.05, 0.11, 0.2, 0.31, 0.44]) this.later(t, () => {
      this.hiss('highpass', this.vary(5600), 3800, 1.4, 0.34, 0.09);
      this.tone('triangle', this.vary(3300), 2500, 0.07, 0.14);
    });
  }
  /** Skin or cloth on a hot plate. */
  scorch() {
    this.hiss('highpass', 2600, 5200, 0.6, 0.5, 0.7, 0.01);
    this.hiss('bandpass', 900, 300, 1.2, 0.6, 0.22);
    this.tone('triangle', 120, 48, 0.5, 0.16);
  }
  /** One breath of a fire extinguisher. They follow so closely that it is one long rush. */
  spray() {
    this.hiss('highpass', this.vary(3100), 2300, 0.5, 0.34, 0.19, 0.03);
    this.hiss('bandpass', this.vary(900), 700, 0.8, 0.22, 0.17, 0.03);
  }
  /** A pot of soup. */
  scald() {
    this.tone('triangle', this.vary(620), 310, 0.35, 0.3);
    this.tone('sine', this.vary(1480), 1390, 0.12, 0.5);
    this.hiss('lowpass', 2400, 500, 0.7, 0.8, 0.3);
    this.later(0.08, () => this.hiss('highpass', 3000, 6000, 0.6, 0.4, 1.1, 0.03));
  }
  crockery() {
    this.hiss('highpass', 4600, 3000, 0.7, 0.28, 0.09);
    this.tone('triangle', this.vary(2900), 2200, 0.05, 0.1);
  }
  /** The first instant of a parkour move: hands, cloth, shoes. */
  parkour(kind: string) {
    if (kind === 'slide') return this.hiss('bandpass', this.vary(1500), 480, 0.8, 0.5, 0.5, 0.03);
    if (kind === 'zip') {
      this.tone('triangle', 1900, 1350, 0.12, 0.2);
      return this.hiss('bandpass', 2600, 1700, 4, 0.4, 0.12);
    }
    if (kind === 'roll') {
      this.tone('sine', 105, 40, 0.7, 0.2);
      this.hiss('lowpass', 900, 200, 0.7, 0.7, 0.34, 0.02);
      return this.later(0.16, () => this.hiss('lowpass', 700, 160, 0.7, 0.45, 0.2, 0.03));
    }
    // A slap of the hand, then the body following.
    this.hiss('lowpass', this.vary(2300), 320, 0.8, 0.5, 0.06);
    this.tone('sine', this.vary(150), 62, 0.32, 0.09);
    this.later(0.05, () => this.hiss('bandpass', 700, 1200, 1.1, 0.26, 0.2, 0.06));
    if (kind === 'walljump' || kind === 'wallrun') this.leap();
  }
  /** Time slows down, or comes back. */
  focus(on: boolean) {
    if (on) {
      this.tone('sine', 196, 74, 0.4, 0.5);
      this.hiss('bandpass', 2600, 260, 1.2, 0.3, 0.42, 0.01);
    } else this.hiss('bandpass', 300, 1900, 1.2, 0.22, 0.24, 0.12);
  }
  private wait = 0;
  /** While she slides, runs along a wall or rides a line. */
  ride(kind: string, speed: number, dt: number) {
    if ((this.wait -= dt) > 0) return;
    if (kind === 'slide') {
      this.wait = 0.06;
      this.hiss('bandpass', this.vary(700 + speed * 60), 420, 0.9, 0.07 + speed * 0.012, 0.12, 0.03);
    } else if (kind === 'wallrun') {
      this.wait = 0.21;
      this.hiss('lowpass', this.vary(900), 170, 0.8, 0.3, 0.07);
      this.tone('sine', this.vary(120), 60, 0.22, 0.06);
    } else if (kind === 'zip') {
      this.wait = 0.05;
      this.hiss('bandpass', this.vary(900 + speed * 170), 1000 + speed * 150, 7, 0.1 + speed * 0.012, 0.1, 0.03);
    }
  }

  step(speed: number) {
    const k = Math.min(speed / 8, 1), g = 0.05 + k * 0.1;
    // Heel, then toe.
    const soft = (gain: number) => {
      if (this.floor === 'wood') {
        this.tone('sine', this.vary(125 + k * 40), 72, gain * 1.6, 0.07);
        this.hiss('lowpass', this.vary(700), 180, 0.8, gain * 0.9, 0.05);
      } else if (this.floor === 'metal') {
        this.tone('triangle', this.vary(340), 300, gain * 0.8, 0.12);
        this.hiss('bandpass', this.vary(1400), 700, 1.6, gain, 0.05);
      } else if (this.floor === 'earth') {
        // A dull step, and what grows there giving way under it.
        this.hiss('lowpass', this.vary(260), 80, 0.8, gain * 1.2, 0.07);
        this.hiss('bandpass', this.vary(3300 + k * 600), 2100, 0.7, gain * 0.32, 0.075, 0.014);
      } else if (this.floor === 'tiles') {
        this.hiss('bandpass', this.vary(2100 + k * 500), 1100, 1.6, gain * 0.9, 0.025);
        this.hiss('lowpass', this.vary(420), 130, 0.8, gain, 0.05);
      } else {
        this.hiss('lowpass', this.vary(480 + k * 320), 110, 0.8, gain * 1.1, 0.06);
        this.hiss('bandpass', this.vary(2600), 1700, 0.8, gain * 0.22, 0.035);
      }
      if (this.floor === 'wet') this.hiss('bandpass', this.vary(1900), 3400, 0.9, gain * 0.7, 0.09, 0.012);
    };
    soft(g);
    if (speed > 1) this.later(0.045, () => soft(g * 0.45));
  }
}
