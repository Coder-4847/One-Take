import { seededRandom } from '../core/math';
import { CHAPTERS, SCENES, type Scene } from '../story/chapters';
import type { Progress } from '../story/progress';
import { button, el, page, type Page } from './dom';

/** Where each scene lies on the map of the night market, in thousandths of its width and height. */
const SPOTS: Record<string, [number, number]> = {
  '1-1': [90, 730], '1-2': [205, 560], '1-3': [150, 330], '1-4': [285, 215], '1-5': [410, 380], '1-6': [500, 640], '1-7': [625, 500], '1-8': [700, 270], '1-9': [835, 440], '1-10': [905, 200],
};
const W = 1000, H = 440, NS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, a: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  return e;
};
const at = (s: Scene): [number, number] => [SPOTS[s.id][0] * W / 1000, SPOTS[s.id][1] * H / 1000];

/** The market from above at night: roofs, lit windows, the canal and the rails. Drawn, so it stays sharp. */
function drawMap() {
  const random = seededRandom(41), root = svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', preserveAspectRatio: 'none' });
  root.append(svg('rect', { width: W, height: H, fill: '#0d1217' }));
  const nodes = SCENES.map(at), spots = nodes.flatMap(([x, y], i) => {
    const next = nodes[i + 1];
    return next ? Array.from({ length: 9 }, (_, k) => [x + ((next[0] - x) * k) / 8, y + ((next[1] - y) * k) / 8]) : [[x, y]];
  });
  const canal = 'M-10 408 C 180 372 300 436 470 402 S 760 330 1010 372';
  root.append(svg('path', { d: canal, stroke: '#16303c', 'stroke-width': 30, fill: 'none' }), svg('path', { d: canal, stroke: '#214a58', 'stroke-width': 2, fill: 'none', 'stroke-dasharray': '26 40', transform: 'translate(0 4)' }));
  const ROOFS = ['#1c2830', '#232a2e', '#2c2624', '#1a3034', '#322520'];
  // Streets split the town into blocks, and yards split the blocks into houses.
  const town = svg('g', { transform: `rotate(-9 ${W / 2} ${H / 2})` }), turn = (-9 * Math.PI) / 180;
  const real = (x: number, y: number) => [W / 2 + (x - W / 2) * Math.cos(turn) - (y - H / 2) * Math.sin(turn), H / 2 + (x - W / 2) * Math.sin(turn) + (y - H / 2) * Math.cos(turn)];
  const house = (x: number, y: number, w: number, h: number) => {
    const [cx, cy] = real(x + w / 2, y + h / 2), water = 402 - 28 * Math.sin((cx / W) * Math.PI * 1.35);
    // What she walks along, and the water, stay free.
    if (cy > water - 24 || spots.some(([a, c]) => Math.abs(a - cx) < w / 2 + 6 && Math.abs(c - cy) < h / 2 + 6)) return;
    const long = w > h;
    town.append(svg('rect', { x: x + 2, y: y + 3, width: w, height: h, fill: '#070a0d' }), svg('rect', { x, y, width: w, height: h, fill: ROOFS[Math.floor(random() * ROOFS.length)] }), svg('path', { d: long ? `M${x} ${y + h / 2}h${w}` : `M${x + w / 2} ${y}v${h}`, stroke: '#ffffff14' }));
    if (random() < 0.4) town.append(svg('rect', { x: x + 3 + random() * (w - 9), y: y + 3 + random() * (h - 8), width: 5, height: 4, fill: '#3b474d' }));
    if (random() < 0.55) town.append(svg('rect', { x: x + 2 + random() * (w - 6), y: y + h - 1, width: 3, height: 2.4, fill: random() < 0.72 ? '#e9a050' : '#5fc6cf' }));
  };
  const split = (x: number, y: number, w: number, h: number, depth: number) => {
    const block = depth >= 4, small = w < 34 && h < 30;
    if (small || (block && w * h < 700)) return house(x, y, w, h);
    const gap = depth < 3 ? 13 : depth < 5 ? 6 : 1.5, at = 0.36 + random() * 0.28;
    if (w > h * 1.15) {
      split(x, y, w * at - gap / 2, h, depth + 1);
      split(x + w * at + gap / 2, y, w * (1 - at) - gap / 2, h, depth + 1);
    } else {
      split(x, y, w, h * at - gap / 2, depth + 1);
      split(x, y + h * at + gap / 2, w, h * (1 - at) - gap / 2, depth + 1);
    }
  };
  split(-60, -110, W + 120, H + 180, 0);
  root.append(town);
  for (const y of [148, 154]) root.append(svg('path', { d: `M760 ${y + 60} L1010 ${y + 26}`, stroke: '#4b555b', 'stroke-width': 1.6 }));
  // Lanterns over the alley.
  for (let i = 0; i < 9; i++) root.append(svg('circle', { cx: 110 + i * 12, cy: 300 - i * 6 + (i % 2) * 5, r: 1.9, fill: '#ff6a3a' }));
  return root;
}
/** A soft line through the scenes from `a` to `b`. */
const route = (from: number, to: number) => {
  const p = SCENES.map(at);
  let d = `M${p[from]}`;
  for (let i = from; i < to; i++) {
    const [a, b, before, after] = [p[i], p[i + 1], p[i - 1] ?? p[i], p[i + 2] ?? p[i + 1]];
    d += ` C${a[0] + (b[0] - before[0]) / 6} ${a[1] + (b[1] - before[1]) / 6} ${b[0] - (after[0] - a[0]) / 6} ${b[1] - (after[1] - a[1]) / 6} ${b}`;
  }
  return d;
};

