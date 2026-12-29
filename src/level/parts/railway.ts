import { shade, type Kit } from '../kit';
import { define } from '../partTypes';

const DARK = 0x2b3236, RUST = 0x7a4b34, CREAM = 0xcfc8ae, BLACK = 0x17191b;

/** Rails on sleepers. The third one is live. */
function line(k: Kit, l: number, live: boolean) {
  for (let z = -l / 2 + 0.3; z < l / 2; z += 0.62) k.box([0, 0, z], [2.3, 0.07, 0.24], shade(0x4a3a2c, (k.random() - 0.5) * 0.2), 'wood');
  for (const x of [-0.72, 0.72]) {
    k.box([x, 0.07, 0], [0.12, 0.02, l], RUST, 'metal');
    k.box([x, 0.09, 0], [0.03, 0.08, l], RUST, 'metal');
    k.box([x, 0.16, 0], [0.065, 0.035, l], 0xb4bcbf, 'metal');
  }
  if (!live) return;
  k.box([1.26, 0.16, 0], [0.09, 0.09, l], 0x9a8a5a, 'metal');
  k.box([1.3, 0.29, 0], [0.24, 0.03, l], 0xb98a2c, 'wood');
  for (let z = -l / 2 + 0.6; z < l / 2; z += 1.8) {
    k.box([1.26, 0.04, z], [0.13, 0.13, 0.13], 0xd8d0bf);
    k.box([1.4, 0.1, z], [0.04, 0.2, 0.06], DARK, 'metal');
  }
  k.hot([1.26, 0, 0], [0.16, l], 0.3, 'shock');
}
/** The side of a car: doors, windows with somebody's light on, a stripe. `s` says which way it looks. */
function flank(k: Kit, z0: number, z1: number, x: number, s: number, y: number, color: number, lit: boolean) {
  const l = z1 - z0, mid = (z0 + z1) / 2, n = Math.max(1, Math.round(l / 1.9)), each = l / n;
  k.box([x, y, mid], [0.06, 2.5, l], 0xb9bcb0, 'metal');
  k.box([x + s * 0.02, y + 0.62, mid], [0.05, 0.24, l], color, 'metal');
  for (let i = 0; i < 9; i++) k.box([x + s * 0.035, y + 0.08 + i * 0.055, mid], [0.02, 0.02, l], 0x8f958c, 'metal');
  for (let i = 0; i < n; i++) {
    const z = z0 + (i + 0.5) * each, door = i % 3 === 1;
    if (door) {
      k.box([x + s * 0.03, y + 0.05, z], [0.05, 2.16, 1.36], 0x9ba095, 'metal');
      k.box([x + s * 0.062, y + 0.05, z], [0.012, 2.12, 0.03], BLACK);
    }
    for (const o of door ? [-0.32, 0.32] : [0]) {
      k.box([x + s * 0.045, y + 1.05, z + o], [0.04, 0.92, door ? 0.46 : each - 0.36], 0x3a4246, 'metal');
      k.box([x + s * 0.066, y + 1.1, z + o], [0.012, 0.82, door ? 0.36 : each - 0.48], lit ? 0xf0eab2 : 0x1c2629, lit ? undefined : 'metal', { glow: lit, noShadow: true });
    }
  }
}
function bogie(k: Kit, z: number) {
  k.box([0, 0.3, z], [2, 0.24, 2.1], DARK, 'metal');
  for (const o of [-0.7, 0.7]) for (const x of [-0.8, 0.8]) {
    k.bar([x - 0.06, 0.4, z + o], [x + 0.06, 0.4, z + o], 0.38, 0x59646a, 'metal', 18);
    k.bar([x - 0.1, 0.4, z + o], [x + 0.1, 0.4, z + o], 0.13, RUST, 'metal', 10);
  }
}

