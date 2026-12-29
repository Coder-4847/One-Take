import { parseLevel, type LevelData } from './format';
import { BUILT_IN } from './store';

const START = { groups: [{ men: ['porter'], at: [0, 0, 0], facing: 0 }, { men: ['any', 'any'] }, { men: ['any', 'any', 'any'] }] };

/** Where a new level begins. All of them can be played at once. */
export const TEMPLATES: { name: string; about: string; make: () => LevelData }[] = [
  {
    name: 'Empty street', about: 'Houses all round, open sky and rain. Two doors.',
    make: () => parseLevel({
      format: 1, name: 'My street', mood: 'neon', size: [14, 24], walls: 'houses', ground: 'asphalt', roof: 'open', rain: true, clutter: 0.6, seed: 5, start: { at: [0, 0, 10], facing: 180 }, ...START,
      parts: [{ part: 'door', at: [-7, 0, -4], turn: 90 }, { part: 'door', at: [7, 0, 2], turn: 270, kind: 'steel' }, { part: 'streetlamp', at: [-5.5, 0, 6], turn: 90 }, { part: 'streetlamp', at: [5.5, 0, -7], turn: 270 }],
    }),
  },
  {
    name: 'Empty room', about: 'Four walls and a ceiling. Two doors.',
    make: () => parseLevel({
      format: 1, name: 'My room', mood: 'lantern', size: [14, 14], height: 4, walls: 'tiles', wallColor: '#4b7c78', ground: 'planks', groundColor: '#8a5a3c', roof: 'beams', clutter: 0.6, seed: 2, start: { at: [0, 0, 5.5], facing: 180 }, ...START,
      parts: [{ part: 'door', at: [-7, 0, -2], turn: 90 }, { part: 'door', at: [7, 0, 1], turn: 270 }, { part: 'shade', at: [-3, 4, -2] }, { part: 'shade', at: [3, 4, -2] }, { part: 'shade', at: [0, 4, 3] }],
    }),
  },
  ...[...BUILT_IN.values()].map((l) => ({ name: l.name, about: 'A copy of a finished level to change.', make: () => ({ ...structuredClone(l), name: `${l.name}, my cut` }) })),
];
