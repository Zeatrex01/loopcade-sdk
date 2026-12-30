#!/usr/bin/env node
/* check:site: runs the game in a mock Loopcade page and prints a machine-readable report.
   Usage: npm run check:site              (summary for people)
          node tools/check.mjs dist --json  (JSON for AI agents, format: loopcade-check/1)
   It checks the build rules (tools/rules.mjs), serves the build on its own address, opens it in a sandboxed iframe
   like the site does, talks the SDK protocol (welcome, ping, pause/resume), tries to start the game with taps and keys,
   and collects errors, warning codes and external requests. Needs Playwright (npx playwright install chromium).
   Game quality (Q codes, tools/quality.mjs): waits for the first tap, result lock, phone overflow, two languages, cover.
   Skip it with --no-quality (it takes about 60 s).
   Exit code: 0 = no errors (warnings possible), 1 = at least one "error" check failed, 2 = the check could not run. */
import { createServer } from 'node:http';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep, extname } from 'node:path';
import { createRequire } from 'node:module';
import { checkBuild, FAST_OPEN, KIT_VERSION, SHELF } from './rules.mjs';
import { shelfFile } from './shelf.mjs';
import { QUALITY_SHIM, runQuality } from './quality-checks.mjs';

const args = process.argv.slice(2);
const dir = args.find(a => !a.startsWith('--')) || 'dist';
const asJson = args.includes('--json');
const quality = !args.includes('--no-quality');
const sustained = args.includes('--sustained');
const seconds = Math.min(60, Math.max(3, Number((args.find(a => a.startsWith('--seconds=')) || '').split('=')[1]) || 8));

const report = { format: 'loopcade-check/1', ok: false, kit: KIT_VERSION, game: null, checks: [], messages: {}, warnings: [], errors: [], console: [], external: [], timing: {} };
const check = (id, ok, level, message, fix = '') => { report.checks.push({ id, ok, level, message, ...(ok ? {} : { fix }) }); };

function finish(code) {
  report.qualityRequested = quality;
  report.sustainedRequested = sustained;
  const failed = report.checks.some(c => !c.ok && c.level === 'error');
  report.ok = !report.incomplete && !failed;
  if (asJson) console.log(JSON.stringify(report, null, 1));
  else {
    const g = report.game;
    console.log(g ? `${g.title || g.id} ${g.version || ''} · SDK ${g.sdk || '?'}` : 'Oyun');
    for (const c of report.checks) console.log(`${c.ok ? '✓' : c.level === 'error' ? '✗' : '!'} ${c.id} ${c.message}${c.ok || !c.fix ? '' : '\n    Fix: ' + c.fix}`);
    console.log(report.ok ? quality ? '\nCheck passed.' : '\nProtocol checked. Quality skipped.' : failed ? '\nCheck failed.' : '\nCheck incomplete.');
  }
  process.exit(code ?? (failed ? 1 : report.incomplete ? 2 : 0));
}

if (sustained && !quality) {
  check('C00', false, 'error', 'The sustained test requires quality checks.');
  finish(2);
}
// 1) Build rules
const files = new Map();
function walk(d) { for (const n of readdirSync(d)) { const f = join(d, n); if (statSync(f).isDirectory()) walk(f); else files.set(relative(dir, f).split(sep).join('/'), readFileSync(f)); } }
try { walk(dir); } catch { check('C01', false, 'error', `"${dir}" folder not found.`, 'Run npm run build first.'); finish(2); }
const build = checkBuild(files, { lang: 'en' });
report.game = build.manifest ? { id: build.manifest.id, title: build.manifest.title, version: build.manifest.version, target: build.manifest.target, sdk: build.sdk } : null;
check('C01', build.ok, 'error', build.ok ? 'Build rules passed.' : 'Build rules failed: ' + build.errors.join(' | '), 'Fix the errors one by one; details: npm run verify.');
report.build = { errors: build.errors, warnings: build.warnings, total: build.total, fast_open: build.fastOpen };
if (build.ok) check('C12', build.fastOpen, 'info', build.fastOpen ? `Fast Open: ${(build.total / 1048576).toFixed(2)} MB, at most ${FAST_OPEN / 1048576} MB; the site shows the Fast Open badge.` : `No Fast Open badge: ${(build.total / 1048576).toFixed(2)} MB is over ${FAST_OPEN / 1048576} MB (allowed up to 12 MB).`, 'Optional: compress images to webp and sounds to ogg/m4a, drop unused files, to get under 5 MB.');
if (!build.ok) finish();

