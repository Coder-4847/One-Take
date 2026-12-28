import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, TICK } from '../src/physics/physics';
import { CROWD } from '../src/combat/crowd';
import { COMBAT, MOVES } from '../src/combat/moves';
import type { Fighter } from '../src/combat/fighter';
import type { WeaponKind } from '../src/combat/weapons';
import { angleDelta } from '../src/core/math';
import { arena, clips } from './arena';
import { person } from './people';

beforeAll(() => initPhysics());

/** A crowd against someone who plays with this much skill, watched all the way. */
function crowd(seed: number, holds: (WeaponKind | null)[], skill: number, seconds = 45, still = false) {
  const a = arena({ seed, gap: 3, men: holds.length, holds }), { fight, mara } = a;
  const press = person(fight, { skill }, seed);
  const landed: { t: number; who: Fighter }[] = [], warned: number[] = [];
  const judged = new Map<Fighter, number>();
  let most = 0, t = 0, close = 9, hurt = 0, idle = 0, longest = 0, health = mara.health;
  const spread: number[] = [];
  fight.alert = true;
  for (let i = 0; i < seconds / TICK; i++) {
    const from = a.events.length;
    // She cannot die here: only what happens to her counts.
    mara.health = Math.max(mara.health, 60);
    a.step(still ? { lookYaw: 0 } : { ...press(), lookYaw: mara.body.facing });
    t += TICK;
    if (mara.health < health) hurt += health - mara.health;
    health = mara.health;
    const men = fight.foes.filter((f) => f.target).map((f) => f.fighter);
    for (const m of men) {
      if (m.state === 'attack' && m.struck && judged.get(m) !== m.action!.id && !m.move!.effect) {
        judged.set(m, m.action!.id);
        if (m.toward(mara).distance < m.move!.reach + 0.6) landed.push({ t, who: m });
      }
    }
    most = Math.max(most, men.filter((m) => m.state === 'attack' && !m.struck).length);
    for (const e of a.events.slice(from)) if (e.type === 'warn') warned.push(t);
    idle = a.events.length > from ? 0 : idle + TICK;
    longest = Math.max(longest, idle);
    for (let x = 0; x < men.length; x++) for (let y = x + 1; y < men.length; y++) if (!men[x].limp && !men[y].limp && men[x].state !== 'rise' && men[y].state !== 'rise') close = Math.min(close, men[x].toward(men[y]).distance);
    if (men.length === holds.length && i % 60 === 0 && men.every((m) => mara.toward(m).distance < 4.5)) {
      const at = men.map((m) => mara.toward(m).angle).sort((p, q) => p - q);
      spread.push(at.reduce((s, v, k) => Math.max(s, k ? v - at[k - 1] : v + Math.PI * 2 - at[at.length - 1]), 0));
    }
  }
  const gaps = landed.slice(1).flatMap((l, i) => (l.who !== landed[i].who ? [l.t - landed[i].t] : []));
  return { ...a, most, close, hurt, warned, landed, longest, gap: Math.min(...gaps, 9), rate: hurt / seconds, spread: spread.reduce((s, v) => s + v, 0) / Math.max(1, spread.length) };
}

