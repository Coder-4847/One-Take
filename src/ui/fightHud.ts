import { damp } from '../core/math';
import type { Fighter } from '../combat/fighter';
import { COMBAT } from '../combat/moves';
import type { GrabKind } from '../combat/fight';
import { WEAPONS } from '../combat/weapons';
import type { Device } from '../input/input';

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

  constructor(parent: HTMLElement, who: string, label: string) {
    const root = div(`bars ${who}`, parent);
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
    this.prompt = div('prompt', parent);
    this.key = this.prompt.appendChild(document.createElement('kbd'));
    this.second = this.prompt.appendChild(document.createElement('kbd'));
    this.action = this.prompt.appendChild(document.createElement('span'));
    this.mark = div('mark', parent);
  }

  update(playing: boolean, mara: Fighter, choice: { kind: GrabKind; item: { kind: keyof typeof WEAPONS } | null } | null, target: { x: number; y: number; locked: boolean } | null, device: Device) {
    const item = playing && mara.state !== 'dead' ? mara.held : null;
    this.root.classList.toggle('on', !!item);
    if (item) {
      const { name, ammo, shot } = item.weapon;
      const now = `${name} ${item.ammo} ${device}`;
      if (now !== this.shown) {
        this.shown = now;
        const throwKey = device === 'gamepad' ? 'RT' : 'F';
        this.label.textContent = shot && item.ammo > 0 ? name : `${name}: ${throwKey} to throw`;
        const total = shot ? Math.max(ammo, item.ammo) : 0;
        this.rounds.replaceChildren(...Array.from({ length: total }, (_, i) => {
          const pip = document.createElement('i');
          if (i >= item.ammo) pip.className = 'spent';
          return pip;
        }));
        this.root.setAttribute('aria-label', shot ? `${name}, ${item.ammo} rounds` : name);
      }
    }
    // Throwing what she holds is on the weapon line already.
    const show = playing && choice && choice.kind !== 'toss' && mara.state !== 'dead';
    this.prompt.classList.toggle('on', !!show);
    if (show) {
      const end = choice.kind === 'finish';
      this.key.textContent = end ? (device === 'gamepad' ? 'LB' : 'Q') : device === 'gamepad' ? 'RB' : 'E';
      this.second.hidden = !end;
      this.second.textContent = device === 'gamepad' ? 'RB' : 'E';
      this.prompt.classList.toggle('finish', end);
      this.action.textContent = choice.item && choice.kind === 'pick' ? `Pick up ${WEAPONS[choice.item.kind].name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}` : GRABS[choice.kind];
      this.prompt.classList.toggle('now', choice.kind === 'catch' || choice.kind === 'disarm');
    }
    this.mark.classList.toggle('on', !!item?.weapon.shot && !!target);
    this.mark.classList.toggle('locked', !!target?.locked);
    if (target) this.mark.style.transform = `translate(${target.x.toFixed(1)}px, ${target.y.toFixed(1)}px)`;
  }
}

/** Thin bars that only show during a fight, and the screen after a defeat. */
export class FightHud {
  /** The defeat screen is up and takes a press. */
  over = false;
  private readonly root: HTMLElement;
  private readonly cut: HTMLElement;
  private readonly score: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly mara: Bars;
  private readonly thug: Bars;
  private since = 0;

  constructor(parent: HTMLElement) {
    this.root = div('fight', parent);
    this.mara = new Bars(this.root, 'mara', 'Health');
    this.thug = new Bars(this.root, 'thug', 'Opponent health');
    this.cut = div('cut', parent);
    this.cut.setAttribute('role', 'status');
    this.cut.hidden = true;
    const title = this.cut.appendChild(document.createElement('strong'));
    title.textContent = 'Cut';
    this.score = this.cut.appendChild(document.createElement('p'));
    this.prompt = this.cut.appendChild(document.createElement('p'));
  }

  reset() {
    this.over = false;
    this.since = 0;
    this.cut.hidden = true;
    this.cut.classList.remove('on');
    this.mara.reset();
    this.thug.reset();
  }

  update(dt: number, playing: boolean, mara: Fighter, thug: Fighter, knockouts: number, fighting: boolean, device: Device) {
    const dead = mara.state === 'dead';
    this.root.classList.toggle('on', playing && !dead && (fighting || mara.health < mara.maxHealth));
    this.mara.update(dt, mara);
    this.thug.update(dt, thug);
    if (!dead || !playing) return;
    this.since += dt;
    if (this.since < 1.6 || this.over) return;
    this.over = true;
    this.score.textContent = knockouts === 0 ? 'He is still standing.' : knockouts === 1 ? 'You knocked him out once.' : `You knocked him out ${knockouts} times.`;
    this.prompt.textContent = device === 'gamepad' ? 'Press X to go again' : 'Click to go again';
    this.cut.hidden = false;
    // A frame later, so the fade plays.
    requestAnimationFrame(() => this.over && this.cut.classList.add('on'));
  }
}
