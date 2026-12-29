import { SCENES } from '../story/chapters';
import { type Progress, type Save } from '../story/progress';
import { button, el, page, type Page } from './dom';

const long = (s: number) => (s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
/** What a save holds, in one line. */
export function describe(s: Save | null) {
  if (!s || !s.at) return 'Empty';
  const won = SCENES.filter((c) => s.won[c.id]).length;
  return [`${won} of ${SCENES.length} scenes`, `${Object.values(s.won).reduce((n, w) => n + w.points, 0)} style points`, s.stats.seconds > 30 ? long(s.stats.seconds) : ''].filter(Boolean).join(', ');
}

/** Three saves, kept in this browser, and files to carry them elsewhere. */
export class SavesPage implements Page {
  readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly said = el('p', 'help');
  private readonly file = el('input');
  private into = 1;

  constructor(private readonly progress: Progress, private readonly changed: () => void, back: () => void) {
    const p = page('saves', 'Saved games', back);
    this.root = p.root;
    this.body = p.body;
    this.said.setAttribute('role', 'status');
    Object.assign(this.file, { type: 'file', accept: '.json,application/json', hidden: true });
    this.file.addEventListener('change', async () => {
      const f = this.file.files?.[0];
      this.file.value = '';
      if (!f) return;
      const ok = f.size < 200_000 && progress.import(this.into, await f.text());
      if (ok && this.into === progress.slot) return changed();
      this.fill();
      this.said.textContent = ok ? `Loaded into save ${this.into}.` : 'This is not a saved game of One Take. Nothing was changed.';
    });
    p.foot.prepend(this.said, this.file);
  }
  open() {
    this.said.textContent = 'Saves stay in this browser. A save file takes one to another computer.';
    this.fill();
    this.body.querySelector<HTMLElement>('.save.used button, button')?.focus({ preventScroll: true });
  }
  private fill() {
    const { progress } = this;
    this.body.replaceChildren(...progress.slots.map((s, i) => {
      const slot = i + 1, used = slot === progress.slot, box = el('section', `save${used ? ' used' : ''}`), row = el('div', 'actions');
      box.append(el('h3', '', `Save ${slot}`), el('p', '', describe(s)), row);
      if (s?.at) box.append(el('p', 'when', `Last played ${new Date(s.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`));
      if (used) row.append(el('span', 'now', 'In use'));
      else row.append(button(s?.at ? 'Continue this one' : 'Start a new game here', () => {
        progress.use(slot);
        this.changed();
      }));
      if (s?.at) row.append(button('Save to a file', () => {
        const a = el('a');
        a.href = URL.createObjectURL(new Blob([progress.file(slot)], { type: 'application/json' }));
        a.download = `one-take-save-${slot}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }));
      row.append(button('Load a file', () => {
        this.into = slot;
        this.file.click();
      }));
      if (s?.at) {
        const b = button('Delete', () => {
          if (b.dataset.sure) {
            progress.clear(slot);
            if (used) return this.changed();
            this.fill();
            this.body.querySelectorAll<HTMLElement>('.save')[i].querySelector('button')?.focus();
            return;
          }
          b.dataset.sure = 'yes';
          b.textContent = `Delete save ${slot} for good?`;
        });
        b.addEventListener('blur', () => {
          delete b.dataset.sure;
          b.textContent = 'Delete';
        });
        row.append(b);
      }
      return box;
    }));
  }
}
