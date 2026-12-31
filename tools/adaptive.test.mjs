import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdaptiveGraphics } from '../integrations/mobile/adaptive.js';

// Simulated frame clocks exercise the policy. They are not hardware benchmarks.
const capable = { memoryGB: 8, cores: 8, mobile: true };
function stream(g) {
  let now = 0;
  g.frame(now);
  return (frames, dt) => {
    for (let i = 0; i < frames; i++) {
      now += typeof dt === 'function' ? dt(i) : dt;
      g.frame(now);
    }
  };
}

test('mobile startup is conservative even without device hints or a welcome', () => {
  for (const config of [{}, { memoryGB: 8 }, { cores: 8 }, { ...capable, memoryGB: 0 },
    { ...capable, memoryGB: NaN }, { ...capable, cores: 4 }, { ...capable, perf: 'low' }]) {
    const g = createAdaptiveGraphics(config);
    assert.equal(g.mode, 'auto');
    assert.equal(g.profile.id, 'eco');
    assert.equal(g.profile.shadows, false);
    assert.equal(g.report().recent, null);
    assert.equal(g.report().fps, null);
  }
  const g = createAdaptiveGraphics(capable);
  assert.equal(g.profile.id, 'balanced');
  assert.throws(() => { g.profile.maxDpr = 9; }, TypeError);
  assert.equal(g.pixelRatio(20, 20, 4), 1.5);
  assert.equal(g.pixelRatio(20, 20, 0.8), 0.8);
  for (const [w,h] of [[3840,2160],[1440,3200],[820,1180],[312,564]]) {
    const scale = g.pixelRatio(w,h,3);
    assert.ok(scale > 0 && scale <= 1.5);
    assert.ok(Math.floor(w*scale)*Math.floor(h*scale) <= g.profile.maxPixels);
    assert.equal(scale, g.pixelRatio(h,w,3));
  }
  assert.equal(g.pixelRatio(0, 0), 1);
});

test('a low, software or known constrained device stays at the lightest tier', () => {
  for (const config of [{...capable, memoryGB: 2}, {...capable, cores: 2},
    {...capable, software: true}, {...capable, perf: 'low'}, {...capable, mode:'eco'}]) {
    const g = createAdaptiveGraphics(config);
    stream(g)(5000, 16);
    assert.equal(g.profile.id, 'eco');
    assert.equal(g.targetFps, config.mode === 'eco' || config.software ? 30 : 60);
  }
});

test('unknown phones cannot climb beyond balanced and 30 Hz phones stay on eco', () => {
  const g = createAdaptiveGraphics();
  const tick = stream(g);
  tick(2400, 1000 / 30);
  assert.equal(g.profile.id, 'eco');
  g.restart();
  const next = stream(g);
  next(1249, 16); // 19,984 ms
  assert.equal(g.profile.id, 'eco');
  next(1, 16);
  assert.equal(g.profile.id, 'balanced');
  next(4000, 16);
  assert.equal(g.profile.id, 'balanced');
});

test('internal adaptation never changes the saved choice', () => {
  const events = [];
  const g = createAdaptiveGraphics({...capable, onChange:(tier,reason)=>events.push([tier.id,reason])});
  const tick = stream(g);
  assert.deepEqual(events, []);
  tick(1250, 16);
  assert.equal(g.profile.id, 'high');
  assert.equal(g.mode, 'auto');
  assert.equal(g.profile.shadows, true);
  g.setPerf('low');
  assert.equal(g.profile.id, 'eco');
  assert.equal(g.mode, 'auto');
  g.setPerf('normal');
  assert.equal(g.profile.id, 'eco');
  g.setMode('eco');
  assert.equal(g.targetFps, 30);
  g.setMode('eco');
  g.setMode('balanced');
  assert.equal(g.mode, 'auto');
  assert.equal(g.targetFps, 60);
  assert.deepEqual(events, [['high','headroom'],['eco','hint'],['eco','mode'],['balanced','mode']]);
  for (const id of ['balanced','high','auto','unknown']) assert.equal(createAdaptiveGraphics({mode:id}).mode,'auto');
});

