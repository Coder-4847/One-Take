import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld, initPhysics, TICK } from '../src/physics/physics';
import { buildColliders, buildProps } from '../src/world/stageGeometry';
import { SOUNDSTAGE } from '../src/world/soundstage';
import { PlayerController, type MoveIntent } from '../src/player/playerController';
import { MOVEMENT } from '../src/player/movementConfig';

const still: MoveIntent = { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false };
const go = (x: number, z: number, extra: Partial<MoveIntent> = {}): MoveIntent => ({ ...still, x, z, ...extra });

function setup(x: number, y: number, z: number) {
  const world = createWorld();
  buildColliders(world, SOUNDSTAGE);
  buildProps(world, SOUNDSTAGE);
  const player = new PlayerController(world, { ...MOVEMENT }, { x, y, z, facing: Math.PI });
  world.step();
  const run = (seconds: number, intent: MoveIntent, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / TICK); i++) {
      player.tick(TICK, intent);
      world.step();
      each?.();
    }
  };
  run(0.2, still);
  return { world, player, run };
}

beforeAll(initPhysics);

describe('ground movement', () => {
  it('stands still without drifting', () => {
    const { player, run } = setup(0, 0, 9);
    const start = { ...player.current };
    run(2, still);
    expect(player.grounded).toBe(true);
    expect(Math.hypot(player.current.x - start.x, player.current.y - start.y, player.current.z - start.z)).toBeLessThan(0.002);
  });

  it('reaches run and sprint speed quickly and stops within a metre', () => {
    const { player, run } = setup(0, 0, 9);
    run(0.25, go(0, -1));
    expect(player.speed).toBeGreaterThan(MOVEMENT.runSpeed * 0.95);
    run(0.4, go(0, -1, { sprint: true }));
    expect(player.speed).toBeGreaterThan(MOVEMENT.sprintSpeed * 0.96);
    expect(player.state).toBe('sprint');
    const z = player.current.z;
    run(0.5, still);
    expect(player.speed).toBe(0);
    expect(Math.abs(player.current.z - z)).toBeLessThan(1);
  });

  it('really covers the distance its speed claims', () => {
    const { player, run } = setup(0, 0, 9);
    run(0.5, go(0, -1));
    const z = player.current.z;
    run(1, go(0, -1));
    expect(z - player.current.z).toBeCloseTo(MOVEMENT.runSpeed, 1);
  });

  it('plants before reversing out of a sprint', () => {
    const { player, run } = setup(0, 0, 9);
    run(0.6, go(0, -1, { sprint: true }));
    const states = new Set<string>();
    run(0.7, go(0, 1, { sprint: true }), () => states.add(player.state));
    expect(states.has('pivot')).toBe(true);
    expect(player.velocity.z).toBeGreaterThan(MOVEMENT.runSpeed);
  });

  it('slides along walls instead of sticking', () => {
    const { player, run } = setup(20.5, 0, 14.5);
    const d = Math.SQRT1_2;
    run(1, go(d, -d));
    expect(player.current.x).toBeLessThan(21.75);
    expect(player.current.z).toBeLessThan(12.5);
  });

  it('never leaves the stage when sprinting into every wall', () => {
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const { player, run } = setup(0, 0, 9);
      run(6, go(x, z, { sprint: true }));
      expect(Math.abs(player.current.x)).toBeLessThan(22);
      expect(Math.abs(player.current.z)).toBeLessThan(16);
      expect(player.current.y).toBeGreaterThan(-0.05);
    }
  });
});

