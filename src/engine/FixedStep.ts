/**
 * Fixed-step loop: accumulates real elapsed time and always advances the game by the same `dt`.
 * The game gives the same result on a 60 Hz or a 144 Hz screen; run recording and replay depend on this.
 * Godot: _physics_process (Physics Ticks per Second) · Unity: FixedUpdate (Time.fixedDeltaTime)
 */
export class FixedStep {
  /** Duration of one step (seconds). */
  readonly dt: number;
  private acc = 0;

  /** hz: steps per second (10–240). maxFrame: the most time processed in one frame (stops a backlog while the tab is hidden). */
  constructor(readonly hz = 60, private readonly maxFrame = 0.25) {
    if (!Number.isInteger(hz) || hz < 10 || hz > 240) throw new Error(`FixedStep: hz must be an integer from 10 to 240 (got ${hz}).`);
    this.dt = 1 / hz;
  }

  /** Adds elapsed time and calls `step(dt)` for each accumulated step. Returns the number of steps taken. */
  advance(seconds: number, step: (dt: number) => void): number {
    if (!Number.isFinite(seconds)) return 0;
    this.acc += Math.min(Math.max(seconds, 0), this.maxFrame);
    let n = 0;
    while (this.acc + this.dt * 1e-10 >= this.dt) {
      step(this.dt);
      this.acc = Math.max(0, this.acc - this.dt);
      n++;
    }
    return n;
  }

  /** Clears accumulated time (e.g. after a pause). */
  reset(): void { this.acc = 0; }
}