export const RAILWAY_PARTS = define({
  turnstiles: {
    label: 'Turnstiles', group: 'Railway', size: [[4.8, 1.2, 14], null, null], step: 90,
    build: (k, { size: [w] }) => {
      const n = Math.max(1, Math.round(w / 1.2)), each = w / n;
      for (let i = 0; i <= n; i++) {
        const x = -w / 2 + i * each;
        k.block([x, 0, 0], [0.26, 0.98, 1.2], 0x9ba095, 'metal');
        k.box([x, 0.98, 0], [0.3, 0.04, 1.26], 0x59646a, 'metal');
        k.box([x, 0.5, 0.605], [0.18, 0.3, 0.012], 0x39424a, 'metal');
        k.box([x, 0.86, 0.61], [0.12, 0.06, 0.01], i % 2 ? 0xff4a30 : 0x6aff9a, undefined, { glow: true, noShadow: true });
        k.box([x + 0.05, 1.02, 0.35], [0.12, 0.1, 0.16], DARK, 'metal', { tilt: [22, 0] });
        if (i === n) continue;
        // Three arms on a hub. They fold out of the way of a body in a hurry.
        for (const a of [0.2, 2.3, 4.4]) k.bar([x + 0.13, 0.84, 0], [x + 0.13 + Math.abs(Math.cos(a)) * 0.5 + 0.06, 0.84 + Math.sin(a) * 0.36, Math.cos(a) * 0.12], 0.02, 0xc6cbc2, 'metal', 6);
        k.bar([x + 0.13, 0.84, -0.08], [x + 0.13, 0.84, 0.08], 0.07, 0xc6cbc2, 'metal', 10);
      }
    },
  },
  stationbench: {
    label: 'Platform bench', group: 'Railway', size: [[2.2, 1, 6], null, null], color: '#8a5a34', step: 15,
    build: (k, { size: [w], color }) => {
      k.solid([0, 0, 0], [w, 0.46, 0.5]);
      for (let i = 0; i < 4; i++) k.box([0, 0.42, -0.18 + i * 0.13], [w, 0.04, 0.11], shade(color, (k.random() - 0.5) * 0.16), 'wood');
      for (let i = 0; i < 3; i++) k.box([0, 0.56 + i * 0.13, -0.27 - i * 0.03], [w, 0.1, 0.035], shade(color, (k.random() - 0.5) * 0.16), 'wood', { tilt: [-10, 0] });
      for (let x = -w / 2 + 0.12; x <= w / 2; x += Math.max(0.6, (w - 0.24) / Math.round(w / 1.1))) {
        k.box([x, 0, 0], [0.06, 0.42, 0.44], DARK, 'metal');
        k.bar([x, 0.42, -0.26], [x, 0.96, -0.36], 0.025, DARK, 'metal');
        k.bar([x, 0.64, -0.26], [x, 0.64, 0.2], 0.02, DARK, 'metal');
      }
    },
  },
  ticketmachine: {
    label: 'Ticket machines', group: 'Railway', size: [[1.7, 0.8, 6], null, null], color: '#b5532a', step: 15,
    build: (k, { size: [w], color }) => {
      const n = Math.max(1, Math.round(w / 0.85));
      k.solid([0, 0, 0], [w, 1.95, 0.6]);
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n, t = w / n - 0.04;
        k.box([x, 0, 0], [t, 1.95, 0.56], 0x59646a, 'metal');
        k.box([x, 1.62, 0.2], [t, 0.3, 0.2], color, 'metal');
        k.paint('TICKETS', [x, 1.77, 0.31], 0.12, '#f0e8c4');
        k.box([x - 0.08, 1.08, 0.285], [0.42, 0.34, 0.02], 0x1c2629);
        k.screen([x - 0.08, 1.25, 0.298], 0.38, 0.3, 5);
        for (let b = 0; b < 9; b++) k.box([x + 0.24 + (b % 3) * 0.05, 1.32 - Math.floor(b / 3) * 0.06, 0.29], [0.035, 0.04, 0.012], 0xc6cbc2);
        k.box([x, 0.62, 0.285], [0.5, 0.18, 0.03], 0x17191b);
        k.box([x + 0.2, 0.92, 0.29], [0.14, 0.03, 0.02], 0x6aff9a, undefined, { glow: true });
      }
      k.lamp([0, 1.4, 0.8], 0xe0f0b0, 6, 4.5);
    },
  },
  kiosk: {
    label: 'Newsstand', group: 'Railway', size: [[3, 2, 5], null, null], color: '#2f5b45', text: 'NEWS', step: 90,
    build: (k, { size: [w], color, text }) => {
      const d = 1.6;
      k.solid([0, 0, 0], [w, 2.5, d]);
      k.box([0, 0, 0], [w, 0.95, d], color, 'wood');
      k.box([0, 0.95, 0.08], [w + 0.14, 0.05, d + 0.2], 0x8a6a48, 'wood');
      k.box([0, 0.95, -d / 2 + 0.06], [w, 1.4, 0.12], color, 'wood');
      for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) k.box([x, 0.95, 0], [0.12, 1.4, d], color, 'wood');
      k.box([0, 2.32, 0.06], [w + 0.2, 0.44, d + 0.24], shade(color, -0.2), 'wood');
      k.sign(text, [0, 2.54, d / 2 + 0.2], 0.28, '#ffe08a');
      k.box([0, 2.27, 0.1], [w - 0.4, 0.04, 0.12], 0xf0f4c8, undefined, { glow: true, noShadow: true });
      for (let r = 0; r < 3; r++) for (let x = -w / 2 + 0.24; x < w / 2 - 0.15; x += 0.26) k.box([x, 1.08 + r * 0.38, -d / 2 + 0.16], [0.21, 0.29, 0.02], k.pick([0xc2452c, 0x2f7d8a, 0xe0c468, 0xe6dfcf, 0x8c2f56]), undefined, { tilt: [-8, 0] });
      for (let x = -w / 2 + 0.3; x < w / 2 - 0.1; x += 0.44) {
        const h = 0.05 + k.random() * 0.14;
        k.box([x, 1, 0.42], [0.34, h, 0.46], 0xd8d2c0, undefined, { turn: (k.random() - 0.5) * 8 });
        k.box([x, 1 + h, 0.42], [0.3, 0.004, 0.42], k.pick([0x9aa09a, 0xb8b2a4]));
      }
      for (let x = -w / 2 + 0.25; x < w / 2; x += 0.5) k.poster([x, 0.52, d / 2 + 0.01], 0.36, 0);
      k.lamp([0, 1.9, 1.1], 0xf0f0b8, 11, 6);
    },
  },
  tiledcolumn: {
    label: 'Station column', group: 'Railway', size: [[0.5, 0.3, 1], [4, 2, 9], null], color: '#2f6f5c', step: 15,
    build: (k, { size: [w, h], color }) => {
      k.block([0, 0, 0], [w, h, w], CREAM, 'tile', { slender: w < 0.45 });
      k.box([0, 0, 0], [w + 0.05, 0.4, w + 0.05], shade(color, -0.4), 'tile');
      k.box([0, 1.7, 0], [w + 0.03, 0.34, w + 0.03], color, 'tile');
      for (const [y, o] of [[h - 0.16, 0.34], [h - 0.32, 0.2], [h - 0.46, 0.1]]) k.box([0, y, 0], [w + o, 0.16, w + o], 0x8f8d7e, 'concrete');
      for (const t of [0, 90, 180, 270]) if (k.random() < 0.5) k.poster([Math.sin((t * Math.PI) / 180) * (w / 2 + 0.01), 1.1, Math.cos((t * Math.PI) / 180) * (w / 2 + 0.01)], w * 0.6, 0, undefined, t);
    },
  },
  tracks: {
    label: 'Rails', group: 'Railway', size: [null, null, [12, 3, 44]], kinds: { live: 'With a live rail', dead: 'Without' }, step: 90,
    build: (k, { size: [, , l], kind }) => line(k, l, kind === 'live'),
  },
  traincar: {
    label: 'Standing train', group: 'Railway', size: [null, null, [12, 5, 26]], color: '#b5532a', kinds: { lit: 'Lights on', dark: 'Dark', wreck: 'Out of service' }, step: 90,
    build: (k, { size: [, , l], color, kind }) => {
      const w = 2.7, y = 0.95;
      k.solid([0, 0, 0], [w, 3.6, l]);
      for (const s of [-1, 1]) flank(k, -l / 2, l / 2, s * (w / 2 - 0.02), s, y, color, kind === 'lit');
      k.box([0, y - 0.18, 0], [w - 0.1, 0.24, l], DARK, 'metal');
      for (const [r, h] of [[w, 0.14], [w - 0.3, 0.12], [w - 0.9, 0.08]]) k.box([0, 3.42 + (w - r) * 0.18, 0], [r, h, l], 0x7f867e, 'metal');
      for (let z = -l / 2 + 1.4; z < l / 2; z += 3) k.box([0, 3.62, z], [1, 0.2, 1.5], 0x6a716a, 'metal');
      bogie(k, -l / 2 + 1.9);
      bogie(k, l / 2 - 1.9);
      for (let z = -l / 2 + 3.6; z < l / 2 - 3; z += 1.5) k.box([0, 0.36, z], [1.9, 0.36, 1.1], k.pick([0x39424a, 0x2f3638, 0x4a4238]), 'metal');
      for (const s of [-1, 1]) {
        const z = s * (l / 2 + 0.01);
        k.box([0, y, z], [w - 0.06, 2.5, 0.05], 0xa9ada0, 'metal');
        k.box([0, y + 0.05, z], [0.84, 2.05, 0.08], 0x8f958c, 'metal');
        k.box([0, y + 1.1, z + s * 0.045], [0.54, 0.7, 0.01], 0x1c2629, 'metal');
        for (const x of [-0.9, 0.9]) {
          k.box([x, y + 0.36, z + s * 0.04], [0.26, 0.18, 0.04], s > 0 ? 0xfff0c0 : 0xff3a20, undefined, { glow: kind !== 'wreck', noShadow: true });
          k.box([x, y + 1.15, z + s * 0.03], [0.6, 0.72, 0.03], 0x1c2629, 'metal');
        }
      }
      if (kind === 'wreck') for (const s of [-1, 1]) for (let z = -l / 2 + 1.5; z < l / 2; z += 2.6) k.paint(k.pick(['ZEKO', 'NO CUTS', 'RAIL RATS', '47']), [s * (w / 2 + 0.05), 1.5 + k.random() * 0.4, z], 0.5, k.pick(['#e0572f', '#4fc7b0', '#e8d05a', '#c25a9a']), s * 90);
      if (kind === 'lit') for (const s of [-1, 1]) k.lamp([s * (w / 2 + 0.7), 2.2, 0], 0xf0eab2, 12, 7);
    },
  },
  departures: {
    label: 'Station sign', group: 'Railway', size: [[2.4, 1.2, 6], null, null], text: 'LAST STOP', color: '#2f6f5c', kinds: { name: 'Name on the wall', board: 'Hanging board', clock: 'Clock' }, wall: 2.3, step: 15,
    build: (k, { size: [w], text, color, kind }) => {
      if (kind === 'clock') {
        k.bar([0, 0, 0.02], [0, 0, 0.14], 0.34, DARK, 'metal', 24);
        k.bar([0, 0, 0.14], [0, 0, 0.15], 0.3, 0xf2eccc, undefined, 24, true);
        for (let i = 0; i < 12; i++) k.box([Math.sin((i * Math.PI) / 6) * 0.25, Math.cos((i * Math.PI) / 6) * 0.25 - 0.015, 0.155], [0.02, 0.03, 0.008], BLACK);
        k.bar([0, 0, 0.16], [0.02, 0.21, 0.16], 0.009, BLACK, undefined, 4);
        k.bar([0, 0, 0.165], [-0.12, 0.08, 0.165], 0.012, BLACK, undefined, 4);
        return;
      }
      if (kind === 'board') {
        for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) k.bar([x, 0.4, 0], [x, 1.6, 0], 0.02, DARK, 'metal');
        k.box([0, -0.3, 0], [w, 0.72, 0.2], 0x15181a, 'metal');
        for (const s of [1, -1]) k.sign(text, [0, 0.06, s * 0.115], 0.26, '#ffb23c', undefined, s > 0 ? 0 : 180);
        k.lamp([0, -0.5, 0.6], 0xffb23c, 5, 4);
        return;
      }
      k.box([0, -0.26, 0.02], [w, 0.52, 0.05], color, 'metal');
      k.box([0, -0.22, 0.045], [w - 0.08, 0.44, 0.02], shade(color, -0.3), 'metal');
      k.paint(text, [0, 0, 0.066], 0.27, '#f0e8c4');
    },
  },
  carseats: {
    label: 'Train seats', group: 'Railway', size: [[2.2, 1, 10], null, null], color: '#b5532a', kinds: { long: 'Along the wall', pairs: 'Rows' }, step: 90,
    build: (k, { size: [w], color, kind }) => {
      if (kind === 'pairs') {
        for (let x = -w / 2 + 0.45; x < w / 2 - 0.3; x += 0.95) {
          k.solid([x, 0, 0], [0.5, 0.48, 1]);
          k.solid([x - 0.22, 0.48, 0], [0.1, 0.6, 1]);
          for (const z of [-0.25, 0.25]) {
            k.box([x, 0.36, z], [0.48, 0.1, 0.46], color, undefined);
            k.box([x - 0.22, 0.42, z], [0.09, 0.68, 0.46], shade(color, -0.1), undefined, { tilt: [0, 6] });
          }
          k.box([x, 0, 0], [0.3, 0.36, 0.8], DARK, 'metal');
          k.bar([x - 0.26, 1.12, -0.46], [x - 0.26, 1.12, 0.46], 0.018, 0xc6cbc2, 'metal');
        }
        return;
      }
      k.solid([0, 0, 0], [w, 0.48, 0.52]);
      k.box([0, 0, -0.04], [w, 0.36, 0.38], DARK, 'metal');
      for (let x = -w / 2 + 0.25; x < w / 2; x += 0.5) {
        k.box([x, 0.36, 0.02], [0.47, 0.1, 0.5], color);
        k.box([x, 0.42, -0.22], [0.47, 0.6, 0.08], shade(color, -0.12), undefined, { tilt: [-8, 0] });
      }
      for (const x of [-w / 2, w / 2]) {
        k.bar([x, 0, 0.28], [x, 2.2, 0.28], 0.018, 0xc6cbc2, 'metal', 8);
        k.box([x, 0.3, 0], [0.03, 0.72, 0.5], 0x9ba095, 'metal');
      }
    },
  },
  grabpole: {
    label: 'Pole to hold', group: 'Railway', size: [null, [2.5, 1.6, 4], null], step: 15,
    build: (k, { size: [, h] }) => {
      k.block([0, 0, 0], [0.045, h, 0.045], 0xc6cbc2, 'metal', { slender: true });
      k.pillar([0, 0, 0], 0.06, 0.04, 0x8b979c, { sides: 10, surface: 'metal' });
      k.pillar([0, h - 0.04, 0], 0.06, 0.04, 0x8b979c, { sides: 10, surface: 'metal' });
    },
  },
  booth: {
    label: 'Dining booth', group: 'Railway', color: '#8c2f26', step: 90,
    build: (k, { color }) => {
      k.breaks('table', [0, 0, 0], 0xb8a27a, [0.8, 0.74, 1.2]);
      for (const s of [-1, 1]) {
        k.solid([s * 0.86, 0, 0], [0.5, 0.48, 1.24]);
        k.solid([s * 1.12, 0.48, 0], [0.12, 0.66, 1.24]);
        k.box([s * 0.84, 0, 0], [0.48, 0.36, 1.2], 0x3a2119, 'wood');
        k.box([s * 0.84, 0.36, 0], [0.5, 0.13, 1.22], color);
        for (let z = -0.45; z < 0.5; z += 0.3) k.box([s * 1.08, 0.48, z], [0.12, 0.62, 0.28], shade(color, (k.random() - 0.5) * 0.12));
        k.box([s * 1.12, 1.1, 0], [0.16, 0.07, 1.26], 0x5a3b28, 'wood');
      }
      k.breaks('bottle', [0.1, 0.74, 0.38], 0x4f8a5c);
      k.breaks('bowl', [-0.16, 0.74, 0.1], 0xe9e0cf);
      k.breaks('jar', [0.18, 0.74, -0.2], 0xc99a3c);
      k.pillar([0, 0.74, -0.44], 0.05, 0.02, 0x8a6a3c, { sides: 8 });
      k.ball([0, 0.8, -0.44], [0.13, 0.16, 0.13], 0xffcf8a, true);
    },
  },
  mail: {
    label: 'Mail', group: 'Railway', size: [[2, 0.8, 8], [1.9, 1, 2.6], null], kinds: { rack: 'Sorting rack', sacks: 'Sacks' }, step: 15,
    build: (k, { size: [w, h], kind }) => {
      if (kind === 'sacks') {
        k.solid([0, 0, 0], [w, 0.5, 0.7]);
        for (let x = -w / 2 + 0.3, i = 0; x < w / 2; x += 0.46, i++) for (const y of i % 2 ? [0, 0.44] : [0]) {
          const c = k.pick([0xb09a6c, 0x9a8458, 0xa89066]), s = 0.6 + k.random() * 0.12;
          k.ball([x, y, (k.random() - 0.5) * 0.2], [s, s * 0.9, s * 0.95], c);
          k.pillar([x, y + s * 0.78, 0], 0.09, 0.14, shade(c, 0.1), { sides: 7, top: 0.05 });
          k.bar([x - 0.08, y + s * 0.84, 0], [x + 0.08, y + s * 0.84, 0], 0.03, 0x8c3b2a, undefined, 5);
        }
        return;
      }
      k.solid([0, 0, 0], [w, h, 0.44]);
      k.box([0, 0, -0.19], [w, h, 0.05], 0x4a5550, 'metal');
      const cols = Math.max(2, Math.round(w / 0.34)), rows = Math.round((h - 0.5) / 0.26);
      for (let i = 0; i <= cols; i++) k.box([-w / 2 + (i * w) / cols, 0.5, 0], [0.02, h - 0.5, 0.4], 0x6b7a72, 'metal');
      for (let r = 0; r <= rows; r++) {
        k.box([0, 0.5 + (r * (h - 0.5)) / rows, 0], [w, 0.02, 0.4], 0x6b7a72, 'metal');
        if (r < rows) for (let i = 0; i < cols; i++) if (k.random() < 0.8) k.box([-w / 2 + ((i + 0.5) * w) / cols, 0.52 + (r * (h - 0.5)) / rows, 0.02], [w / cols - 0.07, 0.05 + k.random() * 0.14, 0.32], k.pick([0xe6dfcf, 0xd8c9a3, 0xb98a5c, 0xc9ccd0]));
      }
      k.box([0, 0, 0], [w, 0.5, 0.42], 0x39503a, 'metal');
    },
  },
  signal: {
    label: 'Signal', group: 'Railway', kinds: { red: 'Red', green: 'Green' }, step: 15,
    build: (k, { kind }) => {
      k.block([0, 0, 0], [0.12, 2.9, 0.12], 0x39424a, 'metal', { slender: true });
      k.box([0, 2.1, 0.06], [0.34, 0.9, 0.2], BLACK, 'metal');
      for (const [y, c, on] of [[2.78, 0xff3018, kind === 'red'], [2.52, 0xffb23c, false], [2.26, 0x3aff8a, kind === 'green']] as const) {
        k.bar([0, y, 0.15], [0, y, 0.175], 0.085, on ? c : shade(c, -0.8), undefined, 14, on);
        k.box([0, y + 0.08, 0.22], [0.22, 0.02, 0.14], BLACK, 'metal');
      }
      k.lamp([0, 2.6, 0.6], kind === 'red' ? 0xff3018 : 0x3aff8a, 13, 7);
    },
  },
  levers: {
    label: 'Signal levers', group: 'Railway', size: [[3, 1, 7], null, null], step: 15,
    build: (k, { size: [w] }) => {
      k.solid([0, 0, 0], [w, 0.7, 0.7]);
      k.box([0, 0, 0], [w, 0.62, 0.66], 0x3f474c, 'metal');
      k.box([0, 0.62, 0], [w + 0.05, 0.06, 0.72], 0x59646a, 'metal');
      for (let x = -w / 2 + 0.14, i = 0; x < w / 2 - 0.05; x += 0.2, i++) {
        const lean = k.random() < 0.3 ? 0.36 : -0.12, c = [0xb33324, 0x2f6f9a, 0xe0c468, 0x22282a][i % 4];
        k.bar([x, 0.66, 0], [x, 1.42, lean], 0.018, c, 'metal', 6);
        k.bar([x, 1.38, lean], [x, 1.56, lean * 1.2], 0.022, 0xc6cbc2, 'metal', 6);
        k.box([x, 0.4, 0.335], [0.13, 0.1, 0.01], 0xe6dfcf);
      }
    },
  },
  console: {
    label: 'Control desk', group: 'Railway', size: [[2.6, 1.2, 7], null, null], step: 15,
    build: (k, { size: [w] }) => {
      k.solid([0, 0, 0], [w, 0.96, 0.8]);
      k.solid([0, 0.9, -0.3], [w, 0.7, 0.24]);
      k.box([0, 0, -0.02], [w, 0.78, 0.66], 0x59664f, 'metal');
      k.box([0, 0.78, 0.06], [w + 0.04, 0.05, 0.72], 0x7b8a6c, 'metal', { tilt: [8, 0] });
      k.box([0, 0.9, -0.3], [w, 0.66, 0.2], 0x4a5644, 'metal', { tilt: [-8, 0] });
      for (let x = -w / 2 + 0.4, i = 0; x < w / 2 - 0.2; x += 0.62, i++) {
        k.box([x, 1.02, -0.2], [0.5, 0.4, 0.03], BLACK, undefined, { tilt: [-8, 0] });
        k.screen([x, 1.22, -0.176], 0.44, 0.33, i % 2 ? 5 : 3);
      }
      for (let i = 0; i < w * 16; i++) k.box([-w / 2 + 0.1 + k.random() * (w - 0.2), 0.835 + 0, 0.02 + k.random() * 0.3], [0.03, 0.03, 0.03], k.pick([0xe6dfcf, 0xb33324, 0x2b3236, 0xe0c468]));
      for (let i = 0; i < w * 5; i++) k.box([-w / 2 + 0.1 + k.random() * (w - 0.2), 0.85, 0.06 + k.random() * 0.24], [0.025, 0.02, 0.025], k.pick([0xff4a30, 0x6aff9a, 0xffb23c]), undefined, { glow: true, noShadow: true });
      k.lamp([0, 1.5, 0.6], 0xb0f0a0, 7, 5);
    },
  },
  linemap: {
    label: 'Map of the lines', group: 'Railway', size: [[4, 1.6, 10], null, null], wall: 1.2, step: 15,
    build: (k, { size: [w] }) => {
      const h = w * 0.36;
      k.box([0, 0, 0.03], [w, h, 0.06], 0x14201c, 'metal');
      const hues = [0xff5a3c, 0xffc23c, 0x4fe0a0, 0x4fb8ff];
      hues.forEach((c, i) => {
        let x = -w / 2 + 0.2, y = h * (0.2 + i * 0.2);
        while (x < w / 2 - 0.25) {
          const l = 0.25 + k.random() * w * 0.12, next = Math.max(h * 0.12, Math.min(h * 0.88, y + (k.random() < 0.45 ? (k.random() < 0.5 ? 1 : -1) * h * 0.12 : 0))), end = Math.min(x + l, w / 2 - 0.2);
          k.bar([x, y, 0.066], [end, next, 0.066], 0.011, c, undefined, 4, true);
          k.ball([end, next - 0.02, 0.066], [0.045, 0.045, 0.02], k.random() < 0.2 ? 0xffffff : c, true);
          x = end;
          y = next;
        }
      });
      for (const [y, t] of [[0, 0.05], [h, 0.05]]) k.box([0, y - 0.02, 0.05], [w + 0.08, t, 0.1], 0x59646a, 'metal');
      k.lamp([0, h / 2, 1], 0xc8f0b0, 7, 5);
    },
  },
  carroof: {
    label: 'Roof of a train car', group: 'Railway', size: [[4.6, 3, 7], null, [16, 6, 26]], color: '#7f867e', kinds: { vents: 'With air vents', flat: 'Flat', cargo: 'Open wagon' }, step: 90,
    build: (k, { size: [w, , l], color, kind }) => {
      // The top of it is the ground here. Everything else hangs below.
      k.solid([0, -0.6, 0], [w, 0.6, l]);
      if (kind === 'cargo') {
        for (let z = -l / 2 + 0.15; z < l / 2; z += 0.3) k.box([0, -0.08, z], [w - 0.16, 0.08, 0.285], shade(0x6b4a32, (k.random() - 0.5) * 0.24), 'wood');
        for (const s of [-1, 1]) {
          k.box([s * (w / 2 - 0.04), -0.5, 0], [0.12, 0.52, l], color, 'metal');
          for (let z = -l / 2 + 0.6; z < l / 2; z += 1.6) k.box([s * (w / 2 + 0.02), -0.5, z], [0.08, 0.66, 0.12], shade(color, -0.3), 'metal');
        }
      } else {
        const n = 9;
        for (let i = 0; i < n; i++) {
          const x = -w / 2 + ((i + 0.5) * w) / n, off = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);
          k.box([x, -0.09 - off ** 3 * 0.12, 0], [w / n + 0.01, 0.09, l], shade(color, i % 2 ? -0.05 : 0.03), 'metal', { tilt: [0, -(i - (n - 1) / 2) * off * 4] });
        }
        for (let z = -l / 2 + 0.5; z < l / 2; z += 1.1) k.box([0, -0.002, z], [w * 0.8, 0.012, 0.05], shade(color, -0.24), 'metal', { noShadow: true });
        for (const s of [-1, 1]) k.box([s * (w / 2 - 0.03), -0.3, 0], [0.08, 0.1, l], shade(color, -0.3), 'metal');
      }
      if (kind === 'vents') for (const z of [-l * 0.3, l * 0.3]) {
        k.block([0, 0, z], [1.2, 0.36, 1.7], shade(color, -0.12), 'metal');
        for (let i = 0; i < 6; i++) k.box([0, 0.36, z - 0.6 + i * 0.24], [1, 0.03, 0.12], DARK, 'metal', { tilt: [20, 0] });
      }
      // Its flanks, down to the wheels.
      for (const s of [-1, 1]) flank(k, -l / 2, l / 2, s * (w / 2 - 0.1), s, -2.9, 0xb5532a, kind !== 'cargo');
      k.box([0, -3.6, 0], [w - 0.7, 0.7, l - 0.4], DARK, 'metal');
      for (const s of [-1, 1]) k.box([0, -2.9, s * (l / 2 - 0.05)], [w - 0.3, 2.75, 0.08], 0x7f867e, 'metal');
      for (const s of [-1, 1]) k.lamp([s * (w / 2 + 0.5), -1.2, 0], 0xf0eab2, 10, 6);
    },
  },
  gangway: {
    label: 'Between two cars', group: 'Railway', size: [[1.5, 0.9, 5], null, [1.6, 1, 4]], step: 90,
    build: (k, { size: [w, , d] }) => {
      k.block([0, -0.22, 0], [w, 0.06, d], 0x59646a, 'metal');
      for (let z = -d / 2 + 0.1; z < d / 2; z += 0.18) k.box([0, -0.155, z], [w - 0.06, 0.012, 0.06], 0x8b979c, 'metal');
      for (let i = 0; i < 6; i++) k.box([0, -2.8, -d / 2 + ((i + 0.5) * d) / 6], [w + (i % 2 ? 0.3 : 0.1), 2.5, d / 7], 0x1b1f22);
    },
  },
});
