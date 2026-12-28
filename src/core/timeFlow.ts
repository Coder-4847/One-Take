import { damp, lerp, smooth } from './math';

const EASE_OUT = 0.13;
const HOLD = 0.025;

/**
 * How fast time runs, from moment to moment. A blow grips time for an instant and lets go
 * gradually, so the follow-through speeds up instead of jumping. Slow motion eases both ways.
 */
export class TimeFlow {
  /** Seconds of the current grip left. */
  grip = 0;
  private floor = HOLD;
  private released = 9;
  private slow = 0;
  private depth = 0;
  /** How fast time runs apart from blows. Focus holds it down. */
  pace = 1;
  private held = 1;

  /** A blow. `soft` ones only brake time, for moves where one blow runs into the next. */
  hit(seconds: number, soft = false) {
    if (seconds <= 0) return;
    const floor = soft ? 0.3 : HOLD;
    // A hard blow is never softened by a light one that lands with it.
    this.floor = this.grip > 0 ? Math.min(this.floor, floor) : floor;
    this.grip = Math.max(this.grip, soft ? seconds * 0.7 : seconds);
    this.released = 0;
  }
  slowMotion(seconds: number) {
    this.slow = Math.max(this.slow, seconds);
  }
  clear() {
    this.grip = this.slow = this.depth = 0;
    this.released = 9;
    this.pace = this.held = 1;
  }

  /** Returns the speed of time for this frame, from 0 to 1. */
  update(dt: number) {
    this.slow = Math.max(0, this.slow - dt);
    this.depth = Math.min(1, this.slow / 0.3, this.depth + dt / 0.07);
    this.held = damp(this.held, this.pace, this.pace < this.held ? 0.035 : 0.06, dt);
    const pace = Math.min(this.held, lerp(1, 0.24, smooth(this.depth)));
    if (this.grip > 0) {
      this.grip = Math.max(0, this.grip - dt);
      return Math.min(pace, this.floor);
    }
    this.released += dt;
    return Math.min(pace, lerp(this.floor, 1, smooth(this.released / EASE_OUT)));
  }
}
