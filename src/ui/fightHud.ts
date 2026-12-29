import { damp } from '../core/math';
import type { Fighter } from '../combat/fighter';
import { COMBAT } from '../combat/moves';
import type { GrabKind } from '../combat/fight';
import { WEAPONS } from '../combat/weapons';
import type { Result } from '../combat/take';
import { label, type Device } from '../input/bindings';

const div = (className: string, parent: HTMLElement) => {
  const e = document.createElement('div');
  e.className = className;
  parent.append(e);
  return e;
};

/** Health and balance of one fighter, with the last loss trailing behind. */
class Bars {
  private readonly now: HTMLElement;
  private readonly lost: HTMLElement;
  private readonly balance: HTMLElement;
  private readonly balanceBar: HTMLElement;
  private trail = 1;
  private hold = 0;
  private last = 1;
  readonly root: HTMLElement;
  private readonly name: HTMLElement;

  constructor(parent: HTMLElement, who: string, label: string) {
    const root = (this.root = div(`bars ${who}`, parent));
    this.name = div('name', root);
    this.name.hidden = true;
    const bar = div('bar', root);
    bar.setAttribute('role', 'meter');
    bar.setAttribute('aria-label', label);
    this.lost = bar.appendChild(document.createElement('i'));
    this.lost.className = 'lost';
    this.now = bar.appendChild(document.createElement('i'));
    this.balanceBar = div('bar balance', root);
    this.balance = this.balanceBar.appendChild(document.createElement('i'));
  }

  update(dt: number, f: Fighter) {
    const health = f.health / f.maxHealth;
    if (health < this.last) this.hold = 0.5;
    if (health > this.trail) this.trail = health;
    this.last = health;
    this.hold -= dt;
    if (this.hold <= 0) this.trail = damp(this.trail, health, 0.1, dt);
    this.now.style.transform = `scaleX(${health.toFixed(3)})`;
    this.lost.style.transform = `scaleX(${this.trail.toFixed(3)})`;
    this.balance.style.transform = `scaleX(${(f.posture / COMBAT.posture).toFixed(3)})`;
    this.balanceBar.classList.toggle('broken', f.state === 'stunned');
  }

  /** A boss has a name and a longer bar. */
  title(name: string | null) {
    if (this.name.textContent === (name ?? '')) return;
    this.name.textContent = name ?? '';
    this.name.hidden = !name;
    this.root.classList.toggle('boss', !!name);
  }

  reset() {
    this.trail = this.last = 1;
  }
}

const GRABS: Record<GrabKind, string> = { finish: 'Finish him', catch: 'Catch', disarm: 'Disarm', throw: 'Take him down', pick: 'Pick up', toss: 'Throw' };

/** What she holds, the rounds left in it, and what the hand button would do. */
export class WeaponHud {
  private readonly root: HTMLElement;
  private readonly label: HTMLElement;
  private readonly rounds: HTMLElement;
  /** Fills while a beam weapon charges. */
  private readonly cell: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly key: HTMLElement;
  private readonly action: HTMLElement;
  private readonly second: HTMLElement;
  private readonly mark: HTMLElement;
  private shown = '';

  constructor(parent: HTMLElement) {
    this.root = div('weapon', parent);
    this.label = this.root.appendChild(document.createElement('span'));
    this.rounds = div('rounds', this.root);
    this.cell = div('cell', this.root);
    this.prompt = div('prompt', parent);
    this.key = this.prompt.appendChild(document.createElement('kbd'));
    this.second = this.prompt.appendChild(document.createElement('kbd'));
    this.action = this.prompt.appendChild(document.createElement('span'));
    this.mark = div('mark', parent);
  }

