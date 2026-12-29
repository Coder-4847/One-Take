import type { Vec3 } from '../world/stageTypes';
import { parseLevel } from '../level/format';
import raw from './safehouse.json';

export const SAFEHOUSE = parseLevel(raw);
/** Where the two of them stand to practise. */
export const MAT = { mara: [0, 0, 1.1], partner: [0, 0, -1.7] } as const;
export const SAFEHOUSE_ID = 'safehouse';

export type StationName = 'training' | 'mat' | 'chapters' | 'wardrobe' | 'out';
/** A place in the safehouse where the hand button opens something. */
export interface Station { name: StationName; label: string; at: Vec3; reach: number }
export const STATIONS: readonly Station[] = [
  { name: 'training', label: 'Train', at: [-6.9, 0, -1.4], reach: 1.7 },
  { name: 'mat', label: 'Practise', at: [0, 0, -0.4], reach: 1.8 },
  { name: 'chapters', label: 'Choose a scene', at: [-2.4, 0, -6.1], reach: 1.7 },
  { name: 'wardrobe', label: 'Change jacket', at: [7, 0, -0.6], reach: 1.8 },
  { name: 'out', label: 'Go out', at: [4.6, 0, -6.3], reach: 1.7 },
];
/** The one she stands at, or null. */
export const stationAt = (x: number, z: number): Station | null => {
  let best: Station | null = null, least = Infinity;
  for (const s of STATIONS) {
    const d = Math.hypot(x - s.at[0], z - s.at[2]) / s.reach;
    if (d < 1 && d < least) [best, least] = [s, d];
  }
  return best;
};
