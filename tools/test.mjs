#!/usr/bin/env node
/* Tests the built game with the kit's own tools and writes one report.
   Usage: npm run test:game                 (builds first, then tests dist/)
          node tools/test.mjs [dist] [--json] [--note "what changed"] [--restart]
   --note adds one short line to the report. --restart forgets the first measurement and starts a new comparison.
   Runs locally. No account, API key or upload. Report: .loopcade/test-report.json (format: loopcade-test/1)
   Exit code: 0 = passed, 1 = something failed, 2 = nothing failed but a test could not run. */
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { KIT_VERSION } from './rules.mjs';
import { FILE as SCENARIOS, explain } from './scenarios.mjs';
import { describe } from './pictures.mjs';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const noteAt = args.indexOf('--note');
const note = noteAt < 0 ? '' : String(args.splice(noteAt, 2)[1] || '').replace(/\s+/g, ' ').trim().slice(0, 200);
const dir = args.find(a => !a.startsWith('--')) || 'dist';
const REPORT = '.loopcade/test-report.json', RAW = '.loopcade/test', PROGRESS = '.loopcade/test-progress.json';
const USAGE = 'Usage: node tools/test.mjs [dist] [--json] [--note "what changed"] [--restart]';
const stop = message => { console.error(message); process.exit(2); };
if ((noteAt >= 0 && (!note || note.startsWith('--'))) || args.some(a => !['dist', '--json', '--restart'].includes(a))) stop(USAGE);

let code = ''; // The game's own scripts, without the SDK.
let measured = false; // The first-action test needs the start and end events of src/metrics.js.
/* Identifies the exact package. Same input as the site's stored file list: "<sha256>  <path>\n" per file, sorted by path. */
function fingerprint() {
  const rows = [];
  let bytes = 0;
  measured = false; code = '';
  (function walk(prefix) {
    for (const name of readdirSync(dir + '/' + prefix)) {
      const path = prefix + name, stat = lstatSync(dir + '/' + path);
      if (stat.isDirectory()) walk(path + '/');
      else if (stat.isFile()) {
        const body = readFileSync(dir + '/' + path);
        bytes += body.length;
        if (/\.(html|m?js)$/i.test(name) && body.includes('LoopcadeMetrics')) measured = true;
        if (/\.(html|m?js)$/i.test(name) && !path.startsWith('loopcade/')) code += body;
        rows.push([path, createHash('sha256').update(body).digest('hex')]);
      } else throw Error('Remove symbolic links and special files from the build.');
    }
  })('');
  rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { sha256: createHash('sha256').update(rows.map(([path, sum]) => sum + '  ' + path + '\n').join('')).digest('hex'), files: rows.length, bytes };
}

// Output goes to a file: a pipe can lose the end of the output on Windows when the tool exits.
function tool(name, params, timeout) {
  const path = RAW + '/' + name + '.json', out = openSync(path, 'w', 0o600);
  let run;
  try { run = spawnSync(process.execPath, [fileURLToPath(new URL(name + '.mjs', import.meta.url)), dir, ...params], { stdio: ['ignore', out, 'ignore'], timeout }); }
  finally { closeSync(out); }
  try { return JSON.parse(readFileSync(path, 'utf8')); }
  catch { return { crashed: run.error?.code === 'ETIMEDOUT' ? 'timed out' : 'stopped without a result' }; }
}

function browserReady() {
  try {
    const { chromium } = createRequire(import.meta.url)('playwright');
    return existsSync(chromium.executablePath());
  } catch { return false; }
}

const INSTALL = 'npm install --no-save --package-lock=false playwright@1.62.1 && npx playwright install chromium';
const todo = [], tests = {};
const need = (test, id, level, message, fix) => todo.push({ test, id, level, message, fix });
const mb = bytes => (bytes / 1048576).toFixed(2) + ' MB';

for (const folder of ['.loopcade', RAW]) {
  if (!existsSync(folder)) mkdirSync(folder, { mode: 0o700 });
  if (!lstatSync(folder).isDirectory()) stop(folder + ' must be a folder.');
}
rmSync(REPORT, { force: true }); // An old result must never pass for this build.
if (!existsSync(dir)) stop('No dist folder. Run npm run test:game, or build the game first.');
let before;
try { before = fingerprint(); } catch (error) { stop(error.code ? 'Cannot read the dist folder.' : error.message); }
const started = Date.now();
const say = text => { if (!asJson) console.log(text); };

