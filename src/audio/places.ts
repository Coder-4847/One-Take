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
  'maple-loop': { tune: 'mapleLoop', air: 'suburb', echo: 'street', floor: 'stone' },
  'open-house': { tune: 'openHouse', air: 'house', echo: 'room', floor: 'wood' },
  'yard-sale': { tune: 'yardSale', air: 'suburb', echo: 'open', floor: 'earth' },
  'over-the-fences': { tune: 'fences', air: 'suburb', echo: 'open', floor: 'earth' },
  'pool-party': { tune: 'pool', air: 'suburb', echo: 'street', floor: 'tiles' },
  'little-league': { tune: 'league', air: 'suburb', echo: 'open', floor: 'earth' },
  'basement': { tune: 'basement', air: 'screens', echo: 'room', floor: 'wood' },
  'block-party': { tune: 'blockParty', air: 'suburb', echo: 'street', floor: 'stone' },
  'model-home': { tune: 'modelHome', air: 'house', echo: 'hall', floor: 'tiles' },
  'the-neighbour': { tune: 'neighbour', air: 'suburb', echo: 'open', floor: 'earth' },
  'turnstiles': { tune: 'turnstiles', air: 'station', echo: 'hall', floor: 'tiles' },
  'platform-four': { tune: 'platform', air: 'station', echo: 'tunnel', floor: 'stone' },
  'the-underpass': { tune: 'underpass', air: 'tunnel', echo: 'tunnel', floor: 'stone' },
  'last-train': { tune: 'lastTrain', air: 'train', echo: 'car', floor: 'metal' },
  'dining-car': { tune: 'dining', air: 'train', echo: 'car', floor: 'wood' },
  'signal-room': { tune: 'signals', air: 'screens', echo: 'hall', floor: 'metal' },
  'between-tunnels': { tune: 'trainRoof', air: 'trainRoof', echo: 'open', floor: 'metal' },
  'mail-car': { tune: 'mail', air: 'train', echo: 'car', floor: 'wood' },
  'the-depot': { tune: 'depot', air: 'tunnel', echo: 'hall', floor: 'stone' },
  'the-conductor': { tune: 'conductor', air: 'trainRoof', echo: 'open', floor: 'wood' },
  'trailhead': { tune: 'trailhead', air: 'forest', echo: 'open', floor: 'earth' },
  'log-pile': { tune: 'logPile', air: 'forest', echo: 'open', floor: 'earth' },
  'the-sawmill': { tune: 'sawmill', air: 'mill', echo: 'hall', floor: 'wood' },
  'ambush-in-fog': { tune: 'ambush', air: 'forest', echo: 'open', floor: 'earth' },
  'bunkhouse': { tune: 'bunkhouse', air: 'cabin', echo: 'room', floor: 'wood' },
  'the-creek': { tune: 'creek', air: 'creek', echo: 'open', floor: 'earth' },
  'trap-line': { tune: 'trapLine', air: 'forest', echo: 'open', floor: 'earth' },
  'fire-line': { tune: 'fireLine', air: 'blaze', echo: 'open', floor: 'earth' },
  'the-range': { tune: 'range', air: 'cabin', echo: 'hall', floor: 'wood' },
  'the-hunter': { tune: 'hunter', air: 'forest', echo: 'open', floor: 'earth' },
  'gate-nine': { tune: 'gateNine', air: 'quay', echo: 'open', floor: 'wet' },
  'container-canyon': { tune: 'canyon', air: 'quay', echo: 'street', floor: 'wet' },
  'under-the-crane': { tune: 'underCrane', air: 'quay', echo: 'open', floor: 'wet' },
  'cold-store': { tune: 'coldStore', air: 'freezer', echo: 'hall', floor: 'tiles' },
  'swinging-load': { tune: 'swinging', air: 'gale', echo: 'open', floor: 'metal' },
  'dock-canteen': { tune: 'canteen', air: 'cabin', echo: 'room', floor: 'wood' },
  'customs-shed': { tune: 'customs', air: 'screens', echo: 'hall', floor: 'stone' },
  'cast-off': { tune: 'castOff', air: 'gale', echo: 'open', floor: 'wet' },
  'hold-three': { tune: 'holdThree', air: 'bilge', echo: 'hall', floor: 'metal' },
  'the-foreman': { tune: 'foreman', air: 'gale', echo: 'open', floor: 'metal' },
  sound: { tune: 'training', air: 'stage', echo: 'hall', floor: 'wood' },
  safehouse: { tune: 'home', air: 'home', echo: 'room', floor: 'wood' },
};
const FLOORS: Record<LevelData['ground'], Floor> = { asphalt: 'stone', paving: 'stone', tiles: 'tiles', planks: 'wood', concrete: 'stone', grass: 'earth', carpet: 'wood', gravel: 'stone', steel: 'metal', needles: 'earth' };
/** What the later places sound like outside and inside. */
const OWN: Partial<Record<LevelData['mood'], readonly [AirName, AirName]>> = { golden: ['suburb', 'house'], parlor: ['suburb', 'house'], underground: ['station', 'station'], express: ['trainRoof', 'train'], pines: ['forest', 'cabin'], storm: ['quay', 'hall'], hold: ['gale', 'bilge'], cabin: ['forest', 'cabin'] };
/** Levels made by players sound like what they are built of. */
export function hearing(place: string, level: LevelData | null): Hearing {
  if (PLACES[place]) return PLACES[place];
  if (!level) return PLACES.sound;
  const open = level.roof === 'open', wet = open && level.rain;
  return {
    tune: ({ neon: 'market', lantern: 'court', cold: 'fish', moon: 'roofs', dusk: 'yard', fog: 'alley', golden: 'mapleLoop', parlor: 'openHouse', underground: 'turnstiles', express: 'lastTrain', pines: 'trailhead', cabin: 'bunkhouse', storm: 'gateNine', hold: 'holdThree' } as const)[level.mood],
    air: OWN[level.mood]?.[open ? 0 : 1] ?? (open ? (wet ? 'rainStreet' : 'street') : level.roof === 'beams' ? 'room' : 'hall'),
    echo: open ? 'street' : level.walls === 'tiles' ? 'tiles' : Math.max(...level.size) > 22 ? 'hall' : 'room',
    floor: wet ? 'wet' : FLOORS[level.ground],
  };
}
