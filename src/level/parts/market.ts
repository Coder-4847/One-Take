import type { WeaponKind } from '../../combat/weapons';
import { shade } from '../kit';
import { define } from '../partTypes';

const STEEL = 0x707b80, DARK = 0x2b3236, WOOD = 0x6b3d26, BRASS = 0xb08a45;

/** What the first chapter needed: a fish market, a freight yard and a collector's house. */
export const MARKET_PARTS = define({
  icetable: {
    label: 'Fish on ice', group: 'Street', size: [[2.6, 1.4, 6], null, null], step: 15,
    build: (k, { size: [w] }) => {
      k.solid([0, 0, 0], [w, 0.9, 1.1]);
      for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) for (const z of [-0.45, 0.45]) k.box([x, 0, z], [0.07, 0.72, 0.07], DARK, 'metal');
      k.box([0, 0.7, 0], [w, 0.2, 1.1], STEEL, 'metal');
      k.box([0, 0.2, 0], [w - 0.2, 0.04, 0.9], shade(STEEL, -0.3), 'metal');
      k.box([0, 0.86, 0], [w - 0.08, 0.05, 1.02], 0xcfe6ec);
      // Crushed ice, then the catch in rows.
      for (let i = 0; i < w * 16; i++) {
        const s = 0.07 + k.random() * 0.08;
        k.box([(k.random() - 0.5) * (w - 0.2), 0.88, (k.random() - 0.5) * 0.94], [s, s * 0.6, s], k.pick([0xdff1f5, 0xc2dfe8, 0xeef8fa]), undefined, { turn: k.random() * 90, tilt: [k.random() * 30, k.random() * 30], noShadow: true });
      }
      const kinds = [[0x8fa4ad, 0x51636c], [0xc4563f, 0x8e2f25], [0x6f8f8a, 0x35504f], [0xb9a06a, 0x6f5a35]] as const;
      for (let x = -w / 2 + 0.2, i = 0; x < w / 2 - 0.1; x += 0.19, i++) for (const z of [-0.24, 0.25]) {
        if (k.random() < 0.12) continue;
        const [belly, back] = kinds[Math.floor(i / 3) % kinds.length], l = 0.34 + k.random() * 0.08, y = 0.93 + k.random() * 0.02;
        k.ball([x, y, z], [0.11, 0.07, l], belly);
        k.ball([x + 0.012, y + 0.018, z], [0.075, 0.06, l * 0.92], back);
        k.box([x, y + 0.02, z - l * 0.56], [0.11, 0.025, 0.07], back, undefined, { tilt: [0, 12] });
        k.ball([x + 0.03, y + 0.055, z + l * 0.38], [0.018, 0.012, 0.018], 0x101214);
      }
      for (let i = 0; i < 2; i++) k.box([(i - 0.5) * w * 0.5, 0.24, 0], [0.5, 0.28, 0.6], k.pick([0x2c6f77, 0xc7cdd0, 0x3c5a86]));
      k.steam([0, 0.95, 0], w * 0.7, 0.8, 0.22, 0xcfe6f2);
      k.lamp([0, 1.9, 0.2], 0xcfeaff, 7, 5);
    },
  },
  container: {
    label: 'Container', group: 'Building', size: [[6, 3, 12], [2.5, 2.2, 3], [2.4, 2, 2.6]], color: '#2c6f77', text: 'HALDEN', kinds: { shut: 'Shut', open: 'Doors open' }, step: 15,
    build: (k, { size: [w, h, d], color, kind, text }) => {
      k.solid([0, 0, 0], [w, h, d]);
      k.box([0, 0.12, 0], [w - 0.1, h - 0.2, d - 0.1], shade(color, -0.12), 'metal');
      for (const s of [-1, 1]) {
        for (let x = -w / 2 + 0.24; x < w / 2 - 0.15; x += 0.24) k.box([x, 0.18, s * (d / 2 - 0.035)], [0.12, h - 0.34, 0.05], color, 'metal');
        for (const y of [0, h - 0.16]) k.box([0, y, s * (d / 2 - 0.05)], [w, 0.16, 0.1], shade(color, -0.28), 'metal');
        for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) k.box([x, 0, s * (d / 2 - 0.05)], [0.1, h, 0.1], shade(color, -0.28), 'metal');
      }
      for (let x = -w / 2 + 0.3; x < w / 2; x += 0.6) k.box([x, h - 0.05, 0], [0.32, 0.05, d - 0.12], shade(color, 0.06), 'metal');
      // The doors, with their bars, at one end.
      for (const z of [-d / 4, d / 4]) {
        if (kind === 'open') k.box([w / 2 + d / 4 - 0.02, 0.14, Math.sign(z) * (d / 2 + 0.02)], [d / 2 - 0.06, h - 0.26, 0.05], color, 'metal');
        else {
          k.box([w / 2 - 0.02, 0.14, z], [0.06, h - 0.26, d / 2 - 0.06], color, 'metal');
          for (const o of [-0.2, 0.2]) k.bar([w / 2 + 0.05, 0.2, z + o], [w / 2 + 0.05, h - 0.2, z + o], 0.018, 0xaab4b8, 'metal');
        }
      }
      if (kind === 'open') {
        k.box([w / 2 - 0.01, 0.2, 0], [0.03, h - 0.4, d - 0.3], 0x07090a);
        k.box([w / 2, 0.24, -d * 0.2], [0.05, 0.5, 0.6], 0x8d6a45, 'wood');
      }
      const s = Math.min(0.62, (w * 0.7) / (text.length * 0.47));
      for (const side of [1, -1]) k.sign(text, [0, h * 0.56, side * (d / 2 + 0.012)], s, '#57534a', undefined, side > 0 ? 0 : 180);
    },
  },
  screen: {
    label: 'Fight screen', group: 'Light', size: [[2, 1, 4.4], null, null], color: '#4fc7e8', wall: 1.7, step: 15,
    build: (k, { size: [w], color }) => {
      const h = w * 0.56;
      k.box([0, -0.05, 0.05], [w + 0.1, h + 0.1, 0.09], 0x14171a, 'metal');
      k.box([0, 0, 0.1], [w, h, 0.01], shade(color, -0.72), undefined, { glow: true, noShadow: true });
      // Two people in a recorded fight, with the lines a machine draws over them.
      const dot = (x: number, y: number, r: number, c: number) => k.ball([x * w, y * h, 0.108], [r * w, r * w, 0.008], c, true);
      const line = (a: [number, number], b: [number, number], c: number, r = 0.011) => k.bar([a[0] * w, a[1] * h, 0.108], [b[0] * w, b[1] * h, 0.108], r * w, c, undefined, 5, true);
      const her = shade(color, 0.55), him = 0xff7a4a;
      const body = (x: number, s: 1 | -1, c: number, kick: boolean) => {
        dot(x, 0.77, 0.055, c);
        line([x, 0.68], [x - s * 0.02, 0.4], c, 0.018);
        line([x, 0.64], [x + s * 0.08, 0.58], c);
        line([x + s * 0.08, 0.58], [x + s * 0.13, 0.7], c);
        line([x, 0.63], [x - s * 0.06, 0.5], c);
        line([x - s * 0.02, 0.4], [x - s * 0.06, 0.08], c, 0.014);
        if (kick) line([x - s * 0.02, 0.4], [x + s * 0.24, 0.62], c, 0.014);
        else line([x - s * 0.02, 0.4], [x + s * 0.06, 0.08], c, 0.014);
      };
      body(-0.16, 1, her, true);
      body(0.2, -1, him, false);
      for (const [x, y] of [[-0.42, 0.9], [-0.42, 0.84], [0.28, 0.9]]) k.box([x * w + 0.06 * w, y * h, 0.107], [0.12 * w, 0.02 * h, 0.006], shade(color, 0.2), undefined, { glow: true, noShadow: true });
      k.lamp([0, h / 2, 0.9], color, 5 + w * 2, 5.5);
    },
  },
  plinth: {
    label: 'Weapon on a plinth', group: 'Room', color: '#2a2622', kinds: { katana: 'Katana', pole: 'Bamboo pole', baton: 'Shock baton', knife: 'Knife', shuriken: 'Shuriken', shield: 'Shield', revolver: 'Revolver', empty: 'Empty' }, step: 15,
    build: (k, { color, kind }) => {
      const long = kind === 'katana' || kind === 'pole' || kind === 'shield' || kind === 'empty', w = long ? 1.3 : 0.7;
      k.solid([0, 0, 0], [w, 0.94, 0.5]);
      k.box([0, 0, 0], [w, 0.1, 0.5], shade(color, -0.35), 'wood');
      k.box([0, 0.1, 0], [w - 0.1, 0.74, 0.42], color, 'wood');
      k.box([0, 0.84, 0], [w, 0.1, 0.5], shade(color, 0.12), 'wood');
      k.box([0, 0.52, 0.215], [0.3, 0.1, 0.012], BRASS, 'metal');
      k.box([0, 0.83, 0.252], [w - 0.04, 0.02, 0.01], 0xffd9a0, undefined, { glow: true, noShadow: true });
      if (kind !== 'empty') k.item(kind as WeaponKind, [0, 0.95, 0], 90);
      k.shaft([0, 3.4, 0], 0.55, 2.5, 0xffe2b8, 0.2);
      k.lamp([0, 1.9, 0.5], 0xffd9a0, 13, 5);
    },
  },
  trophies: {
    label: 'Weapons on the wall', group: 'Room', size: [[2.4, 1.2, 6], null, null], color: '#4a1c22', kinds: { swords: 'Swords', poles: 'Poles', masks: 'Masks' }, text: 'LOT 12', wall: 1.2, step: 15,
    build: (k, { size: [w], color, kind }) => {
      k.box([0, -0.1, 0.03], [w, 1.9, 0.05], WOOD, 'wood');
      k.box([0, -0.02, 0.06], [w - 0.16, 1.74, 0.02], color);
      const n = Math.max(1, Math.round(w / 0.9));
      for (let i = 0; i < (kind === 'masks' ? n : 5); i++) {
        if (kind === 'masks') {
          const x = -w / 2 + ((i + 0.5) * w) / n, c = k.pick([0xe7ddc8, 0xb3281f, 0x1f2123]);
          k.ball([x, 0.6, 0.13], [0.36, 0.5, 0.18], c);
          for (const s of [-1, 1]) {
            k.box([x + s * 0.08, 0.86, 0.21], [0.09, 0.03, 0.03], 0x0c0c0e, undefined, { tilt: [0, s * 14] });
            k.bar([x + s * 0.1, 1.05, 0.14], [x + s * 0.19, 1.24, 0.16], 0.022, BRASS, 'metal');
          }
          k.box([x, 0.7, 0.21], [0.13, 0.03, 0.03], 0x0c0c0e);
          continue;
        }
        const y = 0.12 + i * 0.32, l = w * 0.38;
        for (const x of [-l * 0.6, l * 0.6]) k.box([x, y - 0.05, 0.1], [0.04, 0.07, 0.08], BRASS, 'metal');
        if (kind === 'poles') {
          k.bar([-l, y, 0.12], [l, y, 0.12], 0.017, k.pick([0xb3954c, 0x6b3d26, 0x8a2f25]), 'wood', 7);
          k.bar([l, y, 0.12], [l + 0.18, y, 0.12], 0.026, 0xaab4b8, 'metal', 6);
        } else {
          k.bar([-l, y, 0.12], [-l * 0.45, y, 0.12], 0.019, k.pick([0x1c1d20, 0x5a1c1c, 0x22394a]), undefined, 7);
          k.bar([-l * 0.45, y, 0.105], [-l * 0.42, y, 0.135], 0.045, BRASS, 'metal', 9);
          k.box([l * 0.28, y - 0.015, 0.12], [l * 1.4, 0.034, 0.008], 0xcdd6da, 'metal');
        }
      }
      k.lamp([0, 0.9, 1.1], 0xffc98a, 14, 6);
    },
  },
});