// 1) Size
say('Testing size...');
const size = tool('budget', ['--json'], 60000);
if (size.crashed) {
  tests.size = { status: 'not_run' };
  need('size', 'size', 'not_run', 'The size check ' + size.crashed + '.', 'Run npm run budget -- dist and read its message.');
} else {
  tests.size = { status: size.ok ? 'passed' : 'failed', bytes: size.bytes ?? before.bytes, max_bytes: size.max_bytes ?? null, fast_open: size.fast_open ?? false };
  for (const message of size.errors || []) need('size', 'size', 'error', message, size.bytes > size.max_bytes ? 'Start with the largest files below.' : 'Fix the package contents, then test again.');
  const over = size.bytes > size.max_bytes;
  if (over || size.bytes_to_fast_open > 0) {
    for (const file of (size.largest || []).filter(f => f.bytes >= 262144 && !f.path.startsWith('loopcade/'))) need('size', 'shrink', over ? 'error' : 'tip', file.path + ' is ' + mb(file.bytes) + '.', file.advice);
    for (const note of size.advice || []) need('size', 'shrink', 'tip', note, 'Check it when making the package smaller.');
  }
}

// 2) Site rules and quality, 3) first action
const browser = browserReady();
say('Testing site rules and quality (about a minute)...');
const site = tool('check', ['--json'], 300000);
// These messages repeat text from the game's own console. They stay in the local raw output, not in the report.
const GAME_TEXT = { C07: 'The game reported errors.', C09: 'The browser console shows errors.', C10: 'The game requests external addresses.', C99: 'The check could not finish.' };
if (site.crashed) {
  tests.site = { status: 'not_run' };
  need('site', 'site', 'not_run', 'The site check ' + site.crashed + '.', 'Run npm run check:site and read its message.');
} else {
  const bad = site.checks.filter(c => !c.ok && c.level !== 'info');
  const unfinished = bad.some(c => c.id === 'C00' || c.id === 'C99');
  const errors = bad.filter(c => c.level === 'error' && c.id !== 'C00' && c.id !== 'C99');
  const speed = site.quality?.fps;
  tests.site = { status: errors.length ? 'failed' : unfinished ? 'not_run' : 'passed', environment: 'computer-browser',
    fps: speed?.normal?.fps ?? null, slow_fps: speed?.slow?.fps ?? null,
    checks: site.checks.map(c => ({ id: c.id, ok: c.ok, level: c.level })) };
  for (const c of bad) {
    const missing = c.id === 'C00' || (c.id === 'C99' && !browser);
    need('site', c.id, c.id === 'C00' || c.id === 'C99' ? 'not_run' : c.level,
      missing ? 'The test browser is not installed.' : GAME_TEXT[c.id] ? GAME_TEXT[c.id] + ' Details: ' + RAW + '/check.json' : c.message,
      missing ? INSTALL : c.fix);
  }
}

