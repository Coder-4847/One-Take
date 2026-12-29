import type { Vec3 } from '../../world/stageTypes';
import { shade } from '../kit';
import { define } from '../partTypes';

const STEEL = 0x707b80, DARK = 0x343b40, WOOD = 0x6b3d26, WOOD_DARK = 0x3a2119, WOOD_LIGHT = 0x96603a;
const BOTTLES = [0x4f8a5c, 0x8a4a24, 0x3f7f93, 0xc99a3c, 0xb33a28];

export const ROOM_PARTS = define({
  table: {
    label: 'Table (breaks)', group: 'Room', size: [[0.86, 0.6, 1.6], [0.74, 0.6, 0.9], [1.3, 0.6, 2.4]], color: '#6b3d26', kinds: { laid: 'Laid', bare: 'Bare' }, step: 90,
    build: (k, { size, color, kind }) => {
      const [w, h, d] = size;
      k.breaks('table', [0, 0, 0], color, size);
      if (kind === 'bare') return;
      k.breaks('bowl', [w * 0.14, h, -d * 0.25], k.pick([0xe9e0cf, 0x2d6d78]));
      k.breaks('bowl', [-w * 0.16, h, d * 0.23], k.pick([0xb33a28, 0xe9e0cf]));
      k.breaks('jar', [-w * 0.28, h, 0.02], 0xc4452b);
      k.breaks('bottle', [w * 0.25, h, d * 0.12], k.pick(BOTTLES));
    },
  },
  stool: {
    label: 'Stool (loose)', group: 'Room', kinds: { low: 'Low', high: 'High' },
    build: (k, { kind }) => k.loose('stool', [0, 0, 0], [0.38, kind === 'high' ? 0.64 : 0.5, 0.38]),
  },
  bench: {
    label: 'Bench', group: 'Room', size: [[2.4, 1, 8], null, null], color: '#a62c20', kinds: { padded: 'Padded', wood: 'Wood' }, step: 15,
    build: (k, { size: [w], color, kind }) => {
      k.solid([0, 0, 0], [w, 0.46, 0.6]);
      if (kind === 'wood') {
        for (let i = 0; i < 4; i++) k.box([0, 0.41, -0.22 + i * 0.15], [w, 0.05, 0.13], i % 2 ? color : shade(color, 0.08), 'wood');
        for (let x = -w / 2 + 0.2; x <= w / 2; x += (w - 0.4) / Math.max(1, Math.round(w / 1.6))) k.box([x, 0, 0], [0.08, 0.41, 0.5], DARK, 'metal');
        return;
      }
      k.solid([0, 0.46, -0.24], [w, 0.6, 0.14]);
      k.box([0, 0, -0.02], [w, 0.3, 0.54], WOOD_DARK, 'wood');
      const n = Math.max(1, Math.round(w / 0.8));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n;
        k.box([x, 0.3, 0.02], [w / n - 0.025, 0.16, 0.56], color);
        k.box([x, 0.5, -0.22], [w / n - 0.025, 0.52, 0.12], shade(color, -0.12), undefined, { tilt: [-5, 0] });
      }
      k.box([0, 1.03, -0.27], [w + 0.04, 0.06, 0.12], WOOD, 'wood');
    },
  },
  counter: {
    label: 'Counter', group: 'Room', size: [[3.6, 1, 14], [1.06, 0.8, 1.2], null], color: '#7d2f26', kinds: { bar: 'Bar', kitchen: 'Steel' }, step: 15,
    build: (k, { size: [w, h], color, kind }) => {
      const steel = kind === 'kitchen';
      k.solid([0, 0, 0], [w, h, 0.62]);
      k.box([0, 0, 0], [w, h - 0.06, 0.56], steel ? STEEL : color, steel ? 'metal' : 'tile');
      k.box([0, h - 0.06, 0.02], [w + 0.12, 0.06, 0.78], steel ? 0x8b979c : WOOD_LIGHT, steel ? 'metal' : 'wood');
      k.box([0, 0, 0.01], [w + 0.01, 0.1, 0.58], 0x1c1d1f);
      if (steel) for (let x = -w / 2 + 0.5; x < w / 2; x += 1) {
        k.box([x, 0.16, 0.285], [0.9, h - 0.32, 0.02], shade(STEEL, -0.1), 'metal');
        k.box([x, h - 0.27, 0.31], [0.4, 0.025, 0.03], 0xaab4b8);
      } else {
        k.bar([-w / 2, 0.2, 0.42], [w / 2, 0.2, 0.42], 0.022, 0xa8823f, 'metal', 8);
        for (let x = -w / 2 + 0.3; x < w / 2; x += 1.2) k.bar([x, 0.2, 0.28], [x, 0.2, 0.42], 0.016, 0xa8823f, 'metal');
        for (let x = -w / 2 + 0.6; x < w / 2; x += 1.2) k.box([x, 0.24, 0.285], [0.05, h - 0.32, 0.02], WOOD_DARK, 'wood');
      }
      for (let x = -w / 2 + 0.6; x < w / 2 - 0.3; x += 1.3) {
        k.breaks('bowl', [x, h, 0.08], k.pick([0xe9e0cf, 0x2d6d78, 0xb33a28]));
        k.breaks(k.random() > 0.5 ? 'bottle' : 'jar', [x + 0.34, h, -0.08], k.pick(BOTTLES));
      }
    },
  },
  shelf: {
    label: 'Shelves (glass)', group: 'Room', size: [[2.4, 0.8, 8], null, null], color: '#3a2119', wall: 1.35, step: 15,
    build: (k, { size: [w], color }) => {
      for (const [r, y] of [0, 0.42, 0.84].entries()) {
        k.box([0, y, 0.14], [w, 0.04, 0.26], color, 'wood');
        for (let x = -w / 2 + 0.2, i = 0; x < w / 2 - 0.1; x += 0.31, i++) if (k.random() > 0.12) k.breaks((i + r) % 4 === 0 ? 'bowl' : (i + r) % 3 === 0 ? 'jar' : 'bottle', [x, y + 0.04, 0.14], k.pick(BOTTLES));
      }
      for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) k.box([x, -0.12, 0.05], [0.06, 1.1, 0.08], color, 'wood');
      k.box([0, 1.14, 0.2], [w, 0.03, 0.05], 0xffc88a, undefined, { glow: true, noShadow: true });
    },
  },
  fridge: {
    label: 'Drinks fridge', group: 'Room', color: '#343b40', step: 15,
    build: (k, { color }) => {
      k.solid([0, 0, 0], [1.3, 2.1, 0.8]);
      k.box([0, 0, -0.03], [1.3, 2.1, 0.74], color, 'metal');
      k.box([0, 0.22, 0.345], [1.12, 1.6, 0.012], 0x35565a, undefined, { glow: true, noShadow: true });
      k.box([0, 1.86, 0.36], [1.24, 0.2, 0.05], 0xb33324);
      for (let row = 0; row < 5; row++) {
        k.box([0, 0.27 + row * 0.32, 0.37], [1.12, 0.02, 0.07], 0x20262a);
        for (let i = 0; i < 11; i++) if (k.random() > 0.1) k.pillar([-0.48 + i * 0.096, 0.29 + row * 0.32, 0.385], 0.038, 0.2, [0xb33324, 0x2f7d8a, 0xd9a13a, 0x3d7a4a, 0xd8d2c0][(row * 2 + (i >> 2)) % 5], { sides: 7 });
      }
      for (const x of [-0.58, 0, 0.58]) k.box([x, 0.2, 0.42], [0.05, 1.64, 0.035], 0x20262a);
      k.box([0.07, 0.8, 0.45], [0.03, 0.5, 0.03], 0xaab4b8);
      k.lamp([0, 1.2, 1], 0x9fe0e6, 4, 4);
    },
  },
  stove: {
    label: 'Stove', group: 'Room', size: [[2.4, 1.2, 5], null, null], step: 15,
    build: (k, { size: [w] }) => {
      k.solid([0, 0, 0], [w, 0.95, 0.8]);
      k.box([0, 0, 0], [w, 0.9, 0.76], STEEL, 'metal');
      k.box([0, 0.9, 0], [w + 0.04, 0.05, 0.8], DARK, 'metal');
      k.box([0, 0.9, -0.37], [w, 0.5, 0.05], shade(STEEL, 0.1), 'metal');
      k.hot([0, 0, 0], [w, 0.8], 0.95);
      const n = Math.max(1, Math.floor(w / 0.85));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n;
        k.pillar([x, 0.94, 0], 0.17, 0.05, 0x17191b, { sides: 12 });
        k.fire([x, 0.97, 0], 0.19, 0.07, true);
        // Every other one is a pot she can take.
        if (i % 2) k.item('pot', [x, 1.03, 0], 90);
        else k.pillar([x, 1.03, 0], 0.12, 0.11, 0x24282a, { sides: 12, top: 0.29 });
        k.steam([x, 1.2, 0], 0.8, 1.5, 0.36, 0xffd9b0);
        for (const dx of [-0.12, 0.12]) k.pillar([x + dx, 0.72, 0.39], 0.035, 0.05, 0x1c1d1f, { sides: 8 });
        k.box([x, 0.14, 0.385], [w / n - 0.12, 0.5, 0.02], shade(STEEL, -0.18), 'metal');
      }
      // Hood and duct.
      k.box([0, 2.1, -0.05], [w + 0.2, 0.14, 0.95], STEEL, 'metal');
      k.box([0, 2.24, -0.12], [w * 0.82, 0.24, 0.7], shade(STEEL, -0.12), 'metal');
      k.box([0, 2.48, -0.2], [0.7, 1.2, 0.5], DARK, 'metal');
      k.lamp([0, 1.7, 0.5], 0xff9a4a, 9, 5);
    },
  },
  sink: {
    label: 'Sink', group: 'Room', size: [[1.6, 0.8, 4], null, null], step: 15,
    build: (k, { size: [w] }) => {
      k.solid([0, 0, 0], [w, 0.92, 0.62]);
      for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-0.24, 0.24]) k.box([x, 0, z], [0.05, 0.86, 0.05], DARK, 'metal');
      k.box([0, 0.24, 0], [w, 0.03, 0.56], STEEL, 'metal');
      k.box([0, 0.6, 0], [w * 0.9, 0.28, 0.5], shade(STEEL, -0.2), 'metal');
      k.box([0, 0.87, 0], [w, 0.05, 0.62], 0x8b979c, 'metal');
      k.box([0, 0.915, 0.02], [w * 0.7, 0.01, 0.4], 0x20272a);
      k.box([0, 0.9, -0.29], [w, 0.4, 0.03], shade(STEEL, 0.1), 'metal');
      k.bar([0, 1, -0.26], [0, 1.26, -0.26], 0.018, 0xaab4b8, 'metal', 8);
      k.bar([0, 1.26, -0.26], [0, 1.2, -0.02], 0.016, 0xaab4b8, 'metal', 8);
      for (let i = 0; i < 3; i++) k.pillar([-w * 0.3 + i * 0.24, 0.27, 0], 0.1, 0.24, k.pick([0xd8d2c0, 0x3f7f93, 0xb33a28]), { sides: 10 });
    },
  },
  sofa: {
    label: 'Sofa', group: 'Room', size: [[1.9, 1, 4], null, null], color: '#5a2f45', step: 15,
    build: (k, { size: [w], color }) => {
      k.solid([0, 0, 0.02], [w, 0.44, 0.86]);
      k.solid([0, 0.44, -0.32], [w, 0.42, 0.22]);
      k.box([0, 0.08, 0], [w, 0.2, 0.84], shade(color, -0.35));
      const n = Math.max(1, Math.round((w - 0.4) / 0.75)), cw = (w - 0.4) / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.2 + (i + 0.5) * cw;
        k.box([x, 0.27, 0.06], [cw - 0.02, 0.18, 0.68], color, undefined, { tilt: [2, 0] });
        k.box([x, 0.42, -0.28], [cw - 0.02, 0.46, 0.2], shade(color, 0.06), undefined, { tilt: [-10, 0] });
      }
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) k.box([x, 0.08, 0.02], [0.2, 0.54, 0.84], shade(color, -0.12));
      for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) for (const z of [-0.34, 0.36]) k.box([x, 0, z], [0.06, 0.09, 0.06], WOOD_DARK, 'wood');
    },
  },
  lockers: {
    label: 'Lockers', group: 'Room', size: [[1.6, 0.4, 6], null, null], color: '#3f6a6b', step: 15,
    build: (k, { size: [w], color }) => {
      const n = Math.max(1, Math.round(w / 0.4)), cw = w / n;
      k.solid([0, 0, 0], [w, 1.9, 0.48]);
      k.box([0, 0, -0.02], [w, 1.9, 0.44], shade(color, -0.35), 'metal');
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (i + 0.5) * cw, ajar = k.random() < 0.18;
        k.box([x + (ajar ? cw * 0.3 : 0), 0.08, ajar ? 0.33 : 0.21], [cw - 0.02, 1.76, 0.025], shade(color, (k.random() - 0.5) * 0.12), 'metal', { turn: ajar ? -62 : 0 });
        if (ajar) continue;
        for (let s = 0; s < 4; s++) k.box([x, 1.52 + s * 0.05, 0.225], [cw * 0.5, 0.014, 0.012], 0x15191b);
        k.box([x + cw * 0.32, 0.95, 0.235], [0.025, 0.12, 0.03], 0xaab4b8);
      }
    },
  },
  rack: {
    label: 'Storage rack', group: 'Room', size: [[2.4, 1.2, 6], [2.2, 1.2, 3.2], null], color: '#b5532a', step: 15,
    build: (k, { size: [w, h], color }) => {
      k.solid([0, 0, 0], [w, h, 0.72]);
      for (const x of [-w / 2 + 0.04, w / 2 - 0.04]) for (const z of [-0.32, 0.32]) k.box([x, 0, z], [0.07, h, 0.07], color, 'metal');
      const levels = Math.max(2, Math.round(h / 0.75));
      for (let l = 0; l < levels; l++) {
        const y = 0.12 + ((h - 0.2) / levels) * l, room = (h - 0.2) / levels - 0.12;
        for (const z of [-0.33, 0.33]) k.box([0, y, z], [w, 0.09, 0.05], shade(color, -0.15), 'metal');
        k.box([0, y + 0.07, 0], [w - 0.06, 0.03, 0.66], 0x6d5238, 'wood');
        for (let x = -w / 2 + 0.14; x < w / 2 - 0.3;) {
          const bw = 0.24 + k.random() * 0.36, bh = Math.min(room, 0.18 + k.random() * 0.34);
          if (k.random() > 0.2 && x + bw < w / 2 - 0.08) {
            const c = k.pick([0xb08a5b, 0x9a7a50, 0x3c5a68, 0x8f3a2c, 0x5e6468]);
            k.box([x + bw / 2, y + 0.1, (k.random() - 0.5) * 0.1], [bw, bh, 0.42 + k.random() * 0.14], c);
            if (c > 0x900000) k.box([x + bw / 2, y + 0.1, 0.02], [0.05, bh + 0.004, 0.6], 0xd8c39a);
          }
          x += bw + 0.04;
        }
      }
    },
  },
  workbench: {
    label: 'Workbench', group: 'Room', size: [[2, 1, 5], null, null], step: 15,
    build: (k, { size: [w] }) => {
      k.solid([0, 0, 0], [w, 0.92, 0.72]);
      k.box([0, 0.84, 0], [w, 0.08, 0.74], WOOD_LIGHT, 'wood');
      for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) for (const z of [-0.3, 0.3]) k.box([x, 0, z], [0.09, 0.84, 0.09], DARK, 'metal');
      k.box([0, 0.2, 0], [w - 0.1, 0.04, 0.6], 0x6d5238, 'wood');
      k.box([0, 0.92, -0.36], [w, 0.7, 0.03], 0x4b4038, 'wood');
      for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += 0.24) {
        const l = 0.16 + k.random() * 0.24, c = k.pick([0xaab4b8, 0xb5532a, 0x2f6f73, 0x8b979c]);
        k.box([x, 1.52 - l, -0.33], [0.035, l, 0.025], c);
        k.box([x, 1.5 - l, -0.325], [0.09, 0.05, 0.03], shade(c, -0.2));
      }
      k.box([w * 0.3, 0.92, 0], [0.16, 0.16, 0.2], 0x2f5360, 'metal');
      k.box([w * 0.3, 1.02, 0.12], [0.2, 0.07, 0.05], 0x2f5360, 'metal');
      k.box([-w * 0.22, 0.92, 0.06], [0.42, 0.2, 0.22], 0xa62c20, 'metal');
      k.box([-w * 0.22, 0.24, 0], [0.5, 0.3, 0.4], 0xb08a5b);
    },
  },
  boiler: {
    label: 'Boiler', group: 'Room', color: '#7a4b34', step: 15,
    build: (k, { color }) => {
      k.pillar([0, 0.35, 0], 0.62, 1.9, color, { sides: 18, surface: 'metal', solid: true });
      k.solid([0, 0, 0], [0.9, 0.36, 0.9]);
      k.pillar([0, 2.25, 0], 0.62, 0.28, shade(color, -0.1), { sides: 18, surface: 'metal', top: 0.3 });
      for (const y of [0.42, 1.25, 2.1]) k.pillar([0, y, 0], 0.645, 0.06, 0x2f3538, { sides: 18, surface: 'metal' });
      for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) k.box([x, 0, z], [0.12, 0.4, 0.12], 0x2f3538, 'metal');
      k.pillar([0, 2.5, 0], 0.15, 1.6, 0x4d5558, { sides: 10, surface: 'metal' });
      k.box([0, 0.55, 0.58], [0.46, 0.4, 0.12], 0x24282a, 'metal');
      k.box([0, 0.68, 0.645], [0.3, 0.09, 0.012], 0xff6a1c, undefined, { glow: true, noShadow: true });
      {
        const x = 0.02, c = 0xb9b3a4;
        k.bar([x, 1.5, 0.55], [x, 1.5, 0.68], 0.12, 0x2f3538, 'metal', 12);
        k.bar([x, 1.5, 0.68], [x, 1.5, 0.69], 0.1, c, undefined, 12);
        k.box([x + 0.015, 1.5, 0.692], [0.012, 0.06, 0.004], 0xa62c20, undefined, { tilt: [0, 30] });
      }
      k.bar([0.6, 0.8, 0], [1.05, 0.8, 0], 0.06, 0x8a5a3a, 'metal', 8);
      k.bar([1.05, 0.8, 0], [1.05, 0, 0], 0.06, 0x8a5a3a, 'metal', 8);
      k.steam([0.2, 2.4, 0.3], 0.9, 1.8, 0.3);
      k.lamp([0, 0.8, 1.1], 0xff7a2c, 6, 4.5);
    },
  },
  duct: {
    label: 'Air duct', group: 'Room', size: [[6, 1, 30], null, null], color: '#707b80', hangs: 3.3, step: 15,
    build: (k, { size: [w], color }) => {
      const s: Vec3 = [w, 0.4, 0.5];
      k.box([0, 0, 0], s, color, 'metal');
      for (let x = -w / 2 + 0.04; x <= w / 2; x += 1.2) {
        k.box([x, -0.02, 0], [0.06, 0.44, 0.54], shade(color, -0.35), 'metal');
        k.bar([x, 0.42, 0.2], [x, 0.95, 0.2], 0.008, DARK);
      }
      for (let x = -w / 2 + 0.7; x < w / 2 - 0.3; x += 2.4) for (let i = 0; i < 4; i++) k.box([x, 0.08 + i * 0.07, 0.255], [0.6, 0.02, 0.03], 0x1c2124, undefined, { tilt: [30, 0] });
    },
  },
  rug: {
    label: 'Rug', group: 'Room', size: [[2.4, 0.8, 8], null, [1.6, 0.6, 8]], color: '#7a2a24', step: 15,
    build: (k, { size: [w, , d], color }) => {
      k.box([0, 0, 0], [w, 0.012, d], color, undefined, { noShadow: true });
      k.box([0, 0.004, 0], [w - 0.24, 0.012, d - 0.24], 0xc99a55, undefined, { noShadow: true });
      k.box([0, 0.008, 0], [w - 0.32, 0.012, d - 0.32], shade(color, -0.15), undefined, { noShadow: true });
      const n = Math.max(1, Math.floor((w - 0.5) / 0.6));
      for (let i = 0; i < n; i++) k.box([-w / 2 + 0.25 + ((i + 0.5) * (w - 0.5)) / n, 0.01, 0], [0.26, 0.012, 0.26], 0xc99a55, undefined, { turn: 45, noShadow: true });
    },
  },
});
