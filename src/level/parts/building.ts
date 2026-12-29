import type { Surface } from '../../world/stageTypes';
import { shade, type Kit } from '../kit';
import { define } from '../partTypes';

const SKINS = { brick: 'Brick', plaster: 'Plaster', concrete: 'Concrete', tile: 'Tiles', wood: 'Wood', metal: 'Metal' };
const STEEL = 0x4b565c, DARK = 0x2b3236, CAP = 0x8b8780;

/** A piece of wall with skirting, a rail and a capping, so it never reads as a plain box. */
function slab(k: Kit, x0: number, x1: number, y0: number, y1: number, d: number, color: number, skin: Surface) {
  const w = x1 - x0, x = (x0 + x1) / 2;
  if (w <= 0.02) return;
  k.block([x, y0, 0], [w, y1 - y0, d], color, skin);
  if (y0 === 0 && y1 > 1.6) {
    k.box([x, 0, 0], [w + 0.01, 0.16, d + 0.05], shade(color, -0.42), skin === 'wood' ? 'wood' : 'concrete');
    if (skin === 'plaster' || skin === 'tile') k.box([x, 1.12, 0], [w + 0.01, 0.07, d + 0.05], 0x6a4430, 'wood');
  }
}

export const BUILDING_PARTS = define({
  wall: {
    label: 'Wall', group: 'Building', size: [[4, 0.5, 20], [3.2, 0.5, 9], [0.24, 0.12, 1]], color: '#7a4034', kinds: SKINS, step: 15,
    build: (k, { size: [w, h, d], color, kind }) => {
      slab(k, -w / 2, w / 2, 0, h, d, color, kind as Surface);
      k.box([0, h, 0], [w + 0.08, 0.08, d + 0.1], CAP, 'concrete');
      if (w > 3 && h > 2.4) for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) k.box([x, 0, 0], [0.24, h, d + 0.09], shade(color, -0.2), kind as Surface);
    },
  },
  doorway: {
    label: 'Wall with doorway', group: 'Building', size: [[4, 2.2, 20], [3.2, 2.5, 9], [0.24, 0.12, 1]], color: '#7a4034', kinds: SKINS, step: 15,
    build: (k, { size: [w, h, d], color, kind }) => {
      const half = 0.72, skin = kind as Surface;
      slab(k, -w / 2, -half, 0, h, d, color, skin);
      slab(k, half, w / 2, 0, h, d, color, skin);
      slab(k, -half, half, 2.25, h, d, color, skin);
      k.box([0, h, 0], [w + 0.08, 0.08, d + 0.1], CAP, 'concrete');
      for (const x of [-half - 0.04, half + 0.04]) k.box([x, 0, 0], [0.12, 2.3, d + 0.12], 0x4d2e22, 'wood');
      k.box([0, 2.24, 0], [half * 2 + 0.24, 0.13, d + 0.14], 0x4d2e22, 'wood');
    },
  },
  ledge: {
    label: 'Low wall', group: 'Building', size: [[3, 0.6, 16], [0.95, 0.4, 1.3], [0.36, 0.2, 1]], color: '#6e3a30', kinds: SKINS, step: 15,
    build: (k, { size: [w, h, d], color, kind }) => {
      k.block([0, 0, 0], [w, h - 0.07, d], color, kind as Surface);
      k.block([0, h - 0.07, 0], [w + 0.08, 0.07, d + 0.1], CAP, 'concrete');
    },
  },
  platform: {
    label: 'Platform', group: 'Building', size: [[4, 0.6, 20], [1.2, 0.2, 6], [3, 0.6, 20]], color: '#6b6660', kinds: { concrete: 'Concrete', wood: 'Wood', metal: 'Metal', brick: 'Brick' }, step: 15,
    build: (k, { size: [w, h, d], color, kind }) => {
      k.solid([0, 0, 0], [w, h, d]);
      if (kind === 'metal' && h > 0.8) {
        k.box([0, h - 0.14, 0], [w, 0.14, d], color, 'metal');
        for (let x = -w / 2 + 0.12; x <= w / 2; x += (w - 0.24) / Math.max(1, Math.round(w / 2.2))) for (const z of [-d / 2 + 0.1, d / 2 - 0.1]) k.box([x, 0, z], [0.12, h - 0.14, 0.12], DARK, 'metal');
        k.box([0, 0, 0], [w - 0.3, h - 0.16, d - 0.3], 0x20272b);
      } else k.box([0, 0, 0], [w, h - 0.05, d], color, kind as Surface);
      k.box([0, h - 0.05, 0], [w + 0.06, 0.05, d + 0.06], shade(color, 0.14), kind as Surface);
      // A worn yellow edge where you could fall.
      if (h > 0.7) for (const z of [-d / 2, d / 2]) k.box([0, h - 0.045, z], [w, 0.05, 0.07], 0xb98a2c);
    },
  },
  stairs: {
    label: 'Stairs', group: 'Building', size: [[1.8, 0.9, 8], [1.2, 0.3, 6], null], color: '#7d7165', step: 15,
    build: (k, { size: [w, h], color }) => {
      const steps = Math.max(2, Math.round(h / 0.18)), run = 0.29;
      k.stairs([0, 0, 0], w, steps, h / steps, run, color);
      for (let i = 0; i < steps; i++) k.box([0, (h / steps) * (i + 1) - 0.02, -i * run - 0.03], [w + 0.02, 0.025, 0.06], shade(color, 0.3), 'concrete');
      if (h > 0.9) for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) {
        k.bar([x, 0.95, 0], [x, h + 0.95, -steps * run], 0.025, STEEL, 'metal');
        for (let i = 0; i <= steps; i += 3) k.bar([x, (h / steps) * i, -i * run], [x, (h / steps) * i + 0.95, -i * run], 0.02, STEEL, 'metal');
      }
    },
  },
  ramp: {
    label: 'Ramp', group: 'Building', size: [[2, 0.8, 10], [1, 0.2, 4], [3, 1, 12]], color: '#7d7165', step: 15,
    build: (k, { size, color }) => k.wedge([0, 0, 0], size, color),
  },
  column: {
    label: 'Column', group: 'Building', size: [[0.36, 0.14, 1.4], [3.6, 0.6, 9], null], color: '#4d2e22', kinds: { wood: 'Wood', concrete: 'Concrete', metal: 'Metal', brick: 'Brick' }, step: 15,
    build: (k, { size: [w, h], color, kind }) => {
      const skin = kind as Surface;
      k.block([0, 0, 0], [w, h, w], color, skin, { slender: w < 0.45 });
      k.box([0, 0, 0], [w * 1.35, 0.16, w * 1.35], shade(color, -0.3), skin);
      k.box([0, h - 0.18, 0], [w * 1.4, 0.18, w * 1.4], shade(color, -0.2), skin);
      if (kind === 'concrete' && w > 0.3) for (let y = 0.35; y < 1; y += 0.24) k.box([0, y, 0], [w + 0.012, 0.12, w + 0.012], y % 0.48 < 0.24 ? 0xb98a2c : 0x1c1d1f);
    },
  },
  house: {
    label: 'House', group: 'Building', size: [[6, 2.4, 24], [7, 2.8, 16], [5, 2, 24]], color: '#7a4034', kinds: { brick: 'Brick', plaster: 'Plaster', concrete: 'Concrete' }, step: 90,
    build: (k, { size: [w, h, d], color, kind }) => {
      const a = k.to([-w / 2, 0, -d / 2]), b = k.to([w / 2, 0, d / 2]);
      k.solid([0, 0, 0], [w, h, d]);
      k.out.decor.houses.push({ box: [Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2])], height: h, wall: kind as 'brick', color, lit: 0.42 });
      k.box([0, h - 0.02, 0], [w, 0.04, d], 0x4e4f57, 'tar');
      for (const s of [-1, 1]) {
        k.box([s * (w / 2 - 0.06), h - 0.2, 0], [0.3, 0.42, d + 0.24], shade(color, 0.2), 'concrete');
        k.box([0, h - 0.2, s * (d / 2 - 0.06)], [w + 0.24, 0.42, 0.3], shade(color, 0.2), 'concrete');
      }
    },
  },
  railing: {
    label: 'Railing', group: 'Building', size: [[3, 0.8, 16], null, null], color: '#39424a', step: 15,
    build: (k, { size: [w], color }) => {
      const n = Math.max(1, Math.round(w / 1.4));
      k.solid([0, 0, 0], [w, 1.02, 0.08], true);
      for (let i = 0; i <= n; i++) k.bar([-w / 2 + (w * i) / n, 0, 0], [-w / 2 + (w * i) / n, 1.04, 0], 0.028, color, 'metal');
      for (const y of [0.36, 0.7, 1.02]) k.bar([-w / 2, y, 0], [w / 2, y, 0], y > 1 ? 0.03 : 0.018, color, 'metal');
    },
  },
  fence: {
    label: 'Wire fence', group: 'Building', size: [[4, 1, 20], [2.6, 1.2, 4], null], color: '#59646a', step: 15,
    build: (k, { size: [w, h], color }) => {
      const n = Math.max(1, Math.round(w / 2));
      k.solid([0, 0, 0], [w, h, 0.08], true);
      for (let i = 0; i <= n; i++) k.bar([-w / 2 + (w * i) / n, 0, 0], [-w / 2 + (w * i) / n, h + 0.12, 0], 0.035, shade(color, -0.3), 'metal');
      for (const y of [0.06, h]) k.bar([-w / 2, y, 0], [w / 2, y, 0], 0.022, color, 'metal');
      // The wire runs corner to corner in both directions.
      const step = 0.3;
      for (let x = -w / 2 - h; x < w / 2; x += step) for (const s of [1, -1]) {
        const lo = Math.max(0, -w / 2 - x), hi = Math.min(h, w / 2 - x);
        if (hi - lo > 0.05) k.bar([s * (x + lo), lo + 0.03, 0], [s * (x + hi), hi, 0], 0.006, color, undefined, 3);
      }
    },
  },
  shutter: {
    label: 'Roller shutter', group: 'Building', size: [[2.6, 1.4, 6], [2.6, 1.8, 4], null], color: '#5d6f76', wall: 0, step: 15,
    build: (k, { size: [w, h], color }) => {
      k.box([0, 0, 0.03], [w, h, 0.05], shade(color, -0.25), 'metal');
      for (let y = 0.05; y < h - 0.05; y += 0.13) k.box([0, y, 0.07], [w - 0.06, 0.09, 0.035], color, undefined, { tilt: [-10, 0] });
      for (const x of [-w / 2 - 0.05, w / 2 + 0.05]) k.box([x, 0, 0.06], [0.12, h + 0.1, 0.14], DARK, 'metal');
      k.box([0, h, 0.14], [w + 0.24, 0.36, 0.3], shade(color, -0.35), 'metal');
      k.box([0, 0.02, 0.1], [w, 0.07, 0.06], DARK, 'metal');
      if (w > 2) k.poster([w * 0.24, 1.35, 0.115], 0.42, 0.04);
    },
  },
  window: {
    label: 'Window', group: 'Building', size: [[2.4, 0.8, 8], [1.5, 0.6, 3], null], color: '#4d2e22', wall: 1, step: 15,
    build: (k, { size: [w, h], color }) => {
      k.pane([0, h / 2, 0.03], w, h);
      for (const x of [-w / 2, w / 2]) k.box([x, -0.06, 0.04], [0.12, h + 0.12, 0.14], color, 'wood');
      const n = Math.max(1, Math.round(w / 1.1));
      for (let i = 1; i < n; i++) k.box([-w / 2 + (w * i) / n, 0, 0.05], [0.05, h, 0.06], color, 'wood');
      for (const y of [-0.08, h - 0.02]) k.box([0, y, 0.05], [w + 0.2, 0.1, y < 0 ? 0.26 : 0.16], color, 'wood');
      k.box([0, h * 0.68, 0.05], [w, 0.04, 0.05], color, 'wood');
      k.lamp([0, h / 2, 0.8], 0xd08a7a, 3.2, 4.5);
    },
  },
});
