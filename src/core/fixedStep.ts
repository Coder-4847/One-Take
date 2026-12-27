/** Runs the simulation at a fixed rate and reports how far we are between two ticks. */
export class FixedStep {
  private accumulator = 0;
  /** 1 is real time. Hit-stop and Focus will drive this in later phases. */
  timeScale = 1;

  constructor(
    readonly step: number,
    private readonly maxFrame = 0.1,
  ) {}

  /** Returns the interpolation factor between the last two ticks, 0 to 1. */
  advance(frameTime: number, tick: (dt: number) => void): number {
    this.accumulator += Math.min(frameTime, this.maxFrame) * this.timeScale;
    while (this.accumulator >= this.step) {
      tick(this.step);
      this.accumulator -= this.step;
    }
    return this.accumulator / this.step;
  }
}
