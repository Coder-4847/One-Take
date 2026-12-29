import type { Device, MenuCommand } from '../input/input';
import type { Settings } from '../core/settings';
import type { Progress } from '../story/progress';
import type { Practice } from '../story/practice';
import type { Entry } from '../story/moveList';
import type { StationName } from '../story/safehouse';
import { GraphicsPage, type GraphicsHost } from './graphicsPage';
import { OptionsPage } from './optionsPage';
import { ChaptersPage } from './chaptersPage';
import { TrainingPage, WardrobePage } from './trainingPage';
import { MovesPage } from './movesPage';
import { SavesPage } from './savesPage';
import { button, el, page, type Page } from './dom';

/** What the title says about the scene that comes now. */
export interface Slate { chapter: string; title: string; lead: string; scene: string | null }
export type Place = string;
const PLACES: [Place, string][] = [['roofs', 'Market rooftops'], ['bar', 'Noodle bar'], ['sound', 'Training stage']];
export type PageName = 'chapters' | 'training' | 'wardrobe' | 'moves' | 'free' | 'saves' | 'options';
export type Cue = 'move' | 'accept' | 'back' | 'no' | 'gain';

export interface MenuActions {
  start: () => void;
  restart: () => void;
  film: () => void;
  /** Time stands still and the camera is free. */
  photo: () => void;
  credits: () => void;
  /** Back to the title and the story. */
  leave: () => void;
  editor: () => void;
  levelEditor: () => void;
  /** She plays a level that is being built. */
  fromEditor: boolean;
  /** Levels of the game made with the editor, and the player's own. */
  levels: (readonly [id: string, name: string])[];
  mine: (readonly [id: string, name: string])[];
  /** Goes to another place. */
  stage: (to: Place) => void;
  place: Place;
  /** Null outside the story. */
  slate: Slate | null;
  progress: Progress;
  toScene: (id: string) => void;
  /** Null where nobody trains. */
  practice: Practice | null;
  practise: (entry: Entry | null) => void;
  practiseThere: (entry: Entry) => void;
  onMat: () => boolean | null;
  leaveMat: () => void;
  /** How many opponents stand on the training stage. Null where the place decides. */
  opponents: number | null;
  setOpponents: (n: number) => void;
  /** A save was changed, so the title has to begin again. */
  saveChanged: () => void;
  learned: () => void;
  wear: (jacket: string) => void;
  settingsChanged: () => void;
  graphicsChanged: () => void;
  report: GraphicsHost['report'];
  device: () => Device;
  listen: (device: Device, done: (to: string | number | null) => void) => void;
  sound: (cue: Cue) => void;
}

const STATION_PAGES: Partial<Record<StationName, PageName>> = { training: 'training', mat: 'moves', chapters: 'chapters', wardrobe: 'wardrobe' };

/** Title and pause screens. Native controls, so mouse, keyboard and controller all work. */
export class Menu {
  readonly root = el('div', 'menu');
  private readonly heading = el('h1', '', 'One Take');
  private readonly slate = el('div', 'slate-card');
  private readonly column = el('div', 'column');
  private readonly buttons: { b: HTMLButtonElement; on: 'both' | 'title' | 'paused'; when?: () => boolean }[] = [];
  private readonly startButton: HTMLButtonElement;
  private readonly pages: Record<PageName, Page>;
  private readonly options: OptionsPage;
  private page: PageName | null = null;
  private opener: HTMLElement | null = null;
  /** Opened straight from a place in the safehouse, so going back means going on. */
  private direct = false;