  update(playing: boolean, mara: Fighter, choice: { kind: GrabKind; item: { kind: keyof typeof WEAPONS } | null; /** Worth grabbing this moment. */ now?: boolean } | null, target: { x: number; y: number; locked: boolean } | null, device: Device) {
    const item = playing && mara.state !== 'dead' ? mara.held : null;
    this.root.classList.toggle('on', !!item);
    if (item) {
      const { name, ammo, shot } = item.weapon;
      const { melee, stack } = item.weapon;
      const throwKey = label('shoot', device), now = `${name} ${item.ammo} ${throwKey}`;
      if (now !== this.shown) {
        this.shown = now;
        this.label.textContent = shot && item.ammo > 0 ? name : shot?.recharge ? `${name}: recharging` : `${name}: ${throwKey} to throw`;
        this.root.classList.toggle('worn', !!melee && item.ammo <= 4);
        const total = shot || melee || stack ? Math.max(stack ? 0 : ammo, item.ammo) : 0;
        this.rounds.replaceChildren(...Array.from({ length: total }, (_, i) => {
          const pip = document.createElement('i');
          if (i >= item.ammo) pip.className = 'spent';
          return pip;
        }));
        this.root.setAttribute('aria-label', shot ? `${name}, ${item.ammo} rounds` : melee ? `${name}, ${item.ammo} blows left` : stack ? `${name}, ${item.ammo} left` : name);
      }
      this.cell.classList.toggle('on', mara.cell !== null);
      if (mara.cell !== null) this.cell.style.setProperty('--full', mara.cell.toFixed(2));
    }
    // Throwing what she holds is on the weapon line already.
    const show = playing && choice && choice.kind !== 'toss' && mara.state !== 'dead';
    this.prompt.classList.toggle('on', !!show);
    if (show) {
      const end = choice.kind === 'finish';
      this.key.textContent = label(end ? 'parry' : 'grab', device);
      this.second.hidden = !end;
      this.second.textContent = label('grab', device);
      this.prompt.classList.toggle('finish', end);
      this.action.textContent = choice.item && choice.kind === 'pick' ? `Pick up ${WEAPONS[choice.item.kind].name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}` : GRABS[choice.kind];
      this.prompt.classList.toggle('now', choice.kind === 'catch' || (choice.kind === 'disarm' && !!choice.now));
    }
    this.mark.classList.toggle('on', (!!item?.weapon.shot || !!item?.weapon.stack) && !!target);
    this.mark.classList.toggle('locked', !!target?.locked);
    if (target) this.mark.style.transform = `translate(${target.x.toFixed(1)}px, ${target.y.toFixed(1)}px)`;
  }
}

/** What the end card needs to know about a take. */
/** Where the story goes from the end card. `next` is null after the last scene of a chapter. */
export interface StoryEnd { next: string | null; ending: string; /** The safehouse can be reached from here. */ home: boolean }
export interface TakeView { story?: StoryEnd; boss?: { fighter: Fighter; name: string }; result: () => Result; since: number; won: boolean; count: [number, number]; /** Returns the style points it added. */ onEnd: (won: boolean, result: Result) => number }

const BEST = 'one-take/best';
interface Best { points: number; grade: string; seconds: number }
const readBest = (key: string): Best | null => {
  try {
    const b = JSON.parse(localStorage.getItem(key) ?? 'null') as Best | null;
    return b && typeof b.points === 'number' && typeof b.seconds === 'number' && /^[SABCD]$/.test(b.grade) ? b : null;
  } catch {
    return null;
  }
};
const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Thin bars that only show during a fight, and the screen after a defeat. */
export class FightHud {
  /** The defeat screen is up and takes a press. */
  over = false;
  /** Under her health there is room for more. */
  readonly corner: HTMLElement;
  private readonly root: HTMLElement;
  private readonly cut: HTMLElement;
  private readonly score: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly title: HTMLElement;
  private readonly grade: HTMLElement;
  private readonly count: HTMLElement;
  private readonly mara: Bars;
  private readonly thug: Bars;
  private since = 0;

  private readonly bestKey: string;

  /** Every place keeps its own best take. */
  constructor(parent: HTMLElement, place = '') {
    this.bestKey = place ? `${BEST}-${place}` : BEST;
    this.root = div('fight', parent);
    this.mara = new Bars(this.root, 'mara', 'Health');
    this.corner = this.mara.root;
    this.thug = new Bars(this.root, 'thug', 'Opponent health');
    this.count = div('count', this.root);
    this.count.setAttribute('role', 'img');
    this.cut = div('cut', parent);
    this.cut.setAttribute('role', 'status');
    this.cut.hidden = true;
    this.grade = div('grade', this.cut);
    this.title = this.cut.appendChild(document.createElement('strong'));
    this.score = this.cut.appendChild(document.createElement('p'));
    this.prompt = this.cut.appendChild(document.createElement('p'));
    this.prompt.className = 'again';
  }

