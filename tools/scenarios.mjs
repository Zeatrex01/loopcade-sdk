#!/usr/bin/env node
/* Plays the scenarios of one game (loopcade.scenarios.json) and checks what happens. SCENARIOS.md explains the file.
   Usage: node tools/scenarios.mjs [dist] [--only <id>] [--json]
          node tools/scenarios.mjs --from <run.json>      (a downloaded round or a recording → moments and draft scenarios)
   Local only: no account, no upload, no network. The game runs in a frame like the site's player, on a clock the test controls.
   Exit code: 0 = passed, 1 = a scenario failed or the file is wrong, 2 = could not run. */
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const FILE = 'loopcade.scenarios.json';
const FORMAT = 'loopcade-scenarios/1';
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const share = n => Number.isFinite(n) && n >= 0 && n <= 1;
const whole = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const INPUT = ['tap', 'swipe', 'key'];
const VERBS = ['do', ...INPUT, 'wait', 'until', 'expect', 'see', 'remember', 'pause', 'resume', 'reload'];

/* ---- The file ---- */
export function parse(file, manifest = {}) {
  const fail = text => { throw Error(FILE + ': ' + text); };
  const only = (value, keys, where) => { for (const k of Object.keys(value)) if (!keys.includes(k)) fail(where + ': unknown field "' + k + '".'); };
  const input = (s, where) => {
    if (s.tap !== undefined && !(typeof s.tap === 'string' ? /^(#[A-Za-z][\w-]*|\[data-[a-z-]+=[\w-]+\])$/.test(s.tap) : Array.isArray(s.tap) && s.tap.length === 2 && s.tap.every(share))) fail(where + ': tap is [x, y] from 0 to 1, "#id" or "[data-action=continue]".');
    if (s.swipe !== undefined && !(Array.isArray(s.swipe) && s.swipe.length === 4 && s.swipe.every(share))) fail(where + ': swipe is [x, y, toX, toY] from 0 to 1.');
    if (s.key !== undefined && !/^[A-Za-z0-9]{1,20}$/.test(s.key)) fail(where + ': key is a key name such as "ArrowLeft" or "Space".');
    if (s.hold !== undefined && !whole(s.hold, 16, 10000)) fail(where + ': hold is 16 to 10000 ms.');
  };
  const state = (want, where) => {
    if (!object(want) || !Object.keys(want).length) fail(where + ': name at least one value to check.');
    for (const [k, v] of Object.entries(want)) {
      if (!object(v)) { if (!['string', 'number', 'boolean'].includes(typeof v)) fail(where + ': "' + k + '" needs a number, text or true/false.'); continue; }
      only(v, ['min', 'max', 'as', 'plus'], where);
      const bounds = ['min', 'max', 'plus'].filter(x => x in v);
      if (!Object.keys(v).length || bounds.some(x => !Number.isFinite(v[x])) || ('as' in v ? typeof v.as !== 'string' || 'min' in v || 'max' in v : 'plus' in v))
        fail(where + ': "' + k + '" takes {min, max} or {as, plus}.');
    }
  };
  if (!object(file) || file.format !== FORMAT) fail('format must be "' + FORMAT + '".');
  only(file, ['format', 'id', 'clock', 'actions', 'scenarios'], 'file');
  if (manifest.id && file.id !== manifest.id) fail('these scenarios belong to "' + String(file.id).slice(0, 80) + '". Write scenarios for "' + manifest.id + '" and set that id.');
  if (file.clock !== undefined && !['test', 'real'].includes(file.clock)) fail('clock is "test" or "real".');
  const actions = file.actions ?? {};
  if (!object(actions)) fail('actions must be an object.');
  for (const [name, a] of Object.entries(actions)) {
    const where = 'action "' + name + '"';
    if (!object(a) || INPUT.filter(k => k in a).length !== 1) fail(where + ' needs one of ' + INPUT.join(', ') + '.');
    only(a, [...INPUT, 'hold'], where); input(a, where);
  }
  if (!Array.isArray(file.scenarios) || !whole(file.scenarios.length, 1, 40)) fail('write 1 to 40 scenarios.');
  const ids = new Set();
  for (const s of file.scenarios) {
    if (!object(s) || !/^[a-z0-9-]{1,48}$/.test(s.id) || ids.has(s.id)) fail('each scenario needs its own id (a-z, 0-9, -).');
    ids.add(s.id);
    const name = 'scenario "' + s.id + '"', marks = new Set();
    only(s, ['id', 'title', 'start', 'steps'], name);
    if (typeof s.title !== 'string' || !s.title.trim() || s.title.length > 120) fail(name + ': write a short title.');
    const start = s.start ?? {};
    if (!object(start)) fail(name + ': start must be an object.');
    only(start, ['seed', 'save', 'locale'], name + ' start');
    if (start.seed !== undefined && !whole(start.seed, 0, 4294967295)) fail(name + ': seed is a whole number from 0 to 4294967295.');
    if (start.save !== undefined && !object(start.save)) fail(name + ': save is an object of Loopcade.save names and values.');
    if (start.locale !== undefined && !['tr', 'en'].includes(start.locale)) fail(name + ': locale is "tr" or "en".');
    if (!Array.isArray(s.steps) || !whole(s.steps.length, 1, 400)) fail(name + ': write 1 to 400 steps.');
    s.steps.forEach((step, i) => {
      const where = name + ', step ' + (i + 1);
      const verb = object(step) ? VERBS.filter(v => v in step) : [];
      if (verb.length !== 1) fail(where + ': use exactly one of ' + VERBS.join(', ') + '.');
      const [v] = verb, press = v === 'do' || INPUT.includes(v);
      only(step, [v, ...(press ? ['at', 'times', 'every', 'hold'] : v === 'until' || v === 'see' ? ['within'] : [])], where);
      if (v === 'do' && !Object.hasOwn(actions, step.do)) fail(where + ': "' + step.do + '" is not in actions.');
      if (press) {
        input(step, where);
        if (step.at !== undefined && !whole(step.at, 0, 600000)) fail(where + ': at is ms since the round started.');
        if (step.times !== undefined && !whole(step.times, 1, 100)) fail(where + ': times is 1 to 100.');
        if (step.every !== undefined && !whole(step.every, 32, 5000)) fail(where + ': every is 32 to 5000 ms.');
      }
      if (v === 'wait' && !whole(step.wait, 1, 120000)) fail(where + ': wait is 1 to 120000 ms.');
      if (step.within !== undefined && !whole(step.within, 1, 300000)) fail(where + ': within is 1 to 300000 ms.');
      if (v === 'until' || v === 'expect') {
        state(step[v], where);
        for (const x of Object.values(step[v])) if (object(x) && 'as' in x && !marks.has(x.as)) fail(where + ': nothing was remembered as "' + x.as + '" before this step.');
      }
      if ((v === 'see' || v === 'remember') && (typeof step[v] !== 'string' || !step[v].trim() || step[v].length > 120)) fail(where + ': ' + v + ' needs a short text.');
      if (v === 'remember') marks.add(step.remember);
      if (['pause', 'resume', 'reload'].includes(v) && step[v] !== true) fail(where + ': write "' + v + '": true.');
    });
    if (!s.steps.some(x => 'expect' in x || 'until' in x || 'see' in x)) fail(name + ' checks nothing. Add an expect, until or see step.');
  }
  return { clock: file.clock ?? 'test', actions, scenarios: file.scenarios };
}

/** The first value that is not as wanted, or null. */
export function mismatch(want, now, marks = {}) {
  for (const [key, w] of Object.entries(want)) {
    const got = now[key];
    if (got === undefined) return { value: key, expected: w, got: null, missing: true };
    if (!object(w)) { if (got !== w) return { value: key, expected: w, got }; continue; }
    if ('as' in w) {
      const old = marks[w.as]?.[key], goal = 'plus' in w ? old + w.plus : old;
      if (old === undefined || (typeof goal === 'number' ? Math.abs(got - goal) > 1e-6 : got !== goal)) return { value: key, expected: goal ?? null, got };
    } else if (typeof got !== 'number' || got < (w.min ?? -Infinity) || got > (w.max ?? Infinity)) return { value: key, expected: w, got };
  }
  return null;
}

/* ---- A downloaded human round → what is worth testing ---- */
export function fromRun(run) {
  if (!object(run) || !/^[a-z]+-run\/1$/.test(run.format) || !whole(run.hz, 10, 240) || !Array.isArray(run.inputs) || run.inputs.length % 2) throw Error('This is not a round downloaded from Loopcade (loopcade-run/1).');
  const names = object(run.input_names) ? run.input_names : {}, ms = step => Math.round(step * 1000 / run.hz);
  const presses = [];
  for (let i = 0; i < run.inputs.length; i += 2) {
    if (!whole(run.inputs[i], 0, 144000) || !whole(run.inputs[i + 1], 0, 65535)) throw Error('The inputs of this round are damaged.');
    const code = run.inputs[i + 1], name = names[code];
    presses.push({ at: ms(run.inputs[i]), action: typeof name === 'string' && /^[a-z0-9_]{1,40}$/.test(name) ? name : 'input_' + code });
  }
  const end = ms(whole(run.steps, 0, 144000) ? run.steps : 0);
  const happened = (Array.isArray(run.events) ? run.events : []).filter(e => e?.kind === 'event' && typeof e.data?.name === 'string' && /^[a-z0-9_]{1,40}$/.test(e.data?.name) && e.data.name !== 'run_end')
    .slice(0, 100).map(e => ({ at: Math.round(Number(e.t) * 1000) || 0, name: e.data.name }));
  return study({ run, presses, end, happened }, 'This game does not report its presses to the kit (Loopcade.run.input), so only the result and the events are known. Play it and describe the moments by hand.');
}

/** A round download or a recording. */
export const fromFile = file => file?.format === 'loopcade-recording/1' ? fromRecording(file) : fromRun(file);

/* A recording the developer made on Loopcade. The round's own inputs are exact; without them the touches and keys are used. */
export function fromRecording(rec) {
  const rows = (list, n) => Array.isArray(list) && list.every(r => Array.isArray(r) && r.length === n && whole(r[0], 0, 600000));
  if (!object(rec) || rec.format !== 'loopcade-recording/1' || !rows(rec.touches, 5) || !rows(rec.keys, 3) || !Array.isArray(rec.rounds)
    || !rec.touches.every(t => whole(t[1], 0, 3) && share(t[2]) && share(t[3])) || !rec.keys.every(k => /^[A-Za-z0-9]{1,20}$/.test(k[2]))
    || !rec.rounds.every(r => object(r) && whole(r.ms, 0, 600000) && whole(r.seed, 0, 4294967295))) throw Error('This is not a recording from Loopcade (loopcade-recording/1).');
  const places = (Array.isArray(rec.places) ? rec.places : []).filter(p => object(p) && object(p.game)).slice(0, 200).map(p => ({ at: p.ms, game: p.game }));
  if (object(rec.run) && rec.run.inputs?.length) return { ...fromRun(rec.run), places };
  const run = object(rec.run) ? rec.run : {}, rounds = rec.rounds, index = rounds.findLastIndex(r => rec.run ? r.seed === run.seed : true), round = rounds[index];
  if (!round) return { ...study({ run, presses: [], end: 0, happened: [] }, 'No round started while recording, so the touches have no starting point. Start recording before the round.'), places };
  const from = round.ms, to = round.end ?? rounds[index + 1]?.ms ?? Math.round(rec.seconds * 1000), presses = [], open = new Map(), notes = [];
  let cancelled = 0, curved = 0, overlap = 0;
  const push = (at, until, action, input) => { if (at >= from && at <= to) presses.push({ at: at - from, action, input: { ...input, hold: Math.min(10000, Math.max(16, until - at)) } }); };
  for (const [ms, kind, x, y, finger] of rec.touches) {
    if (kind === 0) { if (open.size) overlap++; open.set(finger, { ms, x, y, way: 0, last: [x, y] }); continue; }
    const g = open.get(finger);
    if (!g) continue;
    g.way += Math.hypot(x - g.last[0], y - g.last[1]); g.last = [x, y];
    if (kind === 1) continue;
    open.delete(finger);
    if (kind === 3) { cancelled++; continue; }
    const far = Math.hypot(x - g.x, y - g.y);
    if (g.way > .06 && g.way > far * 1.5) curved++;
    if (far < .03) push(g.ms, ms, 'tap', { tap: [g.x, g.y] }); else push(g.ms, ms, 'swipe', { swipe: [g.x, g.y, x, y] });
  }
  const held = new Map();
  for (const [ms, down, code] of rec.keys) {
    if (down) held.set(code, ms);
    else if (held.has(code)) { push(held.get(code), ms, 'key', { key: code }); held.delete(code); }
  }
  presses.sort((a, b) => a.at - b.at);
  if (cancelled) notes.push(cancelled + ' touches were cancelled by the phone and are left out.');
  if (curved) notes.push(curved + ' drags changed direction. A swipe step is a straight line, so check those by hand.');
  if (overlap) notes.push(overlap + ' touches began while another finger was down. Steps run one after another, so check those by hand.');
  if (round.end == null) notes.push('The recording stopped before the round ended.');
  if (rec.truncated) notes.push('The recording reached its limit and stopped by itself.');
  const out = study({ run: { ...run, seed: round.seed }, presses, end: to - from, happened: [], ended: round.end != null }, 'No finished touch or key in this round.');
  return { ...out, notes: [...notes, ...out.notes], places };
}

function study({ run, presses, end, happened, ended = true }, nothing) {
  const counts = {};
  for (const p of presses) counts[p.action] = (counts[p.action] || 0) + 1;
  const out = { format: 'loopcade-human-round/1', game: { id: String(run.game?.id ?? '').slice(0, 80), version: String(run.game?.version ?? '').slice(0, 30) },
    seed: run.seed, score: run.score ?? null, length_ms: end, presses: presses.length, by_action: counts, happened, moments: [], drafts: [], notes: [] };
  if (!presses.length) {
    out.notes.push(nothing);
    return out;
  }
  const gaps = presses.map((p, i) => p.at - (i ? presses[i - 1].at : 0)), middle = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
  const add = (kind, index, why) => { if (!out.moments.some(m => m.press === index + 1)) out.moments.push({ kind, press: index + 1, at: presses[index].at, action: presses[index].action, why }); };
  const last = presses.length - 1;
  if (ended && end - presses[last].at <= 1000) add('last-press', last, 'The round ended ' + (end - presses[last].at) + ' ms after this press.');
  else if (ended) add('no-press-before-end', last, 'No press in the last ' + (end - presses[last].at) + ' ms of the round.');
  for (let i = 2, next = 0; i < presses.length; i++) if (i >= next && presses[i].at - presses[i - 2].at <= 500) { add('rush', i, 'Three presses in ' + (presses[i].at - presses[i - 2].at) + ' ms.'); next = i + 3; }
  gaps.map((gap, i) => ({ gap, i })).filter(x => x.gap >= Math.max(1500, middle * 3)).sort((a, b) => b.gap - a.gap).slice(0, 3)
    .forEach(x => add('hesitation', x.i, x.gap + ' ms without a press before this one.'));
  out.moments = out.moments.slice(0, 8);

  const act = p => p.input ?? { do: p.action }, step = p => ({ ...act(p), at: p.at });
  const draft = (id, title, list, rest) => list.length <= 390 && out.drafts.push({ id, title, start: { seed: run.seed }, steps: [{ do: 'start' }, { until: { 'kit.rounds': 1 } }, ...list, ...rest] });
  draft('human-round', 'A person played this round', presses.map(step), [ended ? { until: { 'kit.scores': 1 }, within: 60000 } : { expect: { 'kit.rounds': 1 } }]);
  for (const m of out.moments.slice(0, 3)) {
    const i = m.press - 1, before = presses.slice(0, i).map(step), p = presses[i], floor = i ? presses[i - 1].at : 0;
    const settle = [{ wait: 1000 }, { expect: { 'kit.rounds': 1 } }];
    draft('press-' + m.press + '-early', m.kind + ': the same press 120 ms earlier', [...before, { ...act(p), at: Math.max(floor, p.at - 120) }], settle);
    draft('press-' + m.press + '-late', m.kind + ': the same press 120 ms later', [...before, { ...act(p), at: p.at + 120 }], settle);
    draft('press-' + m.press + '-double', m.kind + ': pressed twice', [...before, { ...act(p), at: p.at, times: 2, every: 80 }], settle);
  }
  if (presses.length > 390) out.notes.push('The round is long, so the full copy is left out.');
  out.notes.push('Drafts need the actions ' + ['start', ...(presses[0].input ? [] : Object.keys(counts))].map(n => '"' + n + '"').join(', ') + ' in ' + FILE + '.',
    'Add what must be true after each press (expect) before keeping a draft. Keep the short ones that teach something, not the whole recording.');
  return out;
}

/* ---- The player ---- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2' };
const SITE = 'https://site.test', PLAY = 'https://play.test';
const HOST = locale => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script>
window.got={ready:false,loaded:false,rounds:0,scores:0,score:null,errors:[]};
addEventListener('message',e=>{const f=document.querySelector('iframe'),m=e.data;if(!f||e.source!==f.contentWindow||m?.source!=='loopcade-sdk')return;
 if(m.type==='ready'){got.ready=true;tell('welcome',{protocol:2,muted:true,locale:'${locale}',features:['ping','request']})}
 if(m.type==='loaded')got.loaded=true;
 if(m.type==='gameplay'&&m.data?.on)got.rounds++;
 if(m.type==='score'){got.scores++;got.score=m.data?.value??null}
 if(m.type==='error')got.errors.push(String(m.data?.message||'error').slice(0,200));
 if(m.type==='request')tell('response',{id:m.data?.id,ok:false,error:{code:'E_UNSUPPORTED',message:'scenario test'}})});
window.tell=(type,data)=>document.querySelector('iframe').contentWindow.postMessage({source:'loopcade-host',type,data},'*');
</script><body style="margin:0;background:#111"><iframe src="${PLAY}/index.html" sandbox="allow-scripts allow-pointer-lock allow-forms" allow="autoplay; fullscreen; gamepad" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`;

/* Runs in the game's frame before the game: storage in memory, repeatable randomness and the moment a round starts. */
function prepare({ seed, saved, play }) {
  if (location.origin !== play && location.host !== new URL(play).host) return;
  const store = new Map(Object.entries(saved));
  const memory = { get length() { return store.size; }, key: i => [...store.keys()][i] ?? null, getItem: k => store.get(String(k)) ?? null,
    setItem: (k, v) => { store.set(String(k), String(v)); }, removeItem: k => { store.delete(String(k)); }, clear: () => store.clear() };
  try { Object.defineProperty(window, 'localStorage', { configurable: true, get: () => memory }); } catch { /* The SDK keeps saves in memory. */ }
  let s = seed, forced = null, startedAt = null;
  const seeded = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Math.random = () => { if (forced === null) return seeded(); const n = forced / 4294967296; forced = null; return n; };
  // The first round uses the scenario's seed, the next ones follow from it.
  let first = true;
  const starts = fn => function (opts) {
    if (opts?.replay) return fn.call(this, opts);
    startedAt = performance.now(); s = seed;
    if (first) forced = seed; else seed = (seed + 1) >>> 0;
    first = false;
    try { return fn.call(this, opts); } finally { forced = null; }
  };
  let sdk;
  Object.defineProperty(window, 'Loopcade', { configurable: true, get: () => sdk, set(real) {
    sdk = real && Object.create(real);
    if (!sdk) return;
    const put = (to, name, value) => Object.defineProperty(to, name, { value, enumerable: true });
    if (real.run?.start) { const run = Object.create(real.run); put(run, 'start', starts(real.run.start)); put(sdk, 'run', run); }
    if (real.play) put(sdk, 'play', starts(real.play));
    if (real.gameplayStart) put(sdk, 'gameplayStart', function () { if (!real.run?.active) startedAt = performance.now(); return real.gameplayStart(); });
  } });
  window.__loopcadeScenario = {
    state() {
      const out = {};
      const own = typeof window.devNotesContext === 'function' ? window.devNotesContext() : null;
      if (own && typeof own === 'object') for (const [k, v] of Object.entries(own)) if (['string', 'boolean'].includes(typeof v) || Number.isFinite(v)) out[k] = v;
      return { own: out, paused: !!sdk?.paused, now: performance.now(), startedAt };
    },
    saved: () => Object.fromEntries(store),
    sees: text => (document.body?.innerText || '').replace(/\s+/g, ' ').toLowerCase().includes(text.replace(/\s+/g, ' ').trim().toLowerCase())
  };
}

class Stop extends Error { constructor(message, detail = {}) { super(message); this.detail = detail; } }
const real = ms => new Promise(done => setTimeout(done, ms));

async function shelfRoute(context) {
  const list = new URL('../spec/libs.json', import.meta.url);
  if (!existsSync(list)) return;
  const { base } = JSON.parse(readFileSync(list, 'utf8'));
  const { shelfFile } = await import('./shelf.mjs');
  await context.route(base + '**', async r => {
    const body = await shelfFile(new URL(r.request().url()).href.slice(base.length), { localOnly: true }).catch(() => null);
    return body ? r.fulfill({ body, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 404, body: '' });
  });
}

async function playOne(browser, root, manifest, plan, scenario, shot, alive) {
  const pc = manifest.target === 'pc', size = pc ? [1280, 720] : manifest.orientation === 'landscape' ? [844, 390] : [390, 844];
  const start = scenario.start ?? {}, seed = start.seed ?? 1, test = plan.clock === 'test', began = Date.now();
  let saved = Object.fromEntries(Object.entries(start.save ?? {}).map(([k, v]) => ['loopcade:' + manifest.id + ':' + k, JSON.stringify(v)]));
  let context, page, frame, touch, crashes, spent = 0;

  async function advance(ms) {
    spent += ms; alive();
    if (spent > 900000 || Date.now() - began > 120000) throw new Stop('The scenario takes too long. Make it shorter.');
    for (let left = ms; left > 0; left -= 200, alive()) await (test ? page.clock.runFor(Math.min(left, 200)) : real(Math.min(left, 200)));
  }
  const host = () => page.evaluate(() => got);
  const inside = (name, arg) => frame.evaluate(([n, a]) => window.__loopcadeScenario[n](a), [name, arg]);
  async function state() {
    const [site, game] = [await host(), await inside('state')];
    const now = { ...game.own, 'kit.rounds': site.rounds, 'kit.scores': site.scores, 'kit.paused': game.paused };
    if (site.score !== null) now['kit.score'] = site.score;
    return { now, clock: game.now, startedAt: game.startedAt };
  }
  async function healthy() {
    const errors = [...crashes, ...(await host()).errors];
    if (errors.length) throw new Stop('The game reported an error: ' + errors[0]);
  }
  async function open() {
    await context?.close();
    context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, isMobile: !pc, hasTouch: !pc });
    page = await context.newPage(); crashes = [];
    page.on('pageerror', e => crashes.push(String(e.message || e).slice(0, 200)));
    await context.route('**/*', r => {
      const url = new URL(r.request().url());
      if (url.origin === SITE) return r.fulfill({ contentType: 'text/html', body: HOST(start.locale ?? 'tr') });
      if (url.origin !== PLAY) return r.abort();
      try {
        const path = realpathSync(resolve(root, '.' + decodeURIComponent(url.pathname)));
        if (!path.startsWith(root + sep) || !statSync(path).isFile()) throw Error();
        return r.fulfill({ body: readFileSync(path), contentType: TYPES[extname(path).toLowerCase()] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
      } catch { return r.fulfill({ status: 404, body: '' }); }
    });
    await shelfRoute(context);
    if (test) { await page.clock.install({ time: new Date('2026-01-01T10:00:00') }); await page.clock.pauseAt(new Date('2026-01-01T10:00:01')); }
    await page.addInitScript(prepare, { seed, saved, play: PLAY });
    await page.goto(SITE + '/', { waitUntil: 'domcontentloaded' });
    if (!pc) touch = await context.newCDPSession(page);
    for (const until = Date.now() + 30000; ;) {
      await advance(test ? 48 : 50); await real(test ? 10 : 0);
      const site = await host();
      if (site.ready && site.loaded) break;
      if (Date.now() > until) { if (site.ready) break; throw new Stop('The game did not become ready within 30 seconds.'); }
    }
    frame = page.frames().find(f => f.url().startsWith(PLAY));
    await real(100); await advance(320); // The first screen settles.
    await healthy();
  }

  async function point([x, y]) { return { x: x * size[0], y: y * size[1] }; }
  async function target(tap) {
    if (Array.isArray(tap)) return point(tap);
    const button = frame.locator(tap).filter({ visible: true }).first();
    const box = await button.boundingBox({ timeout: 2000 }).catch(() => null);
    const free = box && await button.evaluate((e, [x, y]) => e.contains(document.elementFromPoint(x, y)), [box.x + box.width / 2, box.y + box.height / 2]);
    if (!free) throw new Stop(tap + ' is not on the screen or something covers it.');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  async function press(a, hold) {
    if (a.key) {
      await page.locator('iframe').focus();
      await page.keyboard.down(a.key); await advance(hold); await page.keyboard.up(a.key);
      return;
    }
    const from = a.swipe ? await point(a.swipe) : await target(a.tap), to = a.swipe ? await point(a.swipe.slice(2)) : from;
    const send = (type, p) => (pc ? { touchStart: async () => { await page.mouse.move(p.x, p.y); await page.mouse.down(); }, touchMove: () => page.mouse.move(p.x, p.y), touchEnd: () => page.mouse.up() }[type]()
      : touch.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ ...p, id: 1 }] : [] }));
    await send('touchStart', from);
    if (a.swipe) for (let n = 1; n <= 8; n++) { await advance(Math.max(16, Math.round(hold / 8))); await send('touchMove', { x: from.x + (to.x - from.x) * n / 8, y: from.y + (to.y - from.y) * n / 8 }); }
    else await advance(hold);
    await send('touchEnd');
  }
  async function until(ok, within, message) {
    for (let used = 0; ; used += 50) {
      const bad = await ok();
      if (!bad) return;
      if (used >= within) throw new Stop(message, bad);
      await advance(50); await healthy();
    }
  }
  const missing = bad => bad.missing ? 'The game does not report "' + bad.value + '". Add it to window.devNotesContext.' : null;

  const marks = {};
  let index = -1;
  try {
    await open();
    for (const step of scenario.steps) {
      index++;
      if ('do' in step || INPUT.some(k => k in step)) {
        const action = 'do' in step ? plan.actions[step.do] : step, times = step.times ?? 1, every = step.every ?? 120;
        const hold = step.hold ?? action.hold ?? (action.swipe ? 256 : 48);
        if (step.at !== undefined) {
          const s = await state();
          if (s.startedAt === null) throw new Stop('"at" counts from the start of a round, but no round has started.');
          const left = Math.round(s.startedAt + step.at - s.clock);
          if (left > 0) await advance(left);
        }
        for (let n = 0; n < times; n++) {
          const held = times > 1 ? Math.min(hold, every >> 1) : hold;
          await press(action, held);
          if (n < times - 1) await advance(Math.max(16, every - held));
        }
      } else if ('wait' in step) await advance(step.wait);
      else if ('until' in step) {
        const within = step.within ?? 10000;
        await until(async () => mismatch(step.until, (await state()).now, marks), within, 'Did not happen within ' + within + ' ms.');
      } else if ('expect' in step) {
        const bad = mismatch(step.expect, (await state()).now, marks);
        if (bad) throw new Stop(missing(bad) ?? 'The result is different.', bad);
      } else if ('see' in step) {
        await until(async () => await inside('sees', step.see) ? null : { value: 'text', expected: step.see, got: null }, step.within ?? 2000, 'This text is not on the page. Text drawn on a canvas cannot be read.');
      } else if ('remember' in step) marks[step.remember] = (await state()).now;
      else if ('reload' in step) { saved = await inside('saved'); await open(); }
      else {
        const pause = 'pause' in step;
        await page.evaluate(type => tell(type), pause ? 'pause' : 'resume');
        for (let n = 0; n < 20 && (await state()).now['kit.paused'] !== pause; n++) await real(25);
      }
      await healthy();
    }
    return { id: scenario.id, title: scenario.title, ok: true };
  } catch (error) {
    let picture = null;
    if (page && shot) try { await page.screenshot({ path: shot, timeout: 5000 }); picture = shot; } catch { /* The result matters more than the picture. */ }
    const { value, expected, got } = error.detail ?? {};
    const thrown = /^clock\.\w+: (.*)/.exec(String(error.message || error))?.[1]; // The game failed while the test moved its clock.
    const message = thrown ? 'The game reported an error: ' + thrown.slice(0, 200) : error instanceof Stop ? (error.detail.missing && missing(error.detail)) || error.message : 'The test stopped: ' + String(error.message || error).split('\n')[0].slice(0, 200);
    return { id: scenario.id, title: scenario.title, ok: false, step: index + 1, action: index < 0 ? null : scenario.steps[index], message, ...(value ? { value, expected, got } : {}), picture };
  } finally { await context?.close().catch(() => {}); }
}

