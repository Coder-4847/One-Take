import type { Fight, FightEvent } from '../combat/fight';
import { clamp } from '../core/math';
import { AIRS, Ambience, UiSounds } from './ambience';
import { GameScore } from './gameScore';
import { ECHOES, type Mixer } from './mixer';
import type { Hearing } from './places';
import type { TuneName } from './tunes';

/**
 * How much of the band plays. Danger decides where it starts, and what she does with it decides how
 * far it goes: every different move adds, the same one again hardly does, and a hit takes it away.
 */
export class Intensity {
  /** What her combo is worth right now, from 0 to 1. */
  combo = 0;
  private quiet = 9;

  constructor(private readonly fight: Fight) {}

  reset() {
    this.combo = 0;
    this.quiet = 9;
  }
  on(e: FightEvent) {
    const { mara, focus } = this.fight;
    const add = (v: number) => (this.combo = clamp(this.combo + v, 0, 1));
    if (e.type === 'hit' && e.by === mara && e.who !== mara) {
      add(focus.last.stale ? 0.02 : 0.05 + Math.min(0.1, focus.last.gain * 0.012));
      this.quiet = 0;
    } else if (e.type === 'hit' && e.who === mara) add(-0.24);
    else if (e.type === 'parry' && e.who === mara) add(0.12);
    else if (e.type === 'beat' || e.type === 'evade') add(0.04);
    else if (e.type === 'ko' && e.who !== mara) add(0.14);
  }
  tick(dt: number) {
    this.quiet += dt;
    // A pause between two strings is part of the rhythm. After that it runs out.
    if (this.quiet > 2) this.combo = Math.max(0, this.combo - dt * 0.13);
  }
  get value() {
    const { fight } = this, { mara, take, parkour } = fight;
    if (!fight.active) return 0.08;
    if (take?.won) return 0.1;
    const near = fight.foes.filter((f) => f.living && f.alert).length, boss = fight.foes.find((f) => f.living && f.role?.phases);
    if (!near) return clamp((take ? 0.13 : 0.06) + parkour.links * 0.09 + this.combo * 0.2, 0, 0.6);
    const danger = 0.36 + Math.min(near - 1, 3) * 0.05 + (boss ? 0.14 + boss.phase * 0.09 : 0) + (mara.health < mara.maxHealth * 0.3 ? 0.06 : 0);
    return clamp(danger + this.combo * (1 - danger), 0, 1);
  }
}

/** Decides what is heard behind the fight: the tune, the place, and silence. */
export class Soundtrack {
  readonly intensity: Intensity;
  ui: UiSounds | null = null;
  private score: GameScore | null = null;
  private air: Ambience | null = null;
  private tune: TuneName | null = null;
  private ended = false;

  constructor(private readonly mixer: Mixer, fight: Fight, private readonly place: Hearing) {
    this.intensity = new Intensity(fight);
    mixer.place(ECHOES[place.echo]);
    mixer.onReady.push(() => {
      const c = mixer.context!;
      this.ui = new UiSounds(c, mixer.bus('ui')!, mixer.noise!);
      this.air = new Ambience(c, mixer.bus('ambience')!, mixer.noise!, AIRS[place.air], mixer.tail);
    });
  }

  /** Another tune takes over. Null is silence, for the film. */
  play(tune: TuneName | null) {
    if (tune === this.tune && !this.ended) return;
    this.tune = tune;
    this.ended = false;
    this.score?.stop(tune ? 0.9 : 0.4);
    this.score = null;
  }
  /** The tune of the place she is in. */
  playPlace() {
    this.play(this.place.tune);
  }
  get now() {
    return this.score ? this.tune : null;
  }
  /** What the band is doing, for the checks. */
  get level() {
    return this.score?.intensity ?? 0;
  }

  /** The take is over. */
  end(won: boolean) {
    if (this.ended) return;
    this.ended = true;
    this.score?.end(won);
  }
  on(e: FightEvent, finisher: boolean) {
    this.intensity.on(e);
    if (e.type === 'ko') this.score?.accent(finisher);
  }

  /** Called every frame. `want` is null where the fight decides. */
  update(dt: number, want: number | null, slow = 1) {
    const { mixer } = this;
    if (!mixer.context || !mixer.running) return;
    if (this.tune && !this.score && !this.ended) this.score = new GameScore(mixer.context, mixer.bus('music')!, mixer.noise!, this.tune);
    this.score?.update(dt, want ?? this.intensity.value, slow);
    this.air?.update();
  }
}
