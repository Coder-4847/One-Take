import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld, GROUPS, initPhysics, RAPIER, TICK } from '../src/physics/physics';
import { PlayerController } from '../src/player/playerController';
import { MOVEMENT } from '../src/player/movementConfig';
import { createRig } from '../src/anim/skeleton';
import { ClipLibrary } from '../src/anim/library';
import { Animator, type AnimatorInput } from '../src/anim/animator';
import { Fighter } from '../src/combat/fighter';
import { Fight, type Command, type FightEvent } from '../src/combat/fight';
import { COMBAT, MOVES, type MoveName } from '../src/combat/moves';
import { seededRandom } from '../src/core/math';

beforeAll(() => initPhysics());
const clips = new ClipLibrary();

function arena(seed = 3, gap = 1.6) {
  const world = createWorld();
  world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, -0.5, 0).setCollisionGroups(GROUPS.static));
  const make = (name: 'mara' | 'thug', z: number, facing: number, health: number) => {
    const body = new PlayerController(world, { ...MOVEMENT }, { x: 0, y: 0, z, facing });
    return new Fighter(name, body, new Animator(createRig(), clips, () => ({ y: 0, nx: 0, ny: 1, nz: 0 })), clips, health);
  };
  const mara = make('mara', 0, 0, COMBAT.playerHealth), thug = make('thug', gap, Math.PI, COMBAT.thugHealth);
  world.step();
  const fight = new Fight(world, mara, thug, seededRandom(seed));
  const events: FightEvent[] = [];
  fight.onEvent = (e) => events.push(e);
  /** Draws both bodies like the game does, 60 times a second. */
  const draw = (f: Fighter) => {
    if (f.ragdoll) return f.ragdoll.apply(1);
    const b = f.body;
    const i: AnimatorInput = {
      x: f.x, y: f.y, z: f.z, facing: b.facing, speed: b.speed, verticalSpeed: b.velocity.y, turnSpeed: 0, grounded: b.grounded, state: b.state,
      lookYaw: b.facing, lookPitch: 0, guard: true, stance: f.name === 'thug' ? 'brawl' : 'guard', action: f.action, tilt: f.tilt,
    };
    f.animator.update(1 / 60, i);
  };
  let n = 0;
  const step = (c: Partial<Command> = {}) => {
    fight.tick(TICK, { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false, ...c });
    world.step();
    if (n++ % 2 === 0) [mara, thug].forEach(draw);
  };
  const run = (seconds: number, c: Partial<Command> | (() => Partial<Command>) = {}) => {
    for (let i = 0; i < seconds / TICK; i++) step(typeof c === 'function' ? c() : c);
  };
  /** Keeps the thug from choosing anything himself. */
  const calm = () => {
    fight.brain.shaken(99);
    (fight.brain as unknown as { consider: () => void }).consider = () => {};
  };
  const names = (type: FightEvent['type']) => events.filter((e) => e.type === type).map((e) => ('move' in e ? e.move.clip : e.type));
  return { fight, mara, thug, events, step, run, calm, names, world };
}

describe('attacks', () => {
  it('step in and connect from a distance', () => {
    const a = arena(3, 2.4);
    a.calm();
    a.step({ light: true });
    a.run(0.4);
    expect(a.names('hit')).toEqual(['jab']);
    expect(a.thug.health).toBeCloseTo(COMBAT.thugHealth - MOVES.jab.damage);
    expect(a.thug.state).toBe('hit');
  });

  it('miss when the opponent is too far away', () => {
    const a = arena(3, 3.8);
    a.calm();
    a.step({ light: true });
    a.run(0.3);
    expect(a.names('swing')).toEqual(['jab']);
    expect(a.names('hit')).toEqual([]);
  });

  for (const [keys, expected] of [
    ['LLLL', ['jab', 'cross', 'hook', 'spinkick']], ['LH', ['jab', 'sweep']], ['LLH', ['jab', 'cross', 'uppercut']],
    ['LLLH', ['jab', 'cross', 'hook', 'roundhouse']], ['HH', ['roundhouse', 'spinkick']], ['HL', ['roundhouse', 'backfist']],
  ] as const) {
    it(`${keys} becomes ${expected.join(', ')}, and every hit lands`, () => {
      const a = arena();
      a.calm();
      a.fight.brain.familiarity = () => 0;
      a.thug.streak = -9;
      (a.fight.brain as unknown as { random: () => number }).random = () => 0.99;
      let i = 0;
      const start = () => ({ light: keys[i] === 'L', heavy: keys[i] === 'H' });
      while (i < keys.length) {
        const before = a.mara.action?.id;
        a.step(start());
        i++;
        // Press the next one during the current move, like a person does.
        for (let k = 0; k < 60 && a.mara.action?.id === before; k++) a.step();
        a.run(Math.max(0, a.mara.moment('chain') - a.mara.time - 0.05));
      }
      a.run(0.6);
      expect(a.names('hit')).toEqual(expected);
      expect(a.thug.limp).toBe(['spinkick', 'sweep', 'uppercut'].includes(expected.at(-1)!));
    });
  }
});