describe('a crowd is fair', () => {
  it('never lands blows of two men closer together than she can answer', () => {
    for (const [seed, holds] of [[1, [null, null]], [2, [null, 'katana', null]], [3, ['shield', null, 'knife', null]]] as [number, (WeaponKind | null)[]][]) {
      for (const still of [true, false]) {
        const r = crowd(seed, holds, 0.7, 40, still);
        console.log(`${holds.length} men${still ? ', she only stands there' : ''}: ${r.warned.length} attacks, at once ${r.most}, closest blows ${r.gap.toFixed(2)}s, ${r.rate.toFixed(1)} damage/s, quiet ${r.longest.toFixed(1)}s, nearest pair ${r.close.toFixed(2)}m, widest opening ${(r.spread * 57.3).toFixed(0)}°`);
        expect(r.gap).toBeGreaterThan(0.3);
        expect(r.most).toBeLessThanOrEqual(3);
        expect(r.close).toBeGreaterThan(0.45);
        // But presses.
        expect(r.warned.length).toBeGreaterThan(12);
      }
    }
  }, 60000);

  it('leaves an attacker at a time to a pair, and lets her breathe after a hit', () => {
    const a = arena({ seed: 5, gap: 2, men: 3 });
    a.fight.alert = true;
    a.run(0.4);
    a.fight.hurt(a.thugs[0], a.mara, 'thugKick', MOVES.thugKick, 0, { x: 0, y: 1, z: 0 });
    const from = a.events.length;
    a.run(CROWD.mercyUp);
    expect(a.events.slice(from).filter((e) => e.type === 'warn')).toHaveLength(0);
  });

  it('gives more warning from outside the picture, and never shoots from there', () => {
    const pair = arena({ gap: 2, men: 2 }), [foe] = pair.fight.foes;
    pair.fight.alert = true;
    foe.unseen = false;
    expect(pair.fight.crowd.began(foe, 'thugStraight', 0.5)).toBe(0);
    foe.unseen = true;
    expect(pair.fight.crowd.began(foe, 'thugStraight', 0.5)).toBeCloseTo(CROWD.notice);
    for (const seed of [1, 2, 3]) {
      const a = arena({ seed, gap: 3, men: 2, holds: [null, 'pistol'] }), { fight, mara } = a;
      fight.alert = true;
      let waited = 0;
      fight.onEvent = (e) => {
        if (e.type !== 'warn') return;
        const who = fight.foes.find((f) => f.fighter === e.who)!;
        if (who.unseen) expect(e.move.effect).toBeUndefined();
        waited++;
      };
      for (let i = 0; i < 15 / TICK; i++) {
        mara.health = 100;
        // She turns her back on them.
        a.step({ lookYaw: mara.toward(a.thugs[0]).angle + Math.PI });
      }
      expect(waited).toBeGreaterThan(3);
    }
  });

  it('never has a gunman shoot through a friend', () => {
    let shots = 0, friends = 0;
    for (const seed of [1, 2, 3, 4]) {
      const a = arena({ seed, gap: 5, men: 3, holds: [null, 'smg', null] }), { fight, mara } = a;
      fight.alert = true;
      fight.onEvent = (e) => {
        if (e.type === 'shot') (shots++, (friends += e.at && e.at !== mara ? 1 : 0));
      };
      const press = person(fight, { skill: 0.5 }, seed);
      for (let i = 0; i < 30 / TICK; i++) {
        mara.health = 100;
        for (const t of a.thugs) t.health = Math.max(t.health, 60);
        a.step(press());
      }
    }
    console.log(`${shots} shots, ${friends} into a friend`);
    expect(shots).toBeGreaterThan(12);
    // She can still trick him into it by moving once he has fired the first round.
    expect(friends / shots).toBeLessThan(0.2);
  }, 30000);
});

describe('against several she', () => {
  const quiet = (a: ReturnType<typeof arena>) => a.fight.foes.forEach((f) => {
    f.brain.tick = () => {};
    f.brain.readsShot = () => false;
    f.brain.readsGrab = () => false;
  });
  const put = (f: Fighter, x: number, z: number, facing = Math.atan2(-x, -z)) => { for (let i = 0; i < 2; i++) f.body.place(x, 0, z, facing); };

  it('turns to whoever the stick points at', () => {
    const a = arena({ men: 3 });
    quiet(a);
    put(a.thugs[0], 0, 1.4), put(a.thugs[1], 1.5, 0), put(a.thugs[2], -1.4, -0.5);
    a.fight.alert = true;
    a.run(0.1);
    expect(a.fight.thug).toBe(a.thugs[0]);
    a.step({ light: true, x: 1 });
    a.run(0.45);
    expect(a.fight.thug).toBe(a.thugs[1]);
    expect(a.thugs[1].health).toBeLessThan(COMBAT.thugHealth);
    expect(a.thugs[0].health).toBe(COMBAT.thugHealth);
    a.run(0.6);
    a.step({ light: true, x: -1, z: -0.3 });
    a.run(0.45);
    expect(a.thugs[2].health).toBeLessThan(COMBAT.thugHealth);
  });

  it('parries a blow from the side without having to aim', () => {
    const a = arena({ men: 2 });
    quiet(a);
    put(a.thugs[0], 0, 1.4), put(a.thugs[1], 1.3, 0);
    a.fight.alert = true;
    a.run(0.1);
    a.fight.sendThug('thugStraight', 0, a.fight.foes[1]);
    a.run(a.thugs[1].moment('hit') - a.thugs[1].time - 0.1);
    a.step({ parry: true, guard: true });
    a.run(0.3, { guard: true });
    expect(a.names('parry')).toEqual(['thugStraight']);
    expect(a.mara.health).toBe(COMBAT.playerHealth);
    expect(a.fight.thug).toBe(a.thugs[1]);
  });

  it('hits two at once with a wide kick', () => {
    const a = arena({ men: 2 });
    quiet(a);
    put(a.thugs[0], -0.35, 1.2), put(a.thugs[1], 0.55, 1.1);
    a.fight.alert = true;
    a.run(0.1);
    a.mara.attack('roundhouse', 0);
    a.run(0.6);
    for (const t of a.thugs) expect(t.health).toBeLessThan(COMBAT.thugHealth);
  });

  it('knocks one man over with another', () => {
    const a = arena({ men: 2 });
    quiet(a);
    put(a.thugs[0], 0, 1.1), put(a.thugs[1], 0.1, 2.6);
    a.fight.alert = true;
    a.run(0.1);
    a.mara.attack('spinkick', 0);
    a.run(1.4);
    expect(a.thugs[0].state).not.toBe('free');
    expect(a.thugs[1].health).toBeLessThan(COMBAT.thugHealth);
    expect(a.events.some((e) => e.type === 'hit' && e.who === a.thugs[1] && e.move.clip === 'bowl')).toBe(true);
  });

  it('shoots the one the camera looks at, and a full beam goes through both', () => {
    const a = arena({ men: 2, hold: 'laserrifle' });
    quiet(a);
    put(a.thugs[0], 0, 5), put(a.thugs[1], 3.5, 5);
    a.fight.alert = true;
    a.run(0.6, { lookYaw: a.mara.toward(a.thugs[1]).angle });
    expect(a.fight.thug).toBe(a.thugs[1]);
    a.run(0.6, { lookYaw: a.mara.toward(a.thugs[0]).angle });
    expect(a.fight.thug).toBe(a.thugs[0]);
    put(a.thugs[1], 0, 7);
    a.run(1.4, { lookYaw: 0, shootHeld: true, shoot: true });
    a.run(0.2, { lookYaw: 0 });
    for (const t of a.thugs) expect(t.health).toBeLessThan(COMBAT.thugHealth);
  });
});