export async function runScenarios(dir, plan, manifest, { only } = {}) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const launch = () => chromium.launch({ executablePath: process.env.LOOPCADE_CHROME || undefined,
    args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] }); // Nothing leaves this computer.
  let browser = await launch();
  const root = realpathSync(dir), began = Date.now(), list = plan.scenarios.filter(s => !only || s.id === only), results = [];
  mkdirSync('.loopcade/scenarios', { recursive: true, mode: 0o700 });
  // A browser that stops answering must not hold the test forever: close it and try that scenario once more.
  async function guarded(s) {
    let last = Date.now(), timer;
    const stalled = new Promise(done => { timer = setInterval(() => Date.now() - last > 40000 && done(null), 1000); });
    try { return await Promise.race([playOne(browser, root, manifest, plan, s, '.loopcade/scenarios/' + s.id + '.png', () => { last = Date.now(); }), stalled]); }
    finally { clearInterval(timer); }
  }
  const close = () => Promise.race([browser.close().catch(() => {}), real(5000)]);
  try {
    for (const s of list) {
      let result = await guarded(s);
      if (!result) { await close(); browser = await launch(); result = await guarded(s); }
      results.push(result ?? { id: s.id, title: s.title, ok: false, step: 0, action: null, message: 'The test browser stopped answering twice. Close other programs and test again.', picture: null });
    }
  } finally { await close(); }
  return { format: 'loopcade-scenarios-report/1', ok: results.every(r => r.ok), seconds: Math.round((Date.now() - began) / 1000), scenarios: results };
}

