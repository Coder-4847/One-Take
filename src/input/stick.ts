export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Radial dead zone with a response curve. Rescaling from the edge of the dead zone means the
 * first usable movement is small, and the outer zone means worn sticks still reach full tilt.
 */
export function shapeStick(x: number, y: number, inner: number, outer: number, exponent: number): Vec2 {
  const mag = Math.hypot(x, y);
  if (mag <= inner) return { x: 0, y: 0 };
  const t = Math.min((mag - inner) / (outer - inner), 1);
  const scale = Math.pow(t, exponent) / mag;
  return { x: x * scale, y: y * scale };
}
