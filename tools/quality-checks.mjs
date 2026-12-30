import { readFileSync } from 'node:fs';

/* check:site game quality checks (Q codes). They measure the game's behaviour, not its code, so they work with any engine.
   Details: llms.txt → "Game quality".
     Q02 waits for the first tap      Q03 the result screen is not skipped by the first tap
     Q08 no text overflow on a phone  Q09 two languages (site language tr and en)      Q10 store images: cover (W103), screenshots (W105, W106)
   Warning layer (never fails the check, thresholds in spec/quality.json):
     Q11 smoothness (FPS, slow phone)   Q12 fast start   Q13 one start tap   Q14 canvas pixel ratio   Q15 visible response to a tap
     Q16 first run not over in seconds   Q17 short how-to text   Q18 smallest text size
   Measuring: QUALITY_SHIM is added to the game's page; it records every text drawn on the canvas (fillText/strokeText)
   and the DOM text on screen, and measures in pixels how far it runs off the screen. */

/** Added to the game's index.html. window.__loopcadeQ = { texts: {text: count}, over: {text: overflow px} } */
export const QUALITY_SHIM = '<script>(function(){var R=window.__loopcadeQ={texts:{},over:{},win:{},font:null,fr:[],first:0,to:performance.timeOrigin};'
  + 'var drawn=false;function drew(ctx){var c=ctx.canvas;if(!c||!c.isConnected)return;if(!R.first)R.first=performance.now();drawn=true;}function tick(t){if(drawn&&!document.hidden&&R.fr.length<20000)R.fr.push(t);drawn=false;requestAnimationFrame(tick);}requestAnimationFrame(tick);'
  + 'document.addEventListener("visibilitychange",function(){drawn=false;if(R.fr.length<20000)R.fr.push(null);});'
  + 'var L=/\\p{L}/u;'
  + 'function key(t){return String(t).replace(/\\s+/g," ").trim().replace(/\\d+/g,"#");}'
  + 'function small(k,px){px=Math.round(px*10)/10;if(px>0&&(!R.font||px<R.font.px))R.font={px:px,text:k.slice(0,40)};}'
  + 'function over(k,l,r){var W=innerWidth;if(r>0&&l<W&&(l<-1||r>W+1)){var o=Math.round(Math.max(-l,r-W));if(!(R.over[k]>=o))R.over[k]=o;}}'
  + 'function rec(ctx,t,x,y,mw){try{if(!L.test(String(t)))return;var k=key(t);R.texts[k]=(R.texts[k]||0)+1;R.win[k]=1;var c=ctx.canvas;if(!c||!c.getBoundingClientRect||!c.isConnected)return;'
  + 'var m=ctx.measureText(String(t)).width;if(mw!=null&&mw<m)m=mw;var a=ctx.textAlign,dir=ctx.direction==="rtl";var l=a==="center"?x-m/2:(a==="right"||(a==="end"&&!dir)||(a==="start"&&dir))?x-m:x;'
  + 'var T=ctx.getTransform(),p=T.a*l+T.c*y+T.e,q=T.a*(l+m)+T.c*y+T.e;if(p>q){var s=p;p=q;q=s;}var b=c.getBoundingClientRect();if(!c.width||!b.width)return;var f=b.width/c.width;over(k,b.left+p*f,b.left+q*f);'
  + 'var fm=/(\\d+(?:\\.\\d+)?)px/.exec(ctx.font);if(fm)small(k,+fm[1]*Math.sqrt(T.a*T.a+T.b*T.b)*f);}catch(e){}}'
  + 'var P=window.CanvasRenderingContext2D&&CanvasRenderingContext2D.prototype;if(P){var F=P.fillText,S=P.strokeText;'
  + 'P.fillText=function(t,x,y,mw){drew(this);rec(this,t,x,y,mw);return F.apply(this,arguments);};P.strokeText=function(t,x,y,mw){drew(this);rec(this,t,x,y,mw);return S.apply(this,arguments);};'
  + '["fillRect","drawImage","fill","putImageData"].forEach(function(n){var o=P[n];if(o)P[n]=function(){drew(this);return o.apply(this,arguments);};});}'
  + '[window.WebGLRenderingContext,window.WebGL2RenderingContext].forEach(function(G){if(!G)return;var g=G.prototype;["drawArrays","drawElements","drawArraysInstanced","drawElementsInstanced"].forEach(function(n){var o=g[n];if(o)g[n]=function(){drew(this);return o.apply(this,arguments);};});});'
  + 'window.__loopcadeDom=function(){if(!document.body)return;var w=document.createTreeWalker(document.body,4);for(var n;(n=w.nextNode());){if(!L.test(n.textContent))continue;var e=n.parentElement;if(!e||e.closest("select[name=language]"))continue;var cs=getComputedStyle(e);'
  + 'if(cs.display==="none"||cs.visibility==="hidden"||+cs.opacity===0)continue;var rg=document.createRange();rg.selectNodeContents(n);var b=rg.getBoundingClientRect();if(!b.width)continue;var k=key(n.textContent);R.texts[k]=(R.texts[k]||0)+1;R.win[k]=1;over(k,b.left,b.right);small(k,parseFloat(cs.fontSize));}};'
  + '})();</script>';

