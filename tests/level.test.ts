import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, TICK } from '../src/physics/physics';
import { blank, LevelError, LIMITS, packLevel, parseLevel, sizeOf, unpackLevel, writeLevel, type LevelData, type PartData } from '../src/level/format';
import { PARTS, type PartName } from '../src/level/parts';
import { buildLevel, buildPart } from '../src/level/build';
import { checkLevel } from '../src/level/check';
import { BUILT_IN, LevelStore } from '../src/level/store';
import { LevelDoc } from '../src/editor/levelDoc';
import { fresh, settle, tops } from '../src/editor/placing';
import { TEMPLATES } from '../src/level/templates';
import { bodies } from '../src/combat/take';
import { expandPiece } from '../src/world/stageGeometry';
import { bar, person } from './people';

beforeAll(() => initPhysics());
const level = (o: Partial<LevelData>): LevelData => ({ ...blank(), groups: [{ men: ['cook'], at: [0, 0, -4], facing: 0 }], ...o });

describe('a level file', () => {
  it('comes back the same from a file and from a link', async () => {
    for (const l of BUILT_IN.values()) {
      expect(parseLevel(JSON.parse(writeLevel(l)))).toEqual(l);
      const packed = await packLevel(l);
      expect(await unpackLevel(packed)).toEqual(l);
      expect(packed).toMatch(/^[\w-]+$/);
      expect(packed.length).toBeLessThan(6000);
    }
  });

  it('is put right instead of refused when something in it is wrong', () => {
    const l = parseLevel({ format: 1, name: 7, size: [900, 'x'], mood: 'toString', wallColor: 'red', start: { at: [999, -5, null] }, groups: [{ men: ['ninja', 'cook'] }, { men: [] }, 5], parts: [{ part: 'constructor', at: [0, 0, 0] }, { part: 'wall', at: [0, 0, 99], size: [900, null, -4], turn: -90, color: 5 }, null, { part: 'neon', at: [0, 2, 0], text: 'x'.repeat(99) }] });
    expect(l).toMatchObject({ name: 'Untitled level', size: [44, 14], mood: 'neon', groups: [{ men: ['any', 'cook'] }] });
    expect(l.parts).toHaveLength(2);
    expect(l.parts[0]).toEqual({ part: 'wall', at: [0, 0, 7], size: [20, 3.2, 0.12], turn: 270, color: '#7a4034' });
    expect(l.parts[1].text).toHaveLength(18);
    expect(Math.abs(l.start.at[0])).toBeLessThanOrEqual(21.5);
  });

  it('that is something else is refused in plain words', async () => {
    for (const bad of [null, 4, {}, { format: 0 }]) expect(() => parseLevel(bad)).toThrow(LevelError);
    expect(() => parseLevel({ format: 2 })).toThrow(/newer/);
    await expect(unpackLevel('nonsense')).rejects.toThrow(/complete level/);
  });

  it('never holds more men than there are bodies for', () => {
    const l = parseLevel({ format: 1, groups: Array(9).fill({ men: Array(9).fill('any') }) });
    expect(l.groups.flatMap((g) => g.men)).toHaveLength(LIMITS.all);
    expect(l.groups.every((g) => g.men.length <= LIMITS.men)).toBe(true);
    const n = bodies(l.groups);
    expect(Object.values(n).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(LIMITS.all);
  });
});

describe('every part', () => {
  const all = Object.keys(PARTS) as PartName[];
  /** Stones lie partly in the ground, and the sides of a train hang down from its roof. */
  const UNDER: Partial<Record<PartName, number>> = { boulder: -0.6, creek: -0.3, carroof: -4, gangway: -3, hungbox: -3, catwalk: -0.3 };
  it.each(all)('%s builds in every kind, size and direction', (name) => {
    const def = PARTS[name];
    for (const kind of Object.keys(def.kinds ?? { '': '' })) for (const pick of [0, 1, 2]) for (const turn of [0, 90, 215]) {
      const p: PartData = { part: name, at: [1, def.wall ?? def.hangs ?? 0, 2], turn, kind: kind || undefined, size: def.size && (def.size.map((s) => s?.[pick] ?? 0) as [number, number, number]) };
      const out = buildPart(p, 5), solids = out.pieces.flatMap(expandPiece);
      const things = solids.length + out.props.length + out.breakables.length + out.items.length + out.doors.length + out.decor.signs.length + out.decor.posters.length + out.decor.hanging.length + out.traps.length + out.chase.length + out.decor.trees.length + out.decor.waters.length;
      expect(things).toBeGreaterThan(0);
      for (const s of solids) {
        expect(s.size.every((v) => v > 0 && Number.isFinite(v)), `${name} ${JSON.stringify(s)}`).toBe(true);
        expect(s.center.every(Number.isFinite)).toBe(true);
        expect(s.center[1] - (s.q ? 0 : s.size[1] / 2), `${name} is not in the ground ${JSON.stringify(s)}`).toBeGreaterThan(UNDER[name] ?? -0.06);
      }
      // The same part looks the same every time.
      expect(buildPart(p, 5)).toEqual(out);
      expect(sizeOf(p).every(Number.isFinite)).toBe(true);
    }
  });
});

describe('the checker', () => {
  const told = (o: Partial<LevelData>) => checkLevel(level(o)).map((p) => p.text).join(' ');
  it('is content with a plain room, and with the levels of the game', () => {
    expect(told({})).toBe('');
    for (const [id, l] of BUILT_IN) expect(checkLevel(l), id).toEqual([]);
  });
  it('sees what is in the way', () => {
    expect(told({ parts: [{ part: 'crates', at: level({}).start.at }] })).toMatch(/Mara starts inside/);
    expect(told({ parts: [{ part: 'wall', at: [0, 0, 0], size: [16, 3, 0.3] }] })).toMatch(/no way from Mara to group 1/);
    expect(told({ parts: [{ part: 'doorway', at: [0, 0, 0], size: [16, 3, 0.3] }] })).toBe('');
    expect(told({ groups: [] })).toMatch(/no opponents/);
    expect(told({ groups: [{ men: ['any'] }] })).toMatch(/no free door/);
    expect(told({ parts: [{ part: 'door', at: [-8, 0, 0] }, { part: 'crates', at: [-7, 0, 0], turn: 90, size: [3, 2, 2] }] })).toMatch(/in front of this door/);
    expect(told({ parts: [{ part: 'door', at: [-8, 0, 0] }, { part: 'door', at: [-8, 0, 0.6] }] })).toMatch(/same place/);
    expect(told({ parts: [{ part: 'platform', at: [0, 0, -4], size: [4, 2, 4] }], groups: [{ men: ['cook'], at: [0, 2, -4] }] })).toMatch(/no way/);
    expect(told({ parts: [{ part: 'platform', at: [0, 0, -4], size: [4, 2, 4] }, { part: 'stairs', at: [0, 0, 1.1], size: [1.8, 2, 0] }], groups: [{ men: ['cook'], at: [0, 2, -4] }] })).toBe('');
  });
});

describe('own levels', () => {
  it('are kept, listed newest first, and removed', () => {
    const box = new Map<string, string>(), store = new LevelStore({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v) });
    const id = store.add(level({ name: 'One' }))!;
    expect(id).toMatch(/^my-/);
    expect(store.get(id)?.name).toBe('One');
    store.remove(id);
    expect(store.list()).toEqual([]);
    box.set('one-take/levels', '{broken');
    expect(store.list()).toEqual([]);
  });
  it('are not lost silently when the browser refuses', () => {
    const store = new LevelStore({ getItem: () => null, setItem: () => { throw new Error('full'); } });
    expect(store.add(level({}))).toBeNull();
  });
});

