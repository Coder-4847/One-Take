import { CHAPTERS, chapterAfter, type Chapter } from '../story/chapters';
import type { Progress } from '../story/progress';
import { label, type Device } from '../input/bindings';
import { caps, el } from './dom';

type Part = [title: string, names: string[]];
const PARTS: Part[] = [
  ['A production of', ['Coder-4847']],
  ['Made with', ['Claude Code']],
  ['With', ['Mara Vale', 'The Collector', 'The cellar boss', 'The Neighbour', 'The Conductor', 'The Hunter', 'The Foreman']],
  ['The people of the night market', ['Cooks', 'Porters', 'Runners', 'Catchers', 'A dealer', 'A rifleman on the wrong roof', 'A sword fighter who learned it from her']],
  ['The people of Maple Loop', ['Dads', 'Joggers', 'Gardeners', 'The Maple League', 'Agents in good suits']],
  ['The people of the last train', ['Commuters', 'Skaters', 'Officers', 'Cleaners in orange']],
  ['The people of Deadwood', ['Loggers', 'Trappers', 'Stalkers, wherever they stand']],
  ['The people of the port', ['Dockers', 'Lashers', 'Welders', 'A crane driver who went home', 'Machines, as themselves']],
  ['Places', ['The noodle bar', 'Lantern Alley', 'The back court', 'The kitchen', 'The fish hall', 'The roofs', 'The boiler room', 'The card room', 'The freight yard', 'The Collection', 'Ten houses on Maple Loop', 'One subway line', 'One forest', 'One port in a storm', 'One ship']],
  ['Music and sound', ['Every note and every blow is made by the game while you play']],
  ['Built on', ['three.js', 'Rapier', 'Barlow Condensed by Jeremy Tribby', 'Vite and TypeScript']],
  ['Every move by', ['Mara Vale. Nobody else.']],
  ['No furniture was harmed', ['Some machines were']],
];
/** Pixels a second at a height of 720. */
const SPEED = 52;

/** The end of a chapter: what became of it, who was in it, and what she did. */
export class Credits {
  private readonly root = el('div', 'credits');
  private readonly roll = el('div', 'roll');
  private readonly key = el('p', 'skip');
  private y = 0;
  private quiet = 0;
  on = false;

  constructor(parent: HTMLElement) {
    this.root.append(this.roll, this.key);
    this.root.hidden = true;
    parent.append(this.root);
  }

  /** After a chapter: what became of it and what she did there, and the names only when nothing follows yet. */
  show(progress: Progress, over: Chapter | null, device: Device) {
    const { stats, won } = progress, next = over && chapterAfter(over), scenes = (over ? [over] : CHAPTERS).flatMap((c) => c.scenes);
    const list = scenes.flatMap((s) => won[s.id] ?? []);
    const part = ([title, names]: Part) => {
      const s = el('section');
      s.append(el('h3', '', title), ...names.map((n) => el('p', '', n)));
      return s;
    };
    const top = el('section', 'top');
    top.append(el('h2', '', 'One Take'));
    if (over) top.append(el('p', '', `Chapter ${over.number}: ${over.title}`), el('p', 'ending', over.ending));
    const own: Part = [over ? 'Your chapter' : 'Your film', [
      `${list.length} of ${scenes.length} scenes`, stats.takes === 1 ? '1 take' : `${stats.takes} takes`, `${stats.knockouts} knocked out`,
      ...(['S', 'A', 'B', 'C', 'D'] as const).map((g) => [g, list.filter((w) => w.grade === g).length] as const).filter(([, n]) => n).map(([g, n]) => `${n} times ${g}`),
    ]];
    const last = el('section', 'last');
    if (next) last.append(el('p', '', `Chapter ${next.number}`), el('h2', '', next.title));
    else last.append(el('h2', '', 'Thank you for playing'), el('p', '', over ? 'That was the last take. Every scene is open, and she knows all of it by heart.' : 'Take two whenever you like.'));
    this.roll.replaceChildren(top, ...(next ? [] : PARTS.map(part)), ...(list.length ? [part(own)] : []), last);
    this.key.replaceChildren(...caps(label('pause', device), label('light', device)), el('span', '', 'Skip'));
    this.root.hidden = false;
    this.root.scrollTop = 0;
    this.on = true;
    this.quiet = 0;
    this.y = this.root.clientHeight * 0.62;
    this.place();
  }
  private place() {
    this.roll.style.transform = `translateY(${this.y.toFixed(1)}px)`;
  }
  /** False when the last line has stood for a while. */
  update(dt: number, fast: boolean) {
    const end = -(this.roll.offsetHeight - this.root.clientHeight * 0.62);
    this.y = Math.max(end, this.y - dt * SPEED * (this.root.clientHeight / 720) * (fast ? 5 : 1));
    this.place();
    if (this.y <= end) this.quiet += dt;
    return this.quiet < 5;
  }
  hide() {
    this.root.hidden = true;
    this.on = false;
  }
}
