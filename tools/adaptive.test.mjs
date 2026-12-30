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
