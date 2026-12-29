import { describe, expect, it } from 'vitest';
import { cardName, graphicsOf, guessPreset, PRESET_NAMES, presetOf, sanitizeGraphics, SteadyRate, usePreset } from '../src/core/graphics';

describe('graphics settings', () => {
  it.each([
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 5080 Laptop GPU (0x00002C59) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ultra'],
    ['NVIDIA GeForce RTX 3070', 'high'], ['NVIDIA GeForce RTX 4060', 'high'], ['NVIDIA GeForce GTX 1650', 'medium'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', 'low'], ['Intel Iris Xe', 'medium'], ['Apple M2', 'high'], ['Apple M3 Max', 'ultra'],
    ['Google SwiftShader', 'low'], ['Adreno (TM) 640', 'low'], ['', 'medium'],
  ])('guesses for %s: %s', (card, preset) => expect(guessPreset(card)).toBe(preset));

  it('shows a readable name of the card', () => {
    expect(cardName('ANGLE (NVIDIA, NVIDIA GeForce RTX 5080 Laptop GPU (0x00002C59) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce RTX 5080 Laptop GPU');
  });
  it('knows a preset by its values, and calls everything else custom', () => {
    for (const p of PRESET_NAMES) expect(presetOf(graphicsOf(p))).toBe(p);
    const g = graphicsOf('ultra');
    g.shadows = 0;
    expect(presetOf(g)).toBe('custom');
    usePreset(g, 'medium');
    expect(presetOf(g)).toBe('medium');
  });
  it('repairs what it finds in storage', () => {
    const high = graphicsOf('high');
    expect(sanitizeGraphics(null, high)).toEqual(high);
    const g = sanitizeGraphics({ scale: 99, shadows: 7.4, smoothing: 'best', bloom: 'yes', motionBlur: NaN, reflections: 0 }, high);
    expect(g).toMatchObject({ scale: 2, shadows: 3, smoothing: 'full', bloom: true, motionBlur: 0.4, reflections: 0, preset: 'custom' });
  });
  it('draws a smaller picture when frames take too long, and never pumps', () => {
    const s = new SteadyRate(), run = (seconds: number, rate: (share: number) => number) => {
      let changes = 0;
      for (let t = 0; t < seconds;) {
        const dt = 1 / rate(s.share);
        t += dt;
        if (s.update(dt)) changes++;
      }
      return changes;
    };
    // A card that manages 40 at full size, and gets faster as the picture shrinks.
    const card = (share: number) => Math.min(60, 40 / share ** 2);
    run(10, card);
    expect(card(s.share)).toBeGreaterThan(52);
    expect(run(60, card)).toBeLessThanOrEqual(2);
    // A pause while loading changes nothing.
    const before = s.share;
    expect(s.update(3)).toBe(false);
    expect(s.share).toBe(before);
  });
});
