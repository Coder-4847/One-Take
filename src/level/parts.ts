import { shade } from './kit';
import { define } from './partTypes';
import { MISSILES, WEAPONS, type WeaponKind } from '../combat/weapons';
import { BUILDING_PARTS } from './parts/building';
import { ROOM_PARTS } from './parts/room';
import { STREET_PARTS } from './parts/street';
import { MARKET_PARTS } from './parts/market';
import { LIGHT_PARTS } from './parts/light';
import { GARDEN_PARTS } from './parts/garden';
import { RAILWAY_PARTS } from './parts/railway';
import { FOREST_PARTS } from './parts/forest';
import { PORT_PARTS } from './parts/port';

const PLAY_PARTS = define({
  door: {
    label: 'Enemy door', group: 'Fight', step: 90, kinds: { curtain: 'Curtain', steel: 'Steel door' },
    // The wall itself is opened by the builder.
    build: (k, { kind }) => void k.out.doors.push({ at: k.to([0, 0, 0]), kind }),
  },
  weapon: {
    label: 'Weapon', group: 'Fight', kinds: Object.fromEntries(Object.entries(WEAPONS).filter(([id]) => !MISSILES.has(id as WeaponKind)).map(([id, w]) => [id, w.name])),
    build: (k, { kind }) => k.item(kind as WeaponKind, [0, 0, 0]),
  },
  dishes: {
    label: 'Bowls and bottles', group: 'Fight', kinds: { mixed: 'Mixed', bottles: 'Bottles', bowls: 'Bowls' },
    build: (k, { kind }) => {
      for (const [i, [x, z]] of [[-0.24, 0.05], [0.02, -0.12], [0.26, 0.06], [0.08, 0.16]].entries()) {
        const what = kind === 'bottles' ? 'bottle' : kind === 'bowls' ? 'bowl' : (['bowl', 'bottle', 'jar', 'bowl'] as const)[i];
        k.breaks(what, [x, 0, z], what === 'bowl' ? k.pick([0xe9e0cf, 0x2d6d78, 0xb33a28]) : k.pick([0x4f8a5c, 0x8a4a24, 0x3f7f93, 0xc99a3c]));
      }
    },
  },
  exit: {
    label: 'Way out', group: 'Fight', step: 15,
    build: (k) => {
      k.out.exit = k.to([0, 0, 0]);
      k.box([0, 0.004, 0], [1.5, 0.008, 1.5], 0x1f4a3a, undefined, { noShadow: true });
      for (const [x, z, w, d] of [[0, 0.72, 1.5, 0.06], [0, -0.72, 1.5, 0.06], [0.72, 0, 0.06, 1.5], [-0.72, 0, 0.06, 1.5]]) k.box([x, 0.01, z], [w, 0.01, d], 0x4fe08a, undefined, { glow: true, noShadow: true });
    },
  },
  mark: {
    label: 'Mark on her way', group: 'Fight', kinds: { run: 'Runs here', hop: 'Jumps over', smash: 'Breaks through', wait: 'Waits here' }, step: 15,
    // Only a chase uses these, in the order they were placed.
    build: (k, { kind }) => void k.out.chase.push({ at: k.to([0, 0, 0]), how: kind as 'run' }),
  },
  zip: {
    label: 'Zip line', group: 'Fight', size: [null, [4.2, 3, 7.5], [10, 5, 30]],
    build: (k, { size: [, h, l] }) => {
      const low = Math.max(2.35, h - l * 0.16);
      k.out.zips.push({ from: k.to([0, h, 0]), to: k.to([0, low, l]) });
      for (const [z, y] of [[-0.3, h], [l + 0.3, low]]) {
        for (const x of [-0.45, 0.45]) k.block([x, 0, z], [0.13, y + 0.25, 0.13], 0x39424a, 'metal', { slender: true });
        k.box([0, y + 0.13, z], [1.1, 0.14, 0.16], 0x39424a, 'metal');
        k.box([0, y + 0.02, z], [0.2, 0.16, 0.24], 0xc9a24a, 'metal');
        for (const x of [-0.45, 0.45]) k.box([x, 0, z], [0.34, 0.05, 0.34], shade(0x39424a, -0.3), 'metal');
      }
    },
  },
});

/** Everything a level can be made of. */
export const PARTS = { ...PLAY_PARTS, ...BUILDING_PARTS, ...ROOM_PARTS, ...STREET_PARTS, ...MARKET_PARTS, ...LIGHT_PARTS, ...GARDEN_PARTS, ...RAILWAY_PARTS, ...FOREST_PARTS, ...PORT_PARTS };
export type PartName = keyof typeof PARTS;