// 2) Browser
let chromium;
try { chromium = createRequire(import.meta.url)('playwright').chromium; }
catch { check('C00', false, 'error', 'Playwright not found; the runtime check could not run.', 'npm i -D playwright && npx playwright install chromium'); finish(2); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.wasm': 'application/wasm' };
const listen = srv => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
/* Like the site's player: the game opens WITHOUT allow-same-origin (opaque origin) and browser storage is emulated
   in memory only. Files are served with a CORS header. */
const STORAGE_SHIM = '<script>(function(){try{window.localStorage;return;}catch(e){}function mem(){var d=Object.create(null);return{get length(){return Object.keys(d).length;},key:function(i){var k=Object.keys(d)[i];return k===undefined?null:k;},getItem:function(k){k=String(k);return k in d?d[k]:null;},setItem:function(k,v){d[String(k)]=String(v);},removeItem:function(k){delete d[String(k)];},clear:function(){d=Object.create(null);}};}function def(o,n,v){try{Object.defineProperty(o,n,{value:v,configurable:true,enumerable:true});}catch(e){}}def(window,"localStorage",mem());def(window,"sessionStorage",mem());def(window,"indexedDB",undefined);try{Object.defineProperty(document,"cookie",{get:function(){return"";},set:function(){},configurable:true});}catch(e){}})();</script>';
// The same content rules as the site's player (play/index.html): the package's own files and the shelf, nothing else.
const playerRules = own => `default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: ${own}; connect-src blob: data: ${own}; img-src data: blob: ${own}; media-src data: blob: ${own}; font-src data: https://fonts.gstatic.com ${own}; style-src 'unsafe-inline' https://fonts.googleapis.com ${own}; worker-src blob:; form-action 'none'; base-uri ${own}`;
const gameSrv = createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  if (p.endsWith('/')) p += 'index.html';
  let buf = files.get(p);
  if (!buf) { s.writeHead(404); s.end(); return; }
  if (p === 'index.html') { const t = buf.toString('utf8'); const shim = STORAGE_SHIM + QUALITY_SHIM; buf = Buffer.from(/<head[^>]*>/i.test(t) ? t.replace(/<head[^>]*>/i, m => m + shim) : shim + t); }
  s.writeHead(200, { 'content-type': TYPES[extname(p).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'content-security-policy': playerRules(`${SHELF.base} http://127.0.0.1:${gamePort}/`) }); s.end(buf);
});
const gamePort = await listen(gameSrv);
const GAME = `http://127.0.0.1:${gamePort}`;
const w = build.manifest.resolution.width, h = build.manifest.resolution.height;
const scale = Math.min(1, 720 / Math.max(w, h));
// Mock site: the player's sandbox permissions and the 1.3.0 protocol
// ?full=1: the game fills the screen (as on a phone); ?locale=en: site language
const HOST_HTML = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#111;overflow:hidden">
<iframe id="f" src="${GAME}/index.html" sandbox="allow-scripts allow-pointer-lock allow-forms" allow="autoplay; fullscreen; gamepad"
 style="border:0;display:block;width:${Math.round(w * scale)}px;height:${Math.round(h * scale)}px"></iframe>
