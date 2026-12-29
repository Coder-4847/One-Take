import type { LoadLook } from '../../world/stageTypes';
import { shade, type Kit } from '../kit';
import { define } from '../partTypes';

const DARK = 0x20272b, STEEL = 0x7f8b8f, YELLOW = 0xe0a828, BLACK = 0x15181a, RED = 0xb8371f, WHITE = 0xd8dcd6, WOOD = 0x8d6a45;

/** Black and yellow edge along x. */
function hazard(k: Kit, w: number, at: [number, number, number], h = 0.12, d = 0.03) {
  const n = Math.max(3, Math.round(w / 0.22));
  for (let i = 0; i < n; i++) k.box([at[0] - w / 2 + ((i + 0.5) * w) / n, at[1], at[2]], [w / n, h, d], i % 2 ? BLACK : YELLOW, 'metal');
}

export const PORT_PARTS = define({
  load: {
    label: 'Swinging load', group: 'Port', size: [[2.4, 1.8, 3.2], [2, 1.5, 2.6], [10, 6, 18]], color: '#b8431f', kinds: { container: 'Container', crates: 'Net full of crates', pipes: 'Bundle of pipes' }, step: 15,
    build: (k, { size: [w, h, l], color, kind }) => {
      k.out.loads.push({ at: k.to([0, 0, 0]), turn: ((k.facing % 360) + 360) % 360, size: [w, h, l], look: kind as LoadLook, color });
      // The lane it comes through, painted on the floor.
      const lane = l * 0.9;
      for (const s of [-1, 1]) {
        const n = Math.round(lane / 0.55);
        for (let i = 0; i < n; i++) k.box([s * (w / 2 + 0.1), 0.004, -lane / 2 + ((i + 0.5) * lane) / n], [0.16, 0.006, lane / n], i % 2 ? BLACK : YELLOW, undefined, { noShadow: true });
        k.box([0, 0.004, s * (lane / 2 - 0.08)], [w + 0.36, 0.006, 0.16], YELLOW, undefined, { noShadow: true });
      }
      for (let z = -lane / 2 + 1.1; z < lane / 2 - 0.6; z += 1.7) for (const s of [-1, 1]) k.box([s * w * 0.17, 0.003, z], [w * 0.42, 0.005, 0.13], shade(YELLOW, -0.3), undefined, { noShadow: true, turn: s * 32 });
    },
  },
  hungbox: {
    label: 'Hanging container', group: 'Port', size: [[5, 2.4, 8], null, [12, 4, 16]], color: '#2c6f77', text: 'HALDEN', kinds: { box: 'Closed', rack: 'Flat rack' }, step: 90,
    build: (k, { size: [w, , l], color, kind, text }) => {
      // Its roof is the floor. The rest hangs below, the cables go up.
      const h = kind === 'rack' ? 0.5 : 2.5;
      k.solid([0, -0.5, 0], [w, 0.5, l]);
      if (kind === 'rack') {
        for (let z = -l / 2 + 0.14; z < l / 2; z += 0.28) k.box([0, -0.07, z], [w - 0.1, 0.07, 0.262], shade(0x6b4f38, (k.random() - 0.5) * 0.26), 'wood');
        for (const s of [-1, 1]) k.box([s * (w / 2 - 0.05), -h, 0], [0.12, h + 0.01, l], color, 'metal');
        for (const s of [-1, 1]) k.box([0, -h, s * (l / 2 - 0.05)], [w, h + 0.01, 0.12], color, 'metal');
        k.box([0, -h, 0], [w - 0.4, 0.3, l - 0.3], shade(color, -0.4), 'metal');
      } else {
        k.box([0, -0.09, 0], [w, 0.05, l], shade(color, -0.1), 'metal');
        for (let z = -l / 2 + 0.3; z < l / 2 - 0.1; z += 0.34) k.box([0, -0.045, z], [w - 0.26, 0.045, 0.19], shade(color, (k.random() - 0.5) * 0.08), 'metal');
        k.box([0, -h, 0], [w - 0.12, h - 0.1, l - 0.12], shade(color, -0.2), 'metal');
        for (const s of [-1, 1]) {
          for (let z = -l / 2 + 0.24; z < l / 2 - 0.1; z += 0.34) k.box([s * (w / 2 - 0.03), -h + 0.12, z], [0.05, h - 0.26, 0.17], color, 'metal');
          for (let x = -w / 2 + 0.24; x < w / 2 - 0.1; x += 0.34) k.box([x, -h + 0.12, s * (l / 2 - 0.03)], [0.17, h - 0.26, 0.05], color, 'metal');
          k.paint(text, [s * (w / 2 + 0.02), -1.2, 0], Math.min(0.9, (l * 0.7) / (text.length * 0.47)), '#d9d2c0', s * 90);
          for (const y of [-h, -0.14]) {
            k.box([s * (w / 2 - 0.04), y, 0], [0.1, 0.14, l], shade(color, -0.34), 'metal');
            k.box([0, y, s * (l / 2 - 0.04)], [w, 0.14, 0.1], shade(color, -0.34), 'metal');
          }
        }
      }
      // A yellow edge, so nobody has to guess where it ends.
      for (const s of [-1, 1]) {
        k.box([s * (w / 2 - 0.09), 0, 0], [0.09, 0.012, l - 0.1], YELLOW, undefined, { noShadow: true });
        k.box([0, 0, s * (l / 2 - 0.09)], [w - 0.1, 0.012, 0.09], YELLOW, undefined, { noShadow: true });
      }
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        const cx = x * (w / 2 - 0.1), cz = z * (l / 2 - 0.1);
        k.box([cx, 0, cz], [0.2, 0.16, 0.2], STEEL, 'metal');
        k.solid([cx, 0, cz], [0.16, 2.2, 0.16], true);
        k.bar([cx, 0.1, cz], [x * w * 0.3, 7, z * l * 0.3], 0.028, 0x2b3236, 'metal', 6);
        k.bar([cx, 0.16, cz], [cx * 0.99, 0.5, cz * 0.99], 0.05, RED, 'metal', 8);
      }
      // The frame it hangs from, with its lamps.
      for (const s of [-1, 1]) {
        k.box([s * w * 0.3, 7, 0], [0.3, 0.34, l * 0.66], YELLOW, 'metal');
        k.box([0, 7, s * l * 0.3], [w * 0.66, 0.34, 0.3], YELLOW, 'metal');
        k.box([0, 6.9, s * l * 0.3], [0.5, 0.1, 0.24], 0xffc070, undefined, { glow: true, noShadow: true });
        k.bar([s * w * 0.2, 7.3, 0], [0, 12, 0], 0.03, 0x2b3236, 'metal', 6);
      }
      k.lamp([0, 6.2, 0], 0xffb060, 46, 13);
    },
  },
  catwalk: {
    label: 'Catwalk', group: 'Port', size: [[1.5, 1, 4], null, [2.4, 1, 6]], step: 90,
    build: (k, { size: [w, , l] }) => {
      k.block([0, -0.2, 0], [w, 0.05, l], 0x59646a, 'metal');
      k.solid([0, -0.16, 0], [w, 0.13, l]);
      for (let z = -l / 2 + 0.08; z < l / 2; z += 0.16) k.box([0, -0.15, z], [w - 0.06, 0.12, 0.03], 0x8b979c, 'metal');
      for (const s of [-1, 1]) k.box([s * (w / 2 - 0.03), -0.2, 0], [0.06, 0.2, l], YELLOW, 'metal');
    },
  },
  forklift: {
    label: 'Forklift', group: 'Port', color: '#e0801e', kinds: { empty: 'Forks down', pallet: 'With a pallet' }, step: 15,
    build: (k, { color, kind }) => {
      k.solid([0, 0, -0.25], [1.15, 1.1, 1.9]);
      k.solid([0, 1.1, -0.35], [1, 1, 1.1], true);
      k.box([0, 0.3, -0.35], [1.04, 0.62, 1.7], color, 'metal');
      k.box([0, 0.35, -1.12], [1.1, 0.8, 0.34], DARK, 'metal');
      k.box([0, 0.92, -0.75], [0.6, 0.1, 0.5], BLACK);
      k.box([0, 0.98, -0.98], [0.56, 0.5, 0.1], BLACK, undefined, { tilt: [-10, 0] });
      k.box([0, 0.92, 0.3], [0.9, 0.42, 0.14], shade(color, -0.2), 'metal', { tilt: [-14, 0] });
      k.bar([0, 1.28, 0.16], [0, 1.1, 0.32], 0.02, DARK);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283, b = ((i + 1) / 10) * 6.283;
        k.bar([Math.sin(a) * 0.17, 1.28 + Math.cos(a) * 0.08, 0.14 - Math.cos(a) * 0.15], [Math.sin(b) * 0.17, 1.28 + Math.cos(b) * 0.08, 0.14 - Math.cos(b) * 0.15], 0.014, BLACK);
      }
      // The cage over the driver.
      for (const x of [-0.46, 0.46]) for (const [z, d] of [[0.38, 0.12], [-1, -0.05]]) k.bar([x, 0.9, z], [x, 2.08, z - d], 0.03, DARK, 'metal');
      for (let i = 0; i < 6; i++) k.box([-0.42 + i * 0.168, 2.06, -0.38], [0.05, 0.04, 1.36], DARK, 'metal');
      for (const x of [-0.48, 0.48]) k.box([x, 2.05, -0.38], [0.06, 0.06, 1.4], DARK, 'metal');
      // Mast, carriage and forks.
      for (const x of [-0.36, 0.36]) {
        k.box([x, 0.12, 0.66], [0.09, 2.1, 0.12], DARK, 'metal');
        k.box([x * 0.8, 0.14, 0.72], [0.05, 1.96, 0.05], STEEL, 'metal');
        k.box([x * 0.72, 0.05, 1.26], [0.12, 0.045, 1.05], STEEL, 'metal');
        k.box([x * 0.72, 0.05, 0.78], [0.12, 0.6, 0.05], STEEL, 'metal');
      }
      for (const y of [0.25, 0.55, 2.16]) k.box([0, y, 0.74], [0.84, 0.09, 0.06], DARK, 'metal');
      for (const x of [-0.5, 0.5]) for (const [z, r] of [[0.32, 0.31], [-0.86, 0.26]]) {
        k.bar([x - 0.11, r, z], [x + 0.11, r, z], r, BLACK, undefined, 16);
        k.bar([x - 0.12, r, z], [x + 0.12, r, z], r * 0.5, 0xb9bcb0, 'metal', 10);
      }
      k.ball([0, 2.2, -0.7], [0.12, 0.14, 0.12], 0xffa020, true);
      for (const x of [-0.34, 0.34]) k.box([x, 1.94, 0.44], [0.16, 0.1, 0.06], 0xfff0c8, undefined, { glow: true, noShadow: true });
      k.lamp([0, 1.7, 1.4], 0xffd8a0, 14, 6);
      if (kind === 'pallet') {
        k.solid([0, 0, 1.4], [1.15, 1.1, 1.1]);
        for (const z of [1, 1.2, 1.4, 1.6, 1.8]) k.box([0, 0.12, z], [1.1, 0.03, 0.14], WOOD, 'wood');
        for (const x of [-0.48, 0, 0.48]) k.box([x, 0.02, 1.4], [0.1, 0.1, 1], shade(WOOD, -0.2), 'wood');
        for (const [x, y, z] of [[-0.28, 0.15, 1.15], [0.28, 0.15, 1.15], [-0.28, 0.15, 1.68], [0.28, 0.15, 1.68], [-0.26, 0.63, 1.4], [0.27, 0.63, 1.4]]) k.box([x, y, z], [0.52, 0.46, 0.48], shade(0xa8845a, (k.random() - 0.5) * 0.2), undefined, { turn: (k.random() - 0.5) * 6 });
      }
    },
  },
  bollard: {
    label: 'Bollard with a rope', group: 'Port', color: '#c9a03a', step: 15,
    build: (k, { color }) => {
      k.pillar([0, 0, 0], 0.3, 0.08, DARK, { surface: 'metal', sides: 14 });
      k.pillar([0, 0.06, 0], 0.19, 0.5, RED, { surface: 'metal', sides: 14, top: 0.16, solid: true });
      k.pillar([0, 0.54, 0], 0.27, 0.12, RED, { surface: 'metal', sides: 14, top: 0.22 });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 12; j++) {
        const a = (j / 12) * 6.283, b = ((j + 1) / 12) * 6.283, r = 0.215, y = 0.16 + i * 0.075;
        k.bar([Math.sin(a) * r, y + i * 0.004, Math.cos(a) * r], [Math.sin(b) * r, y + i * 0.004, Math.cos(b) * r], 0.034, shade(color, (i % 2) * -0.12), undefined, 5);
      }
      // The end lies in a coil beside it.
      for (let j = 0; j < 40; j++) {
        const r = 0.2 + j * 0.007, a = j * 0.52, b = (j + 1) * 0.52, q = r + 0.007;
        k.bar([0.75 + Math.sin(a) * r, 0.035, 0.25 + Math.cos(a) * r], [0.75 + Math.sin(b) * q, 0.035, 0.25 + Math.cos(b) * q], 0.03, shade(color, -0.1 + (j % 3) * 0.06), undefined, 5);
      }
    },
  },
  winch: {
    label: 'Winch', group: 'Port', color: '#3f6a72', step: 15,
    build: (k, { color }) => {
      k.solid([0, 0, 0], [2.1, 0.98, 1.15]);
      k.box([0, 0, 0], [2.1, 0.14, 1.15], DARK, 'metal');
      for (const x of [-0.62, 0.42]) k.bar([x - 0.05, 0.56, 0], [x + 0.05, 0.56, 0], 0.46, color, 'metal', 20);
      k.bar([-0.6, 0.56, 0], [0.4, 0.56, 0], 0.27, 0x5a5f58, 'metal', 16);
      for (let i = 0; i < 15; i++) k.bar([-0.54 + i * 0.064, 0.56, 0], [-0.52 + i * 0.064, 0.56, 0], 0.305, shade(0x6b675c, (i % 2) * -0.25), 'metal', 16);
      k.box([0.78, 0.14, 0], [0.5, 0.66, 0.7], shade(color, -0.2), 'metal');
      for (let i = 0; i < 5; i++) k.box([0.78, 0.24 + i * 0.1, 0.36], [0.4, 0.04, 0.03], BLACK, 'metal');
      k.bar([-0.85, 0.14, 0], [-0.85, 0.6, 0], 0.08, shade(color, -0.2), 'metal');
      k.bar([-0.3, 0.8, 0.12], [-0.34, 0.02, 1.5], 0.022, 0x4a463c, 'metal');
      k.box([1.02, 0.84, -0.3], [0.06, 0.34, 0.06], RED, 'metal', { tilt: [-16, 0] });
      hazard(k, 2.1, [0, 0, 0.59], 0.14, 0.02);
    },
  },
  hatch: {
    label: 'Cargo hatch', group: 'Port', size: [[5, 2.4, 9], [0.5, 0.35, 1], [3.4, 1.8, 7]], color: '#7c2f20', step: 90,
    build: (k, { size: [w, h, d], color }) => {
      k.solid([0, 0, 0], [w, h, d]);
      k.box([0, 0, 0], [w - 0.1, h - 0.06, d - 0.1], shade(color, -0.18), 'metal');
      const n = Math.max(2, Math.round(w / 1.3));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n;
        k.box([x, h - 0.07, 0], [w / n - 0.03, 0.07, d], shade(color, (i % 2) * 0.08), 'metal');
        for (const s of [-1, 1]) k.box([x, 0.02, s * (d / 2 - 0.02)], [0.08, h - 0.1, 0.06], shade(color, -0.3), 'metal');
        k.bar([x - 0.12, h + 0.012, d * 0.3], [x + 0.12, h + 0.012, d * 0.3], 0.014, STEEL, 'metal');
      }
      for (const s of [-1, 1]) k.box([0, h - 0.06, s * (d / 2 - 0.05)], [w - 0.1, 0.066, 0.07], YELLOW, 'metal', { noShadow: true });
    },
  },
  cranefoot: {
    label: 'Foot of a crane', group: 'Port', size: [[1.5, 1.1, 2.4], [6, 3.4, 11], null], color: '#c04a1e', text: 'CRANE 4', step: 90,
    build: (k, { size: [w, h], color, text }) => {
      k.solid([0, 0, 0], [w + 0.3, 1.2, 2.5]);
      k.solid([0, 1.2, 0], [w, h - 1.2, w]);
      // Wheels on their rail, the bogie, then the leg.
      k.box([0, 0, 0], [0.16, 0.06, 4], STEEL, 'metal');
      for (const z of [-0.9, -0.3, 0.3, 0.9]) {
        k.bar([-0.16, 0.32, z], [0.16, 0.32, z], 0.27, 0x4a4f50, 'metal', 16);
        k.bar([-0.2, 0.32, z], [0.2, 0.32, z], 0.1, YELLOW, 'metal', 10);
      }
      for (const s of [-1, 1]) k.box([s * (w / 2 + 0.06), 0.3, 0], [0.12, 0.62, 2.4], shade(color, -0.25), 'metal');
      k.box([0, 0.72, 0], [w + 0.24, 0.5, 2], color, 'metal');
      k.box([0, 1.2, 0], [w, h - 1.2, w], color, 'metal');
      for (const y of [1.7, h * 0.55, h - 0.5]) k.box([0, y, 0], [w + 0.08, 0.1, w + 0.08], shade(color, -0.25), 'metal');
      for (const s of [-1, 1]) hazard(k, w + 0.24, [0, 0.78, s * 1.01], 0.3, 0.03);
      // A ladder up its side.
      for (const x of [-0.2, 0.2]) k.box([x, 0.5, w / 2 + 0.12], [0.04, h - 0.5, 0.04], YELLOW, 'metal');
      for (let y = 0.7; y < h; y += 0.3) k.box([0, y, w / 2 + 0.12], [0.4, 0.03, 0.03], YELLOW, 'metal');
      k.paint(text, [w / 2 + 0.02, 2.5, 0], Math.min(0.42, (w * 0.9) / (text.length * 0.47)), '#f0e6d0', 90);
      k.box([-w / 2 - 0.03, 1.9, 0], [0.06, 0.16, 0.3], 0xff3a20, undefined, { glow: true, noShadow: true });
      k.lamp([0, 3, w / 2 + 1], 0xffa850, 22, 8);
    },
  },
  floodmast: {
    label: 'Floodlight mast', group: 'Port', color: '#ffc070', step: 15,
    build: (k, { color }) => {
      k.pillar([0, 0, 0], 0.13, 5.2, 0x4d585d, { surface: 'metal', sides: 10, top: 0.08, solid: true, slender: true });
      k.box([0, 0, 0], [0.5, 0.24, 0.5], 0x6b6f6c, 'concrete');
      k.box([0, 5.1, 0], [1.6, 0.08, 0.1], 0x4d585d, 'metal');
      for (const x of [-0.55, 0, 0.55]) {
        k.box([x, 4.86, 0.12], [0.42, 0.32, 0.18], DARK, 'metal', { tilt: [30, 0] });
        k.box([x, 4.83, 0.215], [0.36, 0.26, 0.02], color, undefined, { tilt: [30, 0], glow: true, noShadow: true });
      }
      k.shaft([0, 4.7, 0.7], 1.7, 4.6, color, 0.16);
      k.lamp([0, 4.3, 1.4], color, 60, 13);
    },
  },
  reel: {
    label: 'Cable reel', group: 'Port', size: [[1, 0.7, 1.4], [1.4, 0.9, 1.9], null], color: '#1d2224', kinds: { standing: 'Standing', table: 'On its side' }, step: 15,
    build: (k, { size: [w, h], color, kind }) => {
      const r = h / 2;
      if (kind === 'table') {
        k.pillar([0, 0, 0], r, 0.08, WOOD, { surface: 'wood', sides: 18 });
        k.pillar([0, 0.08, 0], r * 0.62, 0.62, color, { sides: 16 });
        k.pillar([0, 0.7, 0], r, 0.08, WOOD, { surface: 'wood', sides: 18 });
        k.solid([0, 0, 0], [r * 1.6, 0.78, r * 1.6]);
        return;
      }
      k.solid([0, 0, 0], [w, h, h * 0.86]);
      for (const s of [-1, 1]) {
        k.bar([s * (w / 2 - 0.07), r, 0], [s * w / 2, r, 0], r, WOOD, 'wood', 22);
        k.bar([s * w / 2, r, 0], [s * (w / 2 + 0.012), r, 0], r * 0.24, DARK, 'metal', 12);
        for (const a of [0, 60, 120]) k.box([s * (w / 2 + 0.008), r - 0.05, 0], [0.012, 0.1, h * 0.86], shade(WOOD, -0.25), 'wood', { tilt: [a, 0] });
      }
      for (let i = 0; i < 9; i++) k.bar([-w / 2 + 0.1 + (i * (w - 0.2)) / 9, r, 0], [-w / 2 + 0.1 + ((i + 1) * (w - 0.2)) / 9 - 0.012, r, 0], r * 0.76, shade(color, (i % 2) * 0.12), undefined, 18);
    },
  },
  liferaft: {
    label: 'Life raft', group: 'Port', color: '#e2e4dc', step: 90,
    build: (k, { color }) => {
      k.solid([0, 0, 0], [1.7, 1, 0.8]);
      for (const x of [-0.5, 0.5]) k.box([x, 0, 0], [0.12, 0.42, 0.76], RED, 'metal');
      k.bar([-0.74, 0.64, 0], [0.74, 0.64, 0], 0.35, color, undefined, 16);
      for (const x of [-0.78, 0.78]) k.ball([x, 0.64, 0], [0.24, 0.66, 0.66], color);
      for (const x of [-0.44, 0, 0.44]) k.bar([x - 0.03, 0.64, 0], [x + 0.03, 0.64, 0], 0.362, x ? DARK : 0xe0641c, undefined, 16);
    },
  },
  lifering: {
    label: 'Lifebuoy', group: 'Port', wall: 1.5, color: '#e0501e', step: 15,
    build: (k, { color }) => {
      k.box([0, -0.42, 0.02], [0.84, 0.84, 0.03], WHITE);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 6.283, b = ((i + 1) / 16) * 6.283;
        k.bar([Math.sin(a) * 0.28, Math.cos(a) * 0.28, 0.1], [Math.sin(b) * 0.28, Math.cos(b) * 0.28, 0.1], 0.065, i % 4 ? color : WHITE, undefined, 7);
      }
    },
  },
  porthole: {
    label: 'Porthole', group: 'Port', wall: 1.7, color: '#7fd0e0', step: 15,
    build: (k, { color }) => {
      k.bar([0, 0, 0], [0, 0, 0.05], 0.31, 0x8a6a30, 'metal', 20);
      k.bar([0, 0, 0.045], [0, 0, 0.06], 0.23, shade(color, -0.45), undefined, 20, true);
      for (let i = 0; i < 8; i++) k.bar([Math.sin(i * 0.785) * 0.27, Math.cos(i * 0.785) * 0.27, 0.05], [Math.sin(i * 0.785) * 0.27, Math.cos(i * 0.785) * 0.27, 0.075], 0.02, 0xc9a24a, 'metal', 6);
    },
  },
  pallets: {
    label: 'Stacked pallets', group: 'Port', size: [[1.2, 0.8, 2.4], [0.9, 0.3, 2], [1, 0.8, 1.6]], color: '#8d6a45', kinds: { empty: 'Empty', sacks: 'Sacks', frozen: 'Frozen boxes' }, step: 15,
    build: (k, { size: [w, h, d], color, kind }) => {
      k.solid([0, 0, 0], [w, h, d]);
      const stack = kind === 'empty' ? h : 0.15;
      for (let y = 0; y < stack - 0.05; y += 0.15) {
        const o = kind === 'empty' ? (k.random() - 0.5) * 0.06 : 0;
        for (const x of [-0.42, 0, 0.42]) k.box([x * w + o, y, 0], [0.1, 0.09, d], shade(color, -0.24), 'wood');
        const n = Math.round(d / 0.2);
        for (let i = 0; i < n; i++) k.box([o, y + 0.09, -d / 2 + ((i + 0.5) * d) / n], [w, 0.03, d / n - 0.045], shade(color, (k.random() - 0.5) * 0.24), 'wood');
      }
      if (kind === 'empty') return;
      const cold = kind === 'frozen', each = cold ? 0.32 : 0.2, rows = Math.max(1, Math.round((h - 0.15) / each)), nx = Math.max(2, Math.round(w / 0.55)), nz = Math.max(2, Math.round(d / 0.55));
      for (let y = 0; y < rows; y++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const at: [number, number, number] = [-w / 2 + ((i + 0.5) * w) / nx, 0.15 + (y * (h - 0.15)) / rows, -d / 2 + ((j + 0.5) * d) / nz];
        if (cold) k.box(at, [w / nx - 0.02, (h - 0.15) / rows - 0.015, d / nz - 0.02], shade(0xb9ccd2, (k.random() - 0.5) * 0.2), undefined, { turn: (k.random() - 0.5) * 3 });
        else k.ball([at[0], at[1] + 0.1, at[2]], [w / nx + 0.02, (h - 0.15) / rows + 0.05, d / nz + 0.02], shade(0xb8a882, (k.random() - 0.5) * 0.2));
      }
      if (cold) k.box([0, h - 0.01, 0], [w * 0.96, 0.03, d * 0.96], 0xe6f2f6);
    },
  },
  icefog: {
    label: 'Cold air', group: 'Port', size: [[2, 1, 5], null, null], step: 90, hangs: 2.4,
    build: (k, { size: [w] }) => {
      k.box([0, 0, 0], [w, 0.46, 0.6], 0xb4c0c4, 'metal');
      for (let x = -w / 2 + 0.45; x < w / 2 - 0.2; x += 0.8) {
        k.bar([x, 0.23, 0.3], [x, 0.23, 0.33], 0.19, DARK, 'metal', 16);
        for (const a of [0, 60, 120]) k.box([x, 0.215, 0.335], [0.34, 0.03, 0.012], STEEL, 'metal', { tilt: [0, a] });
      }
      for (let i = 0; i < w / 0.14; i++) k.bar([-w / 2 + 0.07 + i * 0.14, 0, 0.2], [-w / 2 + 0.07 + i * 0.14, -0.06 - k.random() * 0.2, 0.2], 0.012, 0xe2f2f8, undefined, 4);
      k.steam([0, -1.9, 0.7], w * 0.9, 1.9, 0.34, 0xc8e6f0);
      k.lamp([0, -0.4, 1], 0x9fe4ff, 16, 7);
    },
  },
  conveyor: {
    label: 'Conveyor', group: 'Port', size: [[1, 0.8, 1.4], [0.8, 0.5, 1], [5, 2.4, 12]], color: '#c0a030', kinds: { belt: 'Belt', scanner: 'With a scanner' }, step: 90,
    build: (k, { size: [w, h, l], color, kind }) => {
      k.solid([0, 0, 0], [w, h, l]);
      for (const s of [-1, 1]) {
        k.box([s * (w / 2 - 0.04), h - 0.16, 0], [0.08, 0.18, l], color, 'metal');
        for (let z = -l / 2 + 0.3; z < l / 2; z += 1.4) k.box([s * (w / 2 - 0.06), 0, z], [0.08, h - 0.15, 0.08], DARK, 'metal');
      }
      k.box([0, h - 0.06, 0], [w - 0.16, 0.05, l - 0.1], BLACK);
      for (let z = -l / 2 + 0.2; z < l / 2; z += 0.4) k.box([0, h - 0.008, z], [w - 0.18, 0.008, 0.03], 0x33393b, undefined, { noShadow: true });
      for (const z of [-l / 2 + 0.06, l / 2 - 0.06]) k.bar([-w / 2 + 0.06, h - 0.1, z], [w / 2 - 0.06, h - 0.1, z], 0.075, STEEL, 'metal', 12);
      for (let z = -l / 2 + 0.8; z < l / 2 - 0.4; z += 1.3) if (kind === 'belt' || Math.abs(z) > 1.2) k.box([(k.random() - 0.5) * 0.2, h, z], [0.44, 0.24 + k.random() * 0.2, 0.42], shade(0xa8845a, (k.random() - 0.5) * 0.3), undefined, { turn: k.random() * 40 });
      if (kind !== 'scanner') return;
      k.solid([0, 0, 0], [w + 0.7, h + 1.05, 1.8]);
      k.box([0, 0.06, 0], [w + 0.66, h + 0.98, 1.7], 0xc4ccc8, 'metal');
      for (const s of [-1, 1]) {
        k.box([0, h, s * 0.86], [w - 0.1, 0.72, 0.03], BLACK);
        for (let i = 0; i < 7; i++) k.box([-w / 2 + 0.12 + i * ((w - 0.24) / 6), h + 0.02, s * 0.885], [0.1, 0.68, 0.02], 0x3a3f42);
        k.box([0, h + 0.82, s * 0.87], [w * 0.8, 0.08, 0.02], 0xff5a2a, undefined, { glow: true, noShadow: true });
      }
      k.screen([w / 2 + 0.36, h + 0.55, 0], 0.7, 0.42, 1, 90);
      k.screen([-w / 2 - 0.36, h + 0.55, 0], 0.7, 0.42, 3, -90);
      k.lamp([0, h + 1.4, 1.3], 0xff8a4a, 12, 5);
    },
  },
  machinedock: {
    label: 'Machine in its dock', group: 'Port', color: '#ff5a2a', kinds: { asleep: 'Asleep', empty: 'Empty' }, step: 15,
    build: (k, { color, kind }) => {
      const pale = 0xc4ccd0, frame = 0x2b3238;
      k.solid([0, 0, -0.1], [1, 2.4, 0.8]);
      k.box([0, 0, -0.05], [1.05, 0.14, 0.95], DARK, 'metal');
      k.box([0, 0.14, -0.42], [0.98, 2.24, 0.16], frame, 'metal');
      for (const s of [-1, 1]) {
        k.box([s * 0.48, 0.14, -0.12], [0.07, 2.24, 0.62], 0x39434a, 'metal');
        k.box([s * 0.43, 0.3, 0.17], [0.03, 1.9, 0.03], color, undefined, { glow: true, noShadow: true });
        k.box([s * 0.28, 0.6 + (s + 1) * 0.12, -0.33], [0.1, 0.5, 0.03], 0x4d5a62, 'metal');
      }
      k.box([0, 2.3, -0.12], [1.02, 0.14, 0.72], 0x39434a, 'metal');
      k.box([0, 2.33, 0.25], [0.7, 0.05, 0.02], color, undefined, { glow: true, noShadow: true });
      k.lamp([0, 1.5, 0.8], color, 9, 4);
      if (kind !== 'asleep') return;
      // It stands with its head down and its arms at its sides.
      for (const s of [-1, 1]) {
        k.bar([s * 0.1, 0.14, 0], [s * 0.1, 0.98, -0.03], 0.065, frame, 'metal', 8);
        k.box([s * 0.1, 0.58, 0.02], [0.14, 0.34, 0.14], pale, 'metal');
        k.box([s * 0.1, 0.24, 0.02], [0.12, 0.28, 0.13], pale, 'metal');
        k.box([s * 0.1, 0.14, 0.06], [0.12, 0.08, 0.27], pale, 'metal');
        k.bar([s * 0.25, 1.42, -0.04], [s * 0.29, 0.82, 0.02], 0.045, frame, 'metal', 8);
        k.ball([s * 0.25, 1.42, -0.04], [0.17, 0.17, 0.17], pale);
        k.box([s * 0.285, 0.86, 0.01], [0.1, 0.27, 0.1], pale, 'metal');
      }
      k.box([0, 0.94, -0.03], [0.3, 0.18, 0.2], pale, 'metal');
      k.box([0, 1.1, -0.03], [0.2, 0.12, 0.16], frame, 'metal');
      k.box([0, 1.2, -0.03], [0.34, 0.3, 0.24], pale, 'metal');
      k.box([0, 1.32, 0.092], [0.06, 0.06, 0.012], shade(color, -0.3), undefined, { glow: true, noShadow: true });
      k.ball([0, 1.66, 0.03], [0.17, 0.25, 0.21], pale);
      k.box([0, 1.62, 0.115], [0.13, 0.025, 0.03], shade(color, -0.55), undefined, { glow: true, noShadow: true });
    },
  },
  archive: {
    label: 'Halden archive', group: 'Port', size: [[3, 1.6, 6], [2.3, 1.9, 2.8], null], color: '#58d2e6', kinds: { servers: 'Servers', master: 'The master recording' }, step: 90,
    build: (k, { size: [w, h], color, kind }) => {
      k.solid([0, 0, 0], [w, h, 0.72]);
      k.box([0, 0, -0.03], [w, h, 0.66], DARK, 'metal');
      const n = Math.max(2, Math.round(w / 0.72)), mid = kind === 'master' ? Math.floor(n / 2) : -1;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n, wide = w / n - 0.06;
        if (i === mid) continue;
        k.box([x, 0.08, 0.3], [wide, h - 0.16, 0.05], BLACK, 'metal');
        for (let y = 0.2; y < h - 0.2; y += 0.15) {
          k.box([x, y, 0.33], [wide - 0.06, 0.1, 0.02], 0x39434a, 'metal');
          for (let j = 0; j < 4; j++) if (k.random() < 0.6) k.box([x - wide * 0.38 + j * 0.06, y + 0.04, 0.343], [0.025, 0.02, 0.006], k.random() < 0.75 ? color : 0xff8a3a, undefined, { glow: true, noShadow: true });
        }
      }
      if (kind === 'master') {
        const x = -w / 2 + ((mid + 0.5) * w) / n;
        k.box([x, 0.05, 0.3], [w / n - 0.02, h - 0.1, 0.12], 0x39434a, 'metal');
        k.screen([x, h * 0.66, 0.37], w / n - 0.12, 0.5, 0);
        // Two reels, because somebody at Halden does not trust anything else.
        for (const s of [-1, 1]) {
          k.bar([x + s * 0.16, h * 0.34, 0.36], [x + s * 0.16, h * 0.34, 0.39], 0.145, 0xb9c2c4, 'metal', 18);
          k.bar([x + s * 0.16, h * 0.34, 0.385], [x + s * 0.16, h * 0.34, 0.4], 0.05, 0xff5a2a, undefined, 10, true);
        }
      }
      k.lamp([0, 1.5, 1.1], color, 14, 5);
    },
  },
  shiptable: {
    label: 'Canteen table', group: 'Port', size: [[2.2, 1.4, 3.6], null, null], color: '#5f8a86', step: 15,
    build: (k, { size: [w], color }) => {
      k.breaks('table', [0, 0, 0], color, [w, 0.76, 0.8]);
      for (const s of [-1, 1]) {
        k.block([0, 0.42, s * 0.72], [w, 0.05, 0.28], shade(color, -0.2), 'wood', { slender: true });
        for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) k.box([x, 0, s * 0.72], [0.05, 0.42, 0.24], DARK, 'metal');
      }
    },
  },
});
