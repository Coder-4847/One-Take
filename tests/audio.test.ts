import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, TICK } from '../src/physics/physics';
import { TUNES, type Tune } from '../src/audio/tunes';
import { AIRS } from '../src/audio/ambience';
import { ECHOES } from '../src/audio/mixer';
import { hearing } from '../src/audio/places';
import { Intensity } from '../src/audio/soundtrack';
import { SCENES } from '../src/story/chapters';
import { MAT, SAFEHOUSE, SAFEHOUSE_ID, stationAt, STATIONS } from '../src/story/safehouse';
import { buildLevel } from '../src/level/build';
import { BUILT_IN } from '../src/level/store';
import type { FightEvent } from '../src/combat/fight';
import { bar } from './people';

beforeAll(() => initPhysics());

describe('the music', () => {
  it('is written in whole bars', () => {
    for (const [name, t] of Object.entries(TUNES) as [string, Tune][]) {
      expect([t.bass.length, t.arp.length, t.lead.length % 32], name).toEqual([32, 16, 0]);
      for (const [part, line] of Object.entries(t.kit)) expect(line, `${name} ${part}`).toMatch(/^[xX.]{16}$/);
      for (const c of t.chords) expect(c.length, name).toBe(5);
      expect(t.bpm).toBeGreaterThan(60);
      expect(t.bpm).toBeLessThan(150);
    }
  });

  it('is another one in every place of the story', () => {
    const heard = SCENES.map((s) => hearing(s.stage, BUILT_IN.get(s.stage) ?? null));
    expect(new Set(heard.map((h) => h.tune)).size).toBe(SCENES.length);
    for (const h of [...heard, hearing(SAFEHOUSE_ID, SAFEHOUSE), hearing('my-level', BUILT_IN.values().next().value!)]) {
      expect(TUNES[h.tune]).toBeDefined();
      expect(AIRS[h.air]).toBeDefined();
      expect(ECHOES[h.echo]).toBeDefined();
    }
  });

  it('builds with the combo, and a hit takes it away', () => {
    const { fight, step } = bar(3), i = new Intensity(fight);
    for (let t = 0; t < 4; t += TICK) step();
    fight.foes.find((f) => f.living)!.alert = true;
    const start = i.value, hit = (who: object, by: object) => i.on({ type: 'hit', who, by } as unknown as FightEvent);
    fight.focus.last.stale = false;
    fight.focus.last.gain = 12;
    for (let n = 0; n < 7; n++) hit(fight.thug, fight.mara);
    const high = i.value;
    expect(high).toBeGreaterThan(start + 0.3);
    hit(fight.mara, fight.thug);
    const less = i.value;
    expect(less).toBeLessThan(high - 0.08);
    for (let t = 0; t < 1; t += TICK) i.tick(TICK);
    expect(i.value).toBeCloseTo(less);
    for (let t = 0; t < 12; t += TICK) i.tick(TICK);
    expect(i.combo).toBe(0);
    // The same move again and again is not music.
    fight.focus.last.stale = true;
    for (let n = 0; n < 7; n++) hit(fight.thug, fight.mara);
    expect(i.value).toBeLessThan(high - 0.2);
    fight.active = false;
    expect(i.value).toBeLessThan(0.1);
  });
});

describe('the safehouse', () => {
  const stage = () => ({ ...buildLevel(SAFEHOUSE), groups: undefined, opponent: { at: [...MAT.partner] as [number, number, number], facing: 0 } });

  it('lets her walk to everything in it', () => {
    for (const s of STATIONS) {
      const { fight, mara, step } = bar(1, stage());
      fight.active = false;
      let reached = false;
      for (let t = 0; t < 7 && !reached; t += TICK) {
        const x = s.at[0] - mara.x, z = s.at[2] - mara.z, d = Math.hypot(x, z) || 1;
        step({ x: x / d, z: z / d });
        reached = stationAt(mara.x, mara.z)?.name === s.name;
      }
      expect(reached, s.name).toBe(true);
    }
  });

  it('has room on the mat for two', () => {
    const { mara, thug } = bar(1, stage()).fight;
    mara.body.place(...MAT.mara, Math.PI);
    thug.body.place(...MAT.partner, 0);
    const d = mara.toward(thug).distance;
    expect(d).toBeGreaterThan(2);
    expect(d).toBeLessThan(3.6);
    expect(stationAt(mara.x, mara.z)?.name).toBe('mat');
  });
});
