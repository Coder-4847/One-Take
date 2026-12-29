import { seededRandom } from '../core/math';
import type { Chapter, Scene } from '../story/chapters';

type Spot = [number, number];
/** Where each scene lies on the map of its chapter, in thousandths of its width and height. */
export const SPOTS: Record<string, Spot> = {
  '1-1': [90, 730], '1-2': [205, 560], '1-3': [150, 330], '1-4': [285, 215], '1-5': [410, 380], '1-6': [500, 640], '1-7': [625, 500], '1-8': [700, 270], '1-9': [835, 440], '1-10': [905, 200],
  '2-1': [80, 620], '2-2': [185, 380], '2-3': [285, 200], '2-4': [420, 250], '2-5': [540, 420], '2-6': [655, 200], '2-7': [760, 370], '2-8': [650, 640], '2-9': [815, 700], '2-10': [915, 440],
  '3-1': [80, 250], '3-2': [180, 440], '3-3': [285, 640], '3-4': [405, 640], '3-5': [505, 440], '3-6': [600, 230], '3-7': [705, 330], '3-8': [785, 530], '3-9': [860, 730], '3-10': [925, 420],
  '5-1': [70, 300], '5-2': [170, 520], '5-3': [280, 700], '5-4': [385, 500], '5-5': [480, 270], '5-6': [570, 480], '5-7': [660, 700], '5-8': [760, 500], '5-9': [850, 290], '5-10': [930, 520],
  '4-1': [75, 700], '4-2': [185, 500], '4-3': [290, 280], '4-4': [410, 460], '4-5': [500, 700], '4-6': [600, 480], '4-7': [690, 230], '4-8': [780, 480], '4-9': [860, 720], '4-10': [925, 330],
};
const W = 1000, H = 440, NS = 'http://www.w3.org/2000/svg';
export const svg = (tag: string, a: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  return e;
};
const at = (s: Scene): Spot => [SPOTS[s.id][0] * W / 1000, SPOTS[s.id][1] * H / 1000];

/** The market from above at night: roofs, lit windows, the canal and the rails. */
function market(root: Element, nodes: readonly Spot[]) {
  const random = seededRandom(41);
  root.append(svg('rect', { width: W, height: H, fill: '#0d1217' }));
  const spots = nodes.flatMap(([x, y], i) => {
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
}

/** Close to anything of the way through the chapter. */
const onWay = (nodes: readonly Spot[], x: number, y: number, d: number) => nodes.some(([a, b], i) => {
  const [c, e] = nodes[i + 1] ?? [a, b], l = (c - a) ** 2 + (e - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (e - b)) / l)) : 0;
  return Math.hypot(x - a - (c - a) * t, y - b - (e - b) * t) < d;
});

