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
  {
    name: 'Empty garden', about: 'Grass, garden fences and a low sun. Two gates.',
    make: () => parseLevel({
      format: 1, name: 'My garden', mood: 'golden', size: [20, 22], walls: 'fences', wallColor: '#a08660', ground: 'grass', groundColor: '#6f8040', roof: 'open', clutter: 0.6, seed: 8, start: { at: [0, 0, 9], facing: 180 }, ...START,
      parts: [{ part: 'door', at: [-10, 0, -4], turn: 90 }, { part: 'door', at: [10, 0, -4], turn: 270 }, { part: 'home', at: [0, 0, -8.6], size: [11, 3.2, 4] }, { part: 'boards', at: [-5, 0, 3], size: [6, 1, 0], kind: 'pickets' }, { part: 'tree', at: [7.4, 0, 6.4], kind: 'oak' }],
    }),
  },
  {
    name: 'Empty train car', about: 'Narrow, moving, and it brakes. Everybody waits inside.',
    make: () => parseLevel({
      format: 1, name: 'My train', mood: 'express', size: [4.4, 26], height: 2.55, walls: 'car', wallColor: '#c9c4a4', ground: 'steel', groundColor: '#5b6260', roof: 'car', clutter: 0.8, seed: 9, twist: 'ride', start: { at: [0, 0, 11.4], facing: 180 },
      groups: [{ men: ['commuter'], at: [0, 0, 5], facing: 0 }, { men: ['any', 'any'], at: [0, 0, -2], facing: 0 }, { men: ['any', 'any'], at: [0, 0, -9], facing: 0 }],
      parts: [[-1.92, 6, 90], [1.92, 6, 270], [-1.92, -5, 90], [1.92, -5, 270]].map(([x, z, turn]) => ({ part: 'carseats', at: [x, 0, z], turn, size: [4, 0, 0] })),
    }),
  },
  {
    name: 'Empty clearing', about: 'Tall pines and thick fog. Nobody shows himself before he strikes.',
    make: () => parseLevel({
      format: 1, name: 'My forest', mood: 'pines', size: [26, 30], walls: 'forest', ground: 'needles', groundColor: '#64523a', roof: 'open', clutter: 0.8, seed: 10, twist: 'ambush', start: { at: [0, 0, 12.5], facing: 180 },
      groups: [{ men: ['stalker'], at: [0, 0, 4], facing: 0 }, { men: ['any', 'any'], at: [-3, 0, -4], facing: 0 }, { men: ['any', 'any', 'any'], at: [2, 0, -10], facing: 0 }],
      parts: [[-6, 6, 13], [6.4, 3, 14], [-7, -4, 12], [5, -6.4, 13], [-2.4, -9.6, 12]].map(([x, z, h]) => ({ part: 'tree', at: [x, 0, z], size: [0, h, 0], kind: 'pine' })).concat([{ part: 'bushes', at: [-2.6, 0, 4.4], size: [2.6, 0.7, 0], kind: 'fern' }, { part: 'bushes', at: [3, 0, -2.4], size: [2.6, 0.7, 0], kind: 'fern' }]),
    }),
  },
  {
    name: 'Empty quay', about: 'Stacks of containers, wind and rain. One load swings from the crane.',
    make: () => parseLevel({
      format: 1, name: 'My port', mood: 'storm', size: [20, 26], walls: 'containers', ground: 'concrete', groundColor: '#4f5a5c', roof: 'open', rain: true, clutter: 0.8, seed: 12, twist: 'storm', start: { at: [0, 0, 11], facing: 180 },
      groups: [{ men: ['docker'], at: [0, 0, 4], facing: 0 }, { men: ['lasher', 'docker'] }, { men: ['machine', 'any'] }],
      parts: [{ part: 'load', at: [0, 0, -1], turn: 90, size: [3, 2.2, 16] }, { part: 'door', at: [-10, 0, -8], turn: 90, kind: 'steel' }, { part: 'door', at: [10, 0, 5], turn: 270, kind: 'steel' }, { part: 'floodmast', at: [-7, 0, 6], turn: 120 }, { part: 'floodmast', at: [7, 0, -9], turn: 300 }],
    }),
  },
  ...[...BUILT_IN.values()].map((l) => ({ name: l.name, about: 'A copy of a finished level to change.', make: () => ({ ...structuredClone(l), name: `${l.name}, my cut` }) })),
];
