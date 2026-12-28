import { beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { initPhysics } from '../src/physics/physics';
import { HILT } from '../src/anim/solver';
import { DUETS } from '../src/combat/duets';
import { MOVES, type MoveName } from '../src/combat/moves';
import { WEAPONS, type WeaponKind } from '../src/combat/weapons';
import { WeaponMeshes } from '../src/render/weaponMeshes';
import { arena, clips, noLuck } from './arena';

beforeAll(() => initPhysics());
/** Parry pressed once, then held. */
const held = () => {
  let first = true;
  return () => ({ guard: true, parry: first && !(first = false) });
};
const kinds = Object.keys(WEAPONS) as WeaponKind[];
const melee = kinds.filter((k) => WEAPONS[k].melee);
const ready = (hold: WeaponKind, gap = 1.6) => {
  const a = arena({ gap, hold });
  noLuck(a);
  a.fight.alert = true;
  return a;
};
/** The thug, armed, sends one move. */
const attacked = (his: WeaponKind, hers: WeaponKind | undefined, move: 'thugShoot' | 'thugFlick' | 'thugSlash', gap: number) => {
  const a = arena({ gap, hold: hers });
  noLuck(a);
  a.fight.alert = true;
  a.fight.guns.armoury.give(his, a.thug);
  a.run(0.3);
  a.fight.sendThug(move);
  return a;
};

describe('hand weapons', () => {
  it('has a guard, a block and a parry for each, and blows that belong to it', () => {
    for (const kind of melee) {
      const { mara } = ready(kind);
      for (const clip of [mara.stance, mara.defence('block'), mara.defence('parry')]) expect(clips.names).toContain(clip);
      expect(mara.stance).not.toBe('guard');
    }
  });

  it.each(melee)('%s: four quick blows are four different moves, land, and wear it', (kind) => {
    const a = ready(kind, 1.5);
    a.thug.maxHealth = a.thug.health = 900;
    const left = a.mara.held!.ammo;
    let t = 0;
    a.run(2.6, () => ({ light: t++ % 14 === 0 }));
    const thrown = a.events.filter((e) => e.type === 'swing' && e.who === a.mara) as { move: { clip: string; armed?: boolean } }[];
    const hits = a.names('hit');
    expect(new Set(thrown.slice(0, 4).map((e) => e.move.clip)).size).toBeGreaterThanOrEqual(3);
    expect(thrown.every((e) => e.move.armed)).toBe(true);
    expect(hits.length).toBeGreaterThanOrEqual(3);
    expect(a.mara.held!.ammo).toBe(left - hits.length);
  });

  it('breaks after its last blow', () => {
    const a = ready('wok', 1.4);
    a.mara.held!.ammo = 1;
    a.step({ light: true });
    a.run(0.6);
    expect(a.names('snap')).toHaveLength(1);
    expect(a.mara.held).toBeNull();
  });

  it('keeps the drawn blade on the line the clip asks for', () => {
    const a = ready('katana', 3);
    a.run(1);
    const meshes = new WeaponMeshes();
    meshes.update(a.fight.guns.armoury.items, 1, () => true);
    const line = meshes.along(a.mara.held!, 0.8).sub(meshes.along(a.mara.held!, 0)).normalize();
    // Point up and at him.
    expect(line.z).toBeGreaterThan(0.6);
    expect(line.y).toBeGreaterThan(0.2);
    expect(HILT).toBeGreaterThan(0);
  });

  it('the running cut covers ground', () => {
    const a = ready('katana', 4.5);
    a.run(0.9, { z: 1, sprint: true });
    a.step({ z: 1, sprint: true, light: true });
    const move = a.mara.move?.clip;
    expect(move).toBe('katanaDash');
  });
});

describe('steel against bullets', () => {
  it('a katana parry sends the bullet back', () => {
    const a = attacked('pistol', 'katana', 'thugShoot', 4);
    const health = a.thug.health;
    const hit = a.thug.moment('hit');
    a.run(hit - 0.08);
    a.run(0.4, held());
    expect(a.events.some((e) => e.type === 'deflect' && e.back)).toBe(true);
    expect(a.thug.health).toBeLessThan(health);
    expect(a.mara.health).toBe(a.mara.maxHealth);
  });
  it('a wok held up stops them all the time, a knife does not', () => {
    const lost = (kind: WeaponKind) => {
      const a = attacked('pistol', kind, 'thugShoot', 4);
      a.run(1.4, held());
      return a.mara.maxHealth - a.mara.health;
    };
    expect(lost('wok')).toBe(0);
    expect(lost('knife')).toBeGreaterThan(0);
  });
});

describe('stars', () => {
  it('leave one by one, stick in him, and use up the hand', () => {
    const a = ready('shuriken', 3);
    a.thug.maxHealth = a.thug.health = 900;
    let t = 0;
    a.run(5, () => ({ shoot: t++ % 40 === 0 }));
    expect(a.names('toss')).toHaveLength(8);
    expect(a.mara.held).toBeNull();
    expect(a.names('hit').length).toBeGreaterThanOrEqual(6);
    expect(a.fight.guns.armoury.items.filter((i) => i.pin).length).toBeGreaterThanOrEqual(6);
  });
  it('come back when she parries one', () => {
    const a = attacked('shuriken', undefined, 'thugFlick', 3.6);
    const health = a.thug.health;
    a.run(a.thug.moment('hit') + 0.13);
    a.run(0.8, held());
    expect(a.events.some((e) => e.type === 'deflect' && e.back)).toBe(true);
    expect(a.thug.health).toBeLessThan(health);
  });
});

describe('beams', () => {
  it('the rifle hits harder the longer it is charged, and fills up again', () => {
    const damage = (hold: number) => {
      const a = ready('laserrifle', 5);
      a.thug.maxHealth = a.thug.health = 900;
      a.step({ shoot: true, shootHeld: true });
      a.run(hold, { shootHeld: true });
      a.run(0.3);
      expect(a.names('shot')).toHaveLength(1);
      expect(a.mara.held!.ammo).toBe(4);
      a.run(5);
      expect(a.mara.held!.ammo).toBe(5);
      return 900 - a.thug.health;
    };
    const quick = damage(0.12), full = damage(0.9);
    expect(full).toBeGreaterThan(quick * 2);
  });
  it('an empty cell clicks and is not thrown away', () => {
    const a = ready('laserpistol', 5);
    a.mara.held!.ammo = 0;
    a.step({ shoot: true });
    a.run(0.1);
    expect(a.names('dry')).toHaveLength(1);
    expect(a.mara.held).not.toBeNull();
  });
});

describe('last blows', () => {
  it.each([['katana', 'cut'], ['knife', 'cut'], ['baton', 'club'], ['wok', 'club']] as const)('%s ends it its own way', (kind, name) => {
    const a = ready(kind, 1.3);
    a.thug.health = 8;
    Object.assign(a.fight, { random: () => 0.1 });
    a.step({ parry: true, grab: true });
    a.run(0.05);
    expect(a.fight.stunt.duet).toBe(DUETS[name]);
    a.run(4);
    expect(a.thug.standing).toBe(false);
    expect(a.mara.held?.kind).toBe(kind);
  });
});

describe('models', () => {
  it('are drawn for every weapon, about as long as the rules say', () => {
    const a = arena();
    const items = kinds.map((k) => a.fight.guns.armoury.give(k, a.mara));
    for (const i of items) i.owner = null;
    const meshes = new WeaponMeshes();
    meshes.update(items, 1, () => true);
    for (const [n, i] of items.entries()) {
      const mesh = meshes.group.children[n];
      let far = 0;
      mesh.traverse((o) => {
        const g = (o as { geometry?: { computeBoundingBox(): void; boundingBox: { max: Vector3 } } }).geometry;
        if (!g) return;
        g.computeBoundingBox();
        far = Math.max(far, g.boundingBox.max.z);
      });
      if (!i.weapon.thrown.light && !i.weapon.thrown.breaks) expect(Math.abs(far - i.weapon.muzzle), i.kind).toBeLessThan(0.06);
    }
  });
  it('every armed move has a clip', () => {
    for (const name of Object.keys(MOVES) as MoveName[]) expect(clips.names).toContain(MOVES[name].clip);
  });
});
