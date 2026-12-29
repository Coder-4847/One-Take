import { CHAPTERS, chapterOf, SCENES, type Chapter, type Scene } from '../story/chapters';
import type { Progress } from '../story/progress';
import { drawMap, route, SPOTS, svg } from './chapterMaps';
import { button, el, page, type Page } from './dom';

/** The map of one chapter with its scenes on it. */
interface Sheet { chapter: Chapter; map: HTMLElement; tab: HTMLButtonElement; walked: Element }

/** The way through each chapter, scene by scene, with what each one was worth. */
export class ChaptersPage implements Page {
  readonly root: HTMLElement;
  private readonly nodes = new Map<Scene, HTMLButtonElement>();
  private readonly sheets: Sheet[];
  private readonly heading: HTMLElement;
  private readonly card = el('div', 'card');
  private readonly sum = el('p', 'sum');
  private chosen: Scene | null = null;

  constructor(private readonly progress: Progress, private readonly here: string | null, private readonly play: (id: string) => void, back: () => void) {
    const p = page('chapters', 'Chapters', back), tabs = el('div', 'tabs');
    this.root = p.root;
    this.heading = p.root.querySelector('h2')!;
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Chapters');
    this.sheets = CHAPTERS.map((chapter) => {
      const tab = button('', () => this.turn(chapter, true), 'tab');
      tab.append(el('span', 'number', String(chapter.number)), el('span', 'name', chapter.title));
      tabs.append(tab);
      return { chapter, tab, ...this.sheet(chapter) };
    });
    p.head.append(this.sum);
    p.body.append(tabs, ...this.sheets.map((s) => s.map), this.card);
    p.foot.append(el('span', 'later', 'Chapters 5 to 10 are being filmed.'));
  }

  private sheet(chapter: Chapter) {
    const map = el('div', 'map'), picture = drawMap(chapter), walked = svg('path', { fill: 'none', class: 'walked' });
    picture.append(svg('path', { d: route(chapter, 0, chapter.scenes.length - 1), fill: 'none', class: 'road' }), walked);
    map.append(picture);
    for (const [i, s] of chapter.scenes.entries()) {
      const b = button('', () => (this.chosen === s && !b.disabled ? this.play(s.id) : this.choose(s)), s.kind === 'boss' ? 'node boss' : 'node');
      b.style.left = `${SPOTS[s.id][0] / 10}%`;
      b.style.top = `${SPOTS[s.id][1] / 10}%`;
      b.append(el('span', 'number', String(i + 1)), el('b', 'grade'), el('span', 'title', s.title));
      b.addEventListener('focus', () => this.choose(s));
      this.nodes.set(s, b);
      map.append(b);
    }
    return { map, walked };
  }

  open() {
    const { progress } = this;
    this.sum.textContent = `${SCENES.filter((s) => progress.won[s.id]).length} of ${SCENES.length} scenes, ${progress.earned} style points`;
    for (const [s, b] of this.nodes) {
      const w = progress.won[s.id], open = progress.open(s);
      b.disabled = !open;
      b.classList.toggle('won', !!w);
      b.querySelector('.grade')!.textContent = w?.grade ?? '';
      if (s === progress.next && !w) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
      b.setAttribute('aria-label', `Scene ${chapterOf(s).scenes.indexOf(s) + 1}, ${s.title}${w ? `, grade ${w.grade}` : open ? '' : ', not reached yet'}`);
    }
    for (const { chapter, tab, walked } of this.sheets) {
      const done = chapter.scenes.filter((s) => progress.won[s.id]).length, open = progress.open(chapter.scenes[0]);
      walked.setAttribute('d', done ? route(chapter, 0, Math.min(done, chapter.scenes.length - 1)) : '');
      tab.disabled = !open;
      tab.setAttribute('aria-label', `Chapter ${chapter.number}, ${chapter.title}${open ? `, ${done} of ${chapter.scenes.length} scenes` : ', not reached yet'}`);
    }
    const start = SCENES.find((s) => s.id === this.here) ?? progress.next;
    this.turn(chapterOf(start), false);
    this.choose(start);
    this.nodes.get(start)!.focus({ preventScroll: true });
  }

  /** Lays the map of another chapter on the table. */
  private turn(chapter: Chapter, choose: boolean) {
    for (const s of this.sheets) {
      s.map.hidden = s.chapter !== chapter;
      s.tab.setAttribute('aria-pressed', String(s.chapter === chapter));
    }
    this.heading.textContent = `Chapter ${chapter.number}: ${chapter.title}`;
    if (choose) this.choose(chapter.scenes.find((s) => !this.progress.won[s.id]) ?? chapter.scenes[0]);
  }

  private choose(s: Scene) {
    this.chosen = s;
    for (const [o, b] of this.nodes) b.classList.toggle('chosen', o === s);
    const w = this.progress.won[s.id], lost = this.progress.defeats[s.id] ?? 0, kind = { fight: 'Fight', 'set piece': 'Set piece', boss: 'Boss' }[s.kind];
    const go = button(w ? 'Play again' : 'Play', () => this.play(s.id), 'primary');
    go.disabled = !this.progress.open(s);
    this.card.replaceChildren(el('h3', '', s.title), el('p', 'where', [kind, w ? `best take ${w.grade}, ${w.points} points` : lost ? `${lost} ${lost === 1 ? 'take' : 'takes'} lost so far` : ''].filter(Boolean).join(', ')), el('p', '', s.lead), go);
  }
}
