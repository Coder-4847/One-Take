import { damp } from '../core/math';
import type { Fighter } from '../combat/fighter';
import { COMBAT } from '../combat/moves';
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
