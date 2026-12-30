import type { Assets } from './Assets';

/** User gestures that unlock audio. Mobile Safari does not always count pointerdown; touchend and click count. */
const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;

/**
 * Plays sound. Browsers unlock audio after the first tap; Audio handles that itself.
 * All sound goes through one master gain: mute and pause also stop sounds that are playing.
 * Godot: AudioStreamPlayer + Master bus · Unity: AudioSource + AudioListener.volume
 */
export class Audio {
  private _muted = false;
  private paused = false;
  private master: GainNode | null = null;

  constructor(private assets: Assets) {
    // Listeners are removed only once audio is really running (state === 'running'); otherwise the next tap tries again
    const unlock = () => {
      if (this.paused) return;
      const ctx = this.assets.ctx();
      const done = () => { if (ctx.state === 'running') UNLOCK_EVENTS.forEach(t => removeEventListener(t, unlock, true)); };
      if (ctx.state === 'running') { done(); return; }
      ctx.resume().then(done, () => { /* try again on the next tap */ });
    };
    UNLOCK_EVENTS.forEach(t => addEventListener(t, unlock, true));
  }

  /** Mute / unmute. Sounds that are playing stop too. */
  get muted(): boolean { return this._muted; }
  set muted(m: boolean) {
    this._muted = !!m;
    if (this.master) this.master.gain.value = this._muted ? 0 : 1;
  }

  /** @internal The audio clock stops when the game pauses and resumes with it. */
  _setPaused(p: boolean): void {
    this.paused = p;
    const ctx = this.assets.peek();
    if (!ctx) return;
    if (p) { if (ctx.state === 'running') ctx.suspend().catch(() => {}); }
    else if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  private out(ctx: AudioContext): GainNode {
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.gain.value = this._muted ? 0 : 1;
      this.master.connect(ctx.destination);
    }
    return this.master;
  }

  /** Optional admission callback runs only for loaded, audible effects. */
  play(name: string, volume = 1, admit?: (time: number) => ((source: AudioBufferSourceNode) => void) | null): void {
    if (this._muted || this.paused) return;
    const buf = this.assets.sounds.get(name);
    if (!buf) return;
    const ctx = this.assets.ctx();
    const track = admit?.(ctx.currentTime);
    if (track === null) return;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    gain.gain.value = volume;
    src.buffer = buf; src.connect(gain).connect(this.out(ctx)); src.start();
    track?.(src);
  }
  /** Short beep without a sound file (for prototypes). */
  beep(freq = 440, duration = 0.08, volume = 0.08): void {
    if (this._muted || this.paused) return;
    const ctx = this.assets.ctx();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; g.gain.setValueAtTime(volume, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    o.connect(g).connect(this.out(ctx)); o.start(); o.stop(ctx.currentTime + duration);
  }
}
