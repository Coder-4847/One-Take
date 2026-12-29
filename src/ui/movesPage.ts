import type { Partner } from '../combat/fight';
import { label, type Device } from '../input/bindings';
import { MOVE_LIST, type Entry } from '../story/moveList';
import type { Practice } from '../story/practice';
import type { Progress } from '../story/progress';
import { button, caps, el, page, type Page } from './dom';

const PARTNERS: Record<Partner, string> = { still: 'Stands still', attack: 'Attacks only', spar: 'Fights back' };
/** The keys of a step, with "hold" where it matters. */
export function stepKeys(e: Entry, device: Device) {
  return e.steps.map((s) => {
    const box = el('span', 'step');
    if (s.hold) box.append(el('small', '', 'hold'));
    s.press.forEach((p, i) => box.append(...(i ? [el('small', '', 'and')] : []), ...caps(label(p, device))));
    return box;
  });
}

/** Everything she can do. On a training mat each one can be practised. */
export class MovesPage implements Page {
  readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly partner = el('div', 'partner');

  constructor(private readonly host: { practice: Practice | null; /** True while somebody stands on the mat. Null where he always does. */ busy: () => boolean | null; dismiss: () => void; progress: Progress; device: () => Device; start: (entry: Entry | null) => void; elsewhere: (entry: Entry) => void }, back: () => void) {
    const p = page('moves', host.practice ? 'Moves and practice' : 'Moves', back);
    this.root = p.root;
    this.body = p.body;
    if (!host.practice) return;
    this.partner.setAttribute('role', 'group');
    this.partner.setAttribute('aria-label', 'What your partner does');
    p.head.append(this.partner);
  }

  open() {
    const { practice, progress, device } = this.host, d = device();
    const busy = this.host.busy(), alone = button('Is away', () => this.host.dismiss());
    alone.setAttribute('aria-pressed', String(!busy));
    if (practice) this.partner.replaceChildren(el('span', '', 'Your partner'), ...(busy === null ? [] : [alone]), ...(Object.keys(PARTNERS) as Partner[]).map((k) => {
      const b = button(PARTNERS[k], () => {
        practice.setPartner(k);
        this.host.start(null);
      });
      b.setAttribute('aria-pressed', String(busy !== false && !practice.entry && practice.partner === k));
      return b;
    }));
    this.body.replaceChildren(...MOVE_LIST.map((g) => {
      const section = el('section');
      section.append(el('h3', '', g.name));
      for (const e of g.entries) {
        const known = progress.drills.includes(e.id), row = button('', () => {
          if (!e.drill) return;
          if (practice) this.host.start(e);
          else this.host.elsewhere(e);
        }, 'move');
        if (!e.drill) row.setAttribute('aria-disabled', 'true');
        const keys = el('span', 'combo');
        keys.append(...stepKeys(e, d));
        row.append(el('b', '', e.name), keys, el('span', 'about', e.text), el('i', known ? 'known' : '', known ? 'Practised' : e.drill ? 'Practise' : ''));
        section.append(row);
      }
      return section;
    }));
    (practice?.entry ? [...this.body.querySelectorAll('button')].find((b) => b.firstChild?.textContent === practice.entry!.name) : this.body.querySelector('button'))?.focus({ preventScroll: true });
  }
}