const TR = /[çğıöşüÇĞİÖŞÜ]/;
const PLAY = m => (m.type === 'gameplay' && m.data && m.data.on) || (m.type === 'flow' && m.data && m.data.name === 'play');
const END = m => m.type === 'run' || m.type === 'score' || (m.type === 'gameplay' && m.data && m.data.on === false) || (m.type === 'flow' && m.data && m.data.name === 'results');

/** Warning-layer thresholds (Q11–Q18). Single source: spec/quality.json. */
export const QUALITY = JSON.parse(readFileSync(new URL('../spec/quality.json', import.meta.url), 'utf8'));
const LIM = Object.fromEntries(QUALITY.checks.map(c => [c.code, c.limit || {}]));

/** Q14: canvas pixel ratio (canvas.width / CSS width), largest canvas on the page. */
export function judgeRatio(ratio) {
  const max = LIM.Q14.maxRatio;
  if (!(ratio > 0)) return { ok: true, level: 'info', why: 'No canvas found; the pixel ratio was not checked.' };
  return ratio > max + 0.01 ? { ok: false, why: `The canvas draws ${ratio.toFixed(2)} pixels per screen pixel (at most ${max}); phones slow down.` } : { ok: true, why: `Canvas pixel ratio ${ratio.toFixed(2)} (at most ${max}).` };
}
/** Q16: the first run should not end within minRunSeconds of the first input while the player only taps at random. */
export function judgeOpening(log, firstInputAt) {
  const min = LIM.Q16.minRunSeconds * 1000;
  const s = log.find(m => PLAY(m) && m.t >= firstInputAt - 50);
  if (!s) return { ok: true, level: 'info', why: 'The run did not start after the first tap; the opening was not checked.' };
  const e = log.find(m => END(m) && m.t > s.t);
  if (!e) return { ok: true, why: `The first run lasted more than ${LIM.Q16.minRunSeconds} s.` };
  const d = e.t - s.t;
  return d < min ? { ok: false, why: `The first run ended ${(d / 1000).toFixed(1)} s after it started (at most ${LIM.Q16.minRunSeconds} s with random taps is too fast).` } : { ok: true, why: `The first run lasted ${(d / 1000).toFixed(1)} s.` };
}
/** Q17: texts shown in the first seconds of play: at least one, the longest at most maxWords words. */
export function judgeTeach(texts) {
  const max = LIM.Q17.maxWords;
  const words = t => t.split(/\s+/).filter(w => /\p{L}/u.test(w)).length;
  const list = (texts || []).filter(t => words(t) > 0);
  if (!list.length) return { ok: false, why: `No text in the first ${LIM.Q17.seconds} s of play. If the game teaches with a live demonstration instead, ignore this.` };
  const long = list.reduce((a, b) => words(b) > words(a) ? b : a);
  return words(long) > max ? { ok: false, why: `The longest text in the first seconds has ${words(long)} words (at most ${max}): "${long.slice(0, 60)}".` } : { ok: true, why: `Short how-to text in the first seconds ("${long.slice(0, 40)}").` };
}
/** Q18: smallest text size on screen (CSS px), at the phone width. */
export function judgeFont(font) {
  const min = LIM.Q18.minPx;
  if (!font) return { ok: true, level: 'info', why: 'No text measured.' };
  return font.px < min ? { ok: false, why: `Smallest text is ${font.px} px on screen ("${font.text}"); at least ${min} px.` } : { ok: true, why: `Smallest text is ${font.px} px (at least ${min}).` };
}

// Pair visible canvas draw timestamps only inside a single active gameplay interval.
// No rAF-only, loading, result, background or inter-round frames.
export function activeFrames(times, log, originOffset) {
  if (!Array.isArray(times) || !Array.isArray(log) || !Number.isFinite(originOffset)) return [];
  const intervals = [];
  let active = false, previous = null, i = 0;
  for (const stamp of times) {
    if (!Number.isFinite(stamp)) { previous = null; continue; }
    const time = stamp + originOffset;
    while (i < log.length && log[i].t <= time) {
      const event = log[i++];
      if (END(event)) { active = false; previous = null; }
      else if (PLAY(event)) active = true;
    }
    if (!active) continue;
    if (previous !== null && time > previous) intervals.push(time - previous);
    previous = time;
  }
  return intervals;
}

