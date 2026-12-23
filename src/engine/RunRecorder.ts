import { sdk, type LoopcadeReplay } from './types';

/**
 * Run recording and replay (`Loopcade.run`, `Loopcade.play` / `Loopcade.end`). The game gets it without writing its own loop: `game.run`.
 *
 * Usage (inside the scene's `enter()`, BEFORE creating entities):
 *   this.game.run.start(replay)                        // tohum burada belirlenir
 *   const lane = Math.floor(this.game.run.random() * 3) // rastgelelik turun tohumundan
 *   if (this.game.run.action('jump', input.pressed('jump'))) ...  // records live, reads the recording on replay
 *   this.game.run.end(score, [x, y, speed, ...])        // end with a final state summary
 *
 * The engine keeps the step counter: `_begin` / `_end` run before and after every fixed step.
 * With an old SDK (1.0/1.1) or outside the site, recording is skipped; `action` returns the live value and `random` returns Math.random.
 * Godot / Unity: same idea; a seeded RandomNumberGenerator / System.Random and an input list keyed by step.
 */
export class RunRecorder {
  /** Current step of the run (starts at 0). */
  step = 0;
  private codes: number[] = [];
  private inStep = false;
  private readonly code = new Map<string, number>();

  /** actions: action names to record (lowercase, digits, underscore). Their order gives the codes; changing it breaks old recordings. */
  constructor(readonly hz: number, readonly actions: string[] = []) {
    actions.forEach((name, i) => {
      if (!/^[a-z0-9_]{1,40}$/.test(name)) throw new Error(`RunRecorder: action name "${name}" must be lowercase letters, digits and underscores.`);
      this.code.set(name, i + 1);
    });
  }

  /** Does the SDK support run recording? */
  get available(): boolean { return !!window.Loopcade?.run; }
  /** Is a run being recorded or replayed? */
  get active(): boolean { return !!window.Loopcade?.run?.active; }
  /** Is the site replaying a recording? Do not send scores, saves, sounds or events meanwhile. */
  get replaying(): boolean { return !!window.Loopcade?.run?.replaying; }

  /** Can this game replay the recording (same step rate)? */
  canReplay(r: LoopcadeReplay): boolean { return r.hz === this.hz; }

  /** Starts the run. Call it BEFORE anything random; otherwise the first entities do not come from the seed and the replay drifts. */
  start(replay?: LoopcadeReplay): void {
    if (!replay) window.LoopcadeMetrics.emit('run_start');
    this.step = 0; this.codes = [];
    const M = window.Loopcade;
    const inputs: Record<number, string> = {};
    for (const [name, c] of this.code) inputs[c] = name;
    const opts = replay ? { replay } : { hz: this.hz, inputs };
    // One call (gameplayStart + flow('play') + recording)
    if (M?.play) { M.play(opts); return; }
    if (M?.run) M.run.start(opts);
    if (!replay) { M?.gameplayStart(); M?.flow?.('play'); }
  }

  /** A number 0–1 from the run's seed. All randomness that affects the outcome must come from here; visual decoration may use Math.random. */
  random(): number { return window.Loopcade?.random ? window.Loopcade.random() : Math.random(); }

  /**
   * Did the action happen on this step? Live, it returns `live` and records it when true;
   * on replay `live` is ignored and the recorded value is returned.
   */
  action(name: string, live: boolean): boolean {
    const c = this.code.get(name);
    if (!c) throw new Error(`RunRecorder: action "${name}" is not in the record list (GameOptions.record).`);
    const run = window.Loopcade?.run;
    if (!run || !run.active) return live;
    if (run.replaying) return this.codes.includes(c);
    if (live) run.input(this.step, c);
    return live;
  }

  /** Folds numbers into one number (final state summary). */
  hash(values: number[]): number { return window.Loopcade?.run ? window.Loopcade.run.hash(values) : 0; }

  /**
   * Ends the run: recording + score + results notice (`Loopcade.end`). On replay it only reports the result.
   * check: numbers describing the final state.
   */
  end(score: number, check: number[] = []): void {
    const M = window.Loopcade;
    const run = M?.run;
    const replaying = !!run?.replaying;
    if (!replaying) window.LoopcadeMetrics.emit('run_end', { score });
    // If it ends mid-step that step counts too (the replay ends on the same step)
    const info = { steps: this.step + (this.inStep ? 1 : 0), score, check: run ? run.hash(check) : 0 };
    if (M?.end) { if (run?.active) M.end(info); return; }
    if (run?.active) run.end(info);
    if (replaying || !M) return;
    M.gameplayStop(); M.flow?.('results'); M.submitScore(score);
  }

  /** The run was abandoned (back to menu etc.). */
  quit(score = 0): void {
    if (!this.replaying) window.LoopcadeMetrics.emit('run_quit');
    const run = window.Loopcade?.run;
    if (run?.active) run.end({ steps: this.step, score, reason: 'quit' });
  }

  /** @internal Before the fixed step. */
  _begin(): void {
    this.inStep = true;
    const run = window.Loopcade?.run;
    if (!run?.active) return;
    run.step(this.step);
    this.codes = run.replaying ? run.inputsAt(this.step) : [];
  }
  /** @internal After the fixed step. */
  _end(): void {
    this.inStep = false;
    if (window.Loopcade?.run?.active) this.step++;
  }
}

/** Old SDKs have no `on('replay')`; this helper listens only when supported. */
export function onReplay(fn: (r: LoopcadeReplay) => void): void {
  if (sdk().run) sdk().on('replay', fn);
}