test('a slow tail triggers a downgrade, then a long cooldown before any upgrade', () => {
  const g = createAdaptiveGraphics(capable);
  const tick = stream(g);
  // Average exceeds 30 FPS, but one in ten frames takes 56 ms.
  const uneven = i => i % 10 === 0 ? 56 : 16;
  tick(100, uneven);
  assert.equal(g.profile.id, 'balanced');
  assert.equal(g.report().recent.fps, 50);
  assert.equal(g.report().recent.p95Ms, 56);
  tick(100, uneven);
  assert.equal(g.profile.id, 'eco');
  assert.equal(g.report().reason, 'pressure');
  assert.equal(g.report().recent.id, 'balanced');
  tick(2300,16);
  assert.equal(g.profile.id, 'eco');
  tick(260,16);
  assert.equal(g.profile.id, 'balanced');
});

test('an isolated mild window is recoverable and severe stalls trigger within one window', () => {
  const g = createAdaptiveGraphics(capable);
  const tick = stream(g);
  tick(50, 40);
  tick(100, 20);
  tick(50, 40);
  assert.equal(g.profile.id, 'balanced');
  tick(20, 101);
  assert.equal(g.profile.id, 'eco');
  const report = g.report();
  assert.equal(report.hitches, 20);
  assert.equal(report.frames, 220);
  assert.equal(report.activeMs, 8020);
  report.recent.id = 'changed';
  assert.equal(g.report().recent.id, 'balanced');
});

test('pause, non-playing frames and invalid clocks do not add large intervals or headroom', () => {
  const g = createAdaptiveGraphics();
  g.frame(0); g.frame(16); g.frame(NaN); g.frame(-1); g.frame(16);
  g.pause();
  g.frame(100000); g.frame(100020);
  g.frame(100025,false); g.frame(200000,false);
  g.frame(300000); g.frame(300018);
  const r = g.report();
  assert.equal(r.frames,3);
  assert.equal(r.activeMs,54);
  assert.equal(r.hitches,0);
  assert.equal(r.recent.frames,1);
  assert.equal(r.recent.p95Ms,18);
  g.restart();
  assert.equal(g.report().frames,0);
  assert.equal(g.report().recent,null);
  const tick = stream(g);
  tick(1249,16);
  g.pause();
  tick(1249,16);
  assert.equal(g.profile.id,'eco');
});

test('context recovery carries forward a safe budget and never schedules a reload', () => {
  const events = [];
  const g = createAdaptiveGraphics({...capable,onChange:(p,why)=>events.push([p.id,why])});
  g.frame(0); g.frame(16);
  g.contextLost(); g.contextLost();
  assert.equal(g.profile.id,'eco');
  assert.equal(g.report().lost,true);
  assert.equal(g.shouldRender(321),false);
  g.frame(3000);
  assert.equal(g.report().frames,1);
  assert.deepEqual(events,[]);
  g.contextRestored(); g.contextRestored();
  assert.equal(g.shouldRender(5000),true);
  g.frame(5000);
  assert.deepEqual(events,[['eco','restored']]);
  assert.equal(g.report().hitches,0);
  g.restart();
  stream(g)(5000,16);
  assert.equal(g.mode,'auto');
  assert.equal(g.profile.id,'eco');
  assert.equal(g.targetFps,30);
  assert.equal(g.report().losses,1);
  assert.equal(g.report().lost,false);
});

test('frame pacing respects common display rates, including non-divisible ones', () => {
  for (const hz of [24,30,60,90,120,144]) {
    for (const mode of ['auto','eco']) {
      const g = createAdaptiveGraphics({mode});
      let rendered = 0;
      for(let i=0;i<hz*45;i++) {
        const now = i*1000/hz;
        if (g.shouldRender(now)) { rendered++; g.frame(now); }
      }
      assert.equal(rendered, Math.min(g.targetFps,hz)*45, mode+' at '+hz+' Hz');
    }
  }
});

test('suspension and long gaps do not demand catch-up draws', () => {
  const g = createAdaptiveGraphics({mode:'eco'});
  assert.equal(g.shouldRender(0),true);
  assert.equal(g.shouldRender(0),false);
  assert.equal(g.shouldRender(NaN),false);
  assert.equal(g.shouldRender(12),false);
  assert.equal(g.shouldRender(2000),true);
  assert.equal(g.shouldRender(2001),false);
  assert.equal(g.shouldRender(2010,false),false);
  assert.equal(g.shouldRender(2011),true);
  g.pause();
  assert.equal(g.shouldRender(2012),true);
  g.setMode('auto');
  assert.equal(g.shouldRender(2013),true);
  assert.equal(g.shouldRender(2020),false);
  assert.equal(g.shouldRender(2030),true);
});