/** Local simulation. Keep the measured sample separate from sustained device acceptance. */
export function judgeFps(intervals, slow = false) {
  const L = LIM.Q11;
  const fr = Array.isArray(intervals) ? intervals.filter(x => Number.isFinite(x) && x > 0) : [];
  const durationMs = fr.reduce((a, b) => a + b, 0);
  const context = { environment: 'chromium-simulation', cpuSlowdown: slow ? L.cpuSlowdown : 1,
    source: 'active-canvas-draws', frames: fr.length, durationMs, fps: null, p95Ms: null,
    hitchesOver100Ms: null, floor: { targetFps: 30, windowMs: 10000, windows: [], status: 'incomplete' } };
  if (fr.length < 30 || !Number.isFinite(durationMs)) return { ...context, ok: false, measured: false, level: 'warning',
    why: 'Fewer than 30 active canvas frame intervals. Collect a render trace during gameplay.' };
  const fps = 1000 * fr.length / durationMs;
  const p95Ms = [...fr].sort((a,b) => a-b)[Math.ceil(fr.length * 0.95) - 1];
  const long = fr.filter(x => x > L.longFrameMs).length / fr.length;
  const hitchesOver100Ms = fr.filter(x => x > 100).length;
  const { floor } = context;
  let ms = 0, count = 0;
  for (const dt of fr) {
    ms += dt; count++;
    if (ms + 1e-6 < floor.windowMs) continue;
    floor.windows.push({ frames: count, durationMs: ms, fps: 1000 * count / ms });
    ms = count = 0;
  }
  const low = floor.windows.filter(w => w.fps < floor.targetFps - 1e-6).length;
  if (fps < floor.targetFps - 1e-6 || low > 0) floor.status = low >= 2 ? 'repeated-drops' : 'review';
  else if (floor.windows.length >= 2) floor.status = 'observed';
  const min = slow ? L.minFpsSlow : L.minFps;
  const why = `${fps.toFixed(1)} FPS in Chromium at ${context.cpuSlowdown}× CPU slowdown, p95 ${p95Ms.toFixed(1)} ms, ${hitchesOver100Ms} frames over 100 ms. 30 FPS windows: ${floor.status}. Advisory target ${min} FPS.`;
  return { ...context, ok: fps >= min && long <= L.maxLongShare && !low, measured: true, why, fps, p95Ms, hitchesOver100Ms, long: Math.round(long * 1000) / 1000 };
}
/** Q12: ms from the game page starting to load to its first drawn frame and to ready. */
export function judgeStartup(firstMs, readyMs) {
  const L = LIM.Q12;
  if (!(firstMs > 0) && !(readyMs > 0)) return { ok: true, level: 'info', why: 'Start times could not be measured.' };
  const bad = [];
  if (!(firstMs > 0) || firstMs > L.maxFirstFrameMs) bad.push(firstMs > 0 ? `first frame after ${(firstMs / 1000).toFixed(2)} s (at most ${L.maxFirstFrameMs / 1000} s)` : 'nothing was drawn');
  if (readyMs > L.maxReadyMs) bad.push(`ready after ${(readyMs / 1000).toFixed(2)} s (at most ${L.maxReadyMs / 1000} s)`);
  return bad.length ? { ok: false, why: 'Slow start: ' + bad.join(', ') + '. Measured from a local server, so real network time comes on top.' }
    : { ok: true, why: `First frame ${(firstMs / 1000).toFixed(2)} s, ready ${(readyMs / 1000).toFixed(2)} s (local server).` };
}
/** Q15: screen change in the 100 ms after a tap, compared with the change in 100 ms without a tap. */
export function judgeResponse(baseline, after) {
  const L = LIM.Q15;
  if (!after || !after.length) return { ok: true, level: 'info', why: 'No taps measured.' };
  const base = baseline && baseline.length ? Math.max(...baseline) : 0;
  const seen = after.filter(d => d > base * 1.5 + 0.002).length;
  const share = seen / after.length;
  return share >= L.minShare ? { ok: true, why: `${seen} of ${after.length} taps changed the screen within ${L.windowMs} ms.` }
    : { ok: false, why: `Only ${seen} of ${after.length} taps visibly changed the screen within ${L.windowMs} ms (at least ${Math.round(L.minShare * 100)}%).` };
}

/**
 * Q12 on a slow phone (CPU 4x slower, from the page load): the game's ready signal ('loaded' with SDK 1.4.0, else 'ready')
 * within slowMaxReadyMs. A 1.4.0 game that never sends 'loaded' (loadingStart() without loadingStop()) fails: the site
 * would keep its loading screen until its timeout.
 */
