export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const saturate = (v: number) => clamp(v, 0, 1);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const remap = (v: number, a: number, b: number) => saturate((v - a) / (b - a));
export const smooth = (t: number) => {
  const x = saturate(t);
  return x * x * (3 - 2 * x);
};

/** Frame-rate independent smoothing. `halfLife` is the time to cover half the distance. */
export const damp = (current: number, target: number, halfLife: number, dt: number) =>
  halfLife <= 0 ? target : lerp(target, current, Math.pow(2, -dt / halfLife));

export const moveTowards = (current: number, target: number, maxDelta: number) =>
  Math.abs(target - current) <= maxDelta ? target : current + Math.sign(target - current) * maxDelta;

/** Wraps an angle to (-PI, PI]. */
export const wrapAngle = (a: number) => {
  const r = ((a % TAU) + TAU) % TAU;
  return r > Math.PI ? r - TAU : r;
};
export const angleDelta = (from: number, to: number) => wrapAngle(to - from);
export const dampAngle = (current: number, target: number, halfLife: number, dt: number) =>
  wrapAngle(current + damp(0, angleDelta(current, target), halfLife, dt));
export const lerpAngle = (a: number, b: number, t: number) => wrapAngle(a + angleDelta(a, b) * t);

/** Damped spring, solved in small steps so long frames stay stable. */
export class Spring {
  value = 0;
  velocity = 0;
  constructor(
    public frequency: number,
    public damping: number,
  ) {}
  update(target: number, dt: number) {
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    const w = this.frequency * TAU;
    for (let i = 0; i < steps; i++) {
      this.velocity += ((target - this.value) * w * w - 2 * this.damping * w * this.velocity) * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
}

/** Small seeded generator, so the stage looks identical on every load. */
export const seededRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