/** Maple Loop from above: every road ends where it began, every house has the same lawn. */
function suburb(root: Element, nodes: readonly Spot[]) {
  const random = seededRandom(7);
  root.append(svg('rect', { width: W, height: H, fill: '#39421f' }));
  for (let i = 0; i < 26; i++) root.append(svg('ellipse', { cx: random() * W, cy: random() * H, rx: 40 + random() * 90, ry: 20 + random() * 40, fill: random() < 0.5 ? '#434d25' : '#313a1d' }));
  const roads = ['M-20 330 C 120 330 150 60 330 62 S 560 250 680 150 S 900 40 1020 90', 'M330 62 C 250 200 380 330 540 300 S 760 260 760 370 S 640 430 540 380 S 420 340 330 390 S 120 420 -20 400', 'M680 150 C 830 130 960 190 930 300 S 850 400 760 370', 'M540 300 C 560 230 600 180 680 150'];
  for (const [w, c] of [[25, '#8d8871'], [19, '#4a4d50']] as const) for (const d of roads) root.append(svg('path', { d, fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' }));
  for (const d of roads) root.append(svg('path', { d, fill: 'none', stroke: '#b9a25c', 'stroke-width': 1.2, 'stroke-dasharray': '9 11' }));
  // Houses stand along the roads, on both sides, all at the same distance.
  const placed: Spot[] = [], probe = svg('path', {}) as SVGPathElement, ROOFS = ['#6d4a3c', '#54616a', '#7a6a4c', '#5d4038', '#4c5a5e'], along: [number, number, number][] = [];
  for (const d of roads) {
    probe.setAttribute('d', d);
    const l = probe.getTotalLength();
    for (let a = 12; a < l; a += 6) {
      const p = probe.getPointAtLength(a), q = probe.getPointAtLength(Math.min(l, a + 2));
      along.push([p.x, p.y, Math.atan2(q.y - p.y, q.x - p.x)]);
    }
  }
  for (const [x, y, turn] of along) for (const s of [-1, 1]) {
    const hx = x - Math.sin(turn) * 33 * s, hy = y + Math.cos(turn) * 33 * s;
    if (placed.some(([a, b]) => Math.hypot(a - hx, b - hy) < 37) || along.some(([a, b]) => Math.hypot(a - hx, b - hy) < 27) || onWay(nodes, hx, hy, 24)) continue;
    placed.push([hx, hy]);
    const g = svg('g', { transform: `translate(${hx.toFixed(1)} ${hy.toFixed(1)}) rotate(${((turn * 180) / Math.PI).toFixed(1)})` }), w = 23 + random() * 5, h = 15 + random() * 3, roof = ROOFS[Math.floor(random() * ROOFS.length)];
    g.append(svg('rect', { x: -17, y: -14, width: 34, height: 29, fill: '#59672f', stroke: '#a08a5c', 'stroke-width': 0.8 }), svg('rect', { x: -w / 2 + 2, y: -h / 2 + 2.6, width: w, height: h, fill: '#1c2110' }), svg('rect', { x: -w / 2, y: -h / 2, width: w, height: h, fill: roof }), svg('rect', { x: -w / 2, y: 0, width: w, height: h / 2, fill: '#00000026' }), svg('rect', { x: -1.5, y: -s * (h / 2) - 1, width: 3, height: 2, fill: '#ffd68c' }));
    if (random() < 0.4) g.append(svg('ellipse', { cx: -11 + random() * 22, cy: s * 11, rx: 5, ry: 2.6, fill: '#5fb3bb' }));
    root.append(g);
  }
  for (let i = 0; i < 230; i++) {
    const x = random() * W, y = random() * H, r = 3 + random() * 4.5;
    if (along.some(([a, b]) => Math.hypot(a - x, b - y) < 15) || placed.some(([a, b]) => Math.hypot(a - x, b - y) < 17) || onWay(nodes, x, y, 14)) continue;
    root.append(svg('circle', { cx: x + 1.6, cy: y + 2, r, fill: '#1c2110' }), svg('circle', { cx: x, cy: y, r, fill: random() < 0.5 ? '#6f7a34' : '#82702f' }));
  }
  root.append(svg('rect', { width: W, height: H, fill: '#0c101a', opacity: 0.4 }));
}

/** The network as the operator draws it: only corners of 45 degrees, and the forest where it ends. */
function line(root: Element, nodes: readonly Spot[]) {
  const random = seededRandom(19);
  root.append(svg('rect', { width: W, height: H, fill: '#10160f' }));
  for (let x = 0; x < W; x += 25) root.append(svg('path', { d: `M${x} 0V${H}`, stroke: '#ffffff08' }));
  for (let y = 0; y < H; y += 25) root.append(svg('path', { d: `M0 ${y}H${W}`, stroke: '#ffffff08' }));
  root.append(svg('path', { d: 'M-10 330 H 210 L 300 420 H 620 L 700 360 H 1010', stroke: '#16343a', 'stroke-width': 34, fill: 'none', 'stroke-linejoin': 'round' }));
  const LINES: [string, string, Spot[]][] = [
    ['#b5532a', 'M-10 60 H 260 L 420 220 V 450', [[60, 60], [150, 60], [260, 60], [340, 140], [420, 300]]],
    ['#2f7d8a', 'M120 -10 V 90 L 300 270 H 560 L 720 110 V -10', [[120, 40], [210, 180], [380, 270], [470, 270], [640, 190], [720, 60]]],
    ['#c9a24a', 'M-10 390 H 120 L 260 250 V 120 L 330 50 H 620 L 700 -30', [[60, 390], [190, 320], [260, 180], [400, 50], [520, 50]]],
    ['#5f8a4c', 'M560 450 V 330 L 640 250 H 760', [[560, 390], [600, 290], [700, 250]]],
  ];
  for (const [c, d, stops] of LINES) {
    root.append(svg('path', { d, fill: 'none', stroke: c, 'stroke-width': 7, 'stroke-linejoin': 'round', opacity: 0.55 }));
    for (const [x, y] of stops) root.append(svg('circle', { cx: x, cy: y, r: 5.5, fill: '#10160f', stroke: '#d8d2b4', 'stroke-width': 2, opacity: 0.7 }));
  }
  // Past the last tunnel there is nothing but trees.
  for (let i = 0; i < 300; i++) {
    const x = 640 + random() ** 0.6 * 380, y = random() * H, s = 5 + random() * 8;
    if (onWay(nodes, x, y, 17)) continue;
    root.append(svg('path', { d: `M${x} ${y - s}l${s * 0.6} ${s * 1.5}h${-s * 1.2}z`, fill: random() < 0.5 ? '#20331f' : '#283d24' }));
  }
  root.append(svg('path', { d: `M650 -10 C 620 120 690 220 640 ${H + 10}`, stroke: '#d8d2b4', 'stroke-width': 1.5, 'stroke-dasharray': '3 7', fill: 'none', opacity: 0.5 }));
}

/** A walking map with somebody's pencil on it: heights, the creek, tracks, and crosses where the traps are. */
function forest(root: Element, nodes: readonly Spot[]) {
  const random = seededRandom(23);
  root.append(svg('rect', { width: W, height: H, fill: '#25302f' }));
  for (const [cx, cy, rx, ry, rings] of [[250, 90, 230, 130, 7], [720, 60, 260, 120, 6], [930, 210, 170, 150, 6], [480, 390, 260, 110, 6], [90, 330, 170, 120, 5]]) for (let i = 0; i < rings; i++) {
    const k = 1 - i / rings, p = Array.from({ length: 13 }, (_, n) => {
      const a = (n / 12) * Math.PI * 2, r = k * (1 + 0.12 * Math.sin(a * 3 + cx) + 0.07 * Math.cos(a * 5 + cy));
      return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
    });
    let d = `M${p[0]}`;
    for (let n = 0; n < 12; n++) {
      const [a, b, before, after] = [p[n], p[n + 1], p[(n + 11) % 12], p[n === 11 ? 1 : n + 2]];
      d += ` C${a[0] + (b[0] - before[0]) / 6} ${a[1] + (b[1] - before[1]) / 6} ${b[0] - (after[0] - a[0]) / 6} ${b[1] - (after[1] - a[1]) / 6} ${b}`;
    }
    root.append(svg('path', { d, fill: i % 2 ? '#ffffff05' : '#00000012', stroke: '#8fa39a', 'stroke-width': i % 3 ? 0.7 : 1.4, opacity: 0.5 }));
  }
  const creek = 'M560 -10 C 610 90 560 160 610 220 S 570 330 640 450';
  root.append(svg('path', { d: creek, fill: 'none', stroke: '#4f7f8c', 'stroke-width': 9, 'stroke-linecap': 'round' }), svg('path', { d: creek, fill: 'none', stroke: '#8fc0c8', 'stroke-width': 1.4, 'stroke-dasharray': '14 18' }));
  for (let i = 0; i < 760; i++) {
    const x = random() * W, y = random() * H, s = 4 + random() * 6;
    if (onWay(nodes, x, y, 18) || Math.abs(x - 590 - Math.sin(y / 60) * 22) < 20) continue;
    root.append(svg('path', { d: `M${x} ${y - s}l${s * 0.55} ${s * 1.5}h${-s * 1.1}z`, fill: ['#33473a', '#3c5242', '#2c3e36'][Math.floor(random() * 3)] }));
  }
  for (const [x, y] of [[655, 70], [735, 85], [730, 140], [640, 135], [690, 160], [765, 120]]) root.append(svg('path', { d: `M${x - 5} ${y - 5}l10 10m0 -10l-10 10`, stroke: '#e07a4a', 'stroke-width': 2.4 }));
  // What burns, drawn in red pencil.
  root.append(svg('ellipse', { cx: 780, cy: 211, rx: 44, ry: 34, fill: '#d8562a22', stroke: '#e07a4a', 'stroke-width': 2, 'stroke-dasharray': '7 5' }));
  for (let i = 0; i < 5; i++) root.append(svg('path', { d: `M-20 ${60 + i * 90} C 260 ${20 + i * 90} 520 ${110 + i * 80} 1020 ${50 + i * 90}`, stroke: '#c9d6da', 'stroke-width': 26, fill: 'none', opacity: 0.045 }));
}
/** The harbour master's chart: depths in the water, stacks on the quay, and one ship drawn in red. */
function port(root: Element, nodes: readonly Spot[]) {
  const random = seededRandom(37), quay = 'M-20 250 L 250 236 L 268 150 L 430 140 L 446 190 L 640 180 L 700 120 L 1020 96 V -20 H -20 Z';
  root.append(svg('rect', { width: W, height: H, fill: '#0f2830' }));
  // Lines of the same depth, and the numbers a pilot reads.
  for (let i = 0; i < 9; i++) root.append(svg('path', { d: `M-20 ${286 + i * 24} C 200 ${268 + i * 26} 330 ${200 + i * 32} 470 ${224 + i * 27} S 780 ${150 + i * 38} 1020 ${132 + i * 40}`, fill: 'none', stroke: '#5fa3ae', 'stroke-width': i % 3 ? 0.7 : 1.5, opacity: 0.42 }));
  for (let i = 0; i < 90; i++) {
    const x = random() * W, y = 200 + random() * 230;
    if (onWay(nodes, x, y, 26)) continue;
    const t = svg('text', { x, y, fill: '#7fb8c0', 'font-size': 10, opacity: 0.55 });
    t.textContent = String(Math.round((y - 160) / 22 + random() * 3));
    root.append(t);
  }
  root.append(svg('path', { d: quay, fill: '#2a3336', stroke: '#c9b07a', 'stroke-width': 2.4 }));
  // Stacks in rows, between the lanes of the yard.
  const PAINT = ['#8e3b28', '#2c6570', '#a56f2c', '#3b5270', '#566139', '#6f3038', '#74787a'];
  for (let y = 8; y < 236; y += 21) for (let x = 6; x < W; x += 34) {
    const deep = x < 250 ? 214 : x < 440 ? 118 : x < 640 ? 156 : 156 - (x - 640) * 0.17;
    if (y > deep || (x + y) % 5 === 0 || onWay(nodes, x + 14, y + 7, 22) || random() < 0.16) continue;
    root.append(svg('rect', { x: x + 2, y: y + 3, width: 28, height: 13, fill: '#12181a' }), svg('rect', { x, y, width: 28, height: 13, fill: PAINT[Math.floor(random() * PAINT.length)] }), svg('path', { d: `M${x + 9} ${y}v13m10 -13v13`, stroke: '#00000040' }));
  }
  // Cranes reach out over the water.
  for (const [x, y] of [[300, 146], [372, 142], [500, 188], [588, 184], [742, 116], [806, 112]]) root.append(svg('path', { d: `M${x - 9} ${y - 22}h18v22h-18z M${x} ${y - 12}V${y + 58}`, fill: '#c04a1e55', stroke: '#e0803a', 'stroke-width': 2.2 }), svg('circle', { cx: x, cy: y + 58, r: 2.6, fill: '#ff5a3a' }));
  const ship = (x: number, y: number, turn: number, l: number, hue: string) => {
    const g = svg('g', { transform: `translate(${x} ${y}) rotate(${turn})` }), h = l * 0.17;
    g.append(svg('path', { d: `M${-l / 2} ${-h / 2}H${l * 0.34}Q${l / 2} ${-h / 2} ${l / 2 + 6} 0Q${l / 2} ${h / 2} ${l * 0.34} ${h / 2}H${-l / 2}Z`, fill: '#16282c', stroke: hue, 'stroke-width': 2.2 }));
    for (let i = 0; i < 9; i++) g.append(svg('rect', { x: -l * 0.32 + i * l * 0.075, y: -h * 0.33, width: l * 0.06, height: h * 0.66, fill: PAINT[(i * 3) % 7], opacity: 0.85 }));
    g.append(svg('rect', { x: -l * 0.45, y: -h * 0.36, width: l * 0.09, height: h * 0.72, fill: '#cfd0c6' }));
    root.append(g);
  };
  ship(866, 214, -4, 214, '#ff6a3a');
  ship(150, 372, 8, 130, '#7fb8c0');
  // Where it wanted to go.
  root.append(svg('path', { d: 'M978 206 C 1000 250 990 340 1020 400', fill: 'none', stroke: '#ff6a3a', 'stroke-width': 1.8, 'stroke-dasharray': '7 6' }));
  for (let i = 0; i < 130; i++) {
    const x = random() * (W + 80) - 40, y = random() * H;
    root.append(svg('path', { d: `M${x} ${y}l-7 20`, stroke: '#cfe6ea', 'stroke-width': 0.8, opacity: 0.16 }));
  }
}
const DRAWN: Record<number, (root: Element, nodes: readonly Spot[]) => void> = { 1: market, 2: suburb, 3: line, 4: forest, 5: port };

/** The map of a chapter. Drawn, so it stays sharp. */
export function drawMap(c: Chapter) {
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', preserveAspectRatio: 'none' });
  DRAWN[c.number]?.(root, c.scenes.map(at));
  return root;
}
/** A soft line through the scenes from `a` to `b`. */
export const route = (c: Chapter, from: number, to: number) => {
  const p = c.scenes.map(at);
  let d = `M${p[from]}`;
  for (let i = from; i < to; i++) {
    const [a, b, before, after] = [p[i], p[i + 1], p[i - 1] ?? p[i], p[i + 2] ?? p[i + 1]];
    d += ` C${a[0] + (b[0] - before[0]) / 6} ${a[1] + (b[1] - before[1]) / 6} ${b[0] - (after[0] - a[0]) / 6} ${b[1] - (after[1] - a[1]) / 6} ${b}`;
  }
  return d;
};

