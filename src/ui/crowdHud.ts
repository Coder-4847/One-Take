/** What the screen needs to know about one opponent. */
export interface Mark {
  /** Where his head is on the screen, in pixels. */
  x: number;
  y: number;
  /** In the picture. Otherwise an arrow at the edge shows where he is. */
  seen: boolean;
  /** Direction on the ground compared with where the camera looks: 0 is ahead, positive to the right. */
  bearing: number;
  health: number;
  balance: number;
  /** She fights him right now. */
  target: boolean;
  /** 0 to 1 while an attack of his is on its way, or null. */
  threat: number | null;
  unblockable: boolean;
}

interface Tag { root: HTMLElement; life: HTMLElement; balance: HTMLElement; arrow: HTMLElement }

/** Small bars over the heads of a group, and arrows for whoever is out of sight. */
export class CrowdHud {
  private readonly root: HTMLElement;
  private readonly tags: Tag[];

  constructor(parent: HTMLElement, count: number) {
    this.root = document.createElement('div');
    this.root.className = 'crowd';
    this.root.setAttribute('aria-hidden', 'true');
    parent.append(this.root);
    const el = (className: string, to: HTMLElement) => {
      const e = document.createElement('div');
      e.className = className;
      return to.appendChild(e);
    };
    this.tags = Array.from({ length: count }, () => {
      const root = el('tag', this.root);
      return { root, life: el('life', root), balance: el('steady', root), arrow: el('arrow', this.root) };
    });
  }

  update(marks: readonly (Mark | null)[], width: number, height: number) {
    const near = Math.min(width, height);
    this.tags.forEach((t, i) => {
      const m = marks[i];
      t.root.classList.toggle('on', !!m?.seen);
      t.arrow.classList.toggle('on', !!m && !m.seen);
      if (!m) return;
      if (m.seen) {
        t.root.classList.toggle('target', m.target);
        t.root.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
        t.life.style.setProperty('--full', m.health.toFixed(3));
        t.balance.style.setProperty('--full', m.balance.toFixed(3));
        return;
      }
      const on = m.threat !== null, r = near * (on ? 0.33 - 0.04 * m.threat! : 0.36);
      const x = width / 2 + Math.sin(m.bearing) * r * 1.25, y = height / 2 - Math.cos(m.bearing) * r;
      t.arrow.classList.toggle('coming', on);
      t.arrow.classList.toggle('danger', on && m.unblockable);
      t.arrow.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${m.bearing.toFixed(3)}rad) scale(${(on ? 1.15 + m.threat! * 0.5 : 0.7).toFixed(2)})`;
    });
  }
}