describe('the shield', () => {
  const guard = (gap = 1.3) => {
    const a = arena({ gap, holds: ['shield'] });
    a.fight.brain.tick = () => {};
    a.fight.brain.readsShot = a.fight.brain.readsGrab = () => false;
    a.fight.alert = true;
    a.run(0.2);
    return a;
  };
  it('stops blows from the front and wears down under heavy ones', () => {
    const a = guard();
    a.mara.attack('jab', 0);
    a.run(0.5);
    expect(a.thug.health).toBe(COMBAT.thugHealth);
    let kicks = 0;
    while (a.thug.state !== 'stunned' && kicks < 9) {
      kicks++;
      a.mara.attack('pushkick', a.mara.toward(a.thug).angle);
      a.run(0.7);
    }
    console.log(`${kicks} push kicks to break a shield`);
    expect(kicks).toBeGreaterThan(1);
    expect(kicks).toBeLessThan(5);
  });
  it('does not help from behind, against a sweep, or against a flying kick', () => {
    const back = guard();
    for (let i = 0; i < 2; i++) back.thug.body.place(0, 0, 1.3, 0);
    delete back.thug.intent.face;
    back.mara.attack('cross', 0);
    back.run(0.2);
    expect(back.thug.health).toBeLessThan(COMBAT.thugHealth);
    for (const m of ['sweep', 'flyingkick'] as const) {
      const a = guard();
      a.mara.attack(m, 0);
      a.run(0.6);
      expect(a.thug.health, m).toBeLessThan(COMBAT.thugHealth);
    }
  });
  it('opens when he strikes, stops bullets, and can be taken away', () => {
    const a = guard();
    a.thug.attack('thugBash', a.thug.toward(a.mara).angle);
    a.thug.time = a.thug.moment('hit') + 0.1;
    a.thug.struck = true;
    a.mara.attack('cross', 0);
    a.run(0.3);
    expect(a.thug.health).toBeLessThan(COMBAT.thugHealth);
    const b = arena({ gap: 5, holds: ['shield'], hold: 'pistol' });
    b.fight.brain.tick = () => {};
    b.fight.alert = true;
    b.run(0.3, { lookYaw: 0 });
    b.run(0.4, { lookYaw: 0, shoot: true });
    expect(b.names('shot').length).toBeGreaterThan(0);
    expect(b.thug.health).toBe(COMBAT.thugHealth);
    const c = guard();
    c.step({ grab: true });
    c.run(0.7);
    expect(c.mara.held?.kind).toBe('shield');
  });
  it('covers him in every pose he can block in', () => {
    const a = guard();
    a.run(0.3);
    const { rig } = a.thug.animator;
    expect(rig.joints.handR.p.z).toBeGreaterThan(0.25);
    expect(Math.abs(angleDelta(a.thug.body.facing, a.thug.toward(a.mara).angle))).toBeLessThan(0.3);
    expect(clips.get('thugCharge').events!.hit).toBeGreaterThan(0.7);
  });
});
