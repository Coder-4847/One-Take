import type { Kit, Tune } from './tunes';

/**
 * Music of the later chapters. Each chapter has a few pieces of its own, and every scene plays one
 * of them its own way: another key, another pace, another melody or another drummer.
 */
const _ = null;
const i = [0, 7, 12, 15, 19], i6 = [0, 7, 9, 15, 21], i9 = [0, 7, 14, 15, 22], I = [0, 7, 12, 16, 19], I6 = [0, 7, 9, 16, 21], VI = [-4, 3, 8, 12, 15], III = [3, 10, 15, 19, 22], VII = [-2, 5, 10, 14, 17], iv = [-7, 5, 8, 12, 17], IV = [-7, 5, 9, 12, 17], V = [-5, 2, 7, 11, 14], v = [-5, 2, 7, 10, 14], II = [1, 8, 13, 17, 20], ii = [2, 9, 12, 17, 21], dim = [6, 12, 15, 21, 24];
const none = '................';

// ---- Kits
const LOUNGE: Kit = { kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.xx..x.x.xx..x.', tom: none, wood: '..x..x....x..x..', clank: none };
const SURF: Kit = { kick: 'X..x..X.X..x..X.', snare: '....X..x....X...', hat: 'x.x.x.x.x.x.x.x.', tom: '..............xx', wood: none, clank: none };
const MARCH: Kit = { kick: 'X...X...X...X...', snare: 'x.xxx.x.x.xxX.xx', hat: none, tom: '..x...x...x...x.', wood: none, clank: none };
const RAILS: Kit = { kick: 'X.x...X.X.x...X.', snare: '....X.......X...', hat: 'xxx.xxx.xxx.xxx.', tom: none, wood: none, clank: 'x..x....x..x....' };
const TUNNEL: Kit = { kick: 'X.....x.....X...', snare: '........X.......', hat: '..x...x...x...x.', tom: '..............x.', wood: none, clank: '....x.......x..x' };
const STICKS: Kit = { kick: 'X.......x.X.....', snare: none, hat: none, tom: 'x..x..x.x..x..xx', wood: 'x.xx.x.xx.xx.x.x', clank: none };
const AXES: Kit = { kick: 'X...x...X...x...', snare: none, hat: '..x...x...x...x.', tom: 'X.....x.X.....xx', wood: '....X.......X...', clank: '....X.......X...' };
const CREEP: Kit = { kick: 'x.........x.....', snare: none, hat: none, tom: '......x.........', wood: '..x.......x..x..', clank: none };

const HAMMER: Kit = { kick: 'X..x..X...X.x...', snare: '....X.......X..x', hat: 'x.x.x.x.x.x.x.x.', tom: '..............X.', wood: none, clank: 'X.....x...x..x..' };
const TIDEWAY: Kit = { kick: 'X.......X.......', snare: none, hat: none, tom: 'x.....x...x...x.', wood: none, clank: '....X.......X...' };
const JUKE: Kit = { kick: 'X.....X.X.......', snare: '....X.......X...', hat: 'x.xxx.xxx.xxx.xx', tom: none, wood: '..x...x...x...x.', clank: none };
const CIRCUIT: Kit = { kick: 'X...X...X...X...', snare: '........X......x', hat: 'xxxxxxxxxxxxxxxx', tom: none, wood: 'x..x..x..x..x.x.', clank: '......x.......x.' };

/** Another way to play a melody: turned upside down round a note, backwards bar by bar, or an octave up. */
const over = (l: Tune['lead'], round = 7) => l.map((n) => (n === null ? n : round * 2 - n));
const back = (l: Tune['lead']) => Array.from({ length: l.length / 8 }, (_x, b) => l.slice(b * 8, b * 8 + 8)).reverse().flat();
const up = (l: Tune['lead'], by = 12) => l.map((n) => (n === null ? n : n + by));
/** Louder drums for the end of a chapter. */
const full = (k: Kit): Kit => ({ ...k, kick: k.kick.replace(/x/g, 'X'), snare: k.snare === none ? '....X.......X...' : k.snare, hat: k.hat === none ? 'x.x.x.x.x.x.x.x.' : k.hat });

// ---- Chapter 2: music for a cocktail party where everybody smiles too long
const HEDGE: Tune = {
  bpm: 112, key: 2, swing: 0.24, chords: [I6, ii, I6, V], voice: 'keys', kit: LOUNGE, pad: 0.8,
  bass: [0, _, _, _, 4, _, _, 0, 7, _, _, _, 9, _, 7, _, 0, _, _, _, 4, _, _, 0, 7, _, 6, _, 5, _, 2, _],
  arp: [_, _, 3, _, _, _, 4, _, _, _, 3, _, 4, _, _, _],
  lead: [16, _, 14, 12, _, 9, 12, _, 14, _, 12, 9, _, _, _, _, 16, _, 14, 12, _, 16, 19, _, 18, _, 17, _, 14, _, _, 11],
};
const LAWN: Tune = {
  bpm: 134, key: -2, chords: [i, i, iv, V], voice: 'pluck', kit: SURF,
  bass: [0, _, 0, _, 3, _, 3, _, 5, _, 5, _, 7, _, 5, 3, 0, _, 0, _, 3, _, 3, _, 5, _, 5, _, 7, _, 10, _],
  arp: [2, 2, 3, 2, 4, 2, 3, 2, 2, 2, 3, 2, 4, 3, 2, 3],
  lead: [12, 12, 15, 12, 17, _, 15, 12, 12, 12, 15, 12, 10, _, 7, _, 17, 17, 20, 17, 22, _, 20, 17, 19, _, 18, _, 17, 14, 11, _],
};
const WATCHERS: Tune = {
  bpm: 98, key: -4, chords: [i6, dim, i6, V], voice: 'strings', kit: { ...LOUNGE, snare: none, wood: 'x...x...x...x...' }, pad: 1.1,
  bass: [0, _, _, _, _, _, _, 0, _, _, _, _, -1, _, _, _, 0, _, _, _, _, _, _, 0, _, _, 3, _, 2, _, 1, _],
  arp: [0, _, 4, _, 3, _, 4, _, 0, _, 4, _, 2, _, 4, _],
  lead: [21, _, _, 19, _, _, 18, _, 15, _, _, _, 18, _, _, _, 21, _, _, 19, _, _, 24, _, 23, _, _, _, 14, _, _, _],
};
const LEAGUE: Tune = {
  bpm: 124, key: 5, chords: [I, IV, I, V], voice: 'brass', kit: MARCH,
  bass: [0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, _, _, 4, _, 2, _, 0, _, 7, _],
  arp: [2, _, 3, _, 4, _, 3, _, 2, _, 3, _, 4, 4, 4, _],
  lead: [7, _, 7, 9, 12, _, 12, _, 9, _, 12, 14, 16, _, _, _, 16, _, 14, 12, 14, _, 12, 9, 7, _, 11, _, 14, _, _, _],
};

// ---- Chapter 3: steel, a relay that ticks, and the line in the dark
const TOKENS: Tune = {
  bpm: 116, key: -3, chords: [i, i, VII, VI], voice: 'pluck', kit: TUNNEL,
  bass: [0, _, _, 0, _, _, 10, _, 12, _, _, 0, _, _, 3, _, 0, _, _, 0, _, _, 10, _, 12, _, 10, _, 7, _, 3, _],
  arp: [4, _, 2, _, _, 3, _, 2, 4, _, 2, _, _, 3, _, 2],
  lead: [_, _, 12, _, _, 10, 7, _, _, _, 12, _, _, 15, 14, _, _, _, 10, _, _, 14, 12, _, _, 8, _, 7, _, 3, _, _],
};
const SLEEPERS: Tune = {
  bpm: 140, key: -1, chords: [i, i, III, VII], voice: 'brass', kit: RAILS,
  bass: [0, 0, 0, _, 0, 0, 0, _, 0, 0, 0, _, 0, 0, 0, _, 0, 0, 0, _, 0, 0, 0, _, 3, 3, 3, _, 5, 5, 5, _],
  arp: [2, _, 3, 2, _, 3, 2, _, 4, _, 3, 4, _, 3, 2, _],
  lead: [0, _, _, _, 3, _, 5, _, 7, _, _, _, _, _, 5, 3, 10, _, _, _, 7, _, 10, _, 9, _, 5, _, 2, _, _, _],
};
const SUPPER: Tune = {
  bpm: 108, key: 1, swing: 0.3, chords: [i9, VI, ii, V], voice: 'keys', kit: { ...LOUNGE, hat: 'x..xx..xx..xx..x' }, pad: 0.7,
  bass: [0, _, _, _, 3, _, _, _, 5, _, _, _, 6, _, _, _, 7, _, _, _, 5, _, _, _, 3, _, _, _, 2, _, -1, _],
  arp: [_, _, 4, _, _, 3, _, _, 4, _, _, _, 3, _, 4, _],
  lead: [14, _, 15, 14, 12, _, 7, _, 15, _, 12, 8, _, _, 7, _, 14, _, 17, 16, 14, _, 12, _, 11, _, 14, 17, 19, _, _, _],
};
const RELAY: Tune = {
  bpm: 120, key: -5, chords: [i, II, i, dim], voice: 'strings', kit: { ...TUNNEL, wood: 'x.x.x.x.x.x.x.x.' },
  bass: [0, _, _, _, 0, _, _, _, 0, _, _, _, 0, _, 1, _, 0, _, _, _, 0, _, _, _, 6, _, _, _, 5, _, 1, _],
  arp: [2, _, 2, _, 2, _, 2, _, 3, _, 3, _, 3, _, 4, _],
  lead: [12, _, _, 13, 12, _, _, _, 13, _, _, 17, 13, _, _, _, 12, _, _, 15, 19, _, 18, _, 18, _, _, _, 12, _, _, _],
};

// ---- Chapter 4: drums, wood on wood, and a melody that waits behind a tree
const TIMBER: Tune = {
  bpm: 102, key: -4, chords: [i, VII, i, v], voice: 'strings', kit: AXES, pad: 1.1,
  bass: [0, _, _, _, 0, _, _, 0, 0, _, _, _, 0, _, -2, _, 0, _, _, _, 0, _, _, 0, 3, _, _, _, -2, _, _, _],
  arp: [0, _, _, 2, _, _, 1, _, 0, _, _, 2, _, _, 3, _],
  lead: [0, _, 3, _, 5, _, 7, _, 5, _, 3, _, -2, _, _, _, 0, _, 3, _, 7, _, 10, _, 7, _, 5, 3, 2, _, _, _],
};
const FOG: Tune = {
  bpm: 80, key: -6, chords: [i, II, dim, i], voice: 'strings', kit: CREEP, pad: 1.3,
  bass: [0, _, _, _, _, _, _, _, _, _, _, _, _, _, 0, _, 0, _, _, _, _, _, _, _, 1, _, _, _, _, _, _, _],
  arp: [_, _, _, _, 4, _, _, _, _, _, _, _, 3, _, _, _],
  lead: [_, _, 12, _, _, _, 13, _, _, _, 8, _, _, _, _, _, _, _, 18, _, _, _, 15, _, _, _, 12, _, 13, 12, _, _],
};
const TRACKS: Tune = {
  bpm: 128, key: -2, chords: [i, i, iv, v], voice: 'pluck', kit: STICKS,
  bass: [0, _, _, 0, _, _, 0, _, _, 0, _, _, 0, _, 3, _, 0, _, _, 0, _, _, 0, _, _, 5, _, _, 3, _, -2, _],
  arp: [2, _, _, 3, _, _, 4, _, _, 3, _, _, 2, _, 3, _],
  lead: [7, _, _, 10, _, _, 12, _, 10, _, 7, _, 5, _, 3, _, 5, _, _, 8, _, _, 12, _, 10, _, 7, _, 2, _, _, _],
};
const STOVE: Tune = {
  bpm: 118, key: 3, swing: 0.18, chords: [i, III, IV, i], voice: 'pluck', kit: { ...STICKS, snare: '....x.......x...', kick: 'X...x...X...x...' }, pad: 0.6,
  bass: [0, _, _, _, 7, _, _, _, 0, _, _, _, 10, _, 7, _, 3, _, _, _, 10, _, _, _, 5, _, _, _, 3, _, 0, _],
  arp: [4, 3, _, 2, 3, _, 4, _, 4, 3, _, 2, 3, 4, 3, _],
  lead: [12, _, 15, 17, 19, _, 17, 15, 15, _, 19, _, 22, _, 19, _, 21, 19, 17, _, 17, _, 15, 12, 12, _, 10, 12, _, _, _, _],
};

// ---- Chapter 5: hammers on steel, a sea shanty gone wrong, and something that counts to sixteen
const STORMWARD: Tune = {
  bpm: 126, key: -5, chords: [i, VI, III, VII], voice: 'brass', kit: HAMMER, pad: 1.1,
  bass: [0, _, 0, 0, _, 0, _, 0, -4, _, -4, -4, _, -4, _, -4, 3, _, 3, 3, _, 3, _, 3, -2, _, -2, -2, _, -2, 2, _],
  arp: [2, _, 3, _, 4, _, 3, 2, _, 2, 3, _, 4, _, 3, _],
  lead: [0, _, 7, _, 12, _, 10, 7, 8, _, _, 7, 3, _, _, _, 7, _, 10, _, 15, _, 14, 10, 14, _, _, 10, 5, _, _, _],
};
const SHANTY: Tune = {
  bpm: 116, key: 0, swing: 0.28, chords: [i, VII, iv, V], voice: 'keys', kit: JUKE, pad: 0.7,
  bass: [0, _, _, 7, _, _, 0, _, -2, _, _, 5, _, _, -2, _, 5, _, _, 12, _, _, 5, _, 7, _, _, 2, _, _, 7, _],
  arp: [_, _, 3, _, _, 4, _, _, _, _, 3, _, _, 4, 3, _],
  lead: [12, _, 12, 14, 15, _, 12, _, 14, _, 10, _, 5, _, _, _, 17, _, 17, 15, 12, _, 8, _, 11, _, 14, _, 19, _, _, _],
};
const DEEP: Tune = {
  bpm: 92, key: -7, chords: [i, II, i, VII], voice: 'strings', kit: TIDEWAY, pad: 1.4,
  bass: [0, _, _, _, _, _, 0, _, 1, _, _, _, _, _, _, _, 0, _, _, _, _, _, 0, _, -2, _, _, _, _, _, -1, _],
  arp: [0, _, _, _, 2, _, _, _, 3, _, _, _, 2, _, _, _],
  lead: [12, _, _, _, 15, _, _, _, 13, _, _, 12, 8, _, _, _, 7, _, _, _, 12, _, _, _, 10, _, _, 7, 5, _, _, _],
};
const COUNTING: Tune = {
  bpm: 128, key: -3, chords: [i, dim, i, II], voice: 'pluck', kit: CIRCUIT,
  bass: [0, 0, _, 0, 0, _, 0, 0, 6, 6, _, 6, 6, _, 6, 6, 0, 0, _, 0, 0, _, 0, 0, 1, 1, _, 1, 1, _, 1, 1],
  arp: [2, 3, 4, 2, 3, 4, 2, 3, 2, 3, 4, 2, 3, 4, 3, 2],
  lead: [12, 12, _, 12, 15, _, 12, _, 18, 18, _, 18, 15, _, 12, _, 12, 12, _, 12, 19, _, 15, _, 13, 13, _, 17, 20, _, 13, _],
};

const boss = (t: Tune, bpm: number, lead = t.lead): Tune => ({ ...t, bpm, lead, voice: 'brass', kit: full(t.kit), pad: 1.1 });
export const CHAPTER_TUNES = {
  mapleLoop: HEDGE,
  openHouse: { ...WATCHERS, bpm: 110, key: -1, voice: 'keys' },
  yardSale: { ...HEDGE, bpm: 124, key: -3, voice: 'pluck', lead: back(HEDGE.lead) },
  fences: LAWN,
  pool: { ...LAWN, bpm: 118, key: 3, swing: 0.16, lead: over(LAWN.lead, 12), kit: LOUNGE },
  league: LEAGUE,
  basement: WATCHERS,
  blockParty: { ...LEAGUE, bpm: 132, key: 0, voice: 'pluck', kit: SURF, lead: [...LEAGUE.lead, ...up(back(LEAGUE.lead), 0)] },
  modelHome: { ...WATCHERS, bpm: 116, key: 2, lead: over(WATCHERS.lead, 15), kit: LOUNGE },
  neighbour: boss({ ...HEDGE, chords: [i6, dim, iv, V], kit: SURF, key: 0 }, 140, [12, _, 15, 12, _, 9, 12, _, 15, _, 12, 9, 6, _, _, _, 17, _, 15, 12, _, 8, 12, _, 14, _, 11, _, 7, _, 11, 14]),
  turnstiles: TOKENS,
  platform: { ...RELAY, bpm: 112, key: 0, voice: 'pluck', kit: TUNNEL },
  underpass: { ...TOKENS, bpm: 96, key: -6, voice: 'strings', lead: back(TOKENS.lead) },
  lastTrain: SLEEPERS,
  dining: SUPPER,
  signals: RELAY,
  trainRoof: { ...SLEEPERS, bpm: 146, key: 2, voice: 'strings', lead: up(back(SLEEPERS.lead)) },
  mail: { ...SLEEPERS, bpm: 128, key: -4, voice: 'pluck', lead: over(SLEEPERS.lead, 6) },
  depot: { ...TOKENS, bpm: 122, key: 1, voice: 'brass', kit: RAILS, lead: over(TOKENS.lead, 10) },
  conductor: boss({ ...RELAY, kit: RAILS, bass: SLEEPERS.bass, key: 0 }, 144),
  trailhead: TIMBER,
  logPile: { ...TIMBER, bpm: 114, key: -1, voice: 'brass', lead: back(TIMBER.lead) },
  sawmill: { ...TRACKS, bpm: 122, key: -5, voice: 'strings', kit: AXES, lead: over(TRACKS.lead, 6) },
  ambush: FOG,
  bunkhouse: STOVE,
  creek: { ...TIMBER, bpm: 108, key: 2, voice: 'pluck', kit: STICKS, lead: over(TIMBER.lead, 5) },
  trapLine: TRACKS,
  fireLine: { ...TRACKS, bpm: 142, key: 0, voice: 'brass', kit: full(STICKS), lead: up(TRACKS.lead, 0).reverse() },
  range: { ...STOVE, bpm: 126, key: -2, swing: 0, chords: [i, II, iv, v], voice: 'strings', lead: back(over(STOVE.lead, 15)) },
  hunter: { ...boss(FOG, 132, [...FOG.lead, ...over(FOG.lead, 13)]), voice: 'strings', kit: full({ ...STICKS, wood: CREEP.wood }), bass: TRACKS.bass },
  gateNine: STORMWARD,
  canyon: { ...COUNTING, bpm: 118, key: -6, chords: [i, i, iv, v], voice: 'brass', kit: HAMMER, lead: back(STORMWARD.lead) },
  underCrane: { ...DEEP, bpm: 112, key: -2, voice: 'brass', kit: full(TIDEWAY), lead: over(DEEP.lead, 10) },
  coldStore: { ...DEEP, bpm: 98, key: 1, arp: COUNTING.arp, kit: { ...CIRCUIT, kick: TIDEWAY.kick } },
  swinging: { ...STORMWARD, bpm: 142, key: 0, voice: 'strings', lead: up(back(STORMWARD.lead)) },
  canteen: SHANTY,
  customs: COUNTING,
  castOff: { ...SHANTY, bpm: 138, key: -4, swing: 0, voice: 'brass', kit: HAMMER, lead: over(SHANTY.lead, 12) },
  holdThree: { ...COUNTING, bpm: 134, key: 2, voice: 'strings', bass: DEEP.bass, lead: over(COUNTING.lead, 15) },
  foreman: boss({ ...STORMWARD, chords: [i, II, VI, V], key: -2 }, 146, [...STORMWARD.lead, ...over(COUNTING.lead, 14)]),
  ending: { ...DEEP, bpm: 84, key: 0, chords: [VI, III, VII, i], voice: 'keys', kit: { ...TIDEWAY, clank: none, tom: none }, bass: [-4, _, _, _, _, _, 3, _, 3, _, _, _, _, _, -2, _, -2, _, _, _, _, _, 5, _, 0, _, _, _, 7, _, _, _], lead: [12, _, _, 10, 7, _, _, _, 7, _, _, 10, 15, _, _, _, 14, _, _, 10, 17, _, _, _, 15, _, 14, 10, 12, _, _, _] },
} satisfies Record<string, Tune>;
