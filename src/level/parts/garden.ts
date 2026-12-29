import type { TreeName } from '../../world/stageTypes';
import { shade, type Kit } from '../kit';
import { define } from '../partTypes';

const TRIM = 0xe6dfcf, STEEL = 0x8b979c, DARK = 0x2b3236, RUBBER = 0x17191b, GLASS = 0x35464c;

/** Panels side by side with posts between them. Each one gives way by itself. */
function run(w: number, post: (x: number) => void, panel: (x: number, wide: number) => void, each = 2) {
  const n = Math.max(1, Math.round(w / each)), wide = w / n;
  for (let i = 0; i <= n; i++) post(-w / 2 + i * wide);
  for (let i = 0; i < n; i++) panel(-w / 2 + (i + 0.5) * wide, wide);
}
function wheel(k: Kit, x: number, z: number, r: number) {
  k.bar([x - 0.1, r, z], [x + 0.1, r, z], r, RUBBER, undefined, 18);
  k.bar([x - 0.11, r, z], [x + 0.11, r, z], r * 0.6, STEEL, 'metal', 10);
  k.bar([x - 0.115, r, z], [x + 0.115, r, z], r * 0.22, DARK, 'metal', 8);
}
/** A pane with a frame and shutters, on a wall whose face is at `z`. */
function sash(k: Kit, x: number, y: number, z: number, w: number, h: number, lit: number | null, shutter?: number) {
  k.box([x, y - 0.08, z], [w + 0.24, h + 0.18, 0.08], TRIM, 'wood');
  k.box([x, y, z + 0.04], [w, h, 0.03], lit ?? GLASS, lit === null ? 'metal' : undefined, { glow: lit !== null, noShadow: true });
  for (const t of [-0.25, 0, 0.25]) if (w > 1.4 || t === 0) k.box([x + t * w, y, z + 0.06], [0.045, h, 0.03], TRIM);
  k.box([x, y + h * 0.5, z + 0.06], [w, 0.045, 0.03], TRIM);
  k.box([x, y - 0.12, z + 0.06], [w + 0.34, 0.06, 0.2], TRIM, 'wood');
  if (shutter !== undefined) for (const s of [-1, 1]) {
    k.box([x + s * (w / 2 + 0.34), y - 0.04, z], [0.4, h + 0.08, 0.05], shutter, 'wood');
    for (let i = 0; i < 6; i++) k.box([x + s * (w / 2 + 0.34), y + 0.06 + (i * h) / 6.4, z + 0.035], [0.32, 0.05, 0.03], shade(shutter, 0.16), undefined, { tilt: [24, 0] });
  }
}