describe('fights between walls', () => {
  const runs = [...BUILT_IN].flatMap(([id, l]) => [3, 8].map((seed) => [id, seed, l] as const));
  it.each(runs)('%s, take %i: they find her, nobody gets stuck or leaves', (_, seed, l) => {
    const stage = buildLevel(l), a = bar(seed, stage), { fight, mara, take } = a, press = person(fight, { skill: 0.8 }, seed, a.map);
    const last = new Map<object, { x: number; z: number; stuck: number }>();
    let worst = 0, outside = 0;
    for (let i = 0; i < 170 / TICK && !take.won; i++) {
      // She cannot lose here, because the question is whether everybody can be reached.
      mara.health = Math.max(mara.health, 60);
      a.step(press());
      for (const { fighter: f, present, living } of fight.foes) {
        if (!present || !living) continue;
        const was = last.get(f) ?? { x: f.x, z: f.z, stuck: 0 }, pushing = f.state === 'free' && Math.hypot(f.intent.x, f.intent.z) > 0.7;
        const stuck = pushing && Math.hypot(f.x - was.x, f.z - was.z) / TICK < 0.25 ? was.stuck + TICK : 0;
        worst = Math.max(worst, stuck);
        last.set(f, { x: f.x, z: f.z, stuck });
        if (Math.abs(f.x) > stage.bounds.halfX || Math.abs(f.z) > stage.bounds.halfZ || (f.y < -0.3 && !stage.ride?.beams)) outside++; // From a train they may fall.
      }
    }
    console.log(l.name, seed, take.won, `${fight.knockouts}/${take.cast.length}`, `${take.seconds.toFixed(0)} s, stuck ${worst.toFixed(2)}`);
    expect(take.won).toBe(true);
    expect(worst).toBeLessThan(3);
    expect(outside).toBe(0);
  }, 60000);
});

