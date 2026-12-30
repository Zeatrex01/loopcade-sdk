/**
 * Loopcade SDK 1.5.1: type definitions for window.Loopcade (single source, machine-readable).
 * Games that do not use the kit's engine (Phaser, PixiJS, your own code) can copy this file into their project.
 * Warning and error codes: spec/warnings.json · Run recording: spec/loopcade-run.schema.json
 * The version next to each member is the SDK version that added it; call it with `?.` if you support older versions.
 * Universal SDK: call names match the common portal SDKs (Poki, CrazyGames, YouTube Playables): loadingStart/Stop,
 * gameplayStart/Stop, score, pause/resume, audio, language. A game wired to Loopcade can add another portal's SDK next to each call.
 */
export {};

declare global {
  interface Window { Loopcade: Loopcade.SDK; }

  namespace Loopcade {
    interface Manifest {
      kit: string; id: string; title: string; version: string;
      /** mobile: phone-first, pc: keyboard/mouse. Upload limit 12 MB for both; a build of at most 5 MB gets the site's Fast Open badge. */
      target: 'mobile' | 'pc'; orientation: 'portrait' | 'landscape' | 'any';
      resolution: { width: number; height: number };
      controls?: { key: string; desc: string }[];
      ai?: { used: boolean; areas?: ('kod' | 'gorsel' | 'ses' | 'muzik' | 'metin' | 'tasarim')[]; note?: string };
      engine?: string;
      /** Path of the cover image inside the build (e.g. 'cover.png', 1280×800). A game without a cover cannot be sent for review. */
      cover?: string;
      /** If true, the site never swaps the embedded SDK for a newer 1.x. */
      sdkPin?: boolean;
    }

    /** the site's handshake reply. */
    interface Host {
      readonly connected: boolean;
      /** The locked site origin; null before the handshake. */
      readonly origin: string | null;
      readonly features: string[];
      readonly locale: string;
      readonly muted: boolean;
      /** true when sound is on (the opposite of muted). */
      readonly audioEnabled: boolean;
      /** two-letter language code: the site's, else the browser's ('tr', 'en'...). */
      readonly language: string;
      /** true while an older site holds the game behind its own start tap; on('start') ends it. New sites never set it: the game starts itself. */
      readonly gate: boolean;
      /** The site's protocol version: 0 without a welcome, 1 if the field is missing. */
      readonly protocol: number;
      /** A copy of a field from the welcome message (including fields this SDK does not know); fallback if missing.
          Loopcade fields: 'gate' (older sites), 'perf' ('low' on a slow device: draw fewer pixels). */
      get<T = unknown>(name: string, fallback?: T): T | undefined;
      supports(feature: string): boolean;
    }

    /** a site message this SDK does not know (forward compatibility). */
    interface HostMessage { type: string; data: unknown; }

    /** a recording to replay (sent by the site). */
    interface Replay { seed: number; hz: number; inputs: number[]; steps: number; score: number | null; check: number | null; }

    interface RunStart { hz?: number; inputs?: Record<number, string>; replay?: Replay; }
    interface RunEnd { steps?: number; score?: number; check?: number; reason?: 'quit' | 'cap'; }

    /** run recording. */
    interface Run {
      /** Returns a nonnegative seed, or -1 without starting a run for invalid replay data. */
      start(opts?: RunStart): number;
      step(n: number): void;
      input(step: number, code: number): void;
      inputsAt(step: number): number[];
      end(info: RunEnd): void;
      hash(values: number[]): number;
      download(): boolean;
      readonly last: unknown;
      readonly active: boolean;
      readonly replaying: boolean;
      readonly seed: number;
    }

    /** Loopcade.request error. code: E_NO_HOST | E_TIMEOUT | E_BAD_REQUEST | E_HOST | a site code (e.g. E_UNSUPPORTED). */
    interface RequestError extends Error { code: string; }

    type Event = 'pause' | 'resume' | 'mute' | 'audio' | 'replay' | 'welcome' | 'host' | 'start';

    interface SDK {
      /** */ readonly version: string;
      /** required first call; reads loopcade.json and sends ready to the site. */ init(opts?: { canvas?: HTMLCanvasElement }): Promise<Manifest>;
      /** */ readonly manifest: Manifest | null;
      /** */ readonly paused: boolean;
      /** false when opened outside the site. */ readonly embedded: boolean;
      /** */ readonly host: Host;
      /** loading started (same name as Poki / CrazyGames). */ loadingStart(): void;
      /** loading finished; the site gets one 'loaded' { ms } message and hides its loader. gameplayStart() calls it if you did not. */ loadingStop(): void;
      /** @deprecated use loadingStart() / loadingStop(). progress 1 = loadingStop(). */ loading(progress: number): void;
      /** a run started (gameplayStart + recording). Returns the seed or -1 for invalid replay data. */ play(opts?: RunStart): number;
      /** the run ended (recording + score + gameplayStop). */ end(info?: RunEnd & { mode?: string }): void;
      /** request to the site; rejects with RequestError. */ request<T = unknown>(type: string, data?: unknown, opts?: { timeout?: number }): Promise<T>;
      /** */ gameplayStart(): void;
      /** */ gameplayStop(): void;
      /** integer score. Most games use end({ score }) instead. */ score(value: number, mode?: string): void;
      /** @deprecated same as score(). */ submitScore(value: number, mode?: string): void;
      /** Save small JSON values under a stable key. Browser persistence depends on the host. Success does not confirm cloud backup. */ save(key: string, value: unknown): boolean;
      /** Read progress after init. Validate the value and handle a missing or unreadable save with fallback. */ load<T>(key: string, fallback: T): T;
      /** a moment in the run (level_won, boss_hit...). Written to the run recording only, no message to the site. name ^[a-z0-9_]{1,40}$; data JSON, at most 2 KB. */ mark(name: string, data?: Record<string, unknown>): void;
      /** @deprecated same as mark(); no longer sends a message to the site. */ event(name: string, props?: Record<string, unknown>): void;
      /** @deprecated play() and end() write 'play' / 'results' themselves; other screens are written to the recording only. */ flow(name: string): void;
      /** */ reportError(err: unknown, level?: 'error' | 'warning'): void;
      /** */ supports(feature: string): boolean;
      on(name: 'pause' | 'resume', fn: () => void): void;
      on(name: 'mute', fn: (muted: boolean) => void): void;
      /** sound turned on (true) or off (false); fires together with 'mute'. */ on(name: 'audio', fn: (enabled: boolean) => void): void;
      on(name: 'replay', fn: (run: Replay) => void): void;
      on(name: 'welcome', fn: (host: Host) => void): void;
      on(name: 'host', fn: (msg: HostMessage) => void): void;
      /** the site's own start tap happened (only when host.gate was true). Start the run with the default choice. */ on(name: 'start', fn: () => void): void;
      /** removes a listener added with on(). */ off(name: string, fn: (...args: any[]) => void): void;
      /** 0–1 from the run's seed (Math.random outside a run). */ random(): number;
      /** */ readonly run: Run;
    }
  }
}