const PLAY_FIX = {
  timeout: 'The start of play was not seen. Set the canvas, first action and events of this game in loopcade.qa.json (see QA.md), then check that the first tap starts a run.',
  'renderer-mismatch': 'Set the real renderer (2d, webgl or webgl2) in loopcade.qa.json.',
  renderer: 'Set the real renderer (2d, webgl or webgl2) in loopcade.qa.json.',
  'profile-invalid': 'Correct loopcade.qa.json as explained in QA.md.',
  'manifest-mismatch': 'Use the id and version from loopcade.json in loopcade.qa.json, or remove them there.',
  layout: 'The game overflows the phone screen or something covers the first tap target.',
  lifecycle: 'Report ready and run start exactly once per round.'
};
if (tests.site.status === 'failed' && site.build?.errors?.length) {
  tests.play = { status: 'not_run' };
  need('play', 'play', 'not_run', 'The play test waits for a valid package.', 'Fix the package errors first.');
} else if (!browser && !process.env.LOOPCADE_CHROME) {
  tests.play = { status: 'not_run' };
  need('play', 'play', 'not_run', 'The test browser is not installed.', INSTALL);
} else if (!measured) {
  tests.play = { status: 'not_run' };
  need('play', 'play', 'not_run', 'The first-action test cannot see this game: it does not report when it is ready and when a run starts.',
    'Load src/metrics.js and report game_ready, run_start and run_end (see QA.md, "Profiles"). Until then, play one round by hand.');
} else {
  say('Testing the first action...');
  const play = tool('qa', [], 330000);
  if (play.crashed) {
    tests.play = { status: 'not_run' };
    need('play', 'play', 'not_run', 'The play test ' + play.crashed + '.', 'Check loopcade.qa.json and run npm run qa -- dist.');
  } else {
    const absent = ['install-playwright', 'missing-tool'].includes(play.reason) || (!play.ok && play.stage === 'browser');
    tests.play = { status: play.ok ? 'passed' : absent ? 'not_run' : 'failed', environment: play.environment, stage: play.stage };
    if (!play.ok) need('play', 'play', absent ? 'not_run' : 'error', 'The play test stopped at "' + play.stage + '" (' + (play.reason || 'unknown') + ').',
      absent ? play.fix || INSTALL : play.stage === 'setup' && play.message ? play.message : PLAY_FIX[play.reason] || 'Run npm run qa -- dist and check the game at that step.');
  }
}
// 4) The game's own scenarios. A game without them is tested as before.
// The sample file that comes with the kit says nothing about another game.
function written() {
  if (!existsSync(SCENARIOS)) return false;
  try { return JSON.parse(readFileSync(SCENARIOS, 'utf8')).id !== 'pati-kac' || JSON.parse(readFileSync(dir + '/loopcade.json', 'utf8')).id === 'pati-kac'; } catch { return true; }
}
if (!written()) {
  tests.scenarios = { status: 'not_run', optional: true };
  need('scenarios', 'scenarios', 'tip', 'This game has no scenarios of its own.', 'Write 5 to 10 in ' + SCENARIOS + ' (see SCENARIOS.md): win, lose, pause, an older save, fast taps.');
} else if (tests.site.status === 'failed' && site.build?.errors?.length) {
  tests.scenarios = { status: 'not_run' };
  need('scenarios', 'scenarios', 'not_run', 'The scenarios wait for a valid package.', 'Fix the package errors first.');
} else {
  say("Playing the game's own scenarios...");
  const own = tool('scenarios', ['--json'], 1800000);
  const list = own.scenarios || [], bad = list.filter(s => !s.ok);
  const unverified = bad.filter(s => s.unverified), failed = bad.filter(s => !s.unverified);
  const incomplete = own.crashed || /not installed|could not run/.test(own.error || '') || (unverified.length && !failed.length);
  const status = incomplete ? 'not_run' : own.ok ? 'passed' : 'failed';
  tests.scenarios = { status, total: list.length, passed: list.length - bad.length, failed: failed.map(s => s.id),
    ...(unverified.length && { unverified: unverified.map(s => s.id) }) };
  if (own.crashed || own.error) need('scenarios', 'scenarios', status === 'not_run' ? 'not_run' : 'error', own.error || 'The scenarios ' + own.crashed + '.',
    /not installed/.test(own.error || '') ? INSTALL : 'Run npm run scenarios -- dist and read its message.');
  for (const p of list.flatMap(s => s.pictures || [])) if (describe(p)) need('scenarios', 'picture', ['new', 'same'].includes(p.status) ? 'tip' : 'look', describe(p),
    p.status === 'changed' ? 'Look at both. If the new picture is right, keep it: npm run scenarios -- dist --keep-pictures. If not, the change broke something.' : p.status === 'same' ? 'Nothing to do if these spots do not matter.' : 'Look at it, then keep it: npm run scenarios -- dist --keep-pictures');
  if (!own.crashed && !own.error && !list.some(s => s.id === 'saves') && /\.save\(|localStorage/.test(code)) need('scenarios', 'saves', 'tip', 'This game writes saves, but damaged saves are not tested.', 'Add "saves" to ' + SCENARIOS + ' (see SCENARIOS.md, "Damaged saves").');
  for (const s of bad) need('scenarios', 'scenario', s.unverified ? 'not_run' : 'error', 'Scenario "' + s.title + '": ' + explain(s),
    'Decide first whether the game or the scenario is wrong. Play only this one: npm run scenarios -- dist --only ' + s.id + (s.picture ? '. Picture: ' + s.picture : ''));
}
// 5) Models and media: broken or missing parts, the project's own plan and unknown licences.
const media = tool('assets', ['--json'], 120000);
if (media.crashed || media.error) {
  tests.assets = { status: 'not_run' };
  need('assets', 'assets', 'not_run', media.error || 'The asset check ' + media.crashed + '.', 'Run npm run assets -- dist and read its message.');
} else {
  tests.assets = { status: media.incomplete ? 'not_run' : media.ok ? 'passed' : 'failed', media: media.media, models: media.models, unknown_rights: media.unknown_rights };
  for (const f of media.findings) need('assets', f.id, f.level, f.file + ': ' + f.message, f.fix);
}
// Optional and separate: a computer browser never counts as a phone.
tests.phone = { status: 'not_run', optional: true };

let after = null;
try { after = fingerprint(); } catch { /* Handled as a changed package. */ }
if (after?.sha256 !== before.sha256) need('package', 'changed', 'error', 'The dist folder changed during the test.', 'Do not build while testing. Run the test again.');

const states = [tests.size, tests.site, tests.play, tests.assets, ...(tests.scenarios.optional ? [] : [tests.scenarios])].map(t => t.status);
const result = states.includes('failed') || after?.sha256 !== before.sha256 ? 'failed' : states.includes('not_run') ? 'incomplete' : 'passed';
let game = null;
try { const { id, version, target } = JSON.parse(readFileSync(dir + '/loopcade.json', 'utf8')); game = { id, version, target }; } catch { /* The site check reports it. */ }

/* From where to where: the first and the latest value of each measurement for this game. A value that could not be
   measured at first (an oversized package does not run) gets its first value in the first test that measures it. */
const now = { bytes: before.bytes, fps: tests.site.fps ?? null, slow_fps: tests.site.slow_fps ?? null };
let kept = null;
try { kept = JSON.parse(readFileSync(PROGRESS, 'utf8')); } catch { /* First test, or an edited file. */ }
if (args.includes('--restart') || kept?.format !== 'loopcade-test-progress/1' || !game || kept.id !== game.id)
  kept = { format: 'loopcade-test-progress/1', id: game?.id ?? null, since: new Date(started).toISOString(), first_version: game?.version ?? null, first: {}, notes: [] };
for (const [key, value] of Object.entries(now)) if (value !== null && !Number.isFinite(kept.first?.[key])) kept.first = { ...kept.first, [key]: value };
if (note) kept.notes = [...(kept.notes || []), note].slice(-10);
if (game) writeFileSync(PROGRESS, JSON.stringify(kept, null, 2) + '\n', { mode: 0o600 });
const progress = { since: kept.since, first_version: kept.first_version, notes: kept.notes || [],
  ...Object.fromEntries(Object.entries(now).map(([key, last]) => [key, { first: kept.first[key] ?? null, last }])) };

const report = { format: 'loopcade-test/1', result, game, package: before, kit: KIT_VERSION, tested_at: new Date(started).toISOString(),
  seconds: Math.round((Date.now() - started) / 1000), tests, progress, todo };
writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });

