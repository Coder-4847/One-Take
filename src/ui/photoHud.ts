import { label, type Device } from '../input/bindings';
import { caps, el } from './dom';

/** The few keys of the camera, and a short flash when a picture is taken. */
export class PhotoHud {
  private readonly root = el('div', 'photo');
  private readonly keys = el('div', 'keys');
  private readonly told = el('p', 'told');
  private readonly flash = el('div', 'flash');
  private quiet = 0;
  private said = '';

  constructor(parent: HTMLElement) {
    this.told.setAttribute('role', 'status');
    this.root.append(this.flash, this.told, this.keys);
    this.root.hidden = true;
    parent.append(this.root);
  }
  show() {
    this.root.hidden = false;
    this.said = this.told.textContent = '';
    this.quiet = 0;
  }
  hide() {
    this.root.hidden = true;
  }
  taken(ok: boolean) {
    this.told.textContent = ok ? 'Picture saved to your downloads' : 'This browser would not save the picture';
    this.flash.classList.remove('on');
    void this.flash.offsetWidth;
    this.flash.classList.add('on');
    this.quiet = 0;
  }
  update(dt: number, busy: boolean, soft: boolean, device: Device) {
    this.quiet = busy ? this.quiet : this.quiet + dt;
    if (this.quiet > 3 && this.told.textContent) this.told.textContent = '';
    const words: [string[], string][] = [
      [[label('move', device), label('look', device)], 'Move'], [[label('jump', device), label('walk', device)], 'Up, down'], [[label('parry', device), label('grab', device)], 'Zoom'],
      [[label('heavy', device)], soft ? 'Everything sharp' : 'Soft background'], [[label('light', device)], 'Take the picture'], [[label('pause', device)], 'Back'],
    ];
    const said = words.flat(2).join();
    if (said === this.said) return;
    this.said = said;
    this.keys.replaceChildren(...words.map(([k, text]) => {
      const s = el('span');
      s.append(...caps(...k), text);
      return s;
    }));
  }
}
