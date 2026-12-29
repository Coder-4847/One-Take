import type { Device } from '../input/bindings';
import { label } from '../input/bindings';
import type { Practice } from '../story/practice';
import type { Station } from '../story/safehouse';
import { caps, el } from './dom';
import { stepKeys } from './movesPage';

/** The string she practises, key by key, and what the hand button opens in the safehouse. */
export class DrillHud {
  private readonly root = el('div', 'drill');
  private readonly title = el('b');
  private readonly keys = el('span', 'combo');
  private readonly count = el('span', 'count-done');
  private readonly door = el('div', 'prompt station');
  private shown = '';
  private at = '';

  constructor(parent: HTMLElement) {
    this.root.append(this.title, this.keys, this.count);
    this.root.setAttribute('role', 'status');
    parent.append(this.root, this.door);
  }
  update(playing: boolean, practice: Practice | null, station: Station | null, device: Device) {
    const entry = practice?.entry ?? null;
    this.root.classList.toggle('on', playing && !!entry);
    if (entry) {
      const id = `${entry.id} ${device} ${entry.steps.map((s) => s.press.map((p) => label(p, device))).join()}`;
      if (id !== this.shown) {
        this.shown = id;
        this.title.textContent = entry.name;
        this.keys.replaceChildren(...stepKeys(entry, device));
      }
      const whole = practice!.done < 0.7;
      [...this.keys.children].forEach((k, i) => k.classList.toggle('hit', whole || i < practice!.at));
      this.keys.classList.toggle('missed', practice!.missed < 0.35);
      const text = practice!.count ? `${practice!.count} ${practice!.count === 1 ? 'time' : 'times'}` : '';
      if (this.count.textContent !== text) this.count.textContent = text;
    }
    this.door.classList.toggle('on', playing && !!station);
    if (station) {
      const text = `${station.label} ${device} ${label('grab', device)}`;
      if (text !== this.at) {
        this.at = text;
        this.door.replaceChildren(...caps(label('grab', device)), el('span', '', station.label));
      }
    }
  }
}
