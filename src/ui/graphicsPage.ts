import { PRESET_NAMES, presetOf, usePreset, type Graphics, type Preset } from '../core/graphics';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};
const percent = (v: number) => (v ? `${Math.round(v * 100)}%` : 'Off');
type Key = Exclude<keyof Graphics, 'preset'>;
type Line = [key: Key, label: string, how: { choices: [Graphics[Key], string][] } | { max: number; min: number; step: number } | 'switch', help: string];

const OFF_TO = (...names: string[]) => ({ choices: names.map((n, i) => [i, n] as [number, string]) });
const GROUPS: [string, Line[]][] = [
  ['Picture', [
    ['scale', 'Picture size', { min: 0.5, max: 2, step: 0.05 }, 'Costs the most. Lower it first if the game is not smooth.'],
    ['steady', 'Hold 60 frames', 'switch', 'Makes the picture smaller for as long as the game runs too slowly.'],
    ['smoothing', 'Smooth edges', { choices: [['off', 'Off'], ['edges', 'Edges'], ['full', 'Full']] }, 'Full also calms fine detail and reflections.'],
    ['motionBlur', 'Motion blur', { min: 0, max: 1, step: 0.1 }, 'Smears only what moves fast.'],
    ['bloom', 'Glow of bright light', 'switch', 'Neon, lamps and sparks spill light around them.'],
    ['showRate', 'Show frame rate', 'switch', ''],
    ['grain', 'Film grain', { min: 0, max: 1, step: 0.1 }, ''],
  ]],
  ['Light', [
    ['shadows', 'Shadows', OFF_TO('Off', 'Sharp', 'Soft', 'Finest'), 'Soft shadows blur with distance.'],
    ['occlusion', 'Shade in corners', OFF_TO('Off', 'On', 'Fine'), 'Darkens folds, corners and feet on the floor.'],
    ['reflections', 'Reflections', OFF_TO('Off', 'Low', 'Medium', 'Full'), 'Wet and polished floors mirror the scene.'],
    ['surroundings', 'Light from surroundings', 'switch', 'Metal, glass and puddles pick up the colours of the place.'],
    ['volume', 'Light in the air', OFF_TO('Off', 'On', 'Fine'), 'Beams and halos in the haze.'],
  ]],
  ['Detail', [
    ['surfaces', 'Surfaces', OFF_TO('Flat', 'Relief', 'Deep'), 'Deep gives bricks and tiles real depth.'],
    ['skin', 'Skin and cloth', 'switch', 'Light passes through skin. Cloth shows folds and weave.'],
    ['particles', 'Particles', OFF_TO('Few', 'Many', 'Most'), 'Rain, dust, smoke and embers.'],
  ]],
];
const NAMES: Record<Preset, string> = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };

export interface GraphicsHost {
  changed: () => void;
  close: () => void;
  /** What the machine is, and how it is doing. */
  report: () => { card: string; backend: string; rate: number; width: number; height: number };
}

/** The graphics page. The game stays visible beside it, so every change can be seen at once. */
export class GraphicsPage {
  readonly root = el('div', 'column graphics');
  private readonly presets = new Map<Preset, HTMLButtonElement>();
  private readonly refreshers: (() => void)[] = [];
  private readonly status = el('p', 'status');
  private readonly warning = el('p', 'help warning');
  private readonly help = el('p', 'help');
  private timer = 0;

  constructor(private readonly graphics: Graphics, private readonly host: GraphicsHost) {
    const title = el('h2', '', 'Graphics'), row = el('div', 'choices presets');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Preset');
    for (const p of PRESET_NAMES) {
      const b = el('button', '', NAMES[p]);
      b.addEventListener('click', () => {
        usePreset(graphics, p);
        this.apply();
      });
      this.presets.set(p, b);
      row.append(b);
    }
    this.root.append(title, this.status, this.warning, row);
    for (const [name, lines] of GROUPS) {
      this.root.append(el('h3', '', name));
      for (const line of lines) this.root.append(this.line(line));
    }
    const back = el('button', 'back', 'Back');
    back.addEventListener('click', () => host.close());
    this.root.append(this.help, back);
    this.root.hidden = true;
  }

  private apply() {
    this.graphics.preset = presetOf(this.graphics);
    this.host.changed();
    this.refresh();
  }

  private line([key, label, how, help]: Line) {
    const g = this.graphics as unknown as Record<string, unknown>, line = el('div', 'row'), name = el('span', '', label);
    name.id = `g-${key}`;
    line.append(name);
    line.addEventListener('focusin', () => (this.help.textContent = help));
    line.addEventListener('pointerenter', () => (this.help.textContent = help));
    if (how === 'switch') {
      const input = el('input');
      input.type = 'checkbox';
      input.setAttribute('aria-labelledby', name.id);
      input.addEventListener('change', () => {
        g[key] = input.checked;
        this.apply();
      });
      this.refreshers.push(() => (input.checked = g[key] as boolean));
      line.append(input);
    } else if ('choices' in how) {
      const select = el('select');
      select.setAttribute('aria-labelledby', name.id);
      how.choices.forEach(([, text], i) => select.add(new Option(text, String(i))));
      select.addEventListener('change', () => {
        g[key] = how.choices[select.selectedIndex][0];
        this.apply();
      });
      this.refreshers.push(() => (select.selectedIndex = how.choices.findIndex(([v]) => v === g[key])));
      line.append(select);
    } else {
      const input = el('input'), value = el('output');
      Object.assign(input, { type: 'range', min: String(how.min), max: String(how.max), step: String(how.step) });
      input.setAttribute('aria-labelledby', name.id);
      input.addEventListener('input', () => {
        g[key] = Number(input.value);
        this.apply();
      });
      this.refreshers.push(() => {
        input.value = String(g[key]);
        value.textContent = percent(g[key] as number);
      });
      line.append(input, value);
    }
    return line;
  }

  private refresh() {
    for (const [p, b] of this.presets) b.setAttribute('aria-pressed', String(p === this.graphics.preset));
    this.refreshers.forEach((r) => r());
    this.tell();
  }
  private tell() {
    const r = this.host.report();
    this.status.textContent = `${r.card || 'Unknown graphics card'}, ${r.backend}. ${Math.round(r.rate)} frames a second at ${r.width} x ${r.height}.`;
    // Laptops with two graphics cards often give the browser the slow one.
    this.warning.textContent = /intel|uhd|iris|radeon\(?\w*\)? graphics|radeon \d{3}m/i.test(r.card) && !/arc/i.test(r.card)
      ? 'The browser is using the built-in graphics. If this laptop has a faster card, open Windows Settings, System, Display, Graphics, add your browser, choose High performance and restart it.' : '';
  }

  show(open: boolean) {
    this.root.hidden = !open;
    clearInterval(this.timer);
    if (!open) return;
    this.help.textContent = '';
    this.refresh();
    this.timer = window.setInterval(() => this.tell(), 700);
    (this.presets.get(this.graphics.preset as Preset) ?? this.presets.get('high')!).focus({ preventScroll: true });
    this.root.scrollTop = 0;
  }
}