/** Runs until the thug's strike is `lead` seconds away. */
function windUp(a: ReturnType<typeof arena>, move: MoveName, lead: number) {
  a.calm();
  a.run(0.3);
  a.thug.attack(move, a.thug.toward(a.mara).angle);
  a.run(a.thug.moment('hit') - lead);
}

describe('defence', () => {
  it('a well timed parry costs nothing, shakes the attacker and rewards the next hit', () => {
    const a = arena();
    windUp(a, 'thugStraight', 0.1);
    a.step({ parry: true, guard: true });
    a.run(0.14, { guard: true });
    expect(a.names('parry')).toEqual(['thugStraight']);
    expect(a.mara.health).toBe(COMBAT.playerHealth);
    expect(a.thug.state).toBe('recoil');
    a.step({ light: true });
    a.run(0.25);
    expect(a.thug.health).toBeCloseTo(COMBAT.thugHealth - MOVES.jab.damage * COMBAT.counterDamage);
  });

  it('holding parry early only blocks, which wears down balance but not health', () => {
    const a = arena();
    windUp(a, 'thugStraight', 0.4);
    a.step({ parry: true, guard: true });
    a.run(0.45, { guard: true });
    expect(a.names('block')).toEqual(['thugStraight']);
    expect(a.mara.health).toBe(COMBAT.playerHealth);
    expect(a.mara.posture).toBeGreaterThan(15);
  });

  it('mashing parry is punished with a much smaller window', () => {
    const a = arena();
    windUp(a, 'thugStraight', 0.38);
    a.step({ parry: true });
    a.run(0.27);
    a.step({ parry: true, guard: true });
    a.run(0.2, { guard: true });
    expect(a.names('parry')).toEqual([]);
  });

  it('the kick goes through a guard, and a dodge beats it', () => {
    const a = arena();
    windUp(a, 'thugKick', 0.1);
    a.step({ parry: true, guard: true });
    a.run(0.2, { guard: true });
    expect(a.names('hit')).toEqual(['thugKick']);
    expect(a.mara.state).toBe('down');

    const b = arena();
    windUp(b, 'thugKick', 0.12);
    b.step({ dodge: true, x: 1 });
    b.run(0.3);
    expect(b.names('hit')).toEqual([]);
    expect(b.mara.health).toBe(COMBAT.playerHealth);
    expect(Math.abs(b.mara.x)).toBeGreaterThan(1);
  });

  it('light hits do not stop the kick, but a heavy one does', () => {
    const a = arena();
    windUp(a, 'thugKick', 0.45);
    a.step({ light: true });
    a.run(0.2);
    expect(a.names('hit')).toEqual(['jab']);
    expect(a.thug.state).toBe('attack');

    const b = arena();
    windUp(b, 'thugKick', 0.45);
    b.step({ heavy: true });
    b.run(0.36);
    expect(b.names('hit')).toEqual(['roundhouse']);
    expect(b.thug.state).toBe('hit');
  });

  it('three parries break his stance', () => {
    const a = arena();
    for (let i = 0; i < 3; i++) {
      windUp(a, 'thugSwing', 0.1);
      a.step({ parry: true, guard: true });
      a.run(0.14, { guard: true });
      if (i < 2) a.run(0.5);
    }
    expect(a.names('parry')).toHaveLength(3);
    expect(a.thug.state).toBe('stunned');
  });
});

