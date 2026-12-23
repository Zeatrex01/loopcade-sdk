// Development notes on Loopcade: tells the site where in the game a note was left and how fast the game ran.
// Measures nothing unless the site lists 'snapshot' in its welcome (development mode only): no frame loop, no error listener.
// With 'place' it only answers one question: the screen and the game's own words, for a player's feedback.
// A round is recorded only between the site's record_start and record_stop; before that no input listener exists.
// Load it after the SDK. No button, no storage, no network. DEV-NOTES.md explains the optional game hook.
(() => {
  const w = globalThis, sdk = w.Loopcade;
  if (w.LoopcadeDevSnapshot) return;
  w.LoopcadeDevSnapshot = true;
  if (!sdk?.host || !sdk.on) { console.warn('dev-snapshot: load it after SDK 1.3.0 or newer. Development notes will miss place and frame rate.'); return; }

  const round = (n, d = 1) => Math.round(n * d) / d, clip = (s, n) => String(s ?? '').slice(0, n);
  const RECENT = 600, SERIES = 40, LIMIT = 12000;
  const recent = new Float64Array(RECENT), series = [], errors = [];
  let armed = false, gpu = '', last = 0, total = 0, playMs = 0, hitches = 0, worst = 0, bucket = 0, bucketMs = 0;

  // The browser's own frames. Hidden or paused time does not count.
  function tick(t) {
    requestAnimationFrame(tick);
    if (document.hidden || sdk.paused) { last = 0; return; }
    if (last && t > last) {
      const ms = t - last;
      recent[total++ % RECENT] = ms; playMs += ms; bucket++; bucketMs += ms;
      if (ms > 100) { hitches++; worst = Math.max(worst, ms); }
      if (bucketMs >= 5000) { series.push(Math.round(bucket * 1000 / bucketMs)); if (series.length > SERIES) series.shift(); bucket = bucketMs = 0; }
    }
    last = t;
  }
  function perf() {
    const s = Array.from(recent.subarray(0, Math.min(total, RECENT))).sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0);
    const paint = performance.getEntriesByName?.('first-contentful-paint')[0];
    return {
      now: { fps: sum ? round(s.length * 1000 / sum, 10) : 0, p95_ms: s.length ? round(s[Math.ceil(s.length * .95) - 1], 10) : 0, max_ms: s.length ? Math.round(s[s.length - 1]) : 0, frames: s.length },
      session: { fps: playMs ? round(total * 1000 / playMs, 10) : 0, seconds: Math.round(playMs / 1000), hitches, worst_ms: Math.round(worst), first_frame_ms: paint ? Math.round(paint.startTime) : null, fps_every_5s: series.slice() }
    };
  }

  // A canvas of our own: asking a game canvas for a context could lock it to the wrong type.
  function graphics() {
    try {
      const gl = document.createElement('canvas').getContext('webgl'), x = gl.getExtension('WEBGL_debug_renderer_info');
      const name = clip(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER), 80);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return name;
    } catch { return ''; }
  }
  function device() {
    const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], n = navigator;
    return { ua: clip(n.userAgent, 200), screen: [screen.width, screen.height], view: [innerWidth, innerHeight], dpr: round(devicePixelRatio, 100),
      canvas: c ? [c.width, c.height] : null, gpu, cores: n.hardwareConcurrency || 0, memory_gb: n.deviceMemory || 0, touch: n.maxTouchPoints || 0, language: clip(n.language, 20) };
  }

  function fail(text) {
    text = clip(text, 200);
    const old = errors.find(e => e.text === text);
    if (old) old.count++; else if (text && errors.length < 10) errors.push({ t: Math.round(performance.now() / 1000), text, count: 1 });
  }
  const file = url => clip(url, 2000).split(/[?#]/)[0].split('/').pop();
  function watchErrors() {
    addEventListener('error', e => {
      const x = e.target;
      if (x && x !== w && x.tagName) fail('file: ' + file(x.src || x.href));
      else fail((e.message || 'error') + (e.filename ? ' @' + file(e.filename) + ':' + e.lineno : ''));
    }, true);
    addEventListener('unhandledrejection', e => fail('promise: ' + (e.reason?.message || e.reason)));
    addEventListener('webglcontextlost', () => fail('WebGL context lost'), true);
  }

  // The game's own words for where the player is: a flat object of numbers, booleans and short texts.
  function game() {
    const out = {};
    try {
      const own = typeof w.devNotesContext === 'function' ? w.devNotesContext() : null;
      if (own && typeof own === 'object') for (const [k, v] of Object.entries(own).slice(0, 20)) {
        if (typeof v === 'string') out[clip(k, 40)] = clip(v, 200);
        else if (typeof v === 'boolean' || Number.isFinite(v)) out[clip(k, 40)] = v;
      }
    } catch (e) { fail('devNotesContext: ' + e?.message); }
    return out;
  }
  function visible(node, range) {
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (!r.width || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return false;
    for (let p = node.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.visibility === 'hidden' || +s.opacity < .1) return false; }
    return true;
  }
  function screenName() {
    const named = document.querySelector('[data-screen],[data-scene],[data-state]')?.dataset || {};
    return clip(named.screen || named.scene || named.state, 60);
  }
  // For a player's feedback: no page texts, address or device.
  function feedbackPlace() {
    const short = Object.entries(game()).slice(0, 8).map(([k, v]) => [k, typeof v === 'string' ? clip(v, 40) : v]);
    return { screen: clip(screenName(), 40), game: Object.fromEntries(short) };
  }
  function place() {
    const texts = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n, i = 0; i < 3000 && texts.length < 24 && (n = walk.nextNode()); i++) {
      const text = n.data.replace(/\s+/g, ' ').trim();
      if (text && !/^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement.tagName) && visible(n, range)) texts.push(clip(text, 60));
    }
    return { texts, screen: screenName(), hash: clip(location.hash, 60), game: game() };
  }

  function snapshot() {
    const out = { played_s: Math.round(playMs / 1000), place: place(), perf: perf(), device: device(), errors: errors.map(e => ({ ...e })) };
    const size = () => new TextEncoder().encode(JSON.stringify(out)).length;
    while (size() > LIMIT && out.place.texts.length) out.place.texts.pop();
    while (size() > LIMIT && out.errors.length) out.errors.pop();
    return out;
  }

  // ---- A recording the developer starts and stops: touches, game keys, round starts and places. No picture, no typed text. ----
  const MAX_MS = 600000, MAX_BYTES = 200000, share = (n, all) => round(Math.min(1, Math.max(0, n / (all || 1))), 1000);
  const listeners = [['pointerdown', e => touch(0, e)], ['pointermove', e => touch(1, e)], ['pointerup', e => touch(2, e)], ['pointercancel', e => touch(3, e)],
    ['keydown', e => key(1, e)], ['keyup', e => key(0, e)], ['visibilitychange', clock]];
  let rec = null;

  // Paused or hidden time does not count.
  function clock() {
    const now = performance.now(), still = sdk.paused || document.hidden;
    if (!rec.still) rec.ms += now - rec.mark;
    rec.mark = now; rec.still = still;
    return Math.round(rec.ms);
  }
  function put(list, row) {
    if (rec.off) return false;
    rec.bytes += new TextEncoder().encode(JSON.stringify(row)).length + 1;
    if (rec.bytes > MAX_BYTES) { rec.truncated = true; release(); return false; }
    rec[list].push(row);
    return true;
  }
  function touch(kind, e) {
    const now = performance.now();
    let f = rec.fingers.get(e.pointerId);
    if (kind === 0) {
      let n = 0;
      while ([...rec.fingers.values()].some(x => x.n === n)) n++;
      rec.fingers.set(e.pointerId, f = { n, at: now });
    } else if (!f || (kind === 1 && now - f.at < 50)) return;
    f.at = now;
    if (kind > 1) rec.fingers.delete(e.pointerId);
    put('touches', [clock(), kind, share(e.clientX, innerWidth), share(e.clientY, innerHeight), f.n]);
  }
  function key(down, e) {
    const el = e.composedPath()[0], typing = el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName || '');
    if (down ? typing || e.repeat || rec.down.has(e.code) || !/^[A-Za-z0-9]{1,20}$/.test(e.code) : !rec.down.has(e.code)) return;
    if (down) rec.down.add(e.code); else rec.down.delete(e.code);
    put('keys', [clock(), down, e.code]);
  }
  // Rounds and places are read once per frame: the SDK has no event for a round start.
  function watch() {
    const mine = rec;
    requestAnimationFrame(function next() {
      if (rec !== mine || mine.off) return;
      requestAnimationFrame(next);
      const ms = clock(), run = sdk.run, on = !!run?.active, seed = run?.seed;
      if (ms >= MAX_MS) { mine.truncated = true; release(); return; }
      if (mine.active && (!on || seed !== mine.seed)) { if (mine.open) mine.open.end = ms; mine.open = null; }
      if (on && (!mine.active || seed !== mine.seed) && mine.rounds.length < 50) { const r = { ms, seed, end: null }; if (put('rounds', r)) mine.open = r; }
      mine.active = on; mine.seed = seed;
      if (mine.places.length < 200 && (!mine.placed || ms - mine.placed.ms >= 2000)) {
        const now = game(), text = JSON.stringify(now);
        if (mine.placed?.text !== text && (text !== '{}' || mine.placed)) put('places', { ms, game: now });
        mine.placed = { ms, text };
      }
    });
  }
  function release() {
    if (!rec || rec.off) return;
    rec.off = true;
    for (const [type, fn] of listeners) removeEventListener(type, fn, true);
    sdk.off('pause', clock); sdk.off('resume', clock);
  }
  function start() {
    release();
    // A round that is already running has an unknown start, so it is not listed.
    rec = { ms: 0, mark: performance.now(), still: sdk.paused || document.hidden, view: [innerWidth, innerHeight], bytes: 0, off: false, truncated: false,
      touches: [], keys: [], rounds: [], places: [], fingers: new Map(), down: new Set(), active: !!sdk.run?.active, seed: sdk.run?.seed, open: null, placed: null };
    for (const [type, fn] of listeners) addEventListener(type, fn, { capture: true, passive: true });
    sdk.on('pause', clock); sdk.on('resume', clock);
    watch();
  }
  function stop() {
    if (!rec) return null;
    if (!rec.off) clock();
    release();
    const { ms, view, touches, keys, rounds, places, truncated } = rec;
    rec = null;
    return { format: 'loopcade-recording/1', seconds: round(ms / 1000, 10), view, touches, keys, rounds, places, truncated };
  }

  // Only to the site the SDK shook hands with, never to '*'.
  function send(type, data) {
    const to = sdk.host.origin;
    if (to && to !== 'null') w.parent.postMessage({ source: 'loopcade-sdk', v: sdk.version, type, data }, to);
  }
  function arm() {
    const notes = sdk.host.supports('snapshot'), where = sdk.host.supports('place');
    if (armed || !(notes || where)) return;
    armed = true;
    const record = notes && sdk.host.supports('record');
    if (notes) {
      gpu = graphics();
      watchErrors();
      requestAnimationFrame(tick);
    }
    sdk.on('host', m => {
      const req = m.data?.req;
      if (typeof req !== 'string' || !/^[A-Za-z0-9_-]{8,40}$/.test(req)) return;
      if (where && m.type === 'place') send('place', { req, place: feedbackPlace() });
      else if (notes && m.type === 'snapshot') send('snapshot', { req, snapshot: snapshot() });
      else if (record && m.type === 'record_start') { start(); send('record_started', { req }); }
      else if (record && m.type === 'record_stop') send('record', { req, recording: stop() });
    });
    if (where) send('place_ready', null);
    if (notes) send('snapshot_ready', record ? { record: true } : null);
  }
  sdk.on('welcome', arm);
  if (sdk.host.connected) arm();
})();
