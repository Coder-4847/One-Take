import { CHAPTER_TUNES } from './chapterTunes';

/** Music as plain data. Notes are half tones above the low D; `_` rests. */
const _ = null;
type Note = number | null;

/** A pattern has 16 steps in a bar: `X` loud, `x` normal, `.` nothing. */
export interface Kit { kick: string; snare: string; hat: string; tom: string; wood: string; clank: string }
export interface Tune {
  bpm: number;
  /** Moves the whole tune, in half tones. */
  key: number;
  /** One chord for each bar, lowest note first. */
  chords: readonly (readonly number[])[];
  /** Two bars in sixteenths, on top of the root of the chord. */
  bass: readonly Note[];
  /** Picks notes of the chord, in sixteenths. */
  arp: readonly Note[];
  /** Four bars in eighths. */
  lead: readonly Note[];
  voice: 'keys' | 'pluck' | 'strings' | 'brass';
  kit: Kit;
  /** Pushes every second eighth back, from 0 to 0.33. */
  swing?: number;
  /** Loudness of the pads. */
  pad?: number;
}

const i = [0, 7, 12, 15, 19], i9 = [0, 7, 14, 15, 22], VI = [-4, 3, 8, 12, 15], III = [3, 10, 15, 19, 22], VII = [-2, 5, 10, 14, 17], iv = [-7, 5, 8, 12, 17], V = [-5, 2, 7, 11, 14], v = [-5, 2, 7, 10, 14], II = [1, 8, 13, 17, 20];

/** The melody of the film. It returns in the title, the boss fight and the credits. */
export const THEME: readonly Note[] = [
  0, _, 3, _, 7, _, 5, 3,
  5, _, _, 3, 0, _, _, _,
  5, _, 7, _, 10, _, 8, 7,
  7, _, _, 11, 9, _, 7, _,
];
const CALM: Kit = { kick: 'x.......x.......', snare: '................', hat: '..x...x...x...x.', tom: '................', wood: '................', clank: '................' };
const STREET: Kit = { kick: 'X.....x.X...x...', snare: '....X.......X..x', hat: 'x.x.x.x.x.x.x.xx', tom: 'x..x..x.........', wood: '..x..x....x..x..', clank: '................' };

