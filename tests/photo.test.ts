import { describe, expect, it } from 'vitest';
import { PHOTO, PhotoCamera, type Hands } from '../src/film/photo';

const still: Hands = { x: 0, y: 0, up: 0, zoom: 0, roll: 0, yaw: 0, pitch: 0, fast: false };
const from = { position: { x: 0, y: 1.6, z: 4 }, lookAt: { x: 0, y: 1.2, z: 0 }, fov: 50 }, her = { x: 0, y: 1.2, z: 0 };
const go = (c: PhotoCamera, h: Partial<Hands>, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) c.update({ ...still, ...h }, 1 / 60);
};

describe('photo mode', () => {
  it('begins with the picture that was there', () => {
    const c = new PhotoCamera(from, her, () => 1);
    c.update(still, 1 / 60);
    expect(c.position).toEqual(from.position);
    expect(Math.atan2(c.lookAt.x - c.position.x, c.lookAt.z - c.position.z)).toBeCloseTo(Math.PI, 3);
    expect(c.fov).toBe(50);
  });
  it('goes where it looks, but never far away from her or into the ground', () => {
    const c = new PhotoCamera(from, her, () => 1);
    go(c, { y: 1 }, 0.6);
    expect(c.position.z).toBeLessThan(3);
    go(c, { y: -1, fast: true }, 12);
    expect(c.distance).toBeLessThanOrEqual(PHOTO.reach + 0.01);
    go(c, { up: -1, fast: true }, 8);
    expect(c.position.y).toBeGreaterThan(0);
  });
  it('stops at a wall', () => {
    const c = new PhotoCamera(from, her, (_, b) => (b.z > 5 ? 0.4 : 1));
    go(c, { y: -1 }, 4);
    expect(c.position.z).toBeLessThanOrEqual(5);
  });
  it('zooms, and cannot turn over', () => {
    const c = new PhotoCamera(from, her, () => 1);
    go(c, { zoom: 1 }, 9);
    expect(c.fov).toBe(PHOTO.long);
    go(c, { zoom: -1 }, 9);
    expect(c.fov).toBe(PHOTO.wide);
    go(c, { pitch: -1 }, 2);
    expect(c.pitch).toBeLessThan(Math.PI / 2);
  });
});
