import type { LevelData } from '../level/format';
import type { AirName } from './ambience';
import type { Floor } from './fightSounds';
import { ECHOES } from './mixer';
import type { TuneName } from './tunes';

/** Everything a place is heard by. */
export interface Hearing { tune: TuneName; air: AirName; echo: keyof typeof ECHOES; floor: Floor }

const PLACES: Record<string, Hearing> = {
  bar: { tune: 'market', air: 'bar', echo: 'room', floor: 'wood' },
  'lantern-alley': { tune: 'alley', air: 'rainStreet', echo: 'street', floor: 'wet' },
  'back-court': { tune: 'court', air: 'street', echo: 'street', floor: 'stone' },
  kitchen: { tune: 'kitchen', air: 'kitchen', echo: 'tiles', floor: 'tiles' },
  'fish-hall': { tune: 'fish', air: 'hall', echo: 'hall', floor: 'tiles' },
  roofs: { tune: 'roofs', air: 'roofs', echo: 'open', floor: 'wet' },
  'boiler-room': { tune: 'boiler', air: 'boiler', echo: 'hall', floor: 'stone' },
  'card-room': { tune: 'cards', air: 'room', echo: 'room', floor: 'wood' },
  'freight-yard': { tune: 'yard', air: 'yard', echo: 'open', floor: 'wet' },
  collection: { tune: 'collector', air: 'room', echo: 'hall', floor: 'wood' },
  sound: { tune: 'training', air: 'stage', echo: 'hall', floor: 'wood' },
  safehouse: { tune: 'home', air: 'home', echo: 'room', floor: 'wood' },
};
const FLOORS: Record<LevelData['ground'], Floor> = { asphalt: 'stone', paving: 'stone', tiles: 'tiles', planks: 'wood', concrete: 'stone', grass: 'stone', carpet: 'wood', gravel: 'stone', steel: 'stone', needles: 'stone' };
/** Levels made by players sound like what they are built of. */
export function hearing(place: string, level: LevelData | null): Hearing {
  if (PLACES[place]) return PLACES[place];
  if (!level) return PLACES.sound;
  const open = level.roof === 'open', wet = open && level.rain;
  return {
    tune: ({ neon: 'market', lantern: 'court', cold: 'fish', moon: 'roofs', dusk: 'yard', fog: 'alley', golden: 'court', parlor: 'cards', underground: 'boiler', express: 'market', pines: 'yard', cabin: 'fish' } as const)[level.mood],
    air: open ? (wet ? 'rainStreet' : 'street') : level.roof === 'beams' ? 'room' : 'hall',
    echo: open ? 'street' : level.walls === 'tiles' ? 'tiles' : Math.max(...level.size) > 22 ? 'hall' : 'room',
    floor: wet ? 'wet' : FLOORS[level.ground],
  };
}
