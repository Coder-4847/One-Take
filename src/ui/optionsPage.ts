import { DEFAULT_SETTINGS, type Settings } from '../core/settings';
import { bound, isWay, keyName, rebind, SLOTS, useCustom, type Device, type Slot } from '../input/bindings';
import { DIFFICULTIES } from '../story/progress';
import { button, el, page, type Page } from './dom';
import type { GraphicsPage } from './graphicsPage';

type Num = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
type Flag = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
type Row =
  | { range: Num; label: string; min: number; max: number; step: number; show: (v: number) => string; help?: string }
  | { flag: Flag; label: string; help?: string }
  | { choice: 'difficulty'; label: string; options: Record<string, string>; help?: string };
const percent = (v: number) => `${Math.round(v * 100)}%`, off = (v: number) => (v ? percent(v) : 'Off');

const GAME: Row[] = [
  { choice: 'difficulty', label: 'Difficulty', options: DIFFICULTIES, help: 'How hard they hit, and how much a knockout gives back. Easy and Normal also get a little kinder after every defeat in a scene.' },
  { range: 'fieldOfView', label: 'Field of view', min: 45, max: 75, step: 1, show: (v) => `${Math.round(v)}°` },
  { range: 'cameraMotion', label: 'Camera motion', min: 0, max: 1, step: 0.1, show: off, help: 'Shaking, tilting and pushing in. Lower it if the picture makes you dizzy.' },
  { range: 'hudSize', label: 'Size of bars and prompts', min: 0.8, max: 1.6, step: 0.1, show: percent },
];
const LOOKING: Row[] = [
  { range: 'mouseSensitivity', label: 'Mouse sensitivity', min: 0.2, max: 3, step: 0.1, show: percent },
  { range: 'stickSensitivity', label: 'Stick sensitivity', min: 0.2, max: 3, step: 0.1, show: percent },
  { flag: 'invertY', label: 'Invert vertical look' },
  { flag: 'rumble', label: 'Controller rumble' },
];
const SOUND: Row[] = [
  { range: 'volume', label: 'Everything', min: 0, max: 1, step: 0.05, show: off },
  { range: 'music', label: 'Music', min: 0, max: 1, step: 0.05, show: off, help: 'It builds up with your combo.' },
  { range: 'effects', label: 'Fight', min: 0, max: 1, step: 0.05, show: off },
  { range: 'ambience', label: 'Surroundings', min: 0, max: 1, step: 0.05, show: off },
];
const COMFORT: [string, Row[]][] = [
  ['Seeing', [
    { flag: 'captions', label: 'Show what is said', help: 'Nothing is spoken out loud, so without this the story is silent.' },
    { range: 'captionSize', label: 'Size of what is said', min: 0.8, max: 1.8, step: 0.1, show: percent },
    { flag: 'captionGround', label: 'Dark ground behind it' },
    { flag: 'clearColours', label: 'Colours without red and green', help: 'Danger turns white and large, what you can parry turns blue.' },
    { range: 'flashes', label: 'Flashes', min: 0, max: 1, step: 0.1, show: off, help: 'Brightness of hits, shots and lightning on the screen.' },
  ]],
  ['Pressing', [
    { flag: 'toggleSprint', label: 'Press once to sprint', help: 'Instead of holding the button.' },
    { flag: 'toggleBlock', label: 'Press once to block', help: 'She lowers her arms when she strikes, dodges or runs.' },
    { flag: 'toggleFocus', label: 'Press once for Focus' },
  ]],
  ['Timing', [
    { range: 'gameSpeed', label: 'Speed of the game', min: 0.5, max: 1, step: 0.05, show: percent },
    { range: 'parryHelp', label: 'Time for a parry', min: 1, max: 2.5, step: 0.1, show: (v) => (v === 1 ? 'Normal' : `${v.toFixed(1)} times`) },
  ]],
];

export interface OptionsHost {
  settings: Settings;
  changed: () => void;
  graphics: GraphicsPage;
  back: () => void;
  listen: (device: Device, done: (to: string | number | null) => void) => void;
}
const TABS = ['Game', 'Controls', 'Sound', 'Graphics', 'Accessibility'] as const;
type Tab = (typeof TABS)[number];

export class OptionsPage implements Page {
  readonly root: HTMLElement;
  private readonly tabs = new Map<Tab, { tab: HTMLButtonElement; panel: HTMLElement }>();
  private readonly help = el('p', 'help');
  private readonly refreshers: (() => void)[] = [];
  private tab: Tab = 'Game';
  private listening = false;