test('fractional and non-divisible clocks tolerate jitter without losing phase', () => {
  for (const hz of [29.97, 30, 59.94, 60, 75, 90, 120]) {
    for (const mode of ['eco','auto']) {
      // Keep the tier fixed so no profile transition resets the telemetry window.
      const g = createAdaptiveGraphics({mode,perf:'low'});
      const expected = Math.min(hz, g.targetFps);
      let seed = 82379;
      const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
      let draws = 0;
      for (let i = 0; i < 90 * hz; i++) {
        const jitter = 2 * random() - 1;
        const now = Math.round((1000 + 1000*i/hz + jitter) * 10) / 10;
        if (g.shouldRender(now)) {
          draws++;
          g.frame(now);
        }
      }
      const report = g.report();
      assert.equal(report.frames, draws - 1);
      assert.ok(Math.abs(draws - expected * 90) <= 1, mode+' draws at '+hz+' Hz: '+draws);
      assert.ok(Math.abs(report.fps - expected) < 0.04, mode+' at '+hz+' Hz: '+report.fps);
      if (hz <= g.targetFps) assert.ok(report.recent.p95Ms < 1000/hz + 2.2);
    }
  }
});

test('a missed callback near the draw rate does not discard the next real frame', () => {
  for (const mode of ['eco','auto']) {
    const g = createAdaptiveGraphics({mode});
    const period = 1000 / g.targetFps;
    for (let i = 0; i < 2400; i++) {
      if (i % 17 === 2) continue;
      const now = 1000 + i * period + Math.sin(i*2) * 0.9;
      assert.ok(g.shouldRender(now), mode+' lost callback '+i);
      g.frame(now);
    }
    const {fps} = g.report();
    assert.ok(fps < g.targetFps && fps > g.targetFps * 0.93);
  }
});

test('slow input and stale timestamps never create phantom frames or inflate telemetry', () => {
  for (const mode of ['eco','auto']) {
    const g = createAdaptiveGraphics({mode});
    for (let i = 0; i <= 600; i++) {
      const now = 1000 + 50 * i;
      assert.equal(g.shouldRender(now), true);
      g.frame(now);
      for (const stale of [now, now-1, now-50, NaN, Infinity]) {
        assert.equal(g.shouldRender(stale), false);
        g.frame(stale);
      }
    }
    const {frames, fps, activeMs} = g.report();
    assert.equal(frames, 600);
    assert.equal(fps, 20);
    assert.equal(activeMs, 30000);
  }
});

test('200 ms stalls, pause and resume do not burst on high refresh displays', () => {
  for (const hz of [120,144,240]) for (const mode of ['eco','auto']) {
    const g = createAdaptiveGraphics({mode});
    g.shouldRender(0);
    g.frame(0);
    const period = 1000 / g.targetFps;
    const drawn = [];
    for (let i = 0; i < hz; i++) {
      const now = 200 + i * 1000 / hz;
      if (g.shouldRender(now)) { drawn.push(now); g.frame(now); }
    }
    assert.equal(drawn[0], 200);
    assert.ok(drawn[1] >= 200 + period - 2);
    assert.equal(drawn.length, g.targetFps);
    assert.equal(g.report().hitches, 1);
    const before = g.report().frames;
    g.pause();
    assert.equal(g.shouldRender(15000, false), false);
    assert.equal(g.shouldRender(30000), true);
    g.frame(30000);
    assert.equal(g.report().frames, before);
    assert.equal(g.shouldRender(30000 + 1000 / hz), false);
    assert.equal(g.report().hitches, 1);
  }
});

test('just missing a deadline cannot cause a second immediate submission', () => {
  for (const mode of ['eco','auto']) {
    const g = createAdaptiveGraphics({mode});
    const period = 1000 / g.targetFps;
    assert.equal(g.shouldRender(0), true);
    for (const t of [2 * period - 0.1, 4 * period + 0.1]) {
      assert.equal(g.shouldRender(t), true);
      assert.equal(g.shouldRender(t + 1), false);
      assert.equal(g.shouldRender(t + 1000 / 240), false);
    }
  }
});