export function judgeSlowStart(log) {
  const L = LIM.Q12;
  const ready = log.find(m => m.type === 'ready');
  if (!ready) return { ok: true, level: 'info', why: 'The slow-phone start could not be measured (no ready).' };
  const v14 = /^1\.(\d+)/.exec(String(ready.data && ready.data.sdk || '')); const sends = v14 && Number(v14[1]) >= 4;
  const loaded = log.find(m => m.type === 'loaded');
  if (sends && !loaded) return { ok: false, why: 'No \'loaded\' message: the game called Loopcade.loadingStart() but never Loopcade.loadingStop(), so the site keeps its loading screen until it gives up.' };
  const at = (loaded || ready).t, s = (at / 1000).toFixed(2);
  return at > L.slowMaxReadyMs ? { ok: false, why: `On a slow phone (CPU 4x slower) the game was ready after ${s} s (at most ${L.slowMaxReadyMs / 1000} s).` }
    : { ok: true, why: `Slow phone (CPU 4x slower): ready after ${s} s.` };
}

/** Q13: true when the game starts itself (SDK 1.4.0 lists 'self_start' in ready): the site then adds no start layer. */
export const selfStarts = log => log.some(m => m.type === 'ready' && m.data && Array.isArray(m.data.features) && m.data.features.includes('self_start'));

/**
 * Q13: one start tap. Self-starting games (1.4.0): the first tap inside the game starts a run (a menu starts with its
 * default choice). Older games: after the site's own start tap (start + resume) the run starts without a second tap.
 * releasedAt = time of that one tap.
 */
export function judgeSingleStart(log, releasedAt) {
  const self = selfStarts(log);
  if (releasedAt == null) return { ok: true, level: 'info', why: self ? 'The first tap in the game could not be simulated.' : 'The site start layer could not be simulated.' };
  if (log.some(m => PLAY(m) && m.t < releasedAt)) return { ok: true, level: 'info', why: 'The run started before the start tap (see Q02).' };
  const p = log.find(m => PLAY(m) && m.t >= releasedAt && m.t <= releasedAt + LIM.Q13.withinMs);
  const s = LIM.Q13.withinMs / 1000;
  if (self) return p ? { ok: true, why: `The run started ${Math.round(p.t - releasedAt)} ms after the first tap in the game; one tap is enough.` }
    : { ok: false, why: `The first tap in the game did not start a run within ${s} s (a menu or a second start screen asks for more taps).` };
  return p ? { ok: true, why: `The run started ${Math.round(p.t - releasedAt)} ms after the site's start tap, no second tap needed.` }
    : { ok: false, why: `After the site's "tap to start" the game waited for another tap on its own title screen (no run within ${s} s).` };
}

/** Decision part of the Q checks (no browser; tests call it directly). */
export function judgeStart(log, firstInputAt) {
  const before = log.filter(m => firstInputAt == null || m.t < firstInputAt);
  return { ended: before.some(END), started: before.some(PLAY) };
}
/** taps: tap times; returns { gap } if a tap within lockMs of the run's end started a new run */
export function judgeLock(log, taps, lockMs = 500) {
  const ends = log.filter(END).map(m => m.t);
  for (const e of ends) {
    for (const t of taps) {
      if (t < e || t > e + lockMs) continue;
      const p = log.find(m => PLAY(m) && m.t > t && m.t <= t + 400);
      if (p) return { restarted: true, gap: Math.round(p.t - e) };
    }
  }
  return { restarted: false, tested: ends.some(e => taps.some(t => t >= e && t <= e + lockMs)) };
}
/** texts seen in the tr and en sessions (game title excluded); returns { level: 'error'|'warning'|null, why } */
export function judgeLanguage(trTexts, enTexts, title = '', opening) {
  // The game's title may be the same in both languages (a name); it is not compared.
  const name = String(title).toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
  const keep = t => t.replace(/[^\p{L}]/gu, '').length >= 3 && t.toLocaleLowerCase('tr') !== name;
  const words = list => new Set((Array.isArray(list) ? list : []).filter(t => typeof t === 'string' && keep(t)));
  const A = words(trTexts), B = words(enTexts);
  const unknown = why => ({ level:'warning', measured:false, why });
  if (!A.size || !B.size) return unknown('Missing readable text for at least one language. Inspect rendered screens manually.');
  if (opening) {
    const first = words(opening.first), late = words(opening.late);
    const trMenu = words(opening.tr), enMenu = words(opening.en);
    const tr = t => trMenu.has(t) && !enMenu.has(t);
    const en = t => enMenu.has(t) && !trMenu.has(t);
    if ([...first].some(t => tr(t) || TR.test(t))) return { level: 'error', why: 'Turkish text appeared before an explicit language choice.' };
    if (![...first].some(en)) return unknown('English on first launch could not be confirmed on a Turkish browser.');
    if (![...late].some(tr)) return [...late].some(en)
      ? { level: 'error', why: 'An explicit late Turkish welcome left the menu in English.' }
      : unknown('Could not verify the menu after a late Turkish welcome.');
  }
  const trInEn = [...B].filter(t => TR.test(t));
  if (trInEn.length) return { level: 'error', why: `Turkish text while the site language is English: ${trInEn.slice(0, 3).map(s => `"${s}"`).join(', ')}` };
  const inter = [...A].filter(t => B.has(t)).length, union = new Set([...A, ...B]).size;
  if (inter === union) return { level: 'error', why: `Same text with the site in Turkish and in English: ${[...A].slice(0, 3).map(s => `"${s}"`).join(', ')}` };
  if (inter === A.size || inter === B.size) return unknown('No language-specific text was found for one of the two languages.');
  if (union && inter / union >= 0.6 && A.size >= 2) return { level: 'warning', why: `${Math.round(100 * inter / union)}% of the text is the same in both languages.` };
  return { level: null, why: `Two separate languages (${A.size} Turkish, ${B.size} English texts).` };
}