describe('building by hand', () => {
  it('undoes one slider move as a whole, and other steps one by one', () => {
    let t = 0;
    const doc = new LevelDoc(level({}), () => t);
    for (const v of [0.6, 0.7, 0.8]) doc.change((l) => (l.light = v), 'light');
    t = 5000;
    doc.change((l) => (l.light = 1.5), 'light');
    doc.change((l) => (l.rain = l.rain));
    doc.undo();
    expect(doc.level.light).toBe(0.8);
    doc.undo();
    expect(doc.level.light).toBe(1);
    expect(doc.canUndo).toBe(false);
    doc.redo();
    doc.redo();
    expect(doc.level.light).toBe(1.5);
  });
  it('puts things on what they belong to', () => {
    const l = level({ parts: [{ part: 'platform', at: [0, 0, 0], size: [4, 1.2, 4] }, { part: 'counter', at: [4, 0, 4] }, { part: 'wall', at: [-4, 0, 0], turn: 90, size: [4, 3, 0.24] }] });
    const solids = l.parts.flatMap((p) => tops(buildPart(p, 1)));
    expect(settle(fresh('barrel'), 0.1, 0.1, l, solids).at).toEqual([0, 1.2, 0]);
    expect(settle(fresh('weapon'), 4, 4, l, solids).at[1]).toBeCloseTo(1.06);
    // A house does not climb onto a counter.
    expect(settle(fresh('house'), 4, 4, l, solids).at[1]).toBe(0);
    expect(settle(fresh('neon'), 7.6, 1.1, l, solids)).toMatchObject({ at: [8, 2.7, 1], turn: 270 });
    expect(settle(fresh('poster'), -3.8, 0.4, l, solids)).toMatchObject({ at: [-3.88, 1.7, 0.5], turn: 90 });
    expect(settle(fresh('door'), 1, -6.8, l, solids)).toMatchObject({ at: [1, 0, -7], turn: 0 });
    // Every template can be played as it is.
    for (const t of TEMPLATES) expect(checkLevel(t.make()), t.name).toEqual([]);
  });
});
