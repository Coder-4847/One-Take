import type { Progress } from '../story/progress';
import { BRANCHES, UPGRADES } from '../story/upgrades';
import { JACKETS } from '../story/jackets';
import { MARA } from '../player/characterMesh';
import { button, el, page, type Page } from './dom';

/** What style points buy: three rows, each learned from left to right. */
export class TrainingPage implements Page {
  readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly points = el('p', 'sum');
  private readonly undo: HTMLButtonElement;

  constructor(private readonly progress: Progress, private readonly changed: (learned: boolean | null) => void, back: () => void) {
    const p = page('training', 'Training', back);
    this.root = p.root;
    this.body = p.body;
    p.head.append(this.points);
    this.undo = button('Forget all and choose again', () => {
      progress.forget();
      changed(null);
      this.fill();
      this.body.querySelector('button')?.focus();
    }, 'plain');
    p.foot.append(this.undo);
  }
  open() {
    this.fill();
    (this.body.querySelector<HTMLElement>('button:not(.known):not([aria-disabled=true])') ?? this.body.querySelector('button'))?.focus({ preventScroll: true });
  }
  private fill() {
    const { progress } = this;
    this.points.textContent = `${progress.points} style points to spend. Each scene pays its best take, up to 100.`;
    this.undo.hidden = !progress.upgrades.length;
    this.body.replaceChildren(...BRANCHES.map((name) => {
      const row = el('section', 'branch');
      row.append(el('h3', '', name));
      for (const u of UPGRADES.filter((o) => o.branch === name)) {
        const known = progress.has(u), closed = progress.closed(u);
        const b = button('', () => {
          const ok = progress.buy(u);
          this.changed(ok);
          if (!ok) return;
          this.fill();
          [...this.body.querySelectorAll('button')].find((o) => o.dataset.id === u.id)?.focus();
        }, `skill${known ? ' known' : ''}`);
        b.dataset.id = u.id;
        // Still in reach of a controller, so its text can be read.
        if (known || closed) b.setAttribute('aria-disabled', 'true');
        b.append(el('b', '', u.name), el('span', '', u.text), el('i', '', known ? 'Learned' : closed ?? `${u.cost} points`));
        row.append(b);
      }
      return row;
    }));
  }
}

/** What she wears. */
export class WardrobePage implements Page {
  readonly root: HTMLElement;
  private readonly body: HTMLElement;
  constructor(private readonly progress: Progress, private readonly wear: (id: string) => void, back: () => void) {
    const p = page('wardrobe', 'Wardrobe', back);
    this.root = p.root;
    this.body = p.body;
  }
  open() {
    const { progress } = this;
    this.body.replaceChildren(...JACKETS.map((j) => {
      const earned = j.earned(progress.won), b = button('', () => {
        if (!earned) return;
        this.wear(j.id);
        this.open();
      }, 'jacket');
      const c = { ...MARA.palette, ...j.colours }, swatch = el('span', 'swatch');
      swatch.append(...[c.jacket, c.shirt, c.trousers, c.shoe].map((v) => {
        const i = el('i');
        i.style.background = earned ? `#${v.toString(16).padStart(6, '0')}` : '#20262b';
        return i;
      }));
      b.setAttribute('aria-pressed', String(j.id === progress.jacket));
      if (!earned) b.setAttribute('aria-disabled', 'true');
      b.append(swatch, el('b', '', j.name), el('span', 'how', j.how));
      return b;
    }));
    (this.body.querySelector<HTMLElement>('[aria-pressed=true]') ?? this.body.querySelector('button'))?.focus({ preventScroll: true });
  }
}