  constructor(private readonly host: OptionsHost) {
    const p = page('options', 'Options', host.back), list = el('div', 'tabs');
    this.root = p.root;
    list.setAttribute('role', 'tablist');
    for (const name of TABS) {
      const tab = button(name, () => this.choose(name)), panel = el('div', 'panel');
      tab.setAttribute('role', 'tab');
      tab.id = `tab-${name}`;
      panel.id = `panel-${name}`;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      tab.setAttribute('aria-controls', panel.id);
      this.tabs.set(name, { tab, panel });
      list.append(tab);
      p.body.append(panel);
    }
    p.head.append(list);
    this.help.setAttribute('role', 'status');
    p.foot.prepend(this.help);
    const fill = (name: Tab, ...children: HTMLElement[]) => this.tabs.get(name)!.panel.append(...children);
    fill('Game', ...GAME.map((r) => this.row(r)));
    fill('Sound', ...SOUND.map((r) => this.row(r)));
    fill('Accessibility', ...COMFORT.flatMap(([title, rows]) => [el('h3', '', title), ...rows.map((r) => this.row(r))]));
    fill('Graphics', host.graphics.root);
    fill('Controls', ...LOOKING.map((r) => this.row(r)), ...this.keys());
    this.choose('Game');
  }

  open() {
    this.refreshers.forEach((r) => r());
    this.choose(this.tab);
    this.tabs.get(this.tab)!.tab.focus({ preventScroll: true });
  }
  close() {
    this.host.graphics.show(false);
  }
  private choose(name: Tab) {
    this.tab = name;
    for (const [n, { tab, panel }] of this.tabs) {
      tab.setAttribute('aria-selected', String(n === name));
      panel.hidden = n !== name;
    }
    this.help.textContent = '';
    this.host.graphics.show(name === 'Graphics' && !this.root.hidden);
  }
  /** With the shoulder buttons of a controller. */
  turn(by: number) {
    const next = TABS[(TABS.indexOf(this.tab) + by + TABS.length) % TABS.length];
    this.choose(next);
    this.tabs.get(next)!.tab.focus({ preventScroll: true });
  }

  private row(row: Row) {
    const { settings } = this.host, line = el('label', 'row');
    line.append(el('span', '', row.label));
    const tell = () => (this.help.textContent = row.help ?? '');
    line.addEventListener('focusin', tell);
    line.addEventListener('pointerenter', tell);
    if ('range' in row) {
      const input = el('input'), value = el('output'), key = row.range;
      Object.assign(input, { type: 'range', min: String(row.min), max: String(row.max), step: String(row.step) });
      const show = () => (value.textContent = row.show(settings[key]));
      input.addEventListener('input', () => {
        settings[key] = Number(input.value);
        show();
        this.host.changed();
      });
      this.refreshers.push(() => {
        input.value = String(settings[key]);
        show();
      });
      line.append(input, value);
    } else if ('flag' in row) {
      const input = el('input');
      input.type = 'checkbox';
      input.addEventListener('change', () => {
        settings[row.flag] = input.checked;
        this.host.changed();
      });
      this.refreshers.push(() => (input.checked = settings[row.flag]));
      line.append(input);
    } else {
      const select = el('select');
      for (const [id, name] of Object.entries(row.options)) select.add(new Option(name, id));
      select.addEventListener('change', () => {
        settings.difficulty = select.value as Settings['difficulty'];
        this.host.changed();
      });
      this.refreshers.push(() => (select.value = settings.difficulty));
      line.append(select);
    }
    return line;
  }

  /** Every control with its key and its button. Pressing one waits for a new one. */
  private keys() {
    const { settings } = this.host, table = el('div', 'keys'), all: { slot: Slot; device: Device; b: HTMLButtonElement }[] = [];
    const show = () => {
      for (const { slot, device, b } of all) {
        const code = bound(slot, device);
        b.textContent = code === null ? '' : keyName(code);
        b.classList.remove('waits');
      }
    };
    table.append(el('span'), el('b', '', 'Keyboard and mouse'), el('b', '', 'Controller'));
    for (const [slot, name] of SLOTS) {
      table.append(el('span', '', name));
      for (const device of ['keyboard', 'gamepad'] as const) {
        if (device === 'gamepad' && isWay(slot)) {
          table.append(el('span', 'fixed', 'Left stick'));
          continue;
        }
        const b = button('', () => {
          if (this.listening) return;
          this.listening = true;
          b.textContent = device === 'keyboard' ? 'Press a key' : 'Press a button';
          b.classList.add('waits');
          this.help.textContent = 'Escape or Start keeps the old one. Two actions never share a key: they swap.';
          this.host.listen(device, (to) => {
            this.listening = false;
            if (to !== null) {
              rebind(settings.controls, slot, device, to);
              this.host.changed();
            }
            show();
            b.focus();
          });
        });
        b.setAttribute('aria-label', `${name}, ${device === 'keyboard' ? 'keyboard' : 'controller'}`);
        all.push({ slot, device, b });
        table.append(b);
      }
    }
    const reset = button('Use the original controls', () => {
      settings.controls = structuredClone(DEFAULT_SETTINGS.controls);
      useCustom(settings.controls);
      this.host.changed();
      show();
    }, 'plain');
    this.refreshers.push(show);
    return [el('h3', '', 'Keys and buttons'), table, reset];
  }
}
