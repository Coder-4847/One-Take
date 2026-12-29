import { parseLevel, type LevelData } from './format';

/** Levels that come with the game: every file in src/levels. */
const files = import.meta.glob<unknown>('../levels/*.json', { eager: true, import: 'default' });
export const BUILT_IN: ReadonlyMap<string, LevelData> = new Map(Object.entries(files).map(([path, data]) => [path.slice(path.lastIndexOf('/') + 1, -5), parseLevel(data)]));

const KEY = 'one-take/levels';
type Saved = Record<string, { changed: number; level: unknown }>;
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'> | null;

/** The player's own levels, kept in this browser. */
export class LevelStore {
  constructor(private readonly storage: Storage) {}

  private read(): Saved {
    try {
      const all = JSON.parse(this.storage?.getItem(KEY) ?? '{}');
      return all && typeof all === 'object' ? all : {};
    } catch {
      return {};
    }
  }
  /** False when the browser refuses to keep it, for example because it is full. */
  private write(all: Saved) {
    try {
      this.storage?.setItem(KEY, JSON.stringify(all));
      return !!this.storage;
    } catch {
      return false;
    }
  }

  /** Newest first. */
  list() {
    return Object.entries(this.read()).filter(([id]) => id.startsWith('my-')).sort((a, b) => b[1].changed - a[1].changed).map(([id, s]) => ({ id, name: String((s.level as LevelData)?.name ?? 'Untitled level') }));
  }
  get(id: string): LevelData | null {
    const s = this.read(), found = Object.hasOwn(s, id) ? s[id] : null;
    try {
      return found && parseLevel(found.level);
    } catch {
      return null;
    }
  }
  put(id: string, level: LevelData) {
    return this.write({ ...this.read(), [id]: { changed: Date.now(), level } });
  }
  /** A new level, and the name it is kept under. Null when it cannot be kept. */
  add(level: LevelData) {
    const all = this.read();
    let id: string;
    do id = `my-${Math.random().toString(36).slice(2, 8)}`; while (Object.hasOwn(all, id));
    return this.put(id, level) ? id : null;
  }
  remove(id: string) {
    const all = this.read();
    delete all[id];
    return this.write(all);
  }
}

/** A level by the name in the address: the player's own, or one of the game's. */
export const findLevel = (id: string, store: LevelStore) => (id.startsWith('my-') ? store.get(id) : BUILT_IN.get(id) ?? null);
