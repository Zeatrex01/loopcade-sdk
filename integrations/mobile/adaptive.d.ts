export type GraphicsMode = 'auto' | 'eco';
export type GraphicsReason = 'start' | 'mode' | 'hint' | 'headroom' | 'pressure' | 'lost' | 'restored' | 'fallback';

export interface GraphicsTier {
  readonly id: 'eco' | 'balanced' | 'high';
  readonly maxDpr: number;
  readonly maxPixels: number;
  readonly detail: number;
  readonly shadows: boolean;
}

export interface AdaptiveGraphicsOptions {
  /** Defaults to true. Supply measured device hints only if already available. */
  mobile?: boolean;
  memoryGB?: number;
  cores?: number;
  perf?: string;
  software?: boolean;
  /** Use auto or eco. Older balanced and high settings map to auto. */
  mode?: string;
  onChange?(profile: GraphicsTier, reason: GraphicsReason): void;
}

export interface GraphicsReport {
  mode: GraphicsMode;
  profile: GraphicsTier['id'];
  reason: GraphicsReason;
  targetFps: 30 | 60;
  lost: boolean;
  losses: number;
  frames: number;
  activeMs: number;
  hitches: number;
  fps: number | null;
  recent: { id: GraphicsTier['id']; frames: number; fps: number; p50Ms: number; p95Ms: number } | null;
}

export interface AdaptiveGraphics {
  readonly mode: GraphicsMode;
  readonly profile: GraphicsTier;
  readonly targetFps: 30 | 60;
  /** Only a hint. Keep drawing unless a compatible alternative is ready. */
  readonly needsFallback: boolean;
  /** Call after switching to the alternate software renderer for this session. */
  useSoftware(): void;
  pixelRatio(cssWidth: number, cssHeight: number, devicePixelRatio?: number): number;
  setMode(id: string): void;
  setPerf(hint?: string): void;
  /** Gate only drawing. Pass false to suspend and clear the frame clock. */
  shouldRender(rafTimestampMs: number, active?: boolean): boolean;
  /** Sample only displayed gameplay frames. Pass false for loading and menus. */
  frame(rafTimestampMs: number, playing?: boolean): void;
  pause(): void;
  restart(): void;
  contextLost(): void;
  contextRestored(): void;
  report(): GraphicsReport;
}

export function createAdaptiveGraphics(options?: AdaptiveGraphicsOptions): AdaptiveGraphics;