  constructor(parent: HTMLElement, settings: Settings, private readonly actions: MenuActions) {
    const { column } = this, { progress } = actions, back = () => this.back();
    const graphics = new GraphicsPage(settings.graphics, { changed: actions.graphicsChanged, report: actions.report, close: back });
    this.options = new OptionsPage({ settings, changed: actions.settingsChanged, graphics, back, listen: actions.listen });
    this.pages = {
      options: this.options,
      chapters: new ChaptersPage(progress, actions.slate?.scene ?? null, (id) => (id === actions.slate?.scene && this.root.dataset.mode === 'title' ? actions.start() : actions.toScene(id)), back),
      training: new TrainingPage(progress, (ok) => {
        actions.sound(ok ? 'gain' : ok === null ? 'back' : 'no');
        if (ok !== false) actions.learned();
      }, back),
      wardrobe: new WardrobePage(progress, (id) => actions.wear(id), back),
      moves: new MovesPage({ practice: actions.practice, progress, device: actions.device, start: actions.practise, busy: actions.onMat, dismiss: actions.leaveMat, elsewhere: actions.practiseThere }, back),
      saves: new SavesPage(progress, actions.saveChanged, back),
      free: this.freePlay(back),
    };
    const add = (on: 'both' | 'title' | 'paused', text: string, click: () => void, when?: () => boolean) => {
      const b = button(text, click);
      this.buttons.push({ b, on, when });
      return b;
    };
    const open = (name: PageName) => () => this.open(name);
    this.startButton = add('both', 'Start', actions.start);
    this.startButton.classList.add('primary');
    const home = actions.place === 'safehouse', story = !!actions.slate?.scene;
    if (actions.fromEditor) add('both', 'Back to the editor', actions.levelEditor);
    add('paused', actions.practice ? 'Back to the start mark' : 'New take', actions.restart);
    add('paused', 'Watch the film', actions.film, () => !home);
    add('paused', 'Photo mode', actions.photo);
    add('both', 'Chapters', open('chapters'));
    add('title', 'Safehouse', () => actions.stage('safehouse'), () => !home && progress.begun);
    add('both', 'Training', open('training'), () => home);
    add('both', 'Wardrobe', open('wardrobe'), () => home);
    add('both', actions.practice ? 'Moves and practice' : 'Moves', open('moves'));
    add('title', 'Free play', open('free'));
    add('title', 'Saved games', open('saves'));
    add('both', 'Options', open('options'));
    add('title', 'Credits', actions.credits);
    add('paused', 'Leave', actions.leave);
    if (!story) add('title', 'Back to the story', actions.leave);

    this.root.classList.toggle('told', !!actions.slate);
    if (actions.slate) {
      const { chapter, title, lead } = actions.slate;
      this.slate.append(el('p', 'where', chapter), el('h2', '', title), el('p', '', lead));
    }
    column.append(this.heading, this.slate, ...this.buttons.map(({ b }) => b));
    this.root.append(column, ...Object.values(this.pages).map((p) => p.root));
    parent.append(this.root);
    this.root.addEventListener('keydown', (e) => {
      const map: Record<string, MenuCommand> = { ArrowUp: 'up', ArrowDown: 'down' }, t = e.target as HTMLElement;
      if (!(t instanceof HTMLInputElement || t instanceof HTMLSelectElement)) Object.assign(map, { ArrowLeft: 'left', ArrowRight: 'right' });
      if (t instanceof HTMLSelectElement && e.key.startsWith('Arrow')) return;
      if (!map[e.key]) return;
      e.preventDefault();
      this.command(map[e.key]);
    });
    this.root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b && !b.classList.contains('skill')) actions.sound(b.getAttribute('aria-disabled') === 'true' ? 'no' : b.classList.contains('back') ? 'back' : 'accept');
    });
    this.show('title');
  }

  private freePlay(back: () => void): Page {
    const { actions } = this, p = page('free', 'Free play', back), places = el('div', 'places'), more = el('div', 'places');
    const [sound] = PLACES.slice(-1), all = [...PLACES.slice(0, -1), ...actions.levels, sound];
    const place = ([id, name]: readonly [string, string]) => {
      const b = button(name, () => id !== actions.place && actions.stage(id));
      b.setAttribute('aria-pressed', String(id === actions.place));
      return b;
    };
    places.append(...all.map(place));
    p.body.append(el('p', '', 'Any place, without the story. Your best take in each is kept.'), places);
    if (actions.mine.length) {
      const mine = el('div', 'places');
      mine.append(...actions.mine.map(place));
      p.body.append(el('h3', '', 'Your own levels'), mine);
    }
    if (actions.opponents !== null) {
      const crowd = el('div', 'places crowd-size'), press = (count: number) => [...crowd.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === count)));
      crowd.setAttribute('role', 'group');
      crowd.setAttribute('aria-label', 'Opponents');
      for (const n of [1, 2, 3, 4]) crowd.append(button(n === 1 ? '1 opponent' : `${n} opponents`, () => {
        actions.setOpponents(n);
        press(n);
      }));
      press(actions.opponents);
      p.body.append(el('h3', '', 'On the training stage'), crowd);
    }
    more.append(button('Level editor', actions.levelEditor), button('Pose editor', actions.editor));
    p.body.append(el('h3', '', 'Make your own'), more);
    return { root: p.root, open: () => p.body.querySelector('button')?.focus({ preventScroll: true }) };
  }

  /** What a place in the safehouse opens. */
  station(name: StationName) {
    const to = STATION_PAGES[name];
    if (!to) return;
    this.show('paused');
    this.open(to);
    this.direct = true;
  }
  /** Opens one page from outside. */
  open(name: PageName) {
    this.opener = document.activeElement as HTMLElement | null;
    if (this.page) this.shut();
    this.page = name;
    this.column.hidden = true;
    this.root.classList.add('paged');
    this.pages[name].root.hidden = false;
    this.pages[name].root.querySelector('.body')!.scrollTop = 0;
    this.pages[name].open();
  }
  private shut() {
    if (!this.page) return;
    this.pages[this.page].close?.();
    this.pages[this.page].root.hidden = true;
    this.page = null;
    this.column.hidden = false;
    this.root.classList.remove('paged');
  }
  /** One screen up. False when there is none. */
  back() {
    if (!this.page) return false;
    this.shut();
    if (this.direct) this.actions.start();
    else (this.opener?.isConnected ? this.opener : this.startButton).focus({ preventScroll: true });
    this.direct = false;
    return true;
  }

  show(mode: 'title' | 'paused' | 'hidden') {
    this.shut();
    this.direct = false;
    this.root.dataset.mode = mode;
    this.root.inert = mode === 'hidden';
    if (mode === 'hidden') return;
    const { progress, slate } = this.actions;
    this.heading.textContent = mode === 'title' ? 'One Take' : 'Paused';
    this.startButton.textContent = mode === 'paused' ? 'Resume' : slate?.scene && progress.begun ? 'Continue' : slate && !slate.scene ? 'Go in' : 'Start';
    this.slate.hidden = !slate || mode !== 'title';
    for (const { b, on, when } of this.buttons) b.hidden = (on !== 'both' && on !== mode) || (when ? !when() : false);
    this.startButton.focus({ preventScroll: true });
  }

  command(command: MenuCommand) {
    const items = [...this.root.querySelectorAll<HTMLElement>('button, input:not([type=file]), select')].filter((e) => e.offsetParent !== null && !(e as HTMLButtonElement).disabled);
    const current = document.activeElement as HTMLElement | null, index = current ? items.indexOf(current) : -1;
    const focus = (e: HTMLElement | undefined) => {
      if (!e || e === current) return;
      e.focus();
      e.scrollIntoView({ block: 'nearest' });
      this.actions.sound('move');
    };
    const slider = current instanceof HTMLInputElement && current.type === 'range', list = current instanceof HTMLSelectElement;
    if (command === 'up' || command === 'down' || ((command === 'left' || command === 'right') && !slider && !list)) {
      if (index < 0) return focus(items[0]);
      const next = nearest(current!, items, command);
      // Past the last one it begins again.
      focus(next ?? (command === 'down' ? items[0] : command === 'up' ? items[items.length - 1] : undefined));
    } else if (command === 'accept') {
      if (current && index >= 0 && !list) current.click();
      else if (index < 0) this.startButton.click();
    } else if (command === 'back') {
      if (this.back()) this.actions.sound('back');
      else if (this.root.dataset.mode === 'paused') this.actions.start();
    } else {
      const d = command === 'right' ? 1 : -1;
      if (slider) {
        d > 0 ? current.stepUp() : current.stepDown();
        current.dispatchEvent(new Event('input'));
      } else if (list) {
        const n = current.selectedIndex + d;
        if (n >= 0 && n < current.options.length) {
          current.selectedIndex = n;
          current.dispatchEvent(new Event('change'));
        }
      }
      this.actions.sound('move');
    }
  }
  /** The shoulder buttons turn the tabs of the options. */
  turn(by: number) {
    if (by && this.page === 'options') this.options.turn(by);
  }
}

/** The closest control in a direction, as it looks on the screen. */
function nearest(from: HTMLElement, all: HTMLElement[], way: 'up' | 'down' | 'left' | 'right') {
  const a = from.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2, flat = way === 'left' || way === 'right', sign = way === 'up' || way === 'left' ? -1 : 1;
  let best: HTMLElement | undefined, least = Infinity;
  for (const e of all) {
    if (e === from) continue;
    const b = e.getBoundingClientRect();
    // Overlapping edges count as no distance to the side.
    const along = flat ? ((b.left + b.right) / 2 - ax) * sign : ((b.top + b.bottom) / 2 - ay) * sign;
    const off = flat ? Math.max(0, b.top - ay, ay - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
    if (along < 4 || (flat && off > 30 && !from.classList.contains('node'))) continue;
    const far = along + off * 2.5;
    if (far < least) [best, least] = [e, far];
  }
  return best;
}
