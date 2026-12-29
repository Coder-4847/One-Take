import type { Fight, FightEvent, Partner } from '../combat/fight';
import type { WeaponKind } from '../combat/weapons';
import type { Entry, Step } from './moveList';

/** Seconds in which the next step has to come. */
const PATIENCE = 1.6;
const CLOTHED: Record<NonNullable<Entry['setup']>, WeaponKind | null> = { katana: 'katana', knife: 'knife', pistol: 'pistol', bat: 'bat', axe: 'axe', extinguisher: 'extinguisher', crossbow: 'crossbow', cargohook: 'cargohook', flaregun: 'flaregun', weak: null };

/** One move or string on the training mat: what comes next, and how often it worked. */
export class Practice {
  entry: Entry | null = null;
  /** Steps done in this try. */
  at = 0;
  /** Seconds since it last worked, and since the last try broke off. */
  done = 9;
  missed = 9;
  /** How often it has worked. */
  count = 0;
  partner: Partner = 'spar';
  onDone: (entry: Entry) => void = () => {};
  onStep: (step: number) => void = () => {};
  private left = 0;
  private quiet = 0;

  constructor(private readonly fight: Fight) {}

  /** Null ends the drill. The partner then does what was chosen for him. */
  choose(entry: Entry | null) {
    this.entry = entry;
    this.at = this.count = 0;
    this.done = this.missed = 9;
    this.setPartner(entry?.drill ?? this.partner, false);
    const first = entry?.steps[0], name = first && [first.move].flat()[0];
    this.fight.script = name && !entry.setup && (first.press[0] === 'light' || first.press[0] === 'heavy') ? { button: first.press[0], name } : null;
    this.equip();
  }
  setPartner(p: Partner, keep = true) {
    if (keep) this.partner = p;
    this.fight.partner = p;
  }
  /** What she needs in her hand for it. */
  private equip() {
    const { entry, fight } = this, { mara } = fight;
    if (!entry) return;
    const want = entry.setup ? CLOTHED[entry.setup] : null;
    if (mara.held && mara.held.kind !== want) {
      mara.held.gone = true;
      mara.held = null;
    }
    if (want && !mara.held) fight.guns.armoury.give(want, mara);
  }

  get step(): Step | null {
    return this.entry?.steps[this.at] ?? null;
  }
  private advance() {
    const { entry } = this;
    if (!entry) return;
    this.at++;
    this.left = PATIENCE;
    this.onStep(this.at);
    if (this.at < entry.steps.length) return;
    this.at = 0;
    this.count++;
    this.done = 0;
    this.onDone(entry);
  }
  private miss() {
    if (!this.at) return;
    this.at = 0;
    this.missed = 0;
  }

  on(e: FightEvent) {
    const { fight, step } = this;
    if (e.type === 'hit' && e.who !== fight.mara) this.quiet = 0;
    if (!step) return;
    if (step.event?.(e, fight)) return this.advance();
    if (e.type !== 'swing' || e.who !== fight.mara) return;
    // Another move than the one that was asked for: from the top, or straight into the first step.
    const is = (s: Step | undefined) => !!s?.move && [s.move].flat().some((m) => m === fight.mara.moveName);
    if (is(step)) this.advance();
    else if (step.move) {
      this.miss();
      if (is(this.step ?? undefined)) this.advance();
    }
  }

  tick(dt: number) {
    const { fight, step } = this;
    this.done += dt;
    this.missed += dt;
    this.quiet += dt;
    if (step?.tick?.(fight)) this.advance();
    else if (this.at && (this.left -= dt) <= 0) this.miss();
    if (fight.partner === 'spar' && !this.entry) return;
    // He is there to be hit, so he does not run out. She does not either.
    const { fighter } = fight.target;
    if (this.quiet > 1.5 && fighter.standing) {
      const full = this.entry?.setup === 'weak' ? fighter.maxHealth * 0.24 : fighter.maxHealth;
      fighter.health = this.entry?.setup === 'weak' ? full : Math.max(fighter.health, full);
      if (fighter.state !== 'stunned') fighter.posture = 0;
    }
    fight.mara.health = Math.max(fight.mara.health, fight.mara.maxHealth * 0.5);
    if (this.entry && /focus|aimed/.test(this.entry.id)) fight.focus.value = Math.max(fight.focus.value, 60);
    if (fight.mara.state === 'free' && this.quiet > 0.6 && !fight.mara.held) this.equip();
  }
}
