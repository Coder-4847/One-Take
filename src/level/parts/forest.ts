import { shade, type Kit } from '../kit';
import { define } from '../partTypes';

const BARK = 0x5a4632, CUT = 0xc9a470, STEEL = 0x8b979c, DARK = 0x2b3236, ORANGE = 0xd9662a;

function log(k: Kit, a: [number, number, number], b: [number, number, number], r: number) {
  k.bar(a, b, r, shade(BARK, (k.random() - 0.5) * 0.26), 'wood', 11);
  // Fresh cuts at both ends, with a few rings.
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), n = d.map((v) => v / l);
  for (const [p, s] of [[a, -1], [b, 1]] as const) for (const [q, c, o] of [[0.93, CUT, 0.004], [0.6, shade(CUT, -0.16), 0.007], [0.28, shade(CUT, -0.3), 0.01]] as const) {
    const e = p.map((v, i) => v + n[i] * s * o) as [number, number, number];
    k.bar(p, e, r * q, c, undefined, 11);
  }
}

export const FOREST_PARTS = define({
  logpile: {
    label: 'Log pile', group: 'Forest', size: [[3.6, 1.6, 9], [1.4, 0.5, 3], null], step: 15,
    build: (k, { size: [w, h] }) => {
      const r = 0.24, rows = Math.max(1, Math.round(h / (r * 1.74))), base = rows + 1;
      for (let y = 0; y < rows; y++) {
        const n = base - y;
        for (let i = 0; i < n; i++) {
          const z = (i - (n - 1) / 2) * r * 2.02, own = (k.random() - 0.5) * 0.24;
          log(k, [-w / 2 + own, r + y * r * 1.74, z], [w / 2 + own, r + y * r * 1.74, z], r * (0.92 + k.random() * 0.12));
        }
        k.solid([0, y * r * 1.74, 0], [w, r * 1.9, n * r * 2]);
      }
      for (const x of [-w * 0.3, w * 0.3]) for (const s of [-1, 1]) k.bar([x, 0, s * (base * r + 0.05)], [x, h * 0.8, s * (base * r - h * 0.2)], 0.045, shade(BARK, 0.1), 'wood', 6);
    },
  },
  fallen: {
    label: 'Fallen trunk', group: 'Forest', size: [[5, 2, 14], null, null], step: 15,
    build: (k, { size: [w] }) => {
      k.solid([0, 0, 0], [w, 0.62, 0.62]);
      log(k, [-w / 2, 0.33, 0], [w / 2, 0.29, 0], 0.32);
      for (let i = 0; i < w * 0.8; i++) {
        const x = -w / 2 + 0.5 + k.random() * (w - 1), a = k.random() * 3.1;
        k.bar([x, 0.35 + Math.sin(a) * 0.25, Math.cos(a) * 0.25], [x + 0.2, 0.35 + Math.sin(a) * 0.62, Math.cos(a) * 0.6], 0.035, BARK, 'wood', 5);
      }
      for (let i = 0; i < w * 2.4; i++) k.ball([-w / 2 + k.random() * w, 0.55, (k.random() - 0.5) * 0.3], [0.3, 0.1, 0.24], k.pick([0x5a6b30, 0x4c5a2c, 0x66763a]));
      k.tree('fern', [w * 0.3, 0, 0.5], [1, 0.6, 1]);
      k.tree('fern', [-w * 0.2, 0, -0.5], [0.9, 0.55, 0.9]);
    },
  },
  stump: {
    label: 'Stumps', group: 'Forest', kinds: { one: 'One', axe: 'With an axe in it', three: 'Three' }, step: 15,
    build: (k, { kind }) => {
      for (const [x, z, s] of kind === 'three' ? [[0, 0, 1], [0.95, 0.4, 0.8], [-0.7, 0.75, 0.66]] : [[0, 0, 1]]) {
        const h = 0.48 * s, r = 0.34 * s;
        k.solid([x, 0, z], [r * 1.8, h, r * 1.8]);
        k.pillar([x, 0, z], r * 1.24, h * 0.36, shade(BARK, -0.1), { sides: 11, top: r * 1.02, surface: 'wood' });
        k.pillar([x, h * 0.3, z], r, h * 0.7, BARK, { sides: 11, surface: 'wood' });
        k.pillar([x, h, z], r * 0.93, 0.012, CUT, { sides: 11 });
        k.pillar([x, h, z], r * 0.5, 0.016, shade(CUT, -0.18), { sides: 11 });
      }
      if (kind === 'axe') k.item('axe', [0, 0.49, 0], 60);
    },
  },
  boulder: {
    label: 'Rocks', group: 'Forest', size: [[1.6, 0.6, 5], [1, 0.3, 3], [1.3, 0.6, 5]], color: '#6b7070', step: 15,
    build: (k, { size: [w, h, d], color }) => {
      k.solid([0, 0, 0], [w * 0.82, h * 0.86, d * 0.82]);
      k.ball([0, -h * 0.16, 0], [w, h * 1.14, d], color);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + k.random(), s = 0.3 + k.random() * 0.3;
        k.ball([Math.sin(a) * w * 0.44, -0.06, Math.cos(a) * d * 0.44], [w * s, h * s, d * s], shade(color, (k.random() - 0.5) * 0.2));
      }
      for (let i = 0; i < 5; i++) k.ball([(k.random() - 0.5) * w * 0.5, h * 0.82, (k.random() - 0.5) * d * 0.5], [w * 0.24, 0.1, d * 0.22], k.pick([0x5a6b30, 0x4c5a2c]));
    },
  },
  cabinfront: {
    label: 'Cabin', group: 'Forest', size: [[5, 3, 10], [2.7, 2.3, 4], [4, 2, 8]], color: '#7a5a3c', step: 90,
    build: (k, { size: [w, h, d], color }) => {
      const r = 0.15, rise = d * 0.3;
      k.solid([0, 0, 0], [w, h, d]);
      k.box([0, 0, 0], [w - 0.2, h, d - 0.2], shade(color, -0.6));
      for (let y = r, i = 0; y < h; y += r * 1.86, i++) {
        const o = i % 2 ? 0.28 : 0.06, q = i % 2 ? 0.06 : 0.28;
        for (const s of [-1, 1]) {
          k.bar([-w / 2 - o, y, s * (d / 2 - r * 0.6)], [w / 2 + o, y, s * (d / 2 - r * 0.6)], r, shade(color, (k.random() - 0.5) * 0.22), 'wood', 9);
          k.bar([s * (w / 2 - r * 0.6), y, -d / 2 - q], [s * (w / 2 - r * 0.6), y, d / 2 + q], r, shade(color, (k.random() - 0.5) * 0.22), 'wood', 9);
        }
      }
      const slope = (Math.atan2(rise, d / 2) * 180) / Math.PI, n = Math.round(d / 0.7);
      for (const s of [1, -1]) {
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          k.box([0, h + rise - (rise + 0.28) * t, s * (d / 2 + 0.5) * t], [w + 0.9, 0.07, 0.48], shade(0x54483a, (k.random() - 0.5) * 0.22), 'wood', { tilt: [s * (slope + 4), 0] });
          if (k.random() < 0.8) k.ball([(k.random() - 0.5) * w * 0.8, h + rise - (rise + 0.28) * t + 0.02, s * (d / 2 + 0.5) * t], [0.9, 0.12, 0.5], k.pick([0x5a6b30, 0x4c5a2c]));
        }
        for (let i = 0; i < 6; i++) k.box([s * (w / 2 - 0.12), h + (i * rise) / 6, 0], [0.12, rise / 6 + 0.01, d * (1 - (i + 0.5) / 6)], shade(color, i % 2 ? -0.2 : -0.08), 'wood');
      }
      const z = d / 2 + 0.1;
      k.box([-w * 0.16, 0, z], [1.1, 2.12, 0.08], shade(color, -0.45), 'wood');
      for (let i = 0; i < 5; i++) k.box([-w * 0.16 - 0.38 + i * 0.19, 0.06, z + 0.05], [0.17, 1.98, 0.04], shade(0x6b4a32, (k.random() - 0.5) * 0.2), 'wood');
      k.box([-w * 0.16, 0.5, z + 0.08], [0.94, 0.12, 0.03], 0x4a3524, 'wood');
      k.box([-w * 0.16, 1.5, z + 0.08], [0.94, 0.12, 0.03], 0x4a3524, 'wood');
      k.box([w * 0.24, 1.05, z], [1.1, 0.95, 0.08], shade(color, -0.45), 'wood');
      k.box([w * 0.24, 1.12, z + 0.04], [0.92, 0.8, 0.03], 0xffb45a, undefined, { glow: true, noShadow: true });
      for (const [a, b, c, e] of [[0, 1.12, 0.05, 0.8], [0, 1.5, 0.92, 0.05]]) k.box([w * 0.24 + a, b, z + 0.06], [c, e, 0.03], shade(color, -0.45));
      k.lamp([w * 0.24, 1.5, z + 0.8], 0xffa04a, 11, 6);
      k.pillar([w * 0.3, h + rise * 0.3, -d * 0.2], 0.12, rise + 0.7, DARK, { sides: 10, surface: 'metal' });
      k.steam([w * 0.3, h + rise * 1.3 + 0.7, -d * 0.2], 0.9, 3, 0.3, 0xa8b0b4);
    },
  },
  sawbench: {
    label: 'Saw bench', group: 'Forest', size: [[3.4, 2, 7], null, null], step: 90,
    build: (k, { size: [w] }) => {
      k.solid([0, 0, 0], [w, 0.8, 0.95]);
      for (const x of [-w / 2 + 0.2, 0, w / 2 - 0.2]) for (const z of [-0.36, 0.36]) k.box([x, 0, z], [0.12, 0.72, 0.12], 0x4a5550, 'metal');
      k.box([0, 0.2, 0], [w - 0.4, 0.08, 0.6], 0x4a5550, 'metal');
      for (const z of [-0.3, 0.3]) k.box([0, 0.72, z], [w, 0.08, 0.34], 0x707b80, 'metal');
      // Half of the blade stands over the table. Teeth all round.
      const n = 22, r = 0.46, y = 0.72;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
        k.bar([Math.cos(a) * r, y + Math.sin(a) * r, 0], [Math.cos(b) * (r - 0.035), y + Math.sin(b) * (r - 0.035), 0], 0.012, 0xdfe6ea, 'metal', 4);
      }
      k.bar([0, y, -0.006], [0, y, 0.006], r - 0.02, 0xaab4b8, 'metal', 26);
      k.bar([0, y, -0.03], [0, y, 0.03], 0.09, DARK, 'metal', 10);
      k.hot([0, 0.8, 0], [0.9, 0.3], 0.4, 'saw');
      log(k, [0.62, 1, 0], [w / 2 + 0.5, 1, 0], 0.18);
      k.box([-0.5, 0.35, 0.7], [0.5, 0.42, 0.4], ORANGE, 'metal');
      for (let i = 0; i < 4; i++) k.box([-0.5, 0.42 + i * 0.08, 0.905], [0.4, 0.03, 0.01], DARK);
      k.box([-w / 2 + 0.3, 1.1, -0.52], [0.24, 0.3, 0.1], 0xd9a13a, 'metal');
      k.box([-w / 2 + 0.3, 1.22, -0.46], [0.09, 0.09, 0.04], 0xff3018, undefined, { glow: true });
      for (let i = 0; i < 6; i++) k.ball([-0.6 - k.random() * 0.8, 0, (k.random() - 0.5) * 1.2], [0.7, 0.16, 0.6], shade(CUT, (k.random() - 0.5) * 0.14));
    },
  },
  lumber: {
    label: 'Stacked planks', group: 'Forest', size: [[3, 1, 8], [1.1, 0.3, 3], [1.2, 0.6, 2.4]], color: '#c0985f', step: 15,
    build: (k, { size: [w, h, d], color }) => {
      k.solid([0, 0, 0], [w, h, d]);
      const rows = Math.max(1, Math.round((h - 0.1) / 0.11)), n = Math.max(2, Math.round(d / 0.22));
      for (const x of [-w * 0.36, 0, w * 0.36]) k.box([x, 0, 0], [0.12, 0.1, d], 0x5a4632, 'wood');
      for (let y = 0; y < rows; y++) for (let i = 0; i < n; i++) k.box([(k.random() - 0.5) * 0.08, 0.1 + (y * (h - 0.1)) / rows, -d / 2 + ((i + 0.5) * d) / n], [w, (h - 0.1) / rows - 0.012, d / n - 0.012], shade(color, (k.random() - 0.5) * 0.2), 'wood');
      for (const x of [-w * 0.3, w * 0.3]) k.box([x, 0.08, 0], [0.05, h - 0.06, d + 0.02], ORANGE);
    },
  },
  woodstove: {
    label: 'Wood stove', group: 'Forest', size: [null, [3.2, 2, 6], null], step: 15,
    build: (k, { size: [, h] }) => {
      k.solid([0, 0, 0], [0.86, 0.95, 0.7]);
      k.hot([0, 0, 0], [0.9, 0.74], 1);
      for (const x of [-0.32, 0.32]) for (const z of [-0.24, 0.24]) k.box([x, 0, z], [0.07, 0.2, 0.07], DARK, 'metal');
      k.box([0, 0.18, 0], [0.84, 0.68, 0.66], 0x2f3336, 'metal');
      k.box([0, 0.86, 0], [0.94, 0.06, 0.76], 0x24282a, 'metal');
      k.box([0, 0.34, 0.34], [0.5, 0.38, 0.03], 0x3f4549, 'metal');
      k.box([0, 0.39, 0.36], [0.38, 0.26, 0.012], 0xff6a1c, undefined, { glow: true, noShadow: true });
      for (let i = 0; i < 5; i++) k.box([-0.16 + i * 0.08, 0.38, 0.37], [0.016, 0.28, 0.012], 0x24282a);
      k.bar([0.0, 0.9, -0.18], [0.0, h, -0.18], 0.09, 0x3a3f42, 'metal', 12);
      k.item('pot', [0.24, 0.92, 0.06], 40);
      k.lamp([0, 0.7, 0.8], 0xff8a35, 17, 7);
      for (let i = 0; i < 7; i++) log(k, [0.72 + (i % 3) * 0.17 - (i > 2 ? 0.08 : 0) , 0.09 + Math.floor(i / 3) * 0.15, -0.26], [0.72 + (i % 3) * 0.17 - (i > 2 ? 0.08 : 0), 0.09 + Math.floor(i / 3) * 0.15, 0.24], 0.08);
    },
  },
  campfire: {
    label: 'Camp fire', group: 'Forest',
    build: (k) => {
      k.hot([0, 0, 0], [0.9, 0.9], 0.7);
      for (let i = 0; i < 10; i++) k.ball([Math.sin(i * 0.628) * 0.6, -0.04, Math.cos(i * 0.628) * 0.6], [0.3, 0.24, 0.26], shade(0x6b7070, (k.random() - 0.5) * 0.3));
      for (let i = 0; i < 5; i++) k.bar([Math.sin(i * 1.26) * 0.44, 0.04, Math.cos(i * 1.26) * 0.44], [Math.sin(i * 1.26 + 3) * 0.08, 0.5, Math.cos(i * 1.26 + 3) * 0.08], 0.06, 0x2c211a, 'wood', 7);
      k.pillar([0, 0, 0], 0.4, 0.07, 0xff5a14, { sides: 12, glow: true });
      k.fire([0, 0.04, 0], 0.42, 1.25);
      k.fire([0.16, 0.04, 0.12], 0.24, 0.8);
      k.steam([0, 1.2, 0], 1.4, 4, 0.3, 0x8a8480);
      k.lamp([0, 0.95, 0], 0xff8a35, 34, 11);
    },
  },
  beartrap: {
    label: 'Bear trap', group: 'Fight', step: 15,
    build: (k) => {
      k.out.traps.push({ at: k.to([0, 0, 0]) });
    },
  },
  tent: {
    label: 'Tent', group: 'Forest', size: [[2.4, 1.6, 4], [1.8, 1.2, 2.6], [3, 2, 5]], color: '#8a7a44', step: 15,
    build: (k, { size: [w, h, d], color }) => {
      for (const s of [-1, 1]) {
        k.solid([s * w * 0.3, 0, 0], [w * 0.4, h * 0.6, d]);
        const a = (Math.atan2(h, w / 2) * 180) / Math.PI;
        for (let i = 0; i < 5; i++) k.box([s * w * 0.25, h / 2 - 0.03, -d / 2 + ((i + 0.5) * d) / 5], [Math.hypot(h, w / 2) + 0.12, 0.04, d / 5 + 0.01], shade(color, (k.random() - 0.5) * 0.14 + (s > 0 ? 0.04 : -0.08)), undefined, { tilt: [0, -s * a] });
        for (const z of [-d / 2, d / 2]) k.bar([s * 0.02, h, z], [s * (w / 2 + 0.6), 0, z + Math.sign(z) * 0.3], 0.008, 0xd8d0bf, undefined, 3);
      }
      k.solid([0, 0, -d / 2 + 0.2], [w * 0.6, h * 0.8, 0.3]);
      for (const z of [-d / 2 + 0.03, d / 2 - 0.03]) k.bar([0, 0, z], [0, h + 0.08, z], 0.025, 0x6b4a32, 'wood');
      k.box([0, 0.01, 0], [w * 0.8, 0.02, d], 0x3a3a2c);
      k.ball([0, 0, -d * 0.1], [0.7, 0.24, 1.6], 0x3d5a58);
    },
  },
  dummy: {
    label: 'Test dummy', group: 'Forest', kinds: { target: 'With a target', shot: 'Fallen over' }, step: 15,
    build: (k, { kind }) => {
      if (kind === 'shot') {
        k.box([0, 0, 0], [0.5, 0.05, 0.5], DARK, 'metal');
        k.ball([0.2, 0.02, 0.7], [0.42, 0.26, 0.7], 0xb9b3a4);
        k.ball([0.3, 0.04, 1.2], [0.22, 0.24, 0.26], 0xb9b3a4);
        return;
      }
      k.solid([0, 0, 0], [0.4, 1.7, 0.34], true);
      k.box([0, 0, 0], [0.6, 0.06, 0.6], DARK, 'metal');
      k.bar([0, 0, 0], [0, 0.9, 0], 0.035, STEEL, 'metal');
      k.ball([0, 0.72, 0], [0.4, 0.4, 0.28], 0xb9b3a4);
      k.ball([0, 0.94, 0], [0.48, 0.5, 0.3], 0xc9c3b2);
      k.ball([0, 1.48, 0], [0.22, 0.26, 0.25], 0xc9c3b2);
      for (const s of [-1, 1]) {
        k.bar([s * 0.24, 1.34, 0], [s * 0.42, 1.12, 0.12], 0.055, 0xb9b3a4, undefined, 8);
        k.bar([s * 0.42, 1.12, 0.12], [s * 0.26, 1.24, 0.4], 0.045, 0xb9b3a4, undefined, 8);
      }
      for (const [r, c] of [[0.13, 0xb33324], [0.085, 0xe9e4d8], [0.04, 0xb33324]]) k.bar([0, 1.2, 0.13], [0, 1.2, 0.165 - r * 0.05], r, c, undefined, 14);
      k.box([0, 1.58, 0.13], [0.12, 0.03, 0.02], 0xff5a3c, undefined, { glow: true });
    },
  },
  lookout: {
    label: 'Watchtower', group: 'Forest', size: [[2.6, 2, 5], [2.6, 1.5, 5], null], step: 90,
    build: (k, { size: [w, h] }) => {
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.block([x * (w / 2 - 0.12), 0, z * (w / 2 - 0.12)], [0.2, h + 2.1, 0.2], BARK, 'wood', { slender: true });
      k.block([0, h - 0.12, 0], [w, 0.12, w], 0x6b4a32, 'wood');
      for (const s of [-1, 1]) {
        k.bar([-w / 2 + 0.1, 0.2, s * (w / 2 - 0.1)], [w / 2 - 0.1, h - 0.2, s * (w / 2 - 0.1)], 0.05, BARK, 'wood');
        k.block([s * (w / 2 - 0.05), h, 0], [0.08, 0.7, w - 0.2], 0x6b4a32, 'wood', { slender: true });
      }
      k.block([0, h, -w / 2 + 0.05], [w - 0.2, 0.7, 0.08], 0x6b4a32, 'wood', { slender: true });
      for (const s of [-1, 1]) k.box([0, h + 2.1, s * w * 0.28], [w + 0.6, 0.08, w * 0.66], 0x54483a, 'wood', { tilt: [s * 18, 0] });
      k.stairs([0, 0, w / 2 + h * 1.35], 0.9, Math.round(h / 0.2), h / Math.round(h / 0.2), (h * 1.35) / Math.round(h / 0.2), 0x6b4a32);
      k.box([0, h + 1.75, 0.2], [0.3, 0.24, 0.3], 0xffcf8a, undefined, { glow: true });
      k.lamp([0, h + 1.5, 0.6], 0xffa04a, 16, 9);
    },
  },
  creek: {
    label: 'Water', group: 'Forest', size: [[4, 1.5, 12], null, [16, 2, 44]], color: '#2c4a50', kinds: { running: 'Running', still: 'Still' }, step: 90,
    build: (k, { size: [w, , l], color, kind }) => {
      k.box([0, 0.004, 0], [w + 0.7, 0.01, l], 0x4a4438, undefined, { noShadow: true });
      k.water([0, 0.035, 0], [w, l], color, kind === 'running' ? 0.9 : 0);
      for (let z = -l / 2 + 0.3; z < l / 2; z += 0.55) for (const s of [-1, 1]) {
        const r = 0.24 + k.random() * 0.42;
        k.ball([s * (w / 2 + (k.random() - 0.4) * 0.5), -r * 0.35, z], [r * 1.3, r, r * 1.2], shade(0x6b7070, (k.random() - 0.5) * 0.36));
      }
      for (let i = 0; i < (w * l) / 9; i++) {
        const r = 0.2 + k.random() * 0.35;
        k.ball([(k.random() - 0.5) * w * 0.8, -r * 0.4, (k.random() - 0.5) * l], [r * 1.4, r, r * 1.2], shade(0x596060, (k.random() - 0.5) * 0.3));
      }
    },
  },
  supplies: {
    label: 'Halden supplies', group: 'Forest', size: [[2, 1, 5], null, null], color: '#4d5240', step: 15,
    build: (k, { size: [w], color }) => {
      k.solid([0, 0, 0], [w, 1.05, 1.1]);
      const n = Math.max(1, Math.round(w / 1));
      for (let i = 0; i < n; i++) for (const y of i % 2 && n > 1 ? [0] : [0, 0.54]) {
        const x = -w / 2 + ((i + 0.5) * w) / n;
        k.box([x, y, 0], [w / n - 0.05, 0.5, 1], shade(color, (k.random() - 0.5) * 0.14), 'metal');
        for (const s of [-0.3, 0.3]) k.box([x + s * (w / n), y - 0.005, 0], [0.07, 0.52, 1.03], shade(color, -0.35), 'metal');
        k.paint('HALDEN', [x, y + 0.28, 0.53], 0.15, '#e0b25a');
        k.box([x, y + 0.4, 0.52], [0.16, 0.06, 0.05], STEEL, 'metal');
      }
    },
  },
  antlers: {
    label: 'Trophies', group: 'Forest', size: [[2.4, 0.8, 7], null, null], wall: 1.9, step: 15,
    build: (k, { size: [w] }) => {
      for (let x = -w / 2 + 0.4; x < w / 2; x += 0.95) {
        k.box([x, -0.2, 0.02], [0.3, 0.42, 0.05], 0x4a2f1e, 'wood');
        k.ball([x, -0.02, 0.1], [0.14, 0.18, 0.16], 0xd8cdb4);
        for (const s of [-1, 1]) {
          let p: [number, number, number] = [x + s * 0.04, 0.12, 0.1];
          for (const [dx, dy, r] of [[0.12, 0.14, 0.02], [0.13, 0.2, 0.017], [0, 0.2, 0.013]]) {
            const q: [number, number, number] = [p[0] + s * dx, p[1] + dy, p[2] + 0.06];
            k.bar(p, q, r, 0xb8a27a, undefined, 6);
            k.bar(q, [q[0] - s * 0.06, q[1] + 0.13, q[2] + 0.05], r * 0.7, 0xb8a27a, undefined, 5);
            p = q;
          }
        }
      }
    },
  },
});
