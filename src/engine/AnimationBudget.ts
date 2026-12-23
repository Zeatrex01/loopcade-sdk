// Visual poses only; never throttle gameplay, hit tests or animation-triggered logic.
// Inspired by the common library's distance-based animation sampling.
export interface PoseActor { visible: boolean; hero?: boolean; sizePx: number; }
export interface PoseBudget { heroHz: number; nearHz: number; farHz: number; nearPixels: number; maxBackgroundPerFrame: number; }
export function animationBudget(profile: PoseBudget) {
  const { heroHz, nearHz, farHz, nearPixels, maxBackgroundPerFrame } = profile;
  if (![heroHz, nearHz, farHz].every(n => Number.isFinite(n) && n > 0 && n <= 120) ||
      !Number.isFinite(nearPixels) || nearPixels <= 0 ||
      !Number.isInteger(maxBackgroundPerFrame) || maxBackgroundPerFrame < 1) throw Error('Invalid pose budget');
  let next = new WeakMap<PoseActor, { hz: number; at: number }>();
  let cursor = 0;
  let previous = -Infinity;
  return (nowSeconds: number, nearby: readonly PoseActor[], draw: (actor: PoseActor, now: number) => void) => {
    if (!Number.isFinite(nowSeconds) || nearby.length > 2048) throw Error('Invalid pose sample; pass a bounded nearby list');
    if (nowSeconds < previous) { next = new WeakMap(); cursor = 0; }
    previous = nowSeconds;
    let drawn = 0, background = 0, deferred = 0, last = -1;
    for (let i = 0; i < nearby.length; i++) {
      const idx = (cursor + i) % nearby.length, a = nearby[idx];
      if (!a.visible) { next.delete(a); continue; }
      const hz = a.hero ? heroHz : a.sizePx >= nearPixels ? nearHz : farHz;
      const t = next.get(a);
      if (t && t.hz === hz && nowSeconds + 1e-6 < t.at) continue;
      if (!a.hero && background >= maxBackgroundPerFrame) { deferred++; continue; }
      draw(a, nowSeconds); drawn++;
      if (!a.hero) { background++; last = idx; }
      const dt = 1 / hz;
      next.set(a, { hz, at: t && t.hz === hz && t.at + dt > nowSeconds + 1e-6 ? t.at + dt : nowSeconds + dt });
    }
    if (last >= 0) cursor = (last + 1) % nearby.length;
    return { drawn, background, deferred };
  };
}
