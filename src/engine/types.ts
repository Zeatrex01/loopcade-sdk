/** Loopcade Kit shared types and the SDK definition (provided by public/loopcade/sdk-*.js). */
export interface Vec2 { x: number; y: number; }

export interface LoopcadeManifest {
  kit: string; id: string; title: string; version: string;
  target: 'mobile' | 'pc'; orientation: 'portrait' | 'landscape' | 'any';
  resolution: { width: number; height: number };
}

export interface LoopcadeSDK {
  readonly version: string;
  readonly manifest: LoopcadeManifest | null;
  readonly paused: boolean;
  readonly embedded: boolean;
  init(opts?: { canvas?: HTMLCanvasElement }): Promise<LoopcadeManifest>;
  gameplayStart(): void;
  gameplayStop(): void;
  submitScore(value: number, mode?: string): void;
  save(key: string, value: unknown): boolean;
  load<T>(key: string, fallback: T): T;
  event(name: string, props?: Record<string, unknown>): void;
  on(name: 'pause' | 'resume' | 'mute', fn: (arg?: unknown) => void): void;
  /** the site asked to replay a recording. */
  on(name: 'replay', fn: (run: LoopcadeReplay) => void): void;
  /** screen or state changed: 'title', 'play', 'results' */
  flow?(name: string): void;
  /** a number 0-1 from the run's seed (Math.random outside a run). */
  random?(): number;
  /** run recording (game data, not video). */
  run?: LoopcadeRun;
  /** report a caught error to the site. */
  reportError?(err: unknown): void;
  /** does the SDK support a feature? (e.g. 'error') */
  supports?(feature: string): boolean;
  /** the site's handshake reply (connected false: standalone or an old site). */
  host?: LoopcadeHost;
  /** the site completed the handshake. */
  on(name: 'welcome', fn: (host: LoopcadeHost) => void): void;
  /** a site message this SDK does not know by name (e.g. { type: 'start' } from the site's start layer). */
  on(name: 'host', fn: (msg: { type: string; data: unknown }) => void): void;
  /** the site's own start tap happened (only on older sites that set host.gate). */
  on(name: 'start', fn: () => void): void;
  /** @deprecated use loadingStart / loadingStop. */
  loading?(progress: number): void;
  /** loading started / finished (same names as Poki and CrazyGames). */
  loadingStart?(): void;
  loadingStop?(): void;
  /** a moment in the run, written to the run recording only. */
  mark?(name: string, data?: Record<string, unknown>): void;
  /** integer score (submitScore is the old name). */
  score?(value: number, mode?: string): void;
  /** a run started (gameplayStart + recording). Returns the seed or -1 for invalid replay data. */
  play?(opts?: { hz?: number; inputs?: Record<number, string>; replay?: LoopcadeReplay }): number;
  /** the run ended (recording + score + gameplayStop). On replay it only reports the result. */
  end?(info: { score?: number; steps?: number; check?: number; mode?: string; reason?: 'quit' | 'cap' }): void;
  /** siteye istek. Hata: err.code = E_NO_HOST | E_TIMEOUT | E_BAD_REQUEST | sitenin kodu. */
  request?<T = unknown>(type: string, data?: unknown, opts?: { timeout?: number }): Promise<T>;
}

/** site bilgisi. */
export interface LoopcadeHost {
  readonly connected: boolean;
  readonly origin: string | null;
  readonly features: string[];
  readonly locale: string;
  readonly muted: boolean;
  /** sound on (the opposite of muted). */
  readonly audioEnabled?: boolean;
  /** two-letter language code (site's, else browser's). */
  readonly language?: string;
  /** true while an older site holds the game behind its own start tap; on('start') ends it. */
  readonly gate?: boolean;
  supports(feature: string): boolean;
  /** Any field of the site's welcome, including ones this SDK does not know (e.g. 'gate'); fallback if missing. */
  get?<T = unknown>(name: string, fallback?: T): T;
}

/** a recording to replay. */
export interface LoopcadeReplay { seed: number; hz: number; inputs: number[]; steps: number; score: number | null; check: number | null; }
/** run recording. The game must advance on a fixed step and take randomness from Loopcade.random(). */
export interface LoopcadeRun {
  /** Invalid replay data returns -1 and leaves an existing run untouched. */
  start(opts?: { hz?: number; inputs?: Record<number, string>; replay?: LoopcadeReplay }): number;
  step(n: number): void;
  input(step: number, code: number): void;
  inputsAt(step: number): number[];
  end(info: { steps: number; score: number; check?: number; reason?: 'quit' | 'cap' }): void;
  hash(values: number[]): number;
  download(): boolean;
  readonly active: boolean;
  readonly replaying: boolean;
  readonly seed: number;
  readonly last: unknown;
}

declare global { interface Window { Loopcade: LoopcadeSDK; } }

/** SDK access: throws a clear error if index.html did not load the SDK. */
export function sdk(): LoopcadeSDK {
  if (!window.Loopcade) throw new Error('Loopcade SDK is not loaded. index.html must include ./loopcade/sdk-1.5.1.js.');
  return window.Loopcade;
}
