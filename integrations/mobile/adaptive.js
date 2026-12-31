// Opt-in renderer policy. No timers, device queries, storage or SDK side effects.
// Keep these internal quality tiers separate from the player's two saved modes.
const tiers = [
  { id: 'eco',      maxDpr: 1,   maxPixels: 512000,  detail: 0.5,  shadows: false },
  { id: 'balanced', maxDpr: 1.5, maxPixels: 921600,  detail: 0.75, shadows: false },
  { id: 'high',     maxDpr: 2,   maxPixels: 2073600, detail: 1,    shadows: true }
].map(Object.freeze);
const positive = n => Number.isFinite(n) && n > 0;
const choice = id => id === 'eco' ? 'eco' : 'auto';

export function createAdaptiveGraphics({
  mobile = true, memoryGB, cores, perf = 'normal', software = false, mode = 'auto', onChange
} = {}) {
  mode = choice(mode);
  const weak = (positive(memoryGB) && memoryGB <= 2) || (positive(cores) && cores <= 2);
  const unknown = mobile && (!positive(memoryGB) || !positive(cores));
  const limited = unknown || (positive(memoryGB) && memoryGB <= 4) || (positive(cores) && cores <= 4);
  let lost = false, losses = 0;
  const ceiling = () => mode === 'eco' || software || weak || losses || perf === 'low' ? 0 : limited ? 1 : 2;
  const initial = () => Math.min(ceiling(), mobile && limited ? 0 : 1);
  const target = () => mode === 'eco' || software || losses ? 30 : 60;
  let tier = initial(), reason = 'start', next = null, drawnAt = null, last = null;
  // Bounded active windows. The normal cadence is 60 or 30 draws per second.
  const samples = new Float32Array(512);
  let count = 0, elapsed = 0, slow = 0, cleanMs = 0, cooldown = 0;
  let frames = 0, activeMs = 0, hitches = 0, window = null;
  let lateFrames = 0, lateMs = 0, sustained = false, stalls = 0, relief = 0;

  function boundary() {
    last = null;
    sustained = false;
    stalls = relief = 0;
    count = elapsed = cleanMs = slow = lateFrames = lateMs = 0;
  }
  function pause() {
    next = drawnAt = null;
    boundary();
  }
  function change(to, why) {
    tier = to;
    reason = why;
    boundary();
    if (why === 'lost' || why === 'restored' || why === 'mode') next = drawnAt = null;
    if (!lost) onChange?.(tiers[tier], why);
  }
  function measure() {
    const sorted = samples.slice(0, count).sort();
    return { id: tiers[tier].id, frames: count, fps: 1000 * count / elapsed,
      p50Ms: sorted[Math.ceil(count * 0.5) - 1], p95Ms: sorted[Math.ceil(count * 0.95) - 1] };
  }
  function evaluate() {
    window = measure();
    const { fps, p95Ms } = window;
    // A choppy 9–11 FPS flight often has a few 80–100 ms gaps, breaking
    // the consecutive-stall trigger. Require a full window with a slow
    // median so one pause, upload or shader compile cannot cause a switch.
    sustained = !software && !tier && count >= 10 && fps < 12 && window.p95Ms >= 100 && window.p50Ms >= 75;
    const severe = fps < 20 || p95Ms > 80;
    slow = fps < 29 || p95Ms > 42 ? slow + 1 : 0;
    cooldown = Math.max(0, cooldown - elapsed);
    cleanMs = fps >= 50 && p95Ms <= 25 && !cooldown ? cleanMs + elapsed : 0;
    count = elapsed = 0;
    if (tier && (severe || slow >= 2)) {
      cooldown = 20000;
      change(tier - 1, 'pressure');
    } else if (tier < ceiling() && cleanMs >= 20000) {
      change(tier + 1, 'headroom');
    }
  }

  return {
    get mode() { return mode; },
    get profile() { return tiers[tier]; },
    get targetFps() { return target(); },
    // A hint for games with a tested alternate renderer. One compile hitch,
    // a background tab or entry to a heavier scene must never switch paths.
    get needsFallback() {
      // Long GPU submissions interleaved with fast timer callbacks can
      // otherwise reset both the consecutive and two-second detectors.
      // Allow at most one quick callback between severe stalls.
      return !software && !lost && (sustained || stalls >= 3 || (lateFrames >= 5 && lateMs >= 900));
    },
    useSoftware() {
      if (software) return;
      software = true;
      pause();
      change(0, 'fallback');
    },
    pixelRatio(width, height, dpr = 1) {
      const { maxDpr, maxPixels } = tiers[tier];
      if (!positive(width) || !positive(height)) return 1;
      return Math.min(positive(dpr) ? dpr : 1, maxDpr, Math.sqrt(maxPixels / (width * height)));
    },
    setMode(id) {
      if (choice(id) === mode) return;
      mode = choice(id);
      change(initial(), 'mode');
    },
    setPerf(hint) {
      perf = hint;
      if (tier > ceiling()) change(ceiling(), 'hint');
    },
    // Call before drawing, never before stepping gameplay. Advance the deadline
    // from its prior phase on non-divisible displays (e.g. 60 draws at 90 Hz).
    shouldRender(now, active = true) {
      if (!active || lost) { pause(); return false; }
      const period = 1000 / target();
      // Even an overdue deadline cannot request back-to-back submissions.
      if (!Number.isFinite(now) || (drawnAt !== null && now - drawnAt < period / 2 - 2)) return false;
      // Two timestamps can each move by 1 ms. Keep the phase on ordinary
      // jitter, including fractional refresh rates such as 29.97 and 59.94.
      const late = next === null ? Infinity : now - next;
      if (late < -2) return false;
      // A missed deadline can cost one more draw if we rebase on a late
      // timestamp. Keep half a period of slack once. Forget longer stalls.
      if (late >= 2 * period) next = now + period;
      else if (late >= period) next = now + period / 2;
      else next += period;
      drawnAt = now;
      return true;
    },
    frame(now, playing = true) {
      if (!playing || lost) { boundary(); return; }
      if (!Number.isFinite(now) || (last !== null && now <= last)) return;
      const ms = last === null ? 0 : now - last;
      last = now;
      if (!ms) return;
      samples[count++] = ms;
      elapsed += ms;
      frames++;
      activeMs += ms;
      if (ms > 100) hitches++;
      if (ms <= 42) sustained = false;
      if (!software && !tier) {
        if (ms >= 300) { stalls++; relief = 0; }
        else if (++relief >= 2) stalls = 0;
      }
      if (!software && tier === 0 && ms >= 110) {
        lateFrames++;
        lateMs += Math.min(250, ms);
      } else lateFrames = lateMs = 0;
      if (elapsed >= 2000 || count === samples.length) evaluate();
    },
    pause,
    restart() {
      pause();
      activeMs = frames = hitches = 0;
      window = null;
    },
    contextLost() {
      if (lost) return;
      lost = true;
      losses++;
      change(0, 'lost');
    },
    contextRestored() {
      if (!lost) return;
      lost = false;
      change(0, 'restored');
    },
    report() {
      return { mode, profile: tiers[tier].id, reason, targetFps: target(), lost, losses,
        frames, activeMs, hitches, fps: frames ? frames * 1000 / activeMs : null,
        recent: window ? { ...window } : count ? measure() : null };
    }
  };
}