export const TUNES = {
  title: { bpm: 82, key: 0, chords: [i9, VI, iv, V], bass: [0, _, _, _, _, _, _, _, 0, _, _, _, _, _, 7, _, 0, _, _, _, _, _, _, _, 0, _, _, _, _, _, _, _], arp: [0, _, 2, _, 3, _, 4, _, 3, _, 2, _, 4, _, 3, _], lead: THEME, voice: 'keys', kit: CALM, pad: 1.2 },
  home: { bpm: 76, key: 3, chords: [VI, III, i9, VII], bass: [0, _, _, _, _, _, _, _, _, _, 0, _, _, _, _, _, 0, _, _, _, _, _, _, _, _, _, 7, _, _, _, _, _], arp: [1, _, _, 3, _, _, 4, _, _, 2, _, _, 3, _, _, _], lead: [12, _, _, 10, 7, _, _, _, 10, _, 7, _, 5, _, _, _, 7, _, _, 5, 3, _, 5, _, 5, _, _, 2, _, _, _, _], voice: 'keys', kit: CALM, pad: 1.1 },
  market: { bpm: 106, key: 0, chords: [i, i, VI, VII], bass: [0, _, _, 0, _, _, 0, _, _, _, 0, _, 7, _, 10, _, 0, _, _, 0, _, _, 0, _, 12, _, 10, _, 7, _, 5, _], arp: [2, _, 3, 4, _, 3, _, 2, _, 4, _, 3, 2, _, 3, _], lead: [12, _, 15, 12, 10, _, 7, _, 10, 12, _, 10, 7, _, 5, _, 8, _, 12, _, 15, _, 12, 8, 10, _, 14, _, 17, _, 14, _], voice: 'pluck', kit: STREET },
  alley: { bpm: 110, key: -2, chords: [i, VII, i, v], bass: [0, _, 0, _, _, 0, _, _, 0, _, _, 10, 12, _, _, _, 0, _, 0, _, _, 0, _, _, 7, _, _, 5, 3, _, _, _], arp: [3, _, _, 2, _, _, 4, _, 3, _, _, 2, _, 4, _, _], lead: [7, _, _, 7, 10, _, 12, _, 10, _, 7, _, 5, _, 3, _, 7, _, _, 7, 12, _, 15, _, 14, _, 10, _, 7, _, _, _], voice: 'pluck', kit: { ...STREET, kick: 'X..x..x.X..x....', wood: 'x..x..x...x.x...' } },
  court: { bpm: 100, key: 1, chords: [i, VI, VII, v], bass: [0, _, _, _, 0, _, _, 0, _, _, 0, _, 0, _, _, _, 0, _, _, _, 0, _, _, 0, _, _, 7, _, 5, _, 3, _], arp: [0, _, 2, _, 3, _, 2, _, 4, _, 2, _, 3, _, 2, _], lead: [0, _, _, 3, 7, _, _, _, 8, _, 7, _, 3, _, _, _, 10, _, _, 5, 10, _, 12, _, 14, _, 10, _, 7, _, _, _], voice: 'strings', kit: { ...STREET, tom: 'X..x..x.X..x..x.', snare: '........X.......' } },
  kitchen: { bpm: 128, key: -3, chords: [i, i, iv, V], bass: [0, _, 0, 0, _, 0, _, 0, 0, _, 0, 0, _, 0, 12, _, 0, _, 0, 0, _, 0, _, 0, 7, _, 7, 10, _, 12, 10, 7], arp: [2, 3, _, 4, 3, _, 2, 3, _, 4, 3, _, 2, _, 4, _], lead: [12, 15, _, 12, 15, _, 17, 15, 12, _, 10, 12, _, _, 7, _, 17, _, 15, 12, 17, _, 20, _, 19, _, 16, _, 14, _, 11, _], voice: 'pluck', kit: { kick: 'X...x...X...x...', snare: '....X.......X.x.', hat: 'xxxxxxxxxxxxxxxx', tom: '............x.xx', wood: 'x..x..x..x..x.x.', clank: '..x....x..x....x' } },
  fish: { bpm: 104, key: -4, chords: [i, II, i, v], bass: [0, _, _, _, _, _, 0, _, 0, _, _, _, 1, _, _, _, 0, _, _, _, _, _, 0, _, 0, _, _, 0, _, _, -2, _], arp: [4, _, _, _, 3, _, _, _, 2, _, _, 3, _, _, 4, _], lead: [12, _, _, _, 13, _, 12, _, 13, _, _, _, 8, _, _, _, 12, _, _, 10, 12, _, 15, _, 14, _, _, _, 10, _, _, _], voice: 'strings', kit: { ...STREET, kick: 'X.........x.....', clank: 'x.........x.....', wood: '................' } },
  roofs: { bpm: 134, key: 2, chords: [i, VI, III, VII], bass: [0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, 0, 0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 12, _, 10, _], arp: [0, 2, 3, 4, 3, 2, 4, 3, 0, 2, 3, 4, 3, 2, 4, 3], lead: [12, _, _, 7, 12, _, 15, _, 15, _, _, 12, 8, _, _, _, 19, _, _, 15, 10, _, 15, _, 17, _, 14, _, 10, _, 14, _], voice: 'pluck', kit: { kick: 'X...X...X...X...', snare: '....X.......X...', hat: '..x...x...x...x.', tom: '..............xx', wood: '................', clank: '................' }, pad: 1.3 },
  boiler: { bpm: 94, key: -5, chords: [i, i, II, i], bass: [0, _, _, 0, _, _, _, _, 0, _, _, _, _, _, 1, _, 0, _, _, 0, _, _, _, _, -2, _, _, _, 0, _, _, _], arp: [0, _, _, _, 2, _, _, _, 0, _, _, _, 3, _, 2, _], lead: [0, _, _, _, 0, _, 1, _, 0, _, _, _, _, _, _, _, 1, _, _, _, 5, _, 3, _, 0, _, _, _, _, _, _, _], voice: 'brass', kit: { kick: 'X..x....X.......', snare: '........X.......', hat: 'x...x...x...x...', tom: 'x..x..x.........', wood: '................', clank: '....X..x....X...' } },
  cards: { bpm: 118, key: 0, swing: 0.3, chords: [i9, iv, i9, V], bass: [0, _, _, _, 3, _, _, _, 5, _, _, _, 7, _, _, _, 12, _, _, _, 10, _, _, _, 7, _, _, _, 5, _, 6, _], arp: [_, _, _, _, 4, _, _, _, _, _, 3, _, 4, _, _, _], lead: [12, _, 15, _, 14, 12, _, 7, 8, _, 12, _, 10, 8, _, _, 7, _, 12, _, 15, _, 19, 18, 17, _, 14, _, 11, _, 7, _], voice: 'keys', kit: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x...x.x.x...x.x.', tom: '..............x.', wood: '................', clank: '................' } },
  yard: { bpm: 126, key: -1, chords: [i, VI, iv, V], bass: [0, 0, _, 0, 0, _, 0, _, 0, 0, _, 0, 0, _, 12, _, 0, 0, _, 0, 0, _, 0, _, 7, 7, _, 7, 5, _, 3, _], arp: [2, _, 2, _, 3, _, 3, _, 4, _, 4, _, 3, _, 2, _], lead: [0, _, 0, 3, 7, _, _, _, 8, _, 7, _, 3, _, _, _, 5, _, 5, 8, 12, _, _, _, 11, _, _, 7, 14, _, 11, _], voice: 'brass', kit: { kick: 'X.x...x.X.x.....', snare: '....X.......X...', hat: 'x.xxx.xxx.xxx.xx', tom: 'x.....x.....x.xx', wood: '................', clank: '..x.......x.....' } },
  collector: { bpm: 138, key: 0, chords: [i, II, i, V, i, VI, iv, V], bass: [0, _, 0, 0, _, 0, 0, _, 0, 0, _, 0, 1, _, 3, 1, 0, _, 0, 0, _, 0, 0, _, 12, _, 10, _, 8, _, 7, _], arp: [2, 3, 4, 3, 2, 3, 4, 3, 2, 3, 4, 3, 4, 3, 2, 3], lead: THEME, voice: 'brass', kit: { kick: 'X..x..X...X..x..', snare: '....X.......X..X', hat: 'x.x.x.x.x.x.x.x.', tom: 'X..X..X...X.X.XX', wood: '................', clank: '................' }, pad: 1.4 },
  training: { bpm: 98, key: 5, chords: [i, VII, VI, VII], bass: [0, _, _, _, 0, _, 0, _, _, _, 0, _, _, _, 7, _, 0, _, _, _, 0, _, 0, _, _, _, 0, _, 10, _, 7, _], arp: [3, _, 2, _, 4, _, 2, _, 3, _, 2, _, 4, _, 3, _], lead: [12, _, 10, _, 7, _, _, _, 5, _, 7, _, 10, _, _, _, 8, _, 7, _, 3, _, _, _, 5, _, 5, 7, 10, _, _, _], voice: 'pluck', kit: STREET },
  credits: { bpm: 92, key: 0, chords: [i9, VI, iv, V, VI, VII, i, i], bass: [0, _, _, 0, _, _, 0, _, 0, _, _, _, 7, _, _, _, 0, _, _, 0, _, _, 0, _, 0, _, 10, _, 7, _, 5, _], arp: [0, 2, 3, 2, 4, 2, 3, 2, 0, 2, 3, 2, 4, 3, 2, 3], lead: [...THEME, 8, _, 7, 8, 12, _, _, _, 10, _, 8, 10, 14, _, _, _, 12, _, _, 7, 15, _, 14, 12, 12, _, _, _, _, _, _, _], voice: 'keys', kit: STREET, pad: 1.4 },
  ...CHAPTER_TUNES,
} satisfies Record<string, Tune>;
export type TuneName = keyof typeof TUNES;