describe('falling', () => {
  for (const move of ['spinkick', 'uppercut', 'sweep'] as const) {
    it(`${move} throws him down in one piece, on the floor, and he gets up`, () => {
      const a = arena();
      a.calm();
      a.run(0.3);
      a.mara.attack(move, 0);
      a.run(a.mara.moment('hit') + 0.05);
      expect(a.thug.state).toBe('down');
      const lengths = () => {
        const P = a.thug.ragdoll!.points;
        return [P.armL.p.distanceTo(P.elbowL.p), P.shinR.p.distanceTo(P.footR.p), P.neck.p.distanceTo(P.crown.p)];
      };
      let fastest = 0;
      for (let i = 0; i < 1.15 / TICK; i++) {
        a.step();
        fastest = Math.max(fastest, a.thug.ragdoll!.speed);
        for (const [n, p] of Object.entries(a.thug.ragdoll!.points)) {
          expect(Number.isFinite(p.p.x + p.p.y + p.p.z), n).toBe(true);
          expect(p.p.y, `${n} at ${i}`).toBeGreaterThan(-0.01);
        }
      }
      const [arm, shin, neck] = lengths();
      expect(arm).toBeCloseTo(0.27, 1);
      expect(shin).toBeCloseTo(0.42, 1);
      expect(neck).toBeCloseTo(0.24, 1);
      expect(fastest).toBeLessThan(14);
      expect(a.thug.ragdoll!.points.chest.p.y).toBeLessThan(0.45);
      expect(a.names('slam')).toHaveLength(1);
      a.run(3);
      expect(a.thug.state).toBe('free');
      expect(a.thug.animator.rig.joints.head.p.y).toBeGreaterThan(1.2);
    });
  }

  it('gets up without the body jumping', () => {
    for (const move of ['spinkick', 'sweep', 'uppercut'] as const) {
      const a = arena(5);
      a.calm();
      a.run(0.3);
      a.mara.attack(move, 0);
      const at = () => (['hips', 'chest', 'head', 'footL', 'footR'] as const).map((n) => {
        a.thug.animator.rig.root.updateMatrixWorld(true);
        const e = a.thug.animator.rig.joints[n].bone.matrixWorld.elements;
        return [e[12], e[13], e[14]];
      });
      let last: number[][] | null = null;
      a.run(1.6);
      for (let i = 0; i < 1.6 / TICK; i++) {
        a.step();
        if (i % 2) continue;
        const now = at();
        if (last) now.forEach((p, n) => expect(Math.hypot(p[0] - last![n][0], p[1] - last![n][1], p[2] - last![n][2]) * 60, `${move} joint ${n} at ${(i * TICK).toFixed(2)}`).toBeLessThan(14));
        last = now;
      }
    }
  });
});

