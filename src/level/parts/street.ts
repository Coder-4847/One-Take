import { shade } from '../kit';
import { define } from '../partTypes';

const STEEL = 0x707b80, DARK = 0x2b3236, WOOD = 0x6b4a32, RUBBER = 0x17191b;
const FRUIT = [0xc2452c, 0xd9a13a, 0x5d8a45, 0xe0d3b4, 0x8c3b2a, 0x3b7d86];

export const STREET_PARTS = define({
  stall: {
    label: 'Market stall', group: 'Street', size: [[2.6, 1.8, 5], null, null], color: '#b0342a', kinds: { fruit: 'Fruit', food: 'Hot food', goods: 'Goods' }, step: 15,
    build: (k, { size: [w], color, kind }) => {
      const d = 1.4;
      k.solid([0, 0, 0.3], [w, 0.96, 0.7]);
      for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2 - 0.1]) k.block([x, 0, z], [0.07, z > 0 ? 2.2 : 2.5, 0.07], 0x2c2a2a, 'metal', { slender: true });
      // Boards at the front, a shelf behind.
      const n = Math.round(w / 0.32);
      for (let i = 0; i < n; i++) k.box([-w / 2 + ((i + 0.5) * w) / n, 0.04, 0.62], [w / n - 0.015, 0.86, 0.04], shade(WOOD, (k.random() - 0.5) * 0.2), 'wood');
      k.box([0, 0.9, 0.3], [w + 0.1, 0.06, 0.76], 0x8a6a48, 'wood');
      k.box([0, 0.35, 0.2], [w - 0.1, 0.03, 0.5], WOOD, 'wood');
      const stripes = Math.max(5, Math.round(w / 0.38));
      for (let i = 0; i < stripes; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / stripes, c = i % 2 ? 0xd9cbb0 : color;
        k.box([x, 2.32, 0.1], [w / stripes + 0.02, 0.03, d + 0.9], c, undefined, { tilt: [12, 0] });
        k.box([x, 1.98, d / 2 + 0.52], [w / stripes + 0.01, 0.2 + (i % 2) * 0.03, 0.02], c);
      }
      if (kind === 'food') {
        k.item('pot', [-w * 0.24, 0.96, 0.24], 90);
        k.hot([w * 0.18, 0, 0.24], [w * 0.38, 0.6], 1.05);
        k.steam([-w * 0.24, 1.25, 0.24], 0.9, 1.6, 0.42, 0xffe0bd);
        k.box([w * 0.18, 0.96, 0.24], [w * 0.38, 0.1, 0.44], DARK, 'metal');
        k.box([w * 0.18, 1.055, 0.24], [w * 0.36, 0.012, 0.4], 0xff5a1c, undefined, { glow: true, noShadow: true });
        for (let i = 0; i < 6; i++) k.bar([w * 0.02 + i * 0.09, 1.1, 0.06], [w * 0.02 + i * 0.09, 1.1, 0.44], 0.022, k.pick([0x8c4a2a, 0xa6602c]), undefined, 5);
        k.steam([w * 0.18, 1.1, 0.24], 0.8, 1.3, 0.3, 0xffd0a0);
      } else for (let x = -w / 2 + 0.24, i = 0; x < w / 2 - 0.1; x += 0.46, i++) for (const z of [0.12, 0.46]) {
        if (kind === 'goods') {
          k.box([x, 0.96, z], [0.3, 0.1 + k.random() * 0.2, 0.24], k.pick([0x3c4a50, 0xc99a45, 0x8c2f56, 0x2c6f77, 0xb9b3a4]), undefined, { turn: (k.random() - 0.5) * 16 });
          continue;
        }
        const c = FRUIT[(i * 2 + (z > 0.3 ? 1 : 0)) % FRUIT.length];
        k.box([x, 0.96, z], [0.42, 0.08, 0.3], 0x9c7444, 'wood', { tilt: [8, 0] });
        for (let f = 0; f < 7; f++) k.ball([x - 0.14 + (f % 4) * 0.095, 1.01 + (f > 3 ? 0.06 : 0), z - 0.06 + (f > 3 ? 0.03 : (f % 2) * 0.1)], [0.1, 0.095, 0.1], shade(c, (k.random() - 0.5) * 0.2));
      }
      for (let i = 0; i < 2; i++) k.box([(k.random() - 0.5) * w * 0.7, 0, -0.35], [0.5, 0.34, 0.4], k.pick([0x8a6b45, 0x4a5c66, 0x9a4a2a]), 'wood', { turn: k.random() * 20 });
      k.bar([0, 2.36, 0.25], [0, 2.02, 0.25], 0.008, RUBBER);
      k.ball([0, 1.9, 0.25], [0.15, 0.16, 0.15], 0xffc27a, true);
      k.lamp([0, 1.9, 0.75], 0xffa552, 11, 6);
    },
  },
  dumpster: {
    label: 'Dumpster', group: 'Street', color: '#2f5b45', step: 15,
    build: (k, { color }) => {
      k.solid([0, 0, 0], [1.9, 1.2, 1]);
      k.box([0, 0.14, 0], [1.8, 0.9, 0.92], color, 'metal');
      k.box([0, 1.02, 0], [1.94, 0.08, 1.04], shade(color, -0.2), 'metal');
      for (const x of [-0.72, -0.24, 0.24, 0.72]) k.box([x, 0.16, 0.47], [0.07, 0.86, 0.05], shade(color, -0.16), 'metal');
      k.box([-0.47, 1.09, -0.02], [0.92, 0.05, 1], shade(color, -0.45), undefined, { tilt: [3, 0] });
      k.box([0.47, 1.2, -0.12], [0.92, 0.05, 0.98], shade(color, -0.45), undefined, { tilt: [17, 0] });
      for (const x of [-0.92, 0.92]) k.box([x, 0.72, 0], [0.12, 0.1, 0.6], DARK, 'metal');
      for (const x of [-0.75, 0.75]) for (const z of [-0.36, 0.36]) k.bar([x - 0.04, 0.08, z], [x + 0.04, 0.08, z], 0.08, RUBBER, undefined, 10);
      k.ball([0.5, 1.02, 0.18], [0.55, 0.34, 0.5], 0x1e2226);
      k.ball([1.24, 0, 0.12], [0.6, 0.5, 0.54], 0x23272c);
      k.poster([-0.3, 0.62, 0.505], 0.3, -0.06);
    },
  },
  crates: {
    label: 'Crates', group: 'Street', size: [[1.2, 0.6, 3], [0.8, 0.4, 2], [0.8, 0.5, 2]], color: '#8d6a45', kinds: { wood: 'Wood', bottle: 'Bottle crates' }, step: 15,
    build: (k, { size: [w, h, d], color, kind }) => {
      k.solid([0, 0, 0], [w, h, d]);
      if (kind === 'bottle') {
        const rows = Math.max(1, Math.round(h / 0.32)), cols = Math.max(1, Math.round(w / 0.5)), deep = Math.max(1, Math.round(d / 0.4));
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) for (let z = 0; z < deep; z++) {
          const c = k.pick([0xa62c20, 0x2b5f86, 0xc99a3c, 0x2f6b4a]), cw = w / cols, cd = d / deep, ch = h / rows;
          const at: [number, number, number] = [-w / 2 + (x + 0.5) * cw + (k.random() - 0.5) * 0.03, y * ch, -d / 2 + (z + 0.5) * cd];
          k.box(at, [cw - 0.02, ch - 0.015, cd - 0.02], c);
          k.box([at[0], at[1] + ch * 0.55, at[2]], [cw * 0.5, ch * 0.2, cd - 0.005], 0x15171a);
          if (y === rows - 1) for (let b = 0; b < 4; b++) k.pillar([at[0] - cw * 0.3 + b * cw * 0.2, at[1] + ch - 0.05, at[2] + (b % 2 ? 0.07 : -0.07)], 0.03, 0.1, k.pick([0x4f8a5c, 0x8a4a24]), { sides: 6, top: 0.014 });
        }
        return;
      }
      k.box([0, 0, 0], [w - 0.06, h - 0.02, d - 0.06], shade(color, -0.25), 'wood');
      for (const s of [-1, 1]) {
        for (const y of [0, h - 0.1]) {
          k.box([0, y, s * (d / 2 - 0.02)], [w, 0.1, 0.04], color, 'wood');
          k.box([s * (w / 2 - 0.02), y, 0], [0.04, 0.1, d], color, 'wood');
        }
        for (const x of [-1, 1]) k.box([x * (w / 2 - 0.05), 0, s * (d / 2 - 0.02)], [0.1, h, 0.045], shade(color, 0.08), 'wood');
        k.bar([-w / 2 + 0.08, 0.1, s * (d / 2 - 0.02)], [w / 2 - 0.08, h - 0.1, s * (d / 2 - 0.02)], 0.025, color, 'wood', 4);
      }
      for (let x = -w / 2 + 0.08; x < w / 2; x += 0.17) k.box([x, h - 0.02, 0], [0.15, 0.025, d], shade(color, (k.random() - 0.3) * 0.2), 'wood');
    },
  },
  carton: {
    label: 'Boxes (loose)', group: 'Street', kinds: { one: 'One', stack: 'Stack' },
    build: (k, { kind }) => {
      k.loose('carton', [0, 0, 0], [0.6, 0.45, 0.55], 0);
      if (kind !== 'stack') return;
      k.loose('carton', [0.66, 0, 0.05], [0.55, 0.4, 0.5], 12);
      k.loose('carton', [0.28, 0.455, 0.02], [0.5, 0.36, 0.5], -9);
    },
  },
  barrel: {
    label: 'Barrels', group: 'Street', color: '#2f6f73', kinds: { one: 'One', three: 'Three' },
    build: (k, { color, kind }) => {
      const spots = kind === 'three' ? [[0, -0.32], [-0.34, 0.24], [0.33, 0.27]] : [[0, 0]];
      for (const [i, [x, z]] of spots.entries()) {
        const c = i === 1 ? shade(color, -0.25) : i === 2 ? 0x9a4a2a : color;
        k.pillar([x, 0, z], 0.3, 0.88, c, { sides: 16, surface: 'metal', solid: true });
        for (const y of [0.02, 0.29, 0.57, 0.84]) k.pillar([x, y, z], 0.315, 0.035, shade(c, -0.2), { sides: 16, surface: 'metal' });
        k.pillar([x + 0.12, 0.87, z + 0.08], 0.035, 0.025, 0xaab4b8, { sides: 8 });
      }
    },
  },
  bags: {
    label: 'Rubbish bags', group: 'Street',
    build: (k) => {
      k.solid([0, 0, 0], [1.1, 0.32, 0.6]);
      for (const [x, y, z, s] of [[-0.36, 0, 0.02, 0.62], [0.3, 0, 0.08, 0.7], [0.02, 0, -0.22, 0.56], [0, 0.34, -0.02, 0.5]]) {
        const c = k.pick([0x1e2226, 0x262b31, 0x2b3a44]);
        k.ball([x, y - 0.02, z], [s, s * 0.78, s * 0.86], c);
        k.pillar([x, y + s * 0.7, z], 0.07, 0.1, shade(c, 0.1), { sides: 6, top: 0.03 });
      }
    },
  },
  vending: {
    label: 'Vending machine', group: 'Street', color: '#b33324', step: 15,
    build: (k, { color }) => {
      k.solid([0, 0, 0], [1.05, 1.9, 0.78]);
      k.box([0, 0.06, -0.02], [1.05, 1.84, 0.72], color, 'metal');
      k.box([-0.1, 0.72, 0.345], [0.72, 1.02, 0.02], 0xb9e6ea, undefined, { glow: true, noShadow: true });
      for (let r = 0; r < 3; r++) {
        k.box([-0.1, 0.75 + r * 0.33, 0.37], [0.74, 0.03, 0.05], 0x20262a);
        for (let i = 0; i < 7; i++) k.pillar([-0.4 + i * 0.1, 0.78 + r * 0.33, 0.385], 0.034, 0.17 + (r === 0 ? 0.05 : 0), k.pick([0xb33324, 0x2f7d8a, 0xd9a13a, 0x3d7a4a, 0x8c2f56]), { sides: 7 });
      }
      k.box([-0.1, 1.76, 0.36], [0.76, 0.1, 0.03], 0xffe6b0, undefined, { glow: true, noShadow: true });
      k.box([0.39, 0.95, 0.35], [0.2, 0.44, 0.04], 0x24282a, 'metal');
      k.box([0.39, 1.2, 0.375], [0.12, 0.07, 0.01], 0x7dffb0, undefined, { glow: true, noShadow: true });
      k.box([-0.08, 0.26, 0.35], [0.7, 0.22, 0.03], 0x15181a);
      k.box([0, 0, 0], [1, 0.08, 0.66], RUBBER);
      k.lamp([-0.1, 1.2, 0.95], 0xa8e8f0, 7, 5);
    },
  },
  aircon: {
    label: 'Air conditioner', group: 'Street', color: '#8b9294', wall: 2.6, step: 15,
    build: (k, { color }) => {
      k.box([0, 0, 0.24], [0.84, 0.56, 0.34], color, 'metal');
      k.bar([-0.14, 0.28, 0.4], [-0.14, 0.28, 0.42], 0.22, 0x1c2124, undefined, 16);
      for (let i = 0; i < 4; i++) k.box([-0.14, 0.28, 0.425], [0.4, 0.012, 0.01], 0x59636a, undefined, { tilt: [0, i * 45] });
      for (let i = 0; i < 5; i++) k.box([0.27, 0.14 + i * 0.07, 0.415], [0.2, 0.02, 0.012], 0x3a4347);
      for (const x of [-0.3, 0.3]) k.box([x, -0.05, 0.2], [0.05, 0.05, 0.42], DARK, 'metal');
      k.bar([0.36, 0, 0.12], [0.36, -1.5, 0.04], 0.018, 0x3a4347);
    },
  },
  planter: {
    label: 'Plants', group: 'Street', size: [[1.2, 0.5, 5], null, null], color: '#9c5232', step: 15,
    build: (k, { size: [w], color }) => {
      k.solid([0, 0, 0], [w, 0.42, 0.42]);
      k.box([0, 0, 0], [w, 0.36, 0.4], color, 'concrete');
      k.box([0, 0.34, 0], [w + 0.05, 0.06, 0.45], shade(color, 0.1), 'concrete');
      for (let x = -w / 2 + 0.15; x < w / 2 - 0.05; x += 0.17) {
        const s = 0.24 + k.random() * 0.22, green = k.pick([0x3f5f34, 0x55713c, 0x2f4d33, 0x486b45]);
        k.ball([x, 0.36, (k.random() - 0.5) * 0.12], [s, s * (0.9 + k.random() * 0.9), s], green);
        for (let l = 0; l < 3; l++) k.bar([x, 0.4, 0], [x + (k.random() - 0.5) * 0.4, 0.72 + k.random() * 0.45, (k.random() - 0.5) * 0.36], 0.012, shade(green, 0.12), undefined, 3);
      }
    },
  },
  scooter: {
    label: 'Scooter', group: 'Street', color: '#2c6f77', step: 15,
    build: (k, { color }) => {
      k.solid([0, 0, 0], [0.5, 0.8, 1.6]);
      for (const z of [-0.56, 0.58]) {
        k.bar([-0.055, 0.23, z], [0.055, 0.23, z], 0.23, RUBBER, undefined, 14);
        k.bar([-0.065, 0.23, z], [0.065, 0.23, z], 0.11, 0xaab4b8, 'metal', 10);
      }
      k.box([0, 0.24, 0.08], [0.32, 0.07, 0.6], shade(color, -0.3));
      k.box([0, 0.26, -0.46], [0.36, 0.4, 0.66], color);
      k.box([0, 0.66, -0.42], [0.32, 0.12, 0.74], 0x201f22);
      k.box([0, 0.28, 0.4], [0.4, 0.62, 0.07], color, undefined, { tilt: [-18, 0] });
      k.bar([0, 0.3, 0.56], [0, 1.02, 0.34], 0.03, 0x8b979c, 'metal');
      k.box([0, 0.42, 0.58], [0.2, 0.07, 0.34], color);
      k.bar([-0.32, 1.02, 0.3], [0.32, 1.02, 0.3], 0.018, 0x8b979c, 'metal');
      for (const x of [-0.32, 0.32]) k.bar([x, 1.02, 0.3], [x * 0.7, 1.02, 0.3], 0.026, RUBBER);
      for (const x of [-0.26, 0.26]) {
        k.bar([x, 1.02, 0.32], [x * 1.25, 1.22, 0.3], 0.008, 0x8b979c);
        k.ball([x * 1.25, 1.19, 0.3], [0.12, 0.08, 0.03], 0x3a4347);
      }
      k.box([0, 0.9, 0.35], [0.2, 0.16, 0.12], color);
      k.ball([0, 0.92, 0.38], [0.13, 0.13, 0.08], 0xfff0c8, true);
      k.box([0, 0.55, -0.8], [0.16, 0.07, 0.03], 0xff3a1c, undefined, { glow: true });
      k.box([0, 0.78, -0.74], [0.4, 0.34, 0.36], shade(color, -0.4));
    },
  },
  awning: {
    label: 'Awning', group: 'Street', size: [[2.6, 1, 8], null, [1.2, 0.6, 2.4]], color: '#2c6f77', wall: 2.5, step: 15,
    build: (k, { size: [w, , d], color }) => {
      const n = Math.max(3, Math.round(w / 0.36));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n, c = i % 2 ? 0xd9cbb0 : color;
        k.box([x, 0.16, d / 2], [w / n + 0.01, 0.03, d * 1.06], c, undefined, { tilt: [19, 0] });
        k.box([x, -0.24 - (i % 2) * 0.03, d + 0.01], [w / n, 0.22 + (i % 2) * 0.03, 0.02], c);
      }
      for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) {
        k.bar([x, -0.05, d], [x, 0.36, 0], 0.018, DARK, 'metal');
        k.bar([x, -0.05, d], [x, -0.45, 0], 0.018, DARK, 'metal');
      }
    },
  },
  pipes: {
    label: 'Pipes', group: 'Street', size: [[1, 0.3, 14], [3, 0.6, 9], null], color: '#7a4b34', kinds: { up: 'Upright', along: 'Along the wall' }, wall: 0, step: 15,
    build: (k, { size: [w, h], color, kind }) => {
      if (kind === 'along') {
        for (const [i, y] of [2.2, 2.42, 2.58].entries()) k.bar([-w / 2, y, 0.14], [w / 2, y, 0.14], [0.08, 0.05, 0.035][i], [color, STEEL, 0x3e6058][i], 'metal', 9);
        for (let x = -w / 2 + 0.3; x < w / 2; x += 1.4) k.box([x, 2.08, 0.1], [0.05, 0.62, 0.2], DARK, 'metal');
        return;
      }
      const n = Math.max(1, Math.round(w / 0.24));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n, r = [0.07, 0.045, 0.055][i % 3], c = [color, STEEL, 0x3e6058][i % 3];
        k.bar([x, 0, 0.12], [x, h, 0.12], r, c, 'metal', 9);
        k.bar([x, h * 0.5 - 0.05, 0.12], [x, h * 0.5 + 0.05, 0.12], r * 1.4, shade(c, -0.25), 'metal', 9);
      }
      for (let y = 0.5; y < h; y += 1.3) k.box([0, y, 0.05], [w, 0.05, 0.1], DARK, 'metal');
      if (w > 0.6) {
        k.bar([-w * 0.3, 1.15, 0.12], [-w * 0.3, 1.15, 0.3], 0.02, DARK, 'metal');
        k.bar([-w * 0.3, 1.15, 0.29], [-w * 0.3, 1.15, 0.31], 0.11, 0xa62c20, 'metal', 10);
      }
    },
  },
  poster: {
    label: 'Posters', group: 'Street', kinds: { few: 'A few', one: 'One' }, wall: 1.7, step: 15,
    build: (k, { kind }) => {
      k.poster([0, 0, 0.012], 0.56, (k.random() - 0.5) * 0.08);
      if (kind === 'one') return;
      k.poster([0.58, 0.1, 0.014], 0.44, (k.random() - 0.5) * 0.1);
      k.poster([-0.5, -0.14, 0.016], 0.4, (k.random() - 0.5) * 0.1);
      k.poster([0.24, -0.5, 0.018], 0.36, (k.random() - 0.5) * 0.12);
    },
  },
  grate: {
    label: 'Steaming grate', group: 'Street', step: 15,
    build: (k) => {
      k.box([0, 0, 0], [0.9, 0.012, 0.6], 0x15181a, undefined, { noShadow: true });
      for (let x = -0.4; x <= 0.41; x += 0.08) k.box([x, 0.004, 0], [0.03, 0.018, 0.58], 0x4b565c, 'metal', { noShadow: true });
      k.steam([0, 0, 0], 1.7, 2.8, 0.42, 0xc9bcc4);
    },
  },
});