test('a fallback is optional, local to a prolonged active stall and independent of saved mode', () => {
  for (const mode of ['auto', 'eco']) {
    const events = [];
    const g = createAdaptiveGraphics({ mode, perf: 'low', onChange: (_, why) => events.push(why) });
    let t = 0;
    const add = (gap, n = 1) => { for (let i = 0; i < n; i++) g.frame(t += gap); };
    g.frame(0);
    add(8000); add(115, 4);
    assert.equal(g.needsFallback, false);
    add(35);
    add(190, 4);
    assert.equal(g.needsFallback, false);
    g.pause();
    add(1600); add(170, 3);
    assert.equal(g.needsFallback, false);
    g.frame(t += 3000, false);
    add(1000); add(180, 5);
    assert.equal(g.needsFallback, true);
    add(34);
    assert.equal(g.needsFallback, false);
    add(200, 5);
    assert.equal(g.needsFallback, true);
    g.contextLost();
    assert.equal(g.needsFallback, false);
    g.contextRestored();
    add(200, 6);
    assert.equal(g.needsFallback, true);
    g.useSoftware(); g.useSoftware();
    assert.equal(g.targetFps, 30);
    assert.equal(g.mode, mode);
    assert.equal(g.needsFallback, false);
    assert.equal(g.report().losses, 1);
    add(200, 25);
    assert.equal(g.needsFallback, false);
    assert.deepEqual(events, ['restored','fallback']);
  }
});

test('a prepared software renderer is a session ceiling, not an artificial device loss', () => {
  const g = createAdaptiveGraphics({ ...capable });
  stream(g)(5, 200);
  assert.equal(g.needsFallback, false);
  g.useSoftware();
  assert.equal(g.report().losses, 0);
  assert.equal(g.targetFps, 30);
  assert.equal(g.mode, 'auto');
  g.setMode('eco');
  g.setMode('auto');
  g.restart();
  stream(g)(2500, 16);
  assert.equal(g.profile.id, 'eco');
  assert.equal(g.targetFps, 30);
});

test('irregular 10 FPS at minimum detail can request a fallback without 5 consecutive stalls', () => {
  for (const mode of ['auto','eco']) {
    const g = createAdaptiveGraphics({mode, perf:'low'});
    const add = stream(g);
    add(20, i=>[90,90,120,100][i%4]);
    assert.equal(g.needsFallback,true);
    assert.equal(g.report().recent.p50Ms,90);
    assert.equal(g.report().recent.p95Ms,120);
    add(1,33);
    assert.equal(g.needsFallback,false);
    add(20,100);
    assert.equal(g.needsFallback,true);
    g.frame(9000,false);
    assert.equal(g.needsFallback,false);
  }
});

test('a single long load or a mobile 15 FPS lock does not force a renderer switch', () => {
  const g=createAdaptiveGraphics({perf:'low'}), add=stream(g);
  add(14,17); add(1,1950);
  assert.equal(g.needsFallback,false);
  add(60,1000/15);
  assert.equal(g.needsFallback,false);
  g.pause();
  add(1,8000);
  add(12,100);
  assert.equal(g.needsFallback,false,'never join partial or hidden windows');
  g.pause();
  add(12,100);
  assert.equal(g.needsFallback,false);
});

test('repeated extreme stalls can straddle windows even when quick timer ticks intervene',()=>{
  for (const mode of ['auto','eco']) {
    const g=createAdaptiveGraphics({perf:'low',mode});
    let t=0;
    g.frame(t);
    const add=(...gaps)=>gaps.forEach(gap=>g.frame(t+=gap));
    add(6050,23,4300,33);
    assert.equal(g.needsFallback,false);
    add(320);
    assert.equal(g.needsFallback,true);
    add(16,34);
    assert.equal(g.needsFallback,false);
    add(5000,20,550);
    g.pause();
    add(3000,900,15,915);
    assert.equal(g.needsFallback,false);
    g.frame(t+=2500,false);
    add(4000,320,320,16,17,310,15,310);
    assert.equal(g.needsFallback,false);
    add(302);
    assert.equal(g.needsFallback,true);
    g.useSoftware();
    add(7000,12,710,12,680);
    assert.equal(g.needsFallback,false);
    assert.equal(g.mode,mode);
  }
});
