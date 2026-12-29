import type { MenuCommand } from '../input/input';
import type { Settings } from '../core/settings';
import { GraphicsPage, type GraphicsHost } from './graphicsPage';

type Row =
  | { kind: 'range'; key: 'mouseSensitivity' | 'stickSensitivity' | 'fieldOfView' | 'cameraMotion' | 'volume'; label: string; min: number; max: number; step: number; show: (v: number) => string }
  | { kind: 'toggle'; key: 'invertY' | 'rumble'; label: string };

const percent = (v: number) => `${Math.round(v * 100)}%`;

const ROWS: Row[] = [
  { kind: 'range', key: 'mouseSensitivity', label: 'Mouse sensitivity', min: 0.2, max: 3, step: 0.1, show: percent },
  { kind: 'range', key: 'stickSensitivity', label: 'Stick sensitivity', min: 0.2, max: 3, step: 0.1, show: percent },
  { kind: 'toggle', key: 'invertY', label: 'Invert vertical look' },
  { kind: 'range', key: 'fieldOfView', label: 'Field of view', min: 45, max: 75, step: 1, show: (v) => `${Math.round(v)}°` },
  { kind: 'range', key: 'cameraMotion', label: 'Camera motion', min: 0, max: 1, step: 0.1, show: percent },
  { kind: 'range', key: 'volume', label: 'Sound', min: 0, max: 1, step: 0.1, show: percent },
  { kind: 'toggle', key: 'rumble', label: 'Controller rumble' },
];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

export type Place = string;
const PLACES: [Place, string][] = [['roofs', 'Market rooftops'], ['bar', 'Noodle bar'], ['sound', 'Training stage']];

export interface MenuActions {
  start: () => void;
  restart: () => void;
  /** Shows the last stretch of the take as a film. */
  film: () => void;
  editor: () => void;
  /** Opens the level editor, with this level when it can be changed. */
  levelEditor: () => void;
  /** She plays a level that is being built. */
  fromEditor: boolean;
  /** Levels of the game made with the editor, and the player's own. */
  levels: (readonly [id: string, name: string])[];
  mine: (readonly [id: string, name: string])[];
  /** Goes to another place. */
  stage: (to: Place) => void;
  place: Place;
  /** How many opponents stand on the training stage. Null where the place decides. */
  opponents: number | null;
  setOpponents: (n: number) => void;
  settingsChanged: () => void;
  graphicsChanged: () => void;
  report: GraphicsHost['report'];
}

/** Title and pause screens. Native controls, so mouse, keyboard and controller all work. */
export class Menu {
  readonly root = el('div', 'menu');
  private readonly heading = el('h1', '', 'One Take');
  private readonly startButton = el('button', 'primary', 'Start') as HTMLButtonElement;
  private readonly restartButton = el('button', '', 'New take') as HTMLButtonElement;
  private readonly filmButton = el('button', '', 'Watch the film') as HTMLButtonElement;
  private readonly editorButton = el('button', '', 'Pose editor') as HTMLButtonElement;
  private readonly levelButton = el('button', '', 'Level editor') as HTMLButtonElement;
  private readonly places = el('div', 'places');
  private readonly crowd = el('div', 'places');
  private readonly settingsPanel = el('div', 'settings');
  private readonly settingsButton = el('button', '', 'Settings') as HTMLButtonElement;
  private readonly graphicsButton = el('button', '', 'Graphics') as HTMLButtonElement;
  private readonly page: GraphicsPage;
  private readonly column = el('div', 'column');
  private refreshers: (() => void)[] = [];