const TREES: Record<string, string> = { oak: 'Oak', birch: 'Birch', pine: 'Pine' };
export const GARDEN_PARTS = define({
  path: {
    label: 'Path', group: 'Garden', size: [[6, 0.8, 16], null, [8, 1, 30]], color: '#4d5054', kinds: { road: 'Road', paving: 'Paving', dirt: 'Dirt' }, step: 15,
    build: (k, { size: [w, , d], color, kind }) => {
      const flat = { noShadow: true };
      if (kind === 'dirt' && d > w * 1.8) {
        // A trail: worn patches across each other, narrower here and wider there.
        for (let z = -d / 2 + 0.7, i = 0; z < d / 2 - 0.3; z += 0.62, i++) {
          const wide = w * (0.62 + k.random() * 0.42);
          k.box([(k.random() - 0.5) * w * 0.26, -0.02, z], [wide, 0.026 + (i % 3) * 0.003, 1 + k.random() * 0.7], shade(color, (k.random() - 0.5) * 0.09), undefined, { ...flat, turn: (k.random() - 0.5) * 44 });
        }
        for (let i = 0; i < d * 1.6; i++) k.box([(k.random() - 0.5) * w * 1.1, 0, (k.random() - 0.5) * d], [0.08 + k.random() * 0.14, 0.03, 0.06 + k.random() * 0.1], shade(0x6e675c, (k.random() - 0.5) * 0.3), undefined, { ...flat, turn: k.random() * 180 });
        return;
      }
      k.box([0, -0.02, 0], [w, 0.032, d], color, kind === 'road' ? 'concrete' : undefined, flat);
      if (kind === 'road') {
        // Curbs, a broken line down the middle, a few old patches of tar and a drain.
        for (const s of [-1, 1]) k.box([s * (w / 2 + 0.09), -0.02, 0], [0.18, 0.075, d], 0xa8a294, 'concrete');
        const n = Math.max(1, Math.round(d / 2.6));
        for (let i = 0; i < n; i++) k.box([0, 0.002, -d / 2 + ((i + 0.5) * d) / n], [0.13, 0.014, 1.25], 0xc9b06a, undefined, flat);
        for (let i = 0; i < d / 5; i++) k.box([(k.random() - 0.5) * (w - 1.4), 0, (k.random() - 0.5) * (d - 1.6)], [0.6 + k.random(), 0.0145, 0.5 + k.random() * 1.2], shade(color, -0.28), undefined, { ...flat, turn: k.random() * 20 });
        k.box([w / 2 - 0.3, 0.002, d * 0.22], [0.4, 0.016, 0.7], DARK, 'metal', flat);
      } else if (kind === 'paving') {
        // Slabs laid by hand, no two the same shade.
        const across = Math.max(1, Math.round(w / 0.95)), along = Math.round(d / 0.95);
        for (let i = 0; i < across; i++) for (let j = 0; j < along; j++) k.box([-w / 2 + ((i + 0.5) * w) / across, 0, -d / 2 + ((j + 0.5) * d) / along], [w / across - 0.05, 0.02 + k.random() * 0.006, d / along - 0.05], shade(color, 0.1 + (k.random() - 0.5) * 0.2), 'concrete', flat);
      } else for (let i = 0; i < w * d * 0.7; i++) k.box([(k.random() - 0.5) * (w - 0.3), 0, (k.random() - 0.5) * (d - 0.3)], [0.06 + k.random() * 0.1, 0.025, 0.05 + k.random() * 0.08], shade(color, (k.random() - 0.5) * 0.4), undefined, { ...flat, turn: k.random() * 180 });
    },
  },
  tree: {
    label: 'Tree', group: 'Garden', size: [null, [7, 2.5, 18], null], kinds: TREES, step: 15,
    build: (k, { size: [, h], kind }) => {
      const wide = kind === 'pine' ? h * 0.5 : h * 0.92, r = kind === 'birch' ? h * 0.022 : kind === 'pine' ? h * 0.018 : h * 0.042;
      k.solid([0, 0, 0], [r * 1.9, h * 0.4, r * 1.9], r < 0.3);
      k.tree(kind as TreeName, [0, 0, 0], [wide, h, wide]);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + k.random();
        k.bar([Math.sin(a) * r * 0.6, 0.22, Math.cos(a) * r * 0.6], [Math.sin(a) * r * 2.6, -0.03, Math.cos(a) * r * 2.6], r * 0.36, kind === 'birch' ? 0xb8b2a4 : 0x4d3a2d, 'wood', 5);
      }
    },
  },
  bushes: {
    label: 'Bushes', group: 'Garden', size: [[1.8, 0.6, 8], [0.9, 0.4, 2], null], kinds: { bush: 'Bushes', fern: 'Ferns', flowers: 'Flowers' }, step: 15,
    build: (k, { size: [w, h], kind }) => {
      for (let x = -w / 2 + 0.35; x < w / 2; x += 0.62) {
        const s = 0.95 + k.random() * 0.35;
        if (kind === 'flowers') {
          k.tree('fern', [x, 0, (k.random() - 0.5) * 0.3], [0.7 * s, h * 0.7, 0.7 * s]);
          for (let i = 0; i < 5; i++) {
            const a = k.random() * 6.3, r = k.random() * 0.24, y = h * (0.5 + k.random() * 0.35);
            k.bar([x + Math.sin(a) * r * 0.4, 0, Math.cos(a) * r * 0.4], [x + Math.sin(a) * r, y, Math.cos(a) * r], 0.006, 0x5f7c3a, undefined, 3);
            k.ball([x + Math.sin(a) * r, y - 0.03, Math.cos(a) * r], [0.1, 0.07, 0.1], k.pick([0xe8a33c, 0xd9563f, 0xf0e6d0, 0xb8527a]));
          }
        } else k.tree(kind as TreeName, [x, 0, (k.random() - 0.5) * 0.24], [s, h * (0.85 + k.random() * 0.3), s]);
      }
    },
  },
  hedge: {
    label: 'Hedge', group: 'Garden', size: [[3, 0.8, 16], [1.2, 0.5, 3], [0.7, 0.4, 2]], step: 15,
    build: (k, { size }) => {
      k.solid([0, 0, 0], size);
      k.tree('hedge', [0, 0, 0], size, 0, 0);
    },
  },
  boards: {
    label: 'Garden fence (breaks)', group: 'Garden', size: [[4, 1, 24], [1.8, 0.8, 2.6], null], color: '#a08660', kinds: { boards: 'Boards', pickets: 'White pickets' }, step: 90,
    build: (k, { size: [w, h], color, kind }) => {
      const high = kind === 'pickets' ? Math.min(h, 1.1) : h, hue = kind === 'pickets' ? 0xe9e4d8 : color;
      run(w, (x) => {
        k.block([x, 0, 0], [0.12, high + 0.08, 0.12], shade(hue, -0.14), 'wood', { slender: true });
        k.box([x, high + 0.08, 0], [0.18, 0.05, 0.18], shade(hue, 0.1), 'wood');
      }, (x, wide) => k.panel(kind as 'boards', [x, 0, 0], [wide - 0.12, high, 0.07], hue));
    },
  },
  patio: {
    label: 'Glass doors (break)', group: 'Garden', size: [[3.6, 1.2, 12], [2.4, 1.6, 4], null], color: '#e6dfcf', step: 90,
    build: (k, { size: [w, h], color }) => {
      run(w, (x) => k.block([x, 0, 0], [0.1, h, 0.12], color, 'metal', { slender: true }), (x, wide) => k.panel('glass', [x, 0.04, 0], [wide - 0.1, h - 0.04, 0.05], 0x9fc4c8), 1.4);
      k.block([0, h, 0], [w + 0.1, 0.12, 0.16], color, 'metal');
      k.box([0, 0, 0], [w, 0.05, 0.14], color, 'metal');
    },
  },
  thinwall: {
    label: 'Thin wall (breaks)', group: 'Building', size: [[4, 1, 20], [2.8, 2, 5], null], color: '#c9b48c', kinds: { plaster: 'Plaster', paper: 'Paper screens', door: 'Doors' }, step: 90,
    build: (k, { size: [w, h], color, kind }) => {
      const low = Math.min(h, 2.6);
      run(w, (x) => k.block([x, 0, 0], [0.11, h, 0.15], kind === 'plaster' ? shade(color, -0.2) : 0x5a4030, 'wood', { slender: true }), (x, wide) => k.panel(kind as 'plaster', [x, 0, 0], [wide - 0.1, low - 0.06, 0.1], color), kind === 'door' ? 1.1 : 1.6);
      k.block([0, low - 0.06, 0], [w + 0.1, h - low + 0.06, 0.15], kind === 'plaster' ? color : 0x5a4030, kind === 'plaster' ? 'plaster' : 'wood');
      if (kind === 'plaster') k.box([0, h - 0.12, 0], [w + 0.1, 0.12, 0.19], TRIM, 'wood');
    },
  },
  home: {
    label: 'Family house', group: 'Garden', size: [[9, 4, 16], [3, 2.6, 6], [6, 2, 12]], color: '#7f9aa3', step: 90,
    build: (k, { size: [w, h, d], color }) => {
      const roof = 0x4d4640, rise = d * 0.34, z = d / 2, shutter = shade(color, -0.55);
      k.solid([0, 0, 0], [w, h, d]);
      k.box([0, 0.3, 0], [w - 0.06, h - 0.3, d - 0.06], shade(color, -0.24), 'plaster');
      k.box([0, 0, 0], [w + 0.06, 0.32, d + 0.06], 0x8a4a3a, 'brick');
      // Clapboard, each board leaning over the one below.
      for (let y = 0.32; y < h - 0.05; y += 0.19) k.box([0, y, 0], [w + 0.03, 0.185, d + 0.03], shade(color, (k.random() - 0.5) * 0.08), undefined);
      for (let y = 0.32; y < h - 0.05; y += 0.19) k.box([0, y, 0], [w + 0.07, 0.03, d + 0.07], shade(color, -0.12));
      for (const x of [-1, 1]) for (const s of [-1, 1]) k.box([x * (w / 2 + 0.01), 0.3, s * (z + 0.01)], [0.16, h - 0.3, 0.16], TRIM, 'wood');
      // Roof: two slopes with shingles, and the gable ends.
      const slope = Math.atan2(rise, d / 2), long = Math.hypot(rise, d / 2) + 0.55, deg = (slope * 180) / Math.PI;
      for (const s of [1, -1]) {
        const n = Math.round(long / 0.3);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          k.box([0, h + rise - (rise + 0.32) * t - 0.02, s * (d / 2 + 0.44) * t], [w + 0.8, 0.07, 0.36], shade(roof, (k.random() - 0.5) * 0.16), 'tar', { tilt: [s * (deg + 5), 0] });
        }
        for (let i = 0; i < 9; i++) k.box([s * (w / 2 - 0.02), h + (i * rise) / 9, 0], [0.08, rise / 9 + 0.01, d * (1 - (i + 0.4) / 9)], shade(color, i % 2 ? -0.06 : 0.02));
        k.box([s * (w / 2 + 0.36), h - 0.1, 0], [0.05, 0.16, d + 0.7], TRIM, 'wood');
      }
      k.box([0, h + rise, 0], [w + 0.84, 0.09, 0.22], shade(roof, -0.2), 'tar');
      k.box([w * 0.27, h + rise * 0.4, -d * 0.16], [0.7, rise * 0.6 + 0.8, 0.7], 0x8a4a3a, 'brick');
      // The front: a porch, a door with a lamp, windows.
      const door = -w * 0.18;
      k.block([door, 0, z + 0.7], [2.2, 0.17, 1.4], 0x9a8a74, 'wood');
      k.box([door, h - 0.42, z + 0.72], [2.5, 0.12, 1.7], shade(roof, 0.05), 'tar', { tilt: [9, 0] });
      for (const s of [-1, 1]) k.block([door + s * 1, 0.17, z + 1.28], [0.12, h - 0.62, 0.12], TRIM, 'wood', { slender: true });
      k.box([door, 0.17, z + 0.02], [1.14, 2.18, 0.08], TRIM, 'wood');
      k.box([door, 0.2, z + 0.06], [0.94, 2.04, 0.05], k.pick([0x8c2f26, 0x2f5558, 0xb98a2c]), 'wood');
      for (const [x, y] of [[-0.22, 1.25], [0.22, 1.25], [-0.22, 0.42], [0.22, 0.42]]) k.box([door + x, y, z + 0.09], [0.28, y > 1 ? 0.76 : 0.62, 0.02], shade(0x8c2f26, -0.3));
      k.ball([door + 0.38, 1.18, z + 0.11], [0.07, 0.07, 0.07], 0xc99a3f);
      k.box([door + 0.75, 1.75, z + 0.06], [0.12, 0.22, 0.12], 0xffcf8a, undefined, { glow: true });
      k.lamp([door + 0.75, 1.8, z + 0.6], 0xffb871, 6, 4.5);
      for (const x of [w * 0.12, w * 0.36]) if (Math.abs(x - door) > 1.4) sash(k, x, 1.05, z, 1.15, 1.3, k.random() < 0.5 ? 0xffcf94 : null, shutter);
      for (const s of [-1, 1]) for (let i = 0; i < Math.max(1, Math.round(w / 4)); i++) if (s < 0) k.box([-w / 2 + (i + 0.5) * (w / Math.round(w / 4 || 1)), 1.05, s * (z + 0.03)], [1.3, 1.3, 0.06], GLASS, 'metal');
      k.paint(String(Math.floor(k.random() * 80) * 2 + 11), [door, 2.52, z + 0.05], 0.2, '#2b2f31');
    },
  },
  car: {
    label: 'Car', group: 'Garden', color: '#8c3a2c', kinds: { sedan: 'Saloon', wagon: 'Estate car', van: 'Van', pickup: 'Pick-up' }, step: 15,
    build: (k, { color, kind }) => {
      const van = kind === 'van', L = van ? 4.9 : 4.7, W = 1.86, belt = van ? 1.12 : 0.92, top = van ? 2.05 : 1.46, dark = shade(color, -0.32);
      const from = van ? -L / 2 + 0.12 : kind === 'wagon' ? -L / 2 + 0.2 : kind === 'pickup' ? -0.55 : -1.35, to = van ? 1.55 : 0.95;
      k.solid([0, 0, 0], [W, belt, L]);
      k.solid([0, belt, (from + to) / 2], [W - 0.2, top - belt, to - from]);
      // Body: sill, flanks, a line that catches the light, bonnet and boot.
      k.box([0, 0.24, 0], [W - 0.06, 0.2, L - 0.3], RUBBER);
      k.box([0, 0.36, 0], [W, 0.36, L - 0.08], color, 'metal');
      k.box([0, 0.68, 0], [W + 0.03, 0.05, L - 0.2], shade(color, 0.22), 'metal');
      k.box([0, 0.72, 0], [W - 0.04, belt - 0.74, L - 0.16], color, 'metal');
      if (!van) k.box([0, belt - 0.05, L / 2 - 0.66], [W - 0.12, 0.07, 1.16], shade(color, 0.06), 'metal', { tilt: [4, 0] });
      if (kind === 'sedan') k.box([0, belt - 0.05, -L / 2 + 0.46], [W - 0.12, 0.07, 0.8], shade(color, 0.06), 'metal', { tilt: [-3, 0] });
      // The cabin: glass all round between slim pillars, and a roof.
      const mid = (from + to) / 2, deep = to - from, high = top - belt;
      k.box([0, belt, mid], [W - 0.24, high - 0.05, deep - 0.34], GLASS, 'metal');
      k.box([0, top - 0.07, mid - 0.03], [W - 0.2, 0.08, deep - 0.36], color, 'metal');
      const lean = van ? 14 : 32;
      k.box([0, belt - 0.02, to - 0.2], [W - 0.28, high + 0.05, 0.04], 0x42585e, 'metal', { tilt: [-lean, 0] });
      if (kind === 'sedan') k.box([0, belt - 0.02, from + 0.24], [W - 0.28, high + 0.05, 0.04], 0x42585e, 'metal', { tilt: [36, 0] });
      for (const s of [-1, 1]) {
        for (const z of [from + 0.2, mid + 0.02, to - 0.22]) k.box([s * (W / 2 - 0.11), belt - 0.02, z], [0.05, high, z === mid + 0.02 ? 0.1 : 0.08], color, 'metal', { tilt: [z > mid + 0.1 ? -lean : 0, s * 5] });
        k.box([s * (W / 2 + 0.07), belt + 0.02, to - 0.36], [0.16, 0.13, 0.1], dark, 'metal');
        for (const z of [mid - 0.35, mid + 0.62]) k.box([s * (W / 2 + 0.015), 0.76, z], [0.03, 0.035, 0.18], STEEL, 'metal');
        for (const z of [mid + 0.05]) k.box([s * (W / 2 + 0.004), 0.38, z], [0.012, 0.5, 0.014], dark);
        for (const z of [L / 2 - 0.82, -L / 2 + 0.86]) {
          k.bar([s * (W / 2 - 0.16), 0.36, z], [s * (W / 2 + 0.012), 0.36, z], 0.42, RUBBER, undefined, 18);
          wheel(k, s * (W / 2 - 0.08), z, 0.34);
        }
        k.box([s * 0.64, 0.6, L / 2 - 0.04], [0.42, 0.16, 0.07], 0xf4ecd0, undefined, { glow: true, noShadow: true });
        k.box([s * 0.7, 0.62, -L / 2 + 0.05], [0.34, 0.15, 0.05], 0xd8301c, undefined, { glow: true, noShadow: true });
      }
      k.box([0, 0.56, L / 2 - 0.05], [0.82, 0.2, 0.05], 0x1c2022, 'metal');
      for (let i = 0; i < 4; i++) k.box([0, 0.58 + i * 0.045, L / 2 - 0.02], [0.8, 0.014, 0.03], STEEL, 'metal');
      for (const s of [1, -1]) {
        k.box([0, 0.34, s * (L / 2 - 0.02)], [W + 0.02, 0.17, 0.16], STEEL, 'metal');
        k.box([0, 0.4, s * (L / 2 + 0.065)], [0.46, 0.11, 0.012], 0xe6dfc0);
      }
      if (kind === 'pickup') {
        k.box([0, 0.62, -1.4], [W - 0.2, 0.03, 1.6], dark, 'wood');
        for (const s of [-1, 1]) k.box([s * (W / 2 - 0.05), 0.72, -1.4], [0.1, 0.36, 1.7], color, 'metal');
      }
      if (kind === 'van') k.paint('HALDEN HOMES', [W / 2 + 0.02, 1.48, -0.6], 0.24, '#e8e0cc', 90);
    },
  },
  mailbox: {
    label: 'Letter box', group: 'Garden', color: '#8c3a2c', step: 15,
    build: (k, { color }) => {
      k.block([0, 0, 0], [0.1, 1.05, 0.1], 0xe6dfcf, 'wood', { slender: true });
      k.box([0, 1.05, 0.04], [0.24, 0.16, 0.46], color, 'metal');
      k.bar([0, 1.21, -0.19], [0, 1.21, 0.27], 0.12, color, 'metal', 12);
      k.box([0.14, 1.12, 0.1], [0.02, 0.22, 0.04], 0xd9a13a);
      k.box([0, 1.09, 0.275], [0.2, 0.18, 0.01], shade(color, -0.3));
    },
  },
  grill: {
    label: 'Barbecue', group: 'Garden', step: 15,
    build: (k) => {
      k.solid([0, 0, 0], [0.62, 0.94, 0.62]);
      k.hot([0, 0, 0], [0.6, 0.6], 1);
      for (const a of [0.5, 2.6, 4.7]) k.bar([Math.sin(a) * 0.2, 0.62, Math.cos(a) * 0.2], [Math.sin(a) * 0.36, 0, Math.cos(a) * 0.36], 0.016, STEEL, 'metal', 6);
      k.pillar([0, 0.58, 0], 0.2, 0.14, DARK, { sides: 16, top: 0.32, surface: 'metal' });
      k.pillar([0, 0.72, 0], 0.32, 0.12, DARK, { sides: 16, top: 0.34, surface: 'metal' });
      k.pillar([0, 0.8, 0], 0.3, 0.03, 0xff5a14, { sides: 14, glow: true });
      for (let x = -0.26; x < 0.3; x += 0.065) k.bar([x, 0.86, -Math.sqrt(0.1 - x * x)], [x, 0.86, Math.sqrt(0.1 - x * x)], 0.006, STEEL, 'metal', 4);
      for (const [x, z] of [[-0.12, 0.06], [0.1, 0.12], [0.06, -0.12]]) k.box([x, 0.865, z], [0.13, 0.035, 0.1], 0x7a3a22, undefined, { turn: x * 300 });
      k.pillar([0.44, 0.52, -0.2], 0.33, 0.05, 0x3b4246, { sides: 14, surface: 'metal' });
      k.fire([0, 0.82, 0], 0.2, 0.34);
      k.steam([0, 1.05, 0], 0.7, 2.2, 0.34, 0xc9c0b4);
      k.lamp([0, 1.1, 0], 0xff8a35, 9, 5);
    },
  },
  loungers: {
    label: 'Deck chairs and parasol', group: 'Garden', color: '#d9883a', step: 15,
    build: (k, { color }) => {
      k.pillar([0, 0, 0], 0.24, 0.1, 0xb8b2a4, { sides: 10, surface: 'concrete' });
      k.block([0, 0, 0], [0.06, 2.3, 0.06], 0xe6dfcf, 'wood', { slender: true });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, c = i % 2 ? 0xe9dfc8 : color;
        k.box([Math.sin(a) * 0.62, 2.2, Math.cos(a) * 0.62], [0.96, 0.02, 1.1], c, undefined, { turn: (a * 180) / Math.PI, tilt: [17, 0] });
      }
      for (const s of [-1, 1]) {
        const x = s * 0.95;
        k.solid([x, 0, 0.1], [0.64, 0.36, 1.5]);
        for (const side of [-0.28, 0.28]) {
          k.bar([x + side, 0.3, 0.85], [x + side, 0.32, -0.25], 0.022, 0x9a7a50, 'wood', 5);
          k.bar([x + side, 0.32, -0.25], [x + side, 0.92, -0.72], 0.022, 0x9a7a50, 'wood', 5);
          for (const z of [0.7, -0.2]) k.bar([x + side, 0.3, z], [x + side, 0, z + 0.1], 0.02, 0x9a7a50, 'wood', 5);
        }
        k.box([x, 0.3, 0.3], [0.54, 0.03, 1.1], s > 0 ? color : 0xe9dfc8);
        k.box([x, 0.3, -0.48], [0.54, 0.76, 0.03], s > 0 ? color : 0xe9dfc8, undefined, { tilt: [-38, 0] });
      }
      k.breaks('bottle', [0.34, 0.1, 0.2], 0x4f8a5c);
    },
  },
  picnic: {
    label: 'Garden table (breaks)', group: 'Garden', size: [[0.9, 0.7, 1.2], [0.76, 0.6, 0.9], [2, 1.2, 3]], color: '#a08660', step: 90,
    build: (k, { size, color }) => {
      k.breaks('table', [0, 0, 0], color, size);
      for (const s of [-1, 1]) {
        k.block([s * (size[0] / 2 + 0.42), 0.4, 0], [0.32, 0.05, size[2]], color, 'wood');
        for (const z of [-0.36, 0.36]) k.block([s * (size[0] / 2 + 0.42), 0, z * size[2]], [0.24, 0.4, 0.07], shade(color, -0.3), 'wood', { slender: true });
      }
      for (const [x, z, what] of [[-0.2, -0.5, 'jar'], [0.18, 0.1, 'bottle'], [-0.1, 0.55, 'bowl'], [0.22, -0.7, 'bottle']] as const) k.breaks(what, [x, size[1], z], what === 'bowl' ? 0xe9e0cf : k.pick([0x4f8a5c, 0xc98a3c, 0xb33a28]));
    },
  },
  bunting: {
    label: 'Flags on a line', group: 'Garden', size: [[8, 2, 30], null, null], hangs: 3.4, step: 15,
    build: (k, { size: [w] }) => {
      const n = Math.round(w / 0.42), y = (x: number) => -0.7 * (1 - (2 * x / w) ** 2);
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n;
        k.box([x, y(x) - 0.22, 0], [0.2, 0.22, 0.008], k.pick([0xc2452c, 0xe6dfcf, 0x2f7d8a, 0xd9a13a]), undefined, { tilt: [0, 0] });
        k.box([x, y(x) - 0.33, 0], [0.1, 0.12, 0.008], 0xe6dfcf, undefined, { tilt: [0, 45] });
      }
      for (let i = 0; i < 14; i++) {
        const a = -w / 2 + (i * w) / 14, b = a + w / 14;
        k.bar([a, y(a), 0], [b, y(b), 0], 0.006, 0xe6dfcf, undefined, 3);
      }
      for (let i = 0; i < Math.round(w / 1.3); i++) {
        const x = -w / 2 + (i + 0.5) * 1.3;
        k.ball([x, y(x) - 0.1, 0], [0.08, 0.1, 0.08], 0xffd9a0, true);
      }
      k.lamp([0, -1, 0], 0xffb871, 10, 7);
    },
  },
  ornaments: {
    label: 'Garden ornaments', group: 'Garden', kinds: { flamingos: 'Flamingos', gnomes: 'Gnomes', toys: 'Toys', sign: 'Sale sign' }, step: 15,
    build: (k, { kind }) => {
      if (kind === 'flamingos') for (const [x, z, t] of [[-0.4, 0, 0], [0.35, 0.2, 1.4], [0, -0.4, 2.6]]) {
        const c = Math.cos(t), s = Math.sin(t), at = (f: number, y: number): [number, number, number] => [x + s * f, y, z + c * f];
        for (const o of [-0.03, 0.03]) k.bar(at(o, 0), at(o, 0.5), 0.006, STEEL, undefined, 4);
        k.ball(at(-0.04, 0.46), [0.2, 0.18, 0.34], 0xe0647a);
        k.bar(at(0.1, 0.56), at(0.2, 0.74), 0.026, 0xe0647a, undefined, 6);
        k.bar(at(0.2, 0.74), at(0.1, 0.88), 0.022, 0xe0647a, undefined, 6);
        k.ball(at(0.12, 0.84), [0.07, 0.07, 0.09], 0xe0647a);
        k.bar(at(0.16, 0.87), at(0.23, 0.82), 0.012, 0x22201f, undefined, 5);
      } else if (kind === 'gnomes') for (const [x, z, c] of [[-0.3, 0, 0xb33a28], [0.1, 0.25, 0x2f6f73], [0.4, -0.1, 0xd9a13a]]) {
        k.pillar([x, 0, z], 0.1, 0.22, 0x3f5b7a, { sides: 8, top: 0.08 });
        k.ball([x, 0.2, z], [0.15, 0.14, 0.15], 0xd9a888);
        k.ball([x, 0.16, z + 0.04], [0.13, 0.12, 0.1], 0xe9e4d8);
        k.pillar([x, 0.3, z], 0.08, 0.2, c, { sides: 8, top: 0.005 });
      } else if (kind === 'toys') {
        k.ball([0.4, 0, 0.1], [0.26, 0.26, 0.26], 0xc2452c);
        k.box([-0.2, 0.1, 0], [0.26, 0.14, 0.5], 0xd9a13a, undefined, { turn: 24 });
        for (const [x, z] of [[-0.34, 0.2], [-0.02, 0.1], [-0.4, -0.12], [-0.08, -0.22]]) k.pillar([x, 0, z], 0.075, 0.06, RUBBER, { sides: 10 });
      } else {
        for (const x of [-0.42, 0.42]) k.block([x, 0, 0], [0.07, 1.5, 0.07], TRIM, 'wood', { slender: true });
        k.box([0, 0.72, 0], [0.96, 0.66, 0.05], 0x2f5558, 'wood');
        k.paint('FOR SALE', [0, 1.2, 0.03], 0.17, '#f0e6d0');
        k.paint('HALDEN HOMES', [0, 0.96, 0.03], 0.1, '#e0b25a');
        k.box([0, 1.42, 0], [0.7, 0.2, 0.04], 0xb33a28);
        k.paint('SOLD', [0, 1.52, 0.03], 0.15, '#f0e6d0');
      }
    },
  },
  hoop: {
    label: 'Basketball hoop', group: 'Garden', step: 15,
    build: (k) => {
      k.block([0, 0, -0.5], [0.12, 3.3, 0.12], 0x3f474c, 'metal', { slender: true });
      k.bar([0, 3, -0.5], [0, 3.1, 0], 0.04, 0x3f474c, 'metal');
      k.box([0, 2.8, 0], [1.5, 1, 0.05], 0xe9e4d8, 'wood');
      for (const [x, y, w, h] of [[0, 2.86, 0.6, 0.03], [0, 3.26, 0.6, 0.03], [-0.3, 2.86, 0.03, 0.43], [0.3, 2.86, 0.03, 0.43]]) k.box([x, y, 0.03], [w, h, 0.01], 0xc2452c);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.283, b = ((i + 1) / 12) * 6.283, p = (t: number, r: number, y: number): [number, number, number] => [Math.sin(t) * r, y, 0.3 + Math.cos(t) * r];
        k.bar(p(a, 0.22, 2.85), p(b, 0.22, 2.85), 0.012, 0xd9662a, 'metal', 5);
        k.bar(p(a, 0.22, 2.85), p(b, 0.13, 2.45), 0.005, 0xe9e4d8, undefined, 3);
        k.bar(p(b, 0.22, 2.85), p(a, 0.13, 2.45), 0.005, 0xe9e4d8, undefined, 3);
      }
    },
  },
  ballgame: {
    label: 'Scoreboard and dugout', group: 'Garden', size: [[5, 3, 9], null, null], color: '#2f5b45', text: 'MAPLE 3  HALDEN 9', step: 90,
    build: (k, { size: [w], color, text }) => {
      for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) k.block([x, 0, 0], [0.2, 4.4, 0.2], 0x39424a, 'metal', { slender: true });
      k.box([0, 2.5, 0.1], [w, 1.8, 0.14], color, 'wood');
      k.box([0, 2.42, 0.12], [w + 0.14, 0.09, 0.2], TRIM, 'wood');
      k.box([0, 4.26, 0.12], [w + 0.14, 0.09, 0.2], TRIM, 'wood');
      k.sign(text, [0, 3.3, 0.2], 0.42, '#ffcf6a');
      for (let i = 0; i < 9; i++) k.box([-w / 2 + 0.6 + i * ((w - 1.2) / 8), 3.78, 0.18], [0.3, 0.3, 0.02], 0x16211b);
      k.lamp([0, 3.2, 1.2], 0xffc46a, 10, 7);
    },
  },
  // ---- Inside the houses
  television: {
    label: 'Television', group: 'Room', color: '#3a2a20', kinds: { set: 'On a cabinet', wall: 'Wall of screens' }, size: [[1.5, 1, 6], null, null], step: 15,
    build: (k, { size: [w], color, kind }) => {
      if (kind === 'wall') {
        const n = Math.round(w / 0.72), each = w / n;
        k.solid([0, 0, 0.12], [w + 0.2, 2.6, 0.5]);
        k.box([0, 0, 0.04], [w + 0.2, 2.64, 0.32], 0x1b1f22, 'metal');
        k.box([0, 0.62, 0.36], [w + 0.1, 0.06, 0.44], 0x59666a, 'metal');
        for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) {
          const x = -w / 2 + (i + 0.5) * each, y = 1.02 + r * 0.55;
          k.box([x, y - 0.24, 0.17], [each - 0.05, 0.5, 0.1], 0x2b3236, 'metal');
          k.screen([x, y + 0.01, 0.228], each - 0.13, 0.4, (i * 2 + r * 3) % 6);
        }
        for (let i = 0; i < n * 2; i++) k.box([-w / 2 + (i + 0.5) * (each / 2), 0.68, 0.42], [0.16, 0.02, 0.1], i % 3 ? 0x39424a : 0xff7a3c, undefined, { glow: i % 3 === 0, noShadow: true });
        k.lamp([0, 1.5, 1], 0x7fe8d8, 9 + w, 6.5);
        return;
      }
      k.solid([0, 0, 0], [w, 0.55, 0.46]);
      k.box([0, 0.08, 0], [w, 0.44, 0.44], color, 'wood');
      for (const x of [-w / 3, 0, w / 3]) k.box([x, 0.13, 0.225], [w / 3 - 0.05, 0.34, 0.02], shade(color, 0.12), 'wood');
      for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) k.box([x, 0, 0], [0.05, 0.1, 0.38], shade(color, -0.3), 'wood');
      k.box([0, 0.54, -0.04], [1.12, 0.7, 0.12], 0x17191b, 'metal');
      k.screen([0, 0.9, 0.026], 1.02, 0.58, 4);
      k.lamp([0, 1, 0.8], 0x7fd8e8, 6, 5);
    },
  },
  bookcase: {
    label: 'Bookcase', group: 'Room', size: [[1.6, 0.8, 6], [2.1, 1, 2.8], null], color: '#5a3b28', step: 15,
    build: (k, { size: [w, h], color }) => {
      k.solid([0, 0, 0], [w, h, 0.36]);
      k.box([0, 0, -0.15], [w, h, 0.05], shade(color, -0.3), 'wood');
      for (const x of [-w / 2 + 0.025, w / 2 - 0.025]) k.box([x, 0, 0], [0.05, h, 0.34], color, 'wood');
      for (let y = 0.06; y < h; y += 0.4) {
        k.box([0, y, 0], [w, 0.035, 0.33], color, 'wood');
        if (y + 0.38 > h) break;
        for (let x = -w / 2 + 0.07; x < w / 2 - 0.09;) {
          const t = 0.028 + k.random() * 0.034, tall = 0.2 + k.random() * 0.12;
          if (k.random() < 0.9) k.box([x + t / 2, y + 0.035, 0.02], [t - 0.003, tall, 0.2], k.pick([0x8c3b2a, 0x2f5558, 0xc9a35a, 0x4b3a5a, 0xd8cdb4, 0x39503a, 0x6b2f3a]), undefined, { tilt: [0, k.random() < 0.08 ? 12 : 0] });
          else {
            k.ball([x + 0.1, y + 0.03, 0.04], [0.14, 0.2, 0.14], k.pick([0x2d6d78, 0xb98a3c]));
            x += 0.16;
          }
          x += t;
        }
      }
      k.box([0, h - 0.04, 0.01], [w + 0.08, 0.06, 0.4], shade(color, 0.1), 'wood');
    },
  },
  bed: {
    label: 'Bed', group: 'Room', color: '#4a6b78', kinds: { double: 'Double', bunk: 'Bunk bed' }, step: 15,
    build: (k, { color, kind }) => {
      const w = kind === 'bunk' ? 1 : 1.6, l = 2.1;
      for (const y of kind === 'bunk' ? [0, 1.12] : [0]) {
        k.solid([0, y ? y + 0.26 : 0, 0], [w, y ? 0.3 : 0.56, l]);
        k.box([0, y + 0.22, 0], [w, 0.14, l], 0x6b4a32, 'wood');
        k.box([0, y + 0.36, 0], [w - 0.08, 0.2, l - 0.08], 0xd8d0bf);
        k.box([0, y + 0.38, 0.24], [w - 0.02, 0.21, l - 0.62], color);
        k.box([0, y + 0.58, -0.36], [w - 0.02, 0.03, 0.3], shade(color, 0.36));
        for (const x of w > 1.2 ? [-0.38, 0.38] : [0]) k.box([x, y + 0.55, -0.8], [0.62, 0.12, 0.36], 0xe9e4d8, undefined, { tilt: [-8, 0] });
      }
      const high = kind === 'bunk' ? 1.86 : 0.72;
      for (const x of [-w / 2 + 0.04, w / 2 - 0.04]) for (const z of [-l / 2 + 0.04, l / 2 - 0.04]) k.block([x, 0, z], [0.1, z < 0 || kind === 'bunk' ? high : 0.5, 0.1], 0x5a3b28, 'wood', { slender: true });
      k.box([0, 0.4, -l / 2 + 0.03], [w, kind === 'bunk' ? 0.4 : 0.66, 0.06], 0x5a3b28, 'wood');
      if (kind === 'bunk') for (let y = 0.35; y < 1.5; y += 0.3) k.bar([w / 2 - 0.4, y, l / 2 + 0.03], [w / 2 - 0.06, y, l / 2 + 0.03], 0.018, 0x5a3b28, 'wood', 5);
    },
  },
  floorlamp: {
    label: 'Floor lamp', group: 'Light', color: '#ffb871', step: 15,
    build: (k, { color }) => {
      k.pillar([0, 0, 0], 0.16, 0.04, 0x8a6a3c, { sides: 14, surface: 'metal' });
      k.solid([0, 0, 0], [0.14, 1.6, 0.14], true);
      k.bar([0, 0, 0], [0, 1.45, 0], 0.014, 0xb08a3c, 'metal', 6);
      k.pillar([0, 1.34, 0], 0.24, 0.32, 0xe8c48c, { sides: 14, top: 0.15, glow: true });
      k.lamp([0, 1.5, 0.3], color, 13, 6.5);
    },
  },
  laundry: {
    label: 'Washing machines', group: 'Room', size: [[1.3, 0.6, 5], null, null], step: 15,
    build: (k, { size: [w] }) => {
      k.solid([0, 0, 0], [w, 0.94, 0.62]);
      const n = Math.max(1, Math.round(w / 0.65));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n;
        k.box([x, 0.03, 0], [w / n - 0.02, 0.9, 0.6], 0xd8dad4, 'metal');
        k.bar([x, 0.44, 0.3], [x, 0.44, 0.33], 0.2, 0xaab4b8, 'metal', 18);
        k.bar([x, 0.44, 0.32], [x, 0.44, 0.34], 0.155, 0x1c2a30, undefined, 18);
        k.box([x, 0.78, 0.305], [w / n - 0.1, 0.1, 0.012], 0x2b3236);
        k.box([x + 0.16, 0.81, 0.313], [0.05, 0.04, 0.006], 0x7dffb0, undefined, { glow: true });
      }
      k.box([0, 0.93, 0], [w, 0.03, 0.62], 0x8a6a48, 'wood');
      k.box([w * 0.2, 0.96, 0], [0.4, 0.22, 0.32], 0x9a7a50, 'wood');
      k.ball([w * 0.2, 1.08, 0], [0.38, 0.2, 0.3], 0x7f9aa3);
    },
  },
  modeltown: {
    label: 'Model of the town', group: 'Room', size: [[3, 1.6, 6], null, [2, 1.2, 4]], step: 90,
    build: (k, { size: [w, , d] }) => {
      k.solid([0, 0, 0], [w, 0.86, d]);
      k.box([0, 0, 0], [w - 0.2, 0.78, d - 0.2], 0x2f3a3c, 'wood');
      k.box([0, 0.74, 0], [w, 0.12, d], 0x5a3b28, 'wood');
      k.box([0, 0.855, 0], [w - 0.12, 0.012, d - 0.12], 0x6d7a3c);
      k.box([0, 0.86, 0], [w - 0.12, 0.012, 0.22], 0x4a4b4d);
      for (let x = -w / 2 + 0.35; x < w / 2 - 0.2; x += 0.44) for (const s of [-1, 1]) for (let z = 0.34; z < d / 2 - 0.15; z += 0.42) {
        const c = k.pick([0xb9b39c, 0x7f9aa3, 0xc7a27a, 0x9aa583]);
        k.box([x, 0.866, s * z], [0.24, 0.12, 0.2], c);
        for (const t of [-1, 1]) k.box([x, 0.99, s * z + t * 0.05], [0.28, 0.015, 0.14], 0x5a3e36, undefined, { tilt: [t * 34, 0] });
        k.box([x + 0.04, 0.9, s * z - s * 0.101], [0.04, 0.05, 0.004], k.random() < 0.7 ? 0xff5a3c : 0xffd9a0, undefined, { glow: true, noShadow: true });
        k.ball([x + 0.2, 0.86, s * (z + 0.12)], [0.1, 0.13, 0.1], 0x4f6d33);
      }
      k.lamp([0, 1.4, 0], 0xffd0a0, 8, 5);
    },
  },
});