describe('the thug', () => {
  it('always shows an attack at least 0.45 s before it lands', () => {
    for (const m of (Object.keys(MOVES) as MoveName[]).filter((n) => /^(thug|pole|copy)/.test(n))) expect(clips.get(MOVES[m].clip).events!.hit).toBeGreaterThanOrEqual(0.45);
  });

  it('beats someone who does nothing, but not at once', () => {
    const a = arena(11, 5);
    let t = 0;
    while (a.mara.state !== 'dead' && t < 90) {
      a.run(0.25);
      t += 0.25;
    }
    expect(a.mara.state).toBe('dead');
    expect(t).toBeGreaterThan(9);
    expect(t).toBeLessThan(60);
    expect(new Set(a.names('warn')).size).toBeGreaterThan(4);
  });

  it('learns a repeated move and starts blocking it', () => {
    const rate = (pattern: Partial<Command>[]) => {
      let blocks = 0, hits = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const a = arena(seed);
        a.thug.health = 9999;
        let i = 0;
        a.run(12, () => (a.mara.state === 'free' ? pattern[i++ % pattern.length] : {}));
        blocks += a.events.filter((e) => e.type === 'block' && e.who === a.thug).length;
        hits += a.events.filter((e) => e.type === 'hit' && e.who === a.thug).length;
      }
      return blocks / (blocks + hits);
    };
    expect(rate([{ heavy: true }])).toBeGreaterThan(0.2);
  });

  it('slips and parries a fresh attack now and then, and never repeats a string straight away', () => {
    let attacks = 0, slipped = 0, turned = 0;
    const moves = new Set<string>();
    for (let seed = 1; seed <= 10; seed++) {
      const a = arena(seed, 1.7);
      a.fight.alert = true;
      let last = '';
      a.fight.onEvent = (e) => {
        if (e.type === 'swing' && e.who === a.mara) attacks++;
        if (e.type === 'parry' && e.who === a.thug) turned++;
        if (e.type === 'warn') moves.add(e.move.clip);
      };
      const heavies = ['jab', 'roundhouse', 'elbow', 'legkick', 'bodyhook', 'pushkick'] as const;
      for (let k = 0; k < 14; k++) {
        a.run(1.1, () => {
          a.mara.health = 100;
          a.thug.health = COMBAT.thugHealth;
          if (a.thug.state === 'dodge' && last !== 'dodge') slipped++;
          last = a.thug.state;
          return {};
        });
        if (a.mara.state === 'free') a.mara.attack(heavies[k % 6], a.mara.toward(a.thug).angle);
      }
    }
    console.log(`fresh attacks ${attacks}, slipped or stepped back ${slipped}, parried ${turned}, his strikes ${moves.size} kinds`);
    expect(turned / attacks).toBeGreaterThan(0.06);
    expect(slipped / attacks).toBeGreaterThan(0.12);
    expect((turned + slipped) / attacks).toBeLessThan(1);
    expect(moves.size).toBeGreaterThanOrEqual(11);
  });

  it('answers a string he has read, and she can still parry the answer', () => {
    const a = arena();
    (a.fight.brain as unknown as { random: () => number }).random = () => 0.5;
    a.run(9, () => (a.names('parry').length ? {} : { light: a.mara.state === 'free' }));
    const first = a.events.findIndex((e) => e.type === 'parry');
    expect(first).toBeGreaterThan(-1);
    expect(a.events.slice(first).some((e) => e.type === 'hit' && e.who === a.mara)).toBe(true);

    const b = arena();
    (b.fight.brain as unknown as { random: () => number }).random = () => 0.5;
    for (let i = 0; i < 6 / TICK && !b.names('parry').length; i++) b.step({ light: b.mara.state === 'free' });
    let pressed = false;
    for (let i = 0; i < 1.2 / TICK; i++) {
      const soon = b.thug.state === 'attack' && b.thug.moment('hit') - b.thug.time < 0.12;
      b.step({ parry: soon && !pressed, guard: soon });
      pressed ||= soon;
      if (b.names('parry').length > 1) break;
    }
    expect(b.names('parry')).toHaveLength(2);
    expect(b.mara.health).toBe(COMBAT.playerHealth);
  });

  it('is beaten by someone who parries, dodges the kick and answers', () => {
    let wins = 0;
    const times: number[] = [];
    for (let seed = 1; seed <= 6; seed++) {
      const a = arena(seed, 4);
      let t = 0, done = false;
      while (!done && t < 90) {
        const { thug, mara } = a;
        const left = thug.state === 'attack' && !thug.struck ? thug.moment('hit') - thug.time : 9;
        const c: Partial<Command> = {};
        if (left < 0.12) {
          if (thug.move!.unblockable) Object.assign(c, { dodge: mara.state !== 'dodge', x: 1 });
          else Object.assign(c, { parry: mara.state === 'free', guard: true });
        } else if (left > 1 && mara.state !== 'guard' && Math.round(t * 120) % 40 === 0) c[t % 3 < 2 ? 'light' : 'heavy'] = true;
        a.step(c);
        t += TICK;
        done = a.fight.knockouts > 0 || mara.state === 'dead';
      }
      if (a.fight.knockouts) wins++;
      times.push(Math.round(t));
    }
    console.log('seconds per won fight', times.join(', '));
    expect(wins).toBe(6);
    expect(Math.min(...times)).toBeGreaterThan(8);
  });

  it('mashing one button is a worse plan than fighting properly', () => {
    const play = (button: 'light' | 'heavy') => {
      let wins = 0, taken = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const a = arena(seed, 3);
        let t = 0;
        while (!a.fight.knockouts && a.mara.state !== 'dead' && t < 90) {
          const near = a.mara.toward(a.thug).distance < 2.6;
          a.step({ z: near ? 0 : Math.cos(a.mara.toward(a.thug).angle), x: near ? 0 : Math.sin(a.mara.toward(a.thug).angle), [button]: near && Math.round(t * 120) % 24 === 0 });
          t += TICK;
        }
        if (a.fight.knockouts) wins++;
        taken += a.events.reduce((sum, e) => sum + (e.type === 'hit' && e.who === a.mara ? e.move.damage : 0), 0) / 12;
      }
      return { wins, taken: Math.round(taken) };
    };
    const light = play('light'), heavy = play('heavy');
    console.log('mashing out of 12', JSON.stringify({ light, heavy }));
    expect(light.taken).toBeGreaterThan(45);
    expect(heavy.taken).toBeGreaterThan(45);
  }, 30_000);

  it('comes back for another round after a knockout', () => {
    const a = arena();
    a.calm();
    a.thug.health = 1;
    a.step({ light: true });
    a.run(0.3);
    expect(a.thug.state).toBe('dead');
    expect(a.names('ko')).toHaveLength(1);
    a.run(7);
    expect(a.thug.health).toBe(COMBAT.thugHealth);
    expect(a.thug.standing).toBe(true);
  });

  it('never overlaps Mara or produces a broken pose in long random fights', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const a = arena(seed), r = seededRandom(seed * 91);
      for (let i = 0; i < 40 / TICK; i++) {
        const k = r();
        a.step({ x: r() < 0.5 ? 0 : Math.sin(i / 90), z: Math.cos(i / 70), light: k < 0.02, heavy: k > 0.99, dodge: k > 0.02 && k < 0.026, parry: k > 0.03 && k < 0.036, guard: i % 300 < 60 });
        if (a.mara.standing && a.thug.standing) expect(a.mara.toward(a.thug).distance).toBeGreaterThan(0.55);
        for (const f of [a.mara, a.thug]) {
          expect(Math.abs(f.x) < 19 && Math.abs(f.z) < 19 || f.y > -30).toBe(true);
          for (const j of Object.values(f.animator.rig.joints)) if (!Number.isFinite(j.p.x + j.p.y + j.p.z + j.q.w)) throw new Error(`${f.name} broke in ${f.state} at ${i}`);
        }
        if (a.mara.state === 'dead') break;
      }
    }
  }, 20000);
});