/** The way through the chapter, scene by scene, with what each one was worth. */
export class ChaptersPage implements Page {
  readonly root: HTMLElement;
  private readonly nodes = new Map<Scene, HTMLButtonElement>();
  private readonly card = el('div', 'card');
  private readonly walked = svg('path', { fill: 'none', class: 'walked' });
  private readonly sum = el('p', 'sum');
  private chosen: Scene | null = null;

  constructor(private readonly progress: Progress, private readonly here: string | null, private readonly play: (id: string) => void, back: () => void) {
    const [chapter] = CHAPTERS, p = page('chapters', `Chapter ${chapter.number}: ${chapter.title}`, back), map = el('div', 'map');
    this.root = p.root;
    p.head.append(this.sum);
    const picture = drawMap();
    picture.append(svg('path', { d: route(0, SCENES.length - 1), fill: 'none', class: 'road' }), this.walked);
    map.append(picture);
    for (const [i, s] of SCENES.entries()) {
      const b = button('', () => (this.chosen === s && !b.disabled ? this.play(s.id) : this.choose(s)), s.kind === 'boss' ? 'node boss' : 'node');
      b.style.left = `${SPOTS[s.id][0] / 10}%`;
      b.style.top = `${SPOTS[s.id][1] / 10}%`;
      b.append(el('span', 'number', String(i + 1)), el('b', 'grade'), el('span', 'title', s.title));
      b.addEventListener('focus', () => this.choose(s));
      this.nodes.set(s, b);
      map.append(b);
    }
    p.body.append(map, this.card);
    p.foot.append(el('span', 'later', 'The next chapters are being filmed.'));
  }

  open() {
    const { progress } = this, done = SCENES.filter((s) => progress.won[s.id]).length;
    this.sum.textContent = `${done} of ${SCENES.length} scenes, ${progress.earned} style points`;
    for (const [s, b] of this.nodes) {
      const w = progress.won[s.id], open = progress.open(s);
      b.disabled = !open;
      b.classList.toggle('won', !!w);
      b.querySelector('.grade')!.textContent = w?.grade ?? '';
      if (s === progress.next && !w) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
      b.setAttribute('aria-label', `Scene ${SCENES.indexOf(s) + 1}, ${s.title}${w ? `, grade ${w.grade}` : open ? '' : ', not reached yet'}`);
    }
    this.walked.setAttribute('d', done ? route(0, Math.min(done, SCENES.length - 1)) : '');
    const start = SCENES.find((s) => s.id === this.here) ?? progress.next;
    this.choose(start);
    this.nodes.get(start)!.focus({ preventScroll: true });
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