  reset() {
    this.over = false;
    this.since = 0;
    this.cut.hidden = true;
    this.cut.classList.remove('on');
    this.mara.reset();
    this.thug.reset();
  }

  update(dt: number, playing: boolean, mara: Fighter, thug: Fighter, knockouts: number, fighting: boolean, device: Device, take: TakeView | null = null) {
    const dead = mara.state === 'dead';
    if (take && this.count.dataset.shown !== String(take.count)) {
      this.count.dataset.shown = String(take.count);
      this.count.setAttribute('aria-label', `${take.count[0]} of ${take.count[1]} down`);
      this.count.replaceChildren(...Array.from({ length: take.count[1] }, (_, i) => {
        const pip = document.createElement('i');
        if (i < take.count[0]) pip.className = 'down';
        return pip;
      }));
    }
    this.root.classList.toggle('on', playing && !dead && (fighting || mara.health < mara.maxHealth));
    this.mara.update(dt, mara);
    this.thug.title(take?.boss?.name ?? null);
    this.thug.update(dt, take?.boss?.fighter ?? thug);
    if (!(dead || take?.won) || !playing) return;
    this.since += dt;
    if (this.since < (take?.won ? 2.6 : 1.6) || this.over) return;
    this.over = true;
    this.grade.hidden = true;
    this.title.textContent = 'Cut';
    if (!take) this.score.textContent = knockouts === 0 ? 'Nobody down.' : knockouts === 1 ? 'One knockout.' : `${knockouts} knockouts.`;
    else {
      const r = take.result();
      const paid = take.onEnd(r.won, r);
      if (r.won) {
        this.title.textContent = take.story && !take.story.next ? 'That’s a wrap' : "That's a take";
        this.grade.hidden = false;
        this.grade.textContent = r.grade;
        this.grade.dataset.grade = r.grade;
        const best = readBest(this.bestKey), better = !best || r.points > best.points;
        if (better) {
          try {
            localStorage.setItem(this.bestKey, JSON.stringify({ points: r.points, grade: r.grade, seconds: r.seconds }));
          } catch { /* Private windows may refuse. The grade still shows. */ }
        }
        const line = [clockText(r.seconds), r.hits === 1 ? '1 hit taken' : `${r.hits} hits taken`, r.moves === 1 ? '1 move' : `${r.moves} different moves`];
        this.score.replaceChildren(...line.map((t) => Object.assign(document.createElement('span'), { textContent: t })), Object.assign(document.createElement('span'), { className: 'best', textContent: better ? (best ? `New best. It was ${best.grade}, ${clockText(best.seconds)}` : 'Your first full take') : `Best: ${best!.grade}, ${clockText(best!.seconds)}` }));
        if (paid) this.score.append(Object.assign(document.createElement('span'), { className: 'paid', textContent: `${paid} style points to spend in the safehouse` }));
        if (take.story && !take.story.next) this.score.append(Object.assign(document.createElement('span'), { className: 'ending', textContent: take.story.ending }));
      } else this.score.textContent = r.down === 0 ? `Nobody down. ${r.of} to go.` : r.down === r.of - 1 ? 'Only the last one was left.' : `${r.down} of ${r.of} down.`;
    }
    this.cut.classList.toggle('won', !!take?.won);
    this.prompt.replaceChildren(...(take?.won && take.story
      ? [[label('light', device), take.story.next ? 'Next scene' : 'End the chapter'], [label('heavy', device), 'New take'], [label('grab', device), 'Watch your film'], ...(take.story.home ? [[label('shoot', device), 'Safehouse']] : [])]
      : [[label('grab', device), 'Watch your film'], [label('light', device), take ? 'New take' : 'Go again']]).map(([key, text]) => {
      const s = document.createElement('span'), k = document.createElement('kbd');
      k.textContent = key;
      s.append(k, text);
      return s;
    }));
    this.cut.hidden = false;
    // A frame later, so the fade plays.
    requestAnimationFrame(() => this.over && this.cut.classList.add('on'));
  }
}