  constructor(
    parent: HTMLElement,
    private readonly settings: Settings,
    private readonly actions: MenuActions,
  ) {
    const { column } = this;
    this.page = new GraphicsPage(settings.graphics, { changed: actions.graphicsChanged, report: actions.report, close: () => this.openGraphics(false) });
    this.graphicsButton.addEventListener('click', () => this.openGraphics(true));
    this.startButton.addEventListener('click', () => actions.start());
    this.restartButton.addEventListener('click', () => actions.restart());
    this.filmButton.addEventListener('click', () => actions.film());
    this.editorButton.addEventListener('click', () => actions.editor());
    this.levelButton.addEventListener('click', () => actions.levelEditor());
    if (actions.fromEditor) this.levelButton.textContent = 'Back to the editor';
    const [sound] = PLACES.slice(-1);
    this.places.setAttribute('role', 'group');
    this.places.setAttribute('aria-label', 'Place');
    for (const [id, name] of [...PLACES.slice(0, -1), ...actions.levels, sound, ...actions.mine]) {
      const b = el('button', '', name) as HTMLButtonElement;
      b.setAttribute('aria-pressed', String(id === actions.place));
      b.addEventListener('click', () => id !== actions.place && actions.stage(id));
      this.places.append(b);
    }
    if (actions.opponents !== null) {
      this.crowd.setAttribute('role', 'group');
      this.crowd.setAttribute('aria-label', 'Opponents');
      const buttons = [1, 2, 3, 4].map((n) => {
        const b = el('button', '', n === 1 ? '1 opponent' : String(n)) as HTMLButtonElement;
        if (n > 1) b.setAttribute('aria-label', `${n} opponents`);
        b.addEventListener('click', () => {
          actions.setOpponents(n);
          press(n);
        });
        return b;
      });
      const press = (count: number) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === count)));
      press(actions.opponents);
      this.crowd.append(...buttons);
    }
    this.settingsPanel.id = 'settings';
    this.settingsButton.setAttribute('aria-controls', 'settings');
    this.settingsButton.addEventListener('click', () => this.toggleSettings());
    this.buildSettings();
    column.append(this.heading, this.startButton, this.restartButton, this.filmButton, this.places, ...(actions.opponents !== null ? [this.crowd] : []), this.levelButton, this.editorButton, this.graphicsButton, this.settingsButton, this.settingsPanel);
    this.root.append(column, this.page.root);
    parent.append(this.root);
    this.root.addEventListener('keydown', (e) => {
      const map: Record<string, MenuCommand> = { ArrowUp: 'up', ArrowDown: 'down' };
      if (map[e.key]) {
        e.preventDefault();
        this.command(map[e.key]);
      }
    });
    this.toggleSettings(false);
    this.show('title');
  }

  private openGraphics(open: boolean) {
    this.column.hidden = open;
    this.page.show(open);
    if (!open) this.graphicsButton.focus({ preventScroll: true });
  }

  show(mode: 'title' | 'paused' | 'hidden') {
    this.root.dataset.mode = mode;
    this.column.hidden = false;
    this.page.show(false);
    this.root.inert = mode === 'hidden';
    if (mode === 'hidden') return;
    this.heading.textContent = mode === 'title' ? 'One Take' : 'Paused';
    this.startButton.textContent = mode === 'title' ? 'Start' : 'Resume';
    if (this.actions.place === 'sound') this.restartButton.textContent = 'Back to start mark';
    this.restartButton.hidden = this.filmButton.hidden = mode === 'title';
    this.toggleSettings(false);
    this.startButton.focus({ preventScroll: true });
  }

  command(command: MenuCommand) {
    const items = [...this.root.querySelectorAll<HTMLElement>('button, input, select')].filter((e) => e.offsetParent !== null);
    const current = document.activeElement as HTMLElement | null;
    const index = current ? items.indexOf(current) : -1;
    if (command === 'up' || command === 'down') {
      const next = index < 0 ? 0 : (index + (command === 'down' ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
      items[next]?.scrollIntoView({ block: 'nearest' });
    } else if (command === 'accept') {
      if (current && index >= 0 && !(current instanceof HTMLSelectElement)) current.click();
      else if (index < 0) this.startButton.click();
    } else if (command === 'back') {
      if (!this.page.root.hidden) this.openGraphics(false);
      else if (!this.settingsPanel.hidden) {
        this.toggleSettings(false);
        this.settingsButton.focus();
      } else if (this.root.dataset.mode === 'paused') this.actions.start();
    } else {
      const d = command === 'right' ? 1 : -1;
      if (current instanceof HTMLInputElement && current.type === 'range') {
        d > 0 ? current.stepUp() : current.stepDown();
        current.dispatchEvent(new Event('input'));
      } else if (current instanceof HTMLSelectElement) {
        const n = current.selectedIndex + d;
        if (n >= 0 && n < current.options.length) {
          current.selectedIndex = n;
          current.dispatchEvent(new Event('change'));
        }
      }
    }
  }

  private toggleSettings(open = this.settingsPanel.hidden) {
    this.settingsPanel.hidden = !open;
    this.settingsButton.setAttribute('aria-expanded', String(open));
    if (open) this.refreshers.forEach((r) => r());
  }

  private buildSettings() {
    for (const row of ROWS) {
      const line = el('label', 'row');
      line.append(el('span', '', row.label));
      if (row.kind === 'range') {
        const input = el('input');
        Object.assign(input, { type: 'range', min: String(row.min), max: String(row.max), step: String(row.step) });
        const value = el('output');
        const refresh = () => {
          input.value = String(this.settings[row.key]);
          value.textContent = row.show(this.settings[row.key]);
        };
        input.addEventListener('input', () => {
          this.settings[row.key] = Number(input.value);
          value.textContent = row.show(this.settings[row.key]);
          this.actions.settingsChanged();
        });
        this.refreshers.push(refresh);
        line.append(input, value);
      } else {
        const input = el('input');
        input.type = 'checkbox';
        this.refreshers.push(() => (input.checked = this.settings[row.key]));
        input.addEventListener('change', () => {
          this.settings[row.key] = input.checked;
          this.actions.settingsChanged();
        });
        line.append(input);
      }
      this.settingsPanel.append(line);
    }
  }
}