if (asJson) console.log(JSON.stringify(report, null, 2));
else {
  const word = { passed: '✓ passed', failed: '✗ failed', not_run: '- not run' };
  console.log('\n' + (game ? game.id + ' ' + game.version + ' · ' : '') + mb(before.bytes) + ' · ' + before.files + ' files');
  for (const [name, label] of [['size', 'Size'], ['site', 'Site rules and quality'], ['play', 'First action'], ['scenarios', tests.scenarios.optional ? 'Scenarios of this game (none written)' : 'Scenarios of this game (' + tests.scenarios.passed + ' of ' + tests.scenarios.total + ')'], ['assets', 'Models and media'], ['phone', 'Phone (optional, npm run device)']])
    console.log(word[tests[name].status] + '  ' + label);
  const change = (label, m, show) => m.first !== null && m.last !== null && m.first !== m.last && console.log(label + ': ' + show(m.first) + ' → ' + show(m.last));
  change('\nSize since the first test', progress.bytes, mb);
  change('FPS since the first test', progress.fps, String);
  change('FPS on a slowed-down computer', progress.slow_fps, String);
  if (todo.length) console.log('\nTo do:');
  for (const t of todo.filter((t, i) => todo.findIndex(x => x.message === t.message) === i)) console.log('- [' + t.level + '] ' + t.message + '\n    ' + t.fix);
  console.log('\n' + { passed: 'Result: passed.', failed: 'Result: failed. Fix the errors and test again.', incomplete: 'Result: incomplete. Some tests could not run, so this is not a pass.' }[result]);
  console.log('Report: ' + REPORT + ' (stays on this computer)');
}
process.exitCode = result === 'passed' ? 0 : result === 'failed' ? 1 : 2;
