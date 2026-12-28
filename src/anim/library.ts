import { ClipSampler, parseClip, type Clip } from './clip';

const files = import.meta.glob<{ default: unknown }>('./clips/*.json', { eager: true });
const STORAGE = 'one-take/clips';

/** All clips by name: the shipped files, plus edits this browser has saved from the pose editor. */
export class ClipLibrary {
  private readonly shipped = new Map<string, Clip>();
  private readonly edited = new Map<string, Clip>();
  private readonly samplers = new Map<string, ClipSampler>();

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null = null) {
    for (const file of Object.values(files)) {
      const clip = parseClip(file.default);
      this.shipped.set(clip.name, clip);
    }
    try {
      const saved = JSON.parse(storage?.getItem(STORAGE) ?? '{}') as Record<string, unknown>;
      for (const raw of Object.values(saved)) {
        try {
          const clip = parseClip(raw);
          if (this.shipped.has(clip.name)) this.edited.set(clip.name, clip);
        } catch {
          // One damaged edit must not stop the others from loading.
        }
      }
    } catch {
      // Unreadable storage: use the shipped clips.
    }
  }

  get names(): string[] {
    return [...this.shipped.keys()];
  }

  get(name: string): Clip {
    const clip = this.edited.get(name) ?? this.shipped.get(name);
    if (!clip) throw new Error(`There is no clip called "${name}".`);
    return clip;
  }

  /** `mirror` swaps left and right, so one hit reaction covers both sides. */
  sampler(name: string, mirror = false): ClipSampler {
    const key = mirror ? `${name}|mirror` : name;
    let s = this.samplers.get(key);
    if (!s) this.samplers.set(key, (s = new ClipSampler(this.get(name), mirror, true)));
    return s;
  }

  private forget(name: string) {
    this.samplers.delete(name);
    this.samplers.delete(`${name}|mirror`);
  }

  isEdited(name: string) {
    return this.edited.has(name);
  }

  /** Saves an edited clip. Returns false if the browser refused to store it. */
  save(clip: Clip): boolean {
    this.edited.set(clip.name, parseClip(structuredClone(clip)));
    this.forget(clip.name);
    return this.persist();
  }

  reset(name: string) {
    this.edited.delete(name);
    this.forget(name);
    this.persist();
  }

  private persist() {
    try {
      this.storage?.setItem(STORAGE, JSON.stringify(Object.fromEntries(this.edited)));
      return true;
    } catch {
      return false;
    }
  }
}
