import type { Device } from '../input/input';
import type { Style } from '../film/director';

const make = (className: string, parent: HTMLElement, text = '') => {
  const e = document.createElement('div');
  e.className = className;
  e.textContent = text;
  parent.append(e);
  return e;
};
/** The cinema round the film: wide black bars, the slate at the start, and the few keys that matter. */
export class FilmHud {
  private readonly root: HTMLElement;
  private readonly black: HTMLElement;
  private readonly slate: HTMLElement;
  private readonly keys: HTMLElement;
  private readonly line: HTMLElement;
  private readonly still: HTMLElement;
  private readonly shutter: SVGFEGaussianBlurElement;
  private said = '';
  private quiet = 0;

  constructor(parent: HTMLElement, private readonly canvas: HTMLCanvasElement) {
    this.root = make('film', parent);
    this.root.hidden = true;
    this.black = make('black', this.root);
    this.slate = make('slate', this.root);
    this.still = make('still', this.root, 'Paused');
    const foot = make('foot', this.root);
    this.keys = make('keys', foot);
    this.line = make('progress', this.root);
    // A blur along one direction, which CSS alone does not have.
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), filter = document.createElementNS(ns, 'filter');
    this.shutter = document.createElementNS(ns, 'feGaussianBlur');
    svg.setAttribute('class', 'whip');
    svg.setAttribute('aria-hidden', 'true');
    filter.id = 'whip';
    filter.setAttribute('x', '0');
    filter.setAttribute('width', '1');
    filter.append(this.shutter);
    svg.append(filter);
    this.root.append(svg);
  }

  /** Part of the screen's height that the picture fills. */
  static open(width: number, height: number) {
    return Math.min(1, width / 2.39 / height);
  }

  show(title: string, take: string) {
    this.slate.replaceChildren(Object.assign(document.createElement('strong'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: take }));
    this.said = '';
    this.quiet = 0;
    this.root.hidden = false;
  }
  hide() {
    this.root.hidden = true;
    this.canvas.style.filter = '';
  }

  /** Keys come back when anything is pressed. */
  wake() {
    this.quiet = 0;
  }
  update(dt: number, o: { light: number; at: number; length: number; smear: number; playing: boolean; style: Style; device: Device }) {
    this.quiet += dt;
    this.black.style.opacity = (1 - o.light).toFixed(3);
    this.slate.style.opacity = Math.max(0, Math.min(1, o.at * 4, (2.5 - o.at) * 2)).toFixed(3);
    this.line.style.transform = `scaleX(${(o.at / o.length).toFixed(4)})`;
    this.still.classList.toggle('on', !o.playing);
    this.root.classList.toggle('quiet', this.quiet > 4 && o.playing);
    const blur = o.smear > 0.02 ? Math.round(o.smear * 46) : 0;
    if (blur) this.shutter.setAttribute('stdDeviation', `${blur} 0`);
    this.canvas.style.filter = blur ? 'url(#whip)' : '';
    const pad = o.device === 'gamepad';
    const words = [[pad ? 'A' : 'Space', o.playing ? 'Pause' : 'Play'], [pad ? 'RB' : 'E', o.style === 'take' ? 'Show it with cuts' : 'Show it as one take'], [pad ? 'Start' : 'Esc', 'Close']];
    const said = words.flat().join();
    if (said === this.said) return;
    this.said = said;
    this.keys.replaceChildren(...words.map(([key, text]) => {
      const s = document.createElement('span'), k = document.createElement('kbd');
      k.textContent = key;
      s.append(k, text);
      return s;
    }));
  }
}
