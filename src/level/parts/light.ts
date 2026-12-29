import { shade } from '../kit';
import { define } from '../partTypes';

const DARK = 0x2b3236;
const number = (hue: string) => parseInt(hue.slice(1), 16);

export const LIGHT_PARTS = define({
  neon: {
    label: 'Neon sign', group: 'Light', size: [null, [0.6, 0.25, 2.4], null], color: '#ff3d6e', kinds: { steady: 'Steady', flicker: 'Flickers' }, text: 'OPEN', wall: 2.7, step: 15,
    build: (k, { size: [, h], color, kind, text }) => {
      const hue = `#${color.toString(16).padStart(6, '0')}`, w = text.length * h * 0.47;
      k.sign(text, [0, 0, 0.12], h, hue, kind === 'flicker' ? 0.4 : undefined);
      // The board and the brackets it hangs on.
      k.box([0, -h * 0.72, 0.02], [w + h * 0.5, h * 1.44, 0.05], 0x15181b, 'metal');
      for (const x of [-w * 0.4, w * 0.4]) k.box([x, h * 0.72, 0.03], [0.05, 0.16, 0.08], DARK, 'metal');
      k.lamp([0, 0, 0.9], number(hue), 11 + h * 7, 6 + h * 2);
    },
  },
  lantern: {
    label: 'Paper lantern', group: 'Light', color: '#ff5a24', kinds: { one: 'One', row: 'A row of five' }, hangs: 3.4, step: 15,
    build: (k, { color, kind }) => {
      const n = kind === 'row' ? 5 : 1;
      if (n > 1) k.bar([-2.6, 0, 0], [2.6, 0, 0], 0.01, 0x0c0c0e);
      for (let i = 0; i < n; i++) k.hang([(i - (n - 1) / 2) * 1.1, 0, 0], 0.55, 'lantern', color);
      k.lamp([0, -0.7, 0], shade(color, 0.3), n > 1 ? 14 : 7, n > 1 ? 7 : 5);
    },
  },
  shade: {
    label: 'Hanging lamp', group: 'Light', color: '#ffc583', hangs: 3.4, step: 15,
    build: (k, { color }) => {
      k.hang([0, 0, 0], 1.1, 'shade', color);
      k.shaft([0, -1.2, 0], 1, 2.1, color, 0.2);
      k.lamp([0, -1.35, 0], color, 13, 6.5);
    },
  },
  tube: {
    label: 'Strip light', group: 'Light', size: [[1.5, 0.6, 3], null, null], color: '#dff2ff', hangs: 3.2, step: 15,
    build: (k, { size: [w], color }) => {
      k.box([0, 0, 0], [w, 0.08, 0.2], 0x59646a, 'metal');
      for (const z of [-0.05, 0.05]) k.bar([-w / 2 + 0.05, -0.02, z], [w / 2 - 0.05, -0.02, z], 0.02, color, undefined, 6, true);
      for (const x of [-w / 3, w / 3]) k.bar([x, 0.08, 0], [x, 0.8, 0], 0.008, DARK);
      k.lamp([0, -0.35, 0], color, 12, 7.5);
    },
  },
  walllamp: {
    label: 'Wall lamp', group: 'Light', color: '#ffb871', wall: 2.3, step: 15,
    build: (k, { color }) => {
      k.box([0, -0.06, 0.03], [0.12, 0.2, 0.06], DARK, 'metal');
      k.bar([0, 0.08, 0.05], [0, 0.14, 0.24], 0.014, DARK, 'metal');
      k.pillar([0, 0.06, 0.25], 0.15, 0.1, 0x3d5a58, { sides: 12, top: 0.05, surface: 'metal' });
      k.ball([0, -0.03, 0.25], [0.12, 0.12, 0.12], shade(color, 0.4), true);
      k.shaft([0, 0.02, 0.25], 0.7, 1.9, color, 0.12);
      k.lamp([0, -0.1, 0.5], color, 9, 6);
    },
  },
  streetlamp: {
    label: 'Street lamp', group: 'Light', color: '#ffb46a', step: 15,
    build: (k, { color }) => {
      k.block([0, 0, 0], [0.16, 3.9, 0.16], 0x2f3b40, 'metal', { slender: true });
      k.box([0, 0, 0], [0.34, 0.5, 0.34], 0x283236, 'metal');
      k.bar([0, 3.8, 0], [0, 4.1, 0.9], 0.045, 0x2f3b40, 'metal', 8);
      k.box([0, 4.02, 1.05], [0.26, 0.1, 0.6], 0x2f3b40, 'metal');
      k.box([0, 4, 1.05], [0.2, 0.025, 0.5], color, undefined, { glow: true, noShadow: true });
      k.shaft([0, 3.98, 1.05], 1.5, 3.8, color, 0.13);
      k.lamp([0, 3.6, 1.05], color, 26, 9);
      k.poster([0, 1.55, 0.09], 0.28, 0.05);
    },
  },
  worklight: {
    label: 'Work light', group: 'Light', color: '#fff0d0', step: 15,
    build: (k, { color }) => {
      for (const a of [0, 120, 240]) k.bar([0, 1.1, 0], [Math.sin((a * Math.PI) / 180) * 0.5, 0, Math.cos((a * Math.PI) / 180) * 0.5], 0.018, 0xb98a2c, 'metal');
      k.solid([0, 0, 0], [0.24, 1.7, 0.24], true);
      k.bar([0, 1, 0], [0, 1.7, 0], 0.02, DARK, 'metal');
      k.bar([-0.42, 1.68, 0], [0.42, 1.68, 0], 0.02, DARK, 'metal');
      for (const x of [-0.26, 0.26]) {
        k.box([x, 1.56, 0.06], [0.36, 0.28, 0.14], 0xb98a2c, 'metal', { tilt: [8, 0] });
        k.box([x, 1.585, 0.135], [0.3, 0.22, 0.015], color, undefined, { tilt: [8, 0], glow: true, noShadow: true });
      }
      k.lamp([0, 1.7, 1], color, 22, 9);
    },
  },
  firebarrel: {
    label: 'Fire barrel', group: 'Light',
    build: (k) => {
      k.pillar([0, 0, 0], 0.3, 0.86, 0x5a3a2a, { sides: 16, surface: 'metal', solid: true });
      k.hot([0, 0, 0], [0.42, 0.42], 0.9);
      for (const y of [0.02, 0.29, 0.57, 0.83]) k.pillar([0, y, 0], 0.315, 0.035, 0x3a2a24, { sides: 16, surface: 'metal' });
      for (const a of [0.4, 2, 3.6, 5.2]) k.box([Math.sin(a) * 0.3, 0.38, Math.cos(a) * 0.3], [0.07, 0.07, 0.03], 0xff6a1c, undefined, { glow: true, noShadow: true, turn: (a * 180) / Math.PI });
      k.pillar([0, 0.8, 0], 0.26, 0.05, 0xff5a14, { sides: 12, glow: true });
      k.fire([0, 0.82, 0], 0.27, 0.85);
      k.steam([0, 1.3, 0], 1.1, 2.4, 0.22, 0x8a7a70);
      k.lamp([0, 1.35, 0], 0xff8a35, 20, 8);
    },
  },
});