describe('slopes and stairs', () => {
  it('sprints up the stairs and back down without leaving the ground', () => {
    const { player, run } = setup(15, 0, -3);
    let air = 0;
    const count = () => { if (!player.grounded) air++; };
    run(1.1, go(0, -1, { sprint: true }), count);
    expect(player.current.y).toBeCloseTo(2.16, 1);
    run(1.3, go(0, 1, { sprint: true }), count);
    expect(player.current.y).toBeCloseTo(0, 1);
    expect(air).toBe(0);
  });

  it('keeps most of its speed on stairs', () => {
    const { player, run } = setup(15, 0, -3);
    let slowest = Infinity;
    run(0.4, go(0, -1));
    run(0.6, go(0, -1), () => { slowest = Math.min(slowest, player.speed); });
    expect(slowest).toBeGreaterThan(MOVEMENT.runSpeed * 0.8);
  });

  it('runs the 20 degree ramp both ways on the ground', () => {
    const { player, run } = setup(-15, 0, -1);
    let air = 0;
    const count = () => { if (!player.grounded) air++; };
    run(1.6, go(0, -1), count);
    expect(player.current.y).toBeCloseTo(2.16, 1);
    run(1.8, go(0, 1), count);
    expect(player.current.y).toBeCloseTo(0, 1);
    expect(air).toBe(0);
  });

  it('stands still on a 35 degree slope', () => {
    const { player, run } = setup(12, 0, 6);
    run(0.45, go(0, -1));
    run(0.5, still);
    const y = player.current.y;
    expect(y).toBeGreaterThan(0.4);
    run(1.5, still);
    expect(player.current.y).toBeCloseTo(y, 2);
  });

  it('cannot run or jump up the 58 degree slope', () => {
    const { player, run } = setup(12, 0, 13);
    let highest = 0;
    for (let i = 0; i < 6; i++) {
      player.queueJump();
      run(0.6, go(0, -1, { sprint: true, jumpHeld: true }), () => { highest = Math.max(highest, player.current.y); });
    }
    expect(highest).toBeLessThan(3);
    run(1.5, still);
    expect(player.current.y).toBeLessThan(0.1);
    expect(player.grounded).toBe(true);
  });
});

describe('jumping', () => {
  const peak = (held: boolean) => {
    const { player, run } = setup(0, 0, 9);
    player.queueJump();
    let top = 0;
    run(0.05, { ...still, jumpHeld: true });
    run(1, { ...still, jumpHeld: held }, () => { top = Math.max(top, player.current.y); });
    expect(player.grounded).toBe(true);
    return top;
  };

  it('reaches the configured height, and less on a tap', () => {
    expect(peak(true)).toBeGreaterThan(MOVEMENT.jumpHeight - 0.08);
    expect(peak(true)).toBeLessThan(MOVEMENT.jumpHeight + 0.03);
    expect(peak(false)).toBeLessThan(MOVEMENT.jumpHeight * 0.65);
  });

  it('buffers a press made just before landing', () => {
    const { player, run } = setup(0, 0, 9);
    let jumps = 0;
    player.onJump = () => jumps++;
    player.queueJump();
    run(0.1, { ...still, jumpHeld: true });
    while (!(player.velocity.y < 0 && player.current.y < 0.35)) run(TICK, { ...still, jumpHeld: true });
    player.queueJump();
    run(0.2, { ...still, jumpHeld: true });
    expect(jumps).toBe(2);
  });

  it('allows a jump just after running off a ledge, but not later', () => {
    for (const [delay, expected] of [[0.05, 1], [0.2, 0]]) {
      const { player, run } = setup(15, 2.16, -11.5);
      let jumps = 0;
      player.onJump = () => jumps++;
      for (let i = 0; i < 400 && player.grounded; i++) run(TICK, go(1, 0));
      expect(player.grounded).toBe(false);
      run(delay, go(1, 0));
      player.queueJump();
      run(0.05, go(1, 0, { jumpHeld: true }));
      expect(jumps).toBe(expected);
    }
  });

  it('clears the 2, 3 and 4 metre gaps in one sprint', () => {
    const { player, run } = setup(-19.2, 0.9, 13.6);
    const intent = go(0, -1, { sprint: true, jumpHeld: true });
    for (const edge of [11.6, 7.0, 1.4]) {
      while (player.current.z > edge + 0.25) run(TICK, intent);
      player.queueJump();
      run(0.1, intent);
      for (let i = 0; i < 200 && !player.grounded; i++) run(TICK, intent);
      expect(player.current.y).toBeGreaterThan(0.85);
    }
    expect(player.current.z).toBeLessThan(-2.4);
  });
});

describe('loose props', () => {
  it('knocks the cartons over and never gets stuck in them', () => {
    const { world, player, run } = setup(4.5, 0, -2);
    const before = world.bodies.getAll().map((b) => b.translation());
    run(2, go(0, -1, { sprint: true }));
    const shifted = world.bodies.getAll().filter((b, i) => b.isDynamic() && Math.hypot(b.translation().x - before[i].x, b.translation().z - before[i].z) > 0.3);
    expect(shifted.length).toBeGreaterThan(2);
    expect(player.current.z).toBeLessThan(-7);
  });
});