/**
 * Opens the game twice at phone (or PC) size: site language tr (Q02, Q03, Q08) and en (Q09).
 * opts: { browser, hostUrl(locale), manifest, buildWarnings, check, report, game (start of the game's address) }
 */
export async function runQuality({ browser, sustained = false, hostUrl, manifest, buildWarnings, check, report, game }) {
  const mobile = manifest.target === 'mobile';
  const land = manifest.orientation === 'landscape';
  const vpNarrow = mobile ? (land ? { width: 740, height: 360 } : { width: 360, height: 740 }) : { width: 1280, height: 720 }, vp = vpNarrow;
  const q = report.quality = { viewport: `${vp.width}x${vp.height}`, overflow: {}, texts: {} };

  // Q15: compares two screenshots in a separate blank page (the game frame is cross-origin); returns 0..1 changed share
  const cmpPage = await (await browser.newContext()).newPage();
  const diff = (a, b) => cmpPage.evaluate(async ([a, b]) => {
    const load = u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = u; });
    const [x, y] = await Promise.all([load(a), load(b)]); const w = 90, h = Math.round(90 * x.height / x.width);
    const px = i => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(i, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
    const p = px(x), q = px(y); let n = 0; for (let k = 0; k < p.length; k += 4) if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 30) n++;
    return n / (p.length / 4);
  }, [a, b]);
  const shot = async page => 'data:image/png;base64,' + (await page.screenshot()).toString('base64');

  // The English session doubles as the slow-phone run (Q11): a full Pixel 7 screen, the narrow 360 px phone stays for tr (Q08).
  const phone = land ? { width: QUALITY.phone.height, height: QUALITY.phone.width } : { width: QUALITY.phone.width, height: QUALITY.phone.height };
  async function session(locale, long) {
    const vp = mobile && !long ? phone : vpNarrow;
    // Phone games run at a real phone's pixel ratio (Pixel 7: 2.625), so canvas resolution load shows in Q11 and Q14.
    const ctx = await browser.newContext({ viewport: vp, ...(mobile ? { hasTouch: true, isMobile: true, deviceScaleFactor: QUALITY.phone.dpr } : {}) });
    const page = await ctx.newPage();
    try {
      await page.goto(hostUrl(locale));
      const log = () => page.evaluate(() => window.log);
      const now = () => page.evaluate(() => performance.now());
      const frame = async () => page.frames().find(f => f.url().startsWith(game));
      const tap = async (x = 0.5, y = 0.5) => { const t = await now(); if (mobile) await page.touchscreen.tap(vp.width * x, vp.height * y); else await page.mouse.click(vp.width * x, vp.height * y); taps.push(t); return t; };
      const dom = async () => { try { await (await frame())?.evaluate(() => window.__loopcadeDom && window.__loopcadeDom()); } catch {} };
      const taps = [];
      const end = Date.now() + 10000;
      while (Date.now() < end && !(await log()).some(m => m.type === 'ready')) await page.waitForTimeout(100);
      // The site language arrives with welcome; frames drawn before it do not count (the game may read the language every frame).
      await page.waitForTimeout(400);
      try { await (await frame())?.evaluate(() => { if (window.__loopcadeQ) { window.__loopcadeQ.texts = {}; window.__loopcadeQ.over = {}; } }); } catch {}
      // Q02: no taps for 6 s
      await page.waitForTimeout(6000); await dom();
      const idle = await log();
      const menu = await (await frame())?.evaluate(() => Object.keys(window.__loopcadeQ?.texts || {}));
      try { await (await frame())?.evaluate(() => { if (window.__loopcadeQ) window.__loopcadeQ.win = {}; }); } catch {}
      try { await (await frame())?.evaluate(() => { window.__loopcadeQ.fr = []; }); } catch {}
      const firstTap = await tap(); await page.waitForTimeout(1500); await dom();
      await tap(0.3, 0.6); await page.waitForTimeout(1500); await dom();
      let win = [], ratio = 0;
      try { const f = await frame(); win = await f.evaluate(() => Object.keys((window.__loopcadeQ && window.__loopcadeQ.win) || {}));
        ratio = await f.evaluate(() => Math.max(0, ...[...document.querySelectorAll('canvas')].filter(c => c.clientWidth).map(c => c.width / c.clientWidth))); } catch {}
      const out = { idle, firstTap, taps, win, ratio, menu };
      try { const f = await frame(); const t = await f.evaluate(() => ({ first: window.__loopcadeQ.first, to: window.__loopcadeQ.to }));
        const host = await page.evaluate(() => { const r = window.log.find(m => m.type === 'ready'); return { to: performance.timeOrigin, ready: r ? r.t : 0 }; });
        out.originOffset = t.to - host.to;
        out.start = { first: t.first, ready: host.ready ? host.to + host.ready - t.to : 0 }; } catch {}
      if (!long) {
        // Q15: 100 ms after each tap vs 100 ms without one
        const base = [], after = [];
        for (let i = 0; i < 3; i++) { const a = await shot(page); await page.waitForTimeout(100); base.push(await diff(a, await shot(page))); }
        for (let i = 0; i < 6; i++) { const a = await shot(page); await tap(i % 2 ? 0.25 : 0.75, 0.6); await page.waitForTimeout(100); after.push(await diff(a, await shot(page))); await page.waitForTimeout(250); }
        out.response = { base, after };
        // Q11 on a slow phone: CPU slowed down, random taps for a few seconds
        if (mobile) {
          // The game frame shares the page's renderer process here, so slowing the page slows the game.
          let cdp = null; try { cdp = await ctx.newCDPSession(page); } catch {}
          if (cdp) {
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: LIM.Q11.cpuSlowdown });
            // measure while a run is going: if the last run ended, wait out the result lock and tap to start again
            const last = (await log()).filter(m => PLAY(m) || END(m)).pop();
            if (!last || END(last)) { await page.waitForTimeout(800); await tap(); await page.waitForTimeout(300); }
            try { await (await frame()).evaluate(() => { window.__loopcadeQ.fr = []; }); } catch {}
            const stop = Date.now() + LIM.Q11.seconds * 1000;
            while (Date.now() < stop) { await tap(Math.random() * 0.8 + 0.1, Math.random() * 0.6 + 0.3); await page.waitForTimeout(LIM.Q11.tapEveryMs); }
            try { out.slowFr = await (await frame()).evaluate(() => window.__loopcadeQ.fr); } catch {}
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
          }
        }
      }
      if (long) {
        // Q03: play (wait first, then tap randomly); when the run ends tap at once: does a new run start within 500 ms?
        const stop = Date.now() + 30000;
        let seen = (await log()).filter(END).length, n = 0;
        while (Date.now() < stop) {
          const l = await log();
          const ends = l.filter(END);
          if (ends.length > seen) { await dom(); await tap(); await page.waitForTimeout(700); await dom(); break; }
          if (Date.now() > stop - 22000) { await tap(Math.random() * 0.8 + 0.1, Math.random() * 0.7 + 0.2); n++; }
          await page.waitForTimeout(n ? 120 + Math.random() * 280 : 150);
        }
        await dom();
      }
      out.log = await log();
      try { out.q = await (await frame()).evaluate(() => window.__loopcadeQ); } catch { out.q = null; }
      return out;
    } finally { await ctx.close(); }
  }

  // Q13: the host acts like the site. A self-starting game (1.4.0) gets no start layer: one tap inside the game.
  // Older games get the start layer (welcome gate + paused, then start + resume) and no taps inside the game.
  async function gateSession() {
    const ctx = await browser.newContext({ viewport: vpNarrow, ...(mobile ? { hasTouch: true, isMobile: true } : {}) });
    const page = await ctx.newPage();
    try {
      await page.goto(hostUrl('tr') + '&gate=1');
      const log = () => page.evaluate(() => window.log);
      const end = Date.now() + 10000;
      while (Date.now() < end && !(await log()).some(m => m.type === 'ready')) await page.waitForTimeout(100);
      await page.waitForTimeout(1000);
      let at;
      if (selfStarts(await log())) {
        at = await page.evaluate(() => performance.now());
        if (mobile) await page.touchscreen.tap(vpNarrow.width / 2, vpNarrow.height / 2); else await page.mouse.click(vpNarrow.width / 2, vpNarrow.height / 2);
      } else at = await page.evaluate(() => window.host.release());
      await page.waitForTimeout(LIM.Q13.withinMs + 300);
      return { at, log: await log() };
    } catch { return { at: null, log: [] }; } finally { await ctx.close(); }
  }
  // Q12 slow phone: CPU 4x slower from the first byte; when is the game ready? (phone games only)
  async function slowStartSession() {
    if (!mobile) return null;
    const ctx = await browser.newContext({ viewport: vpNarrow, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    try {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: LIM.Q11.cpuSlowdown });
      await page.goto(hostUrl('tr'));
      const log = () => page.evaluate(() => window.log);
      const end = Date.now() + 15000;
      const done = l => l.some(m => m.type === 'loaded') || (l.some(m => m.type === 'ready') && Date.now() > end - 5000);
      while (Date.now() < end && !done(await log())) await page.waitForTimeout(150);
      return await log();
    } catch { return null; } finally { await ctx.close(); }
  }
  // First launch on a Turkish browser, then an explicit delayed Turkish preference.
  async function openingSession() {
    const ctx = await browser.newContext({ viewport: vp, locale: 'tr-TR', hasTouch: mobile, isMobile: mobile });
    try {
      const page = await ctx.newPage();
      await page.goto(hostUrl('') + '&hold=1');
      await page.waitForFunction(() => window.log.some(m => m.type === 'ready'), null, {timeout:10000});
      const frame = page.frames().find(f => f.url().startsWith(game));
      const visible = async () => frame.evaluate(() => {
        window.__loopcadeDom();
        const texts = Object.keys(window.__loopcadeQ.texts);
        window.__loopcadeQ.texts = {};
        return texts;
      });
      await page.waitForTimeout(1000);
      const first = await visible();
      await page.evaluate(() => window.host.send('welcome',{ muted:true,locale:'tr',localeExplicit:true,localeSource:'profile',features:['ping','request'] }));
      await page.waitForTimeout(300);
      await visible();
      await page.waitForTimeout(700);
      return { first, late: await visible() };
    } catch { return { first: [], late: [] }; }
    finally { await ctx.close(); }
  }
  const opening = await openingSession();
  // Two full active-time windows. Repeat a fixed tap sequence in fresh, identical contexts.
  // Short rounds can restart. Stopped runs and idle menus never count towards the sample.
  async function sustainedSession(slow) {
    const viewport = mobile ? phone : vpNarrow;
    const ctx = await browser.newContext({ viewport, locale:'en-US',
      ...(mobile ? { hasTouch:true, isMobile:true, deviceScaleFactor:QUALITY.phone.dpr } : {}) });
    try {
      const page = await ctx.newPage();
      if (slow) {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', {rate:LIM.Q11.cpuSlowdown});
      }
      await page.goto(hostUrl('en'));
      await page.waitForFunction(() => window.log.some(m=>m.type==='loaded'||m.type==='ready'), null, {timeout:10000});
      await page.waitForTimeout(750);
      const f = page.frames().find(frame => frame.url().startsWith(game));
      const offset = await f.evaluate(()=>performance.timeOrigin) - await page.evaluate(()=>performance.timeOrigin);
      const tap = async x => mobile ? page.touchscreen.tap(x*viewport.width, .55*viewport.height)
        : page.mouse.click(x*viewport.width, .55*viewport.height);
      const deadline = Date.now()+35000;
      let i=0, intervals=[];
      while(Date.now()<deadline) {
        await tap([.5,.28,.72,.72,.28,.28,.72][i++%7]);
        await page.waitForTimeout(350);
        if (i % 5) continue;
        const times = await f.evaluate(()=>window.__loopcadeQ.fr);
        const log = await page.evaluate(()=>window.log);
        intervals = activeFrames(times,log,offset);
        if (intervals.reduce((a,b)=>a+b,0) >= 20500) break;
      }
      return intervals;
    } catch { return []; }
    finally { await ctx.close(); }
  }
  const slowStart = await slowStartSession();
  const gate = await gateSession();
  const tr = await session('tr', true);
  const en = await session('en', false);
  await cmpPage.context().close();

  // Q02
  const st = judgeStart(tr.idle, null);
  q.idle = { ended: st.ended, started: st.started };
  if (st.ended) check('Q02', false, 'error', 'A run started and ended without any tap (6 s).', 'Wait for the first tap on the title screen; start the run (Loopcade.play) only on the player\'s first input.');
  else if (st.started) check('Q02', false, 'warning', 'A run started without a tap (Loopcade.play called without input).', 'Start the run on the first tap; the game must not run before the player reads the rules.');
  else check('Q02', true, 'error', 'The game waits for the first tap.');

  // Q03
  const lk = judgeLock(tr.log, tr.taps, 500);
  q.lock = lk;
  if (lk.restarted) check('Q03', false, 'error', `After the run ended, the first tap started a new run within ${lk.gap} ms; the player cannot see the result.`, 'Ignore taps for at least 0.6 s after a run ends; "Play again" should only work on its own button (like OverScene in the kit template).');
  else if (lk.tested) check('Q03', true, 'error', 'The result screen is not skipped by the first tap.');
  else check('Q03', true, 'info', 'The run did not end within 30 s; the result screen could not be checked.');

  // Q08
  const over = Object.assign({}, tr.q && tr.q.over, en.q && en.q.over);
  q.overflow = over;
  const ov = Object.entries(over).sort((a, b) => b[1] - a[1]);
  const lvl = mobile ? 'error' : 'warning';
  check('Q08', ov.length === 0, lvl, ov.length ? `On a ${vp.width}×${vp.height} screen ${ov.length} texts run off the screen: ${ov.slice(0, 3).map(([t, px]) => `"${t.slice(0, 40)}" ${px} px`).join(', ')}.` : `No text overflow on a ${vp.width}×${vp.height} screen.`,
    `Fit text to the screen width: measure it with measureText and shrink the font or split it into two lines if it does not fit; the narrowest phone is ${mobile ? 360 : 1280} px.`);

  // Q09
  q.texts = { tr: Object.keys((tr.q && tr.q.texts) || {}), en: Object.keys((en.q && en.q.texts) || {}) };
  const lg = judgeLanguage(q.texts.tr, q.texts.en, manifest.title, { ...opening, tr:tr.menu, en:en.menu });
  q.language = { status: lg.measured === false ? 'incomplete' : lg.level || 'observed',
    browserLocale:'tr-TR', expectedFirst:'en', lateWelcome:'tr', coverage:'sampled-menu-and-gameplay' };
  if (lg.measured === false) report.incomplete = true;
  check('Q09', !lg.level, lg.level || 'error', lg.why, 'Use English before an explicit choice, then apply welcome.locale and update the open menu and game together. Review image text separately.');

  // Warning layer: never an error (spec/quality.json)
  const warn = (code, r) => { const c = QUALITY.checks.find(x => x.code === code); check(code, r.ok, r.level || 'warning', r.why, c.fix); };
  warn('Q13', judgeSingleStart(gate.log, gate.at));
  const fast = judgeFps(sustained ? await sustainedSession(false) : activeFrames(tr.q?.fr, tr.log, tr.originOffset));
  const slow = mobile ? judgeFps(sustained ? await sustainedSession(true) : activeFrames(en.slowFr, en.log, en.originOffset), true) : null;
  for (const run of [fast,slow].filter(Boolean)) {
    if (sustained && run.floor.windows.length < 2) {
      run.ok = false;
      run.why += ' Could not collect two full 10-second active windows.';
      report.incomplete = true;
    }
  }
  if (!fast.measured || (slow && !slow.measured)) report.incomplete = true;
  q.fps = { scenario: sustained ? 'fixed-taps' : 'smoke', normal: { ...fast, viewport:sustained && mobile ? phone : vpNarrow }, ...(slow ? { slow: { ...slow, viewport:phone } } : {}), realDevice:'not_run' };
  warn('Q11', { ok: fast.ok && (!slow || slow.ok), why: fast.why + (slow ? ' ' + slow.why : '') });
  q.start = tr.start;
  { const a = judgeStartup(tr.start && tr.start.first, tr.start && tr.start.ready), b = slowStart ? judgeSlowStart(slowStart) : null;
    warn('Q12', b && !b.ok ? (a.ok ? b : { ok: false, why: a.why + ' ' + b.why }) : b && a.ok && !a.level ? { ...a, why: a.why + ' ' + b.why } : a); }
  q.ratio = tr.ratio; warn('Q14', judgeRatio(tr.ratio));
  q.response = en.response; warn('Q15', judgeResponse(en.response && en.response.base, en.response && en.response.after));
  warn('Q16', judgeOpening(tr.log, tr.firstTap));
  q.teach = tr.win; warn('Q17', judgeTeach(tr.win));
  q.font = tr.q && tr.q.font; warn('Q18', judgeFont(q.font));

  // Q10
  // Q10 store images (spec/assets.json): no cover fails; few or wrong screenshots and template images warn. The logo is uploaded on the site.
  const img = (buildWarnings || []).filter(w => /^LOOPCADE_W10[356]/.test(w));
  const noCover = !manifest.cover;
  const shots = Array.isArray(manifest.screenshots) ? manifest.screenshots.length : 0;
  check('Q10', !img.length, noCover ? 'error' : 'warning', img.length ? img.map(w => w.replace(/^LOOPCADE_(W10\d): /, '$1 ')).join(' ') : `Cover and ${shots} screenshots present.`,
    noCover ? 'Put public/cover.png (1280×800) and add "cover": "cover.png" to loopcade.json.' : 'npm run build && npm run shots saves 3 screenshots and adds them to loopcade.json; replace template images with your own.');
}
