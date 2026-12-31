/** Minimal public interface from signed SDKs. Existing games need no engine dependency. */
export interface StartupSdk {
  host?: { get?<T = unknown>(name: string, fallback?: T): T };
  on?(event: 'host', handler: (message: { type: string; data: unknown }) => void): void;
  request?<T = unknown>(type: string, data?: unknown, options?: { timeout?: number }): Promise<T>;
}
export interface RendererSession {
  readonly supported: boolean;
  /** Prefer a tested lighter first frame for this launch. Never persist as a player setting. */
  readonly safeStart: boolean;
  readonly canCapture: boolean;
  /** Call once at the first real frame, even if an earlier recovery UI was interactive. */
  presented(): void;
  /** Fatal startup only. The host offers retry, with a new save and file transfer. */
  failed(): void;
}
/** Optional, after welcome and before expensive WebGL or asset allocation. */
export function beginRenderer(sdk?: StartupSdk | null, options?: {
  /** On-demand JPEG or PNG data URL of the current scene after a renderer handoff. */
  capture?: () => string | null;
}): Promise<RendererSession>;