const show = v => JSON.stringify(v);
/** One line on a failed scenario. */
export const explain = r => `step ${r.step} ${show(r.action)}: ${r.message}` + (r.value ? ` ${r.value}: expected ${show(r.expected)}, got ${show(r.got)}.` : '');

async function main() {
  const args = process.argv.slice(2), json = args.includes('--json');
  const take = name => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1] ?? ''; };
  const from = take('--from'), only = take('--only'), rest = args.filter(a => a !== '--json');
  const quit = (code, error) => { if (json) console.log(JSON.stringify({ format: 'loopcade-scenarios-report/1', ok: false, error, scenarios: [] })); else console.error(error); process.exitCode = code; };
  if (rest.length > 1 || rest.some(a => a.startsWith('-')) || from === '' || only === '') return quit(2, 'Usage: node tools/scenarios.mjs [dist] [--only <id>] [--json] or --from <run.json>');
  if (from) {
    try { console.log(JSON.stringify(fromFile(JSON.parse(readFileSync(from, 'utf8'))), null, 1)); }
    catch (error) { quit(1, error.code === 'ENOENT' ? 'File not found: ' + from : error instanceof SyntaxError ? 'This file is not JSON.' : error.message); }
    return;
  }
  const dir = rest[0] || 'dist';
  if (!existsSync(FILE)) return quit(2, 'No ' + FILE + '. SCENARIOS.md shows how to write it.');
  if (!existsSync(dir + '/loopcade.json')) return quit(2, 'No built game in ' + dir + '. Build it first.');
  let plan, manifest;
  try { manifest = JSON.parse(readFileSync(dir + '/loopcade.json', 'utf8')); plan = parse(JSON.parse(readFileSync(FILE, 'utf8')), manifest); }
  catch (error) { return quit(1, error instanceof SyntaxError ? FILE + ' or loopcade.json is not valid JSON.' : error.message); }
  if (only && !plan.scenarios.some(s => s.id === only)) return quit(1, 'No scenario "' + only + '".');
  let report;
  try { report = await runScenarios(dir, plan, manifest, { only }); }
  catch (error) { return quit(2, error.code === 'MODULE_NOT_FOUND' || /Executable doesn't exist/.test(error.message) ? 'The test browser is not installed.' : 'The scenarios could not run: ' + String(error.message).split('\n')[0]); }
  if (json) console.log(JSON.stringify(report, null, 1));
  else {
    for (const r of report.scenarios) console.log((r.ok ? '✓ ' : '✗ ') + r.title + (r.ok ? '' : '\n    ' + explain(r) + (r.picture ? '\n    Picture: ' + r.picture : '')));
    console.log(`\n${report.scenarios.filter(r => r.ok).length} of ${report.scenarios.length} scenarios passed (${report.seconds} s).`);
  }
  if (!report.ok) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
