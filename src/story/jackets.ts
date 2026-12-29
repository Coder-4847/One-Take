import { MARA, type Look, type Palette } from '../player/characterMesh';
import type { Grade } from '../combat/take';
import { SCENES } from './chapters';

/** What she can wear. Each one is earned, never bought. */
export interface Jacket { id: string; name: string; how: string; colours: Partial<Palette>; earned: (won: Readonly<Record<string, { grade: Grade }>>) => boolean }
const count = (won: Readonly<Record<string, { grade: Grade }>>, grades: string) => Object.values(won).filter((w) => grades.includes(w.grade)).length;

export const JACKETS: readonly Jacket[] = [
  { id: 'rust', name: 'Rust', how: 'Her own.', colours: {}, earned: () => true },
  { id: 'market', name: 'Night market', how: 'Win the noodle bar and Lantern Alley.', colours: { jacket: 0x1f7a78, jacketDark: 0x12504f, shirt: 0x1a1d22, trousers: 0x2b2f38 }, earned: (w) => !!w['1-1'] && !!w['1-2'] },
  { id: 'courier', name: 'Courier', how: 'Win five scenes.', colours: { jacket: 0xe0a31c, jacketDark: 0x9c6d0e, shirt: 0x202226, trousers: 0x30343c, shoe: 0x26272b, sole: 0xd9d2c2 }, earned: (w) => Object.keys(w).length >= 5 },
  { id: 'crew', name: 'Crew black', how: 'Earn an A or better in three scenes.', colours: { jacket: 0x23262b, jacketDark: 0x14161a, shirt: 0x8f1d24, trousers: 0x1b1d22, shoe: 0x1a1b1e, sole: 0xb8492a }, earned: (w) => count(w, 'SA') >= 3 },
  { id: 'white', name: 'White suit', how: 'Beat the Collector.', colours: { jacket: 0xe8e2d4, jacketDark: 0xb9b2a2, shirt: 0x1d1f24, trousers: 0xd9d2c3, belt: 0xb8492a, shoe: 0x2a2523, sole: 0x17181a }, earned: (w) => !!w['1-10'] },
  { id: 'league', name: 'Maple League', how: 'Beat the Neighbour.', colours: { jacket: 0x2f5b8a, jacketDark: 0x1c3a5c, shirt: 0xe9e2cf, trousers: 0xd8d2c2, belt: 0xb33324, shoe: 0xb33324, sole: 0xe9e2cf }, earned: (w) => !!w['2-10'] },
  { id: 'line', name: 'Night line', how: 'Beat the Conductor.', colours: { jacket: 0x24483c, jacketDark: 0x142c25, shirt: 0xd9b45a, trousers: 0x1f2628, belt: 0xd9b45a, shoe: 0x17181c, sole: 0xb5532a }, earned: (w) => !!w['3-10'] },
  { id: 'ranger', name: 'Forest ranger', how: 'Beat the Hunter.', colours: { jacket: 0x8a5a2c, jacketDark: 0x573617, shirt: 0x3f5136, trousers: 0x3a3a2e, belt: 0x2a1f16, shoe: 0x4a3320, sole: 0x1c1814 }, earned: (w) => !!w['4-10'] },
  { id: 'oilskin', name: 'Oilskin', how: 'Beat the Foreman.', colours: { jacket: 0xd9a514, jacketDark: 0x8f6a08, shirt: 0x1f4a58, trousers: 0x20292e, belt: 0xb5431f, shoe: 0x15181a, sole: 0xd9a514 }, earned: (w) => !!w['5-10'] },
  { id: 'red', name: 'Red carpet', how: 'Earn an S in five scenes.', colours: { jacket: 0xa3132b, jacketDark: 0x66091a, shirt: 0xd8b04a, trousers: 0x17181c, belt: 0xd8b04a, shoe: 0x17181c, sole: 0xa3132b }, earned: (w) => count(w, 'S') >= Math.min(5, SCENES.length) },
];
export const findJacket = (id: string) => JACKETS.find((j) => j.id === id) ?? JACKETS[0];
/** How she looks in it. One that is not hers yet stays on the hook. */
export const wearing = (id: string, won: Parameters<Jacket['earned']>[0]): Look => {
  const j = findJacket(id);
  return { ...MARA, palette: { ...MARA.palette, ...(j.earned(won) ? j.colours : {}) } };
};
