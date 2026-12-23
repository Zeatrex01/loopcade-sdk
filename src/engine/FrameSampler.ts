// Local diagnostics only. Supply active-frame durations in milliseconds; omit pause/loading.
export class FrameSampler {
  private samples: Float64Array;
  private next = 0;
  private count = 0;
  constructor(readonly capacity = 240) {
    if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 1200) throw Error('Invalid frame sample capacity');
    this.samples = new Float64Array(capacity);
  }
  add(ms: number): void {
    if (!Number.isFinite(ms) || ms <= 0) return;
    this.samples[this.next] = ms;
    this.next = (this.next + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);
  }
  reset(): void { this.next = this.count = 0; }
  // Take a snapshot at the end of a test, not per frame.
  report() {
    const sorted = this.samples.slice(0, this.count).sort();
    const sum = sorted.reduce((a, b) => a + b, 0);
    return {
      frames: this.count,
      fps: sum ? 1000 * this.count / sum : null,
      p95Ms: this.count ? sorted[Math.ceil(this.count * .95) - 1] : null,
      over33Ms: sorted.filter(n => n > 1000 / 30).length
    };
  }
}