<script>
const f = document.getElementById('f'); const qs = new URLSearchParams(location.search), LOCALE = qs.get('locale') || 'en', GATE = qs.get('gate') === '1';
if (qs.get('full')) { f.style.width = '100vw'; f.style.height = '100vh'; } window.log = []; let origin = null, pingAt = 0;
const selfStart = d => Array.isArray(d.features) && d.features.includes('self_start');
const send = (type, data) => f.contentWindow.postMessage({ source: 'loopcade-host', type, data }, origin || '*');
addEventListener('message', e => {
  const m = e.data; if (e.source !== f.contentWindow || !m || m.source !== 'loopcade-sdk') return;
  window.log.push({ t: performance.now(), type: m.type, data: m.data, v: m.v, origin: e.origin });
  if (m.type === 'ready' && m.data && m.data.protocol >= 2 && !origin) { origin = e.origin === 'null' ? '*' : e.origin; if (!qs.has('hold')) send('welcome', { muted: true, locale: LOCALE, localeExplicit: !!qs.get('locale'), localeSource: qs.get('locale') ? 'link' : 'default', features: ['ping', 'request'], ...(GATE && !selfStart(m.data) ? { gate: true, paused: true } : {}) }); }
  if (m.type === 'request') send('response', { id: m.data.id, ok: false, error: { code: 'E_UNSUPPORTED', message: 'check:site' } });
  if (m.type === 'pong') window.pongMs = performance.now() - pingAt;
});
// ?gate=1: like the site: a game whose ready lists 'self_start' (SDK 1.4.0) gets no start layer; an older game gets
// welcome { gate, paused }, then on the player's tap start + resume (Q13)
window.host = { send, ping() { pingAt = performance.now(); send('ping', { id: 1 }); }, release() { const t = performance.now(); send('start'); send('resume'); return t; } };
</script>`;
const hostSrv = createServer((q, s) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(HOST_HTML); });
const hostPort = await listen(hostSrv);

let browser;
const close = async () => { try { await browser?.close(); } catch {} gameSrv.close(); hostSrv.close(); };
try {
  // One process for the host page and the game: in a separate process an emulated phone gives the game a wrong
  // width (137 px instead of 360) or a wrong pixel ratio (1 instead of 2.625), depending on the Chromium version.
  browser = await chromium.launch({executablePath:process.env.LOOPCADE_CHROME||undefined,args:['--disable-site-isolation-trials']});
  // Shelf libraries (import map → play host /lib/) are served here from the kit, so the game plays offline as on the site.
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async o => {
    const c = await newContext(o);
    await c.route(SHELF.base + '**', async r => {
      let body = null; try { body = await shelfFile(new URL(r.request().url()).href.slice(SHELF.base.length)); } catch {}
      if (!body) report.external.push(r.request().url().slice(0, 200));
      if (!body) return r.fulfill({ status: 404, body: 'not on the shelf' });
      r.fulfill({ status: 200, body, headers: { 'content-type': 'text/javascript; charset=utf-8', 'access-control-allow-origin': '*' } });
    });
    return c;
  };
  browser.newPage = async o => (await browser.newContext(o)).newPage();
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  // SDK 1.4.0 keeps warnings in the console only (1.3.x also posted a 'warning' message): read the LOOPCADE_Wxxx codes from both.
  const consoleWarn = new Set();
  page.on('console', m => {
    // A request the player's rules stop never leaves the browser; its address is only in the console message.
    const stop = /Content Security Policy/.test(m.text()) && m.text().match(/['" ]((?:https?|wss?):\/\/[^'"\s]+)['"]/);
    if (stop) report.external.push(stop[1].slice(0, 200));
    else if (m.type() === 'error') report.console.push(m.text().slice(0, 300));
    const w = /^LOOPCADE_(W\d{3}):/.exec(m.text()); if (w) consoleWarn.add(w[1]);
  });
  page.on('pageerror', e => report.console.push(String(e.message || e).slice(0, 300)));
  // The shelf is Loopcade's own address: only a file that is not on it counts (see the route above).
  page.on('request', r => { const u = new URL(r.url()); if (u.href.startsWith(SHELF.base)) return; if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !u.protocol.startsWith('data') && !u.protocol.startsWith('blob')) report.external.push(r.url().slice(0, 200)); });
  const t0 = Date.now();
  await page.goto(`http://localhost:${hostPort}/`);
  const log = () => page.evaluate(() => window.log);
  const until = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { const l = await log(); if (fn(l)) return l; await page.waitForTimeout(100); } return log(); };

  let l = await until(x => x.some(m => m.type === 'ready'), 10000);
  const ready = l.find(m => m.type === 'ready');
  report.timing.ready_ms = ready ? Math.round(ready.t) : null;
  check('C02', !!ready, 'error', ready ? `SDK handshake done (${Math.round(ready.t)} ms).` : 'No ready within 10 seconds.', 'index.html must load the SDK and the game must call await Loopcade.init({ canvas }) on start; check console errors.');
  if (ready) {
    const proto = ready.data && ready.data.protocol;
    check('C03', proto >= 2, 'warning', proto >= 2 ? `Protocol ${proto} (two-way handshake).` : `SDK ${ready.data && ready.data.sdk} is old: no handshake, origin lock or heartbeat.`, `Upgrade the SDK to ${KIT_VERSION}.`);
    if (proto >= 2) {
      await page.evaluate(() => window.host.ping());
      await page.waitForTimeout(500);
      const pong = await page.evaluate(() => window.pongMs);
      report.timing.pong_ms = pong == null ? null : Math.round(pong);
      check('C04', pong != null, 'error', pong != null ? `Heartbeat answered (${Math.round(pong)} ms).` : 'No pong within 500 ms of ping.', 'The game must not block the main thread for long; split heavy work during loading.');
    }
  }
  const frame = page.frames().find(f => f.url().startsWith(GAME));
  const snap = async () => { try { return await frame.evaluate(() => { const c = document.querySelector('canvas'); return c && c.width ? c.toDataURL('image/png').length + ':' + c.toDataURL('image/png').slice(-200) : null; }); } catch { return null; } };

  // Try to start the game: tap the middle and press common keys
  const box = await page.locator('#f').boundingBox();
  for (let i = 0; i < 3; i++) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    for (const k of ['Space', 'Enter']) await page.keyboard.press(k);
    await page.waitForTimeout(400);
    l = await log();
    if (l.some(m => (m.type === 'gameplay' && m.data && m.data.on) || (m.type === 'flow' && m.data && m.data.name === 'play'))) break;
  }
  const started = l.some(m => (m.type === 'gameplay' && m.data && m.data.on) || (m.type === 'flow' && m.data && m.data.name === 'play'));
  check('C05', started, 'warning', started ? 'Gameplay started (gameplay/flow play reported).' : 'Tap, Space and Enter did not start gameplay, or it was not reported.', 'Call Loopcade.play() (or gameplayStart + flow("play")) when a run starts; if the start key is different, list it in loopcade.json → controls.');

  // Pause: when the site sends pause during play, the screen must stop
  const a = await snap(); await page.waitForTimeout(400); const b = await snap();
  if (a && b && a !== b) {
    await page.evaluate(() => window.host.send('pause'));
    await page.waitForTimeout(250);
    const c = await snap(); await page.waitForTimeout(500); const d = await snap();
    check('C06', c === d, 'error', c === d ? 'The game stopped when the site paused it.' : 'The site sent pause but the screen kept changing.', 'Stop the game loop on Loopcade.on("pause") and continue on on("resume") (the kit engine does this itself).');
    await page.evaluate(() => window.host.send('resume'));
  } else check('C06', true, 'info', 'The screen was still; the pause check was skipped.');

  // Play for a while (no input): the run may end, errors may appear
  await page.waitForTimeout(seconds * 1000);
  l = await log();
  for (const m of l) report.messages[m.type] = (report.messages[m.type] || 0) + 1;
  report.warnings = [...new Set([...l.filter(m => m.type === 'warning').map(m => m.data && m.data.code), ...consoleWarn])];
  report.errors = l.filter(m => m.type === 'error').map(m => m.data);
  check('C07', report.errors.length === 0, 'error', report.errors.length ? `${report.errors.length} game errors: ${report.errors.map(e => e.message).slice(0, 3).join(' | ')}` : 'No game errors.', 'Each error\'s "at" field gives file:line:column; start there.');
  check('C08', report.warnings.length === 0, 'warning', report.warnings.length ? `SDK warnings: ${report.warnings.join(', ')}` : 'No SDK warnings.', 'The fix for each code is in spec/warnings.json.');
  check('C09', report.console.length === 0, 'warning', report.console.length ? `${report.console.length} console errors: ${report.console.slice(0, 2).join(' | ')}` : 'No console errors.', 'Fix the error in the browser console.');
  check('C10', report.external.length === 0, 'warning', report.external.length ? `Requests to external addresses: ${[...new Set(report.external.map(u => new URL(u).host))].join(', ')}` : 'No external requests.', 'The site\'s player blocks external requests; bundle the files into the build.');
  const ended = l.some(m => m.type === 'score' || m.type === 'run' || (m.type === 'flow' && m.data && m.data.name === 'results'));
  check('C11', ended || !started, 'info', ended ? 'The run ended and the result was reported (score/run/results).' : started ? `The run did not end within ${seconds} s (played without input); the result report could not be checked.` : 'The run did not start, so the result was not checked.');
  await page.close();
  if (quality) {
    const tq = Date.now();
    await runQuality({ browser, sustained, hostUrl: loc => `http://localhost:${hostPort}/?full=1&locale=${loc}`, manifest: build.manifest, buildWarnings: build.warnings, check, report, game: GAME });
    report.timing.quality_ms = Date.now() - tq;
  }
  report.timing.total_ms = Date.now() - t0;
} catch (e) {
  if (/Executable doesn't exist|Failed to launch|spawn .*ENOENT/.test(String(e.message || e))) {
    check('C00', false, 'error', 'The test browser did not start; the runtime check could not run.', 'npx playwright install chromium (or set LOOPCADE_CHROME to a Chrome or Chromium program)');
    await close(); finish(2);
  }
  check('C99', false, 'error', 'Error while checking: ' + String(e.message || e).slice(0, 300), 'Try again; if it persists, report it with this output.');
  await close(); finish(2);
}
await close();
finish();
