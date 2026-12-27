// Optional, read-only. Reports are claims. Never run commands or echo free text from them.
import { lstatSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { count, frames, fullTest } from './kit-report.mjs';

function read(file) {
  try {
    const stat = lstatSync(file);
    if (stat.isFile() && stat.size <= 1024 * 1024) return JSON.parse(readFileSync(file, 'utf8'));
  } catch { /* A missing or incomplete report is a gap. */ }
  return null;
}

function identity(report) {
  const { game, package: pkg } = report ?? {};
  return report?.format === 'loopcade-test/1' &&
    typeof game?.id === 'string' && game.id.length <= 40 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(game.id) &&
    typeof game.version === 'string' && /^\d{1,10}\.\d{1,10}\.\d{1,10}$/.test(game.version) &&
    ['mobile', 'pc'].includes(game.target) && typeof pkg?.sha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(pkg.sha256) && count(pkg.files) && pkg.files > 0 &&
    ['passed','failed','incomplete'].includes(report.result) &&
    count(pkg.bytes) && pkg.bytes > 0 && report.tests?.size?.bytes === pkg.bytes &&
    !(Array.isArray(report.todo) && report.todo.some(item => item?.test === 'package' && item.id === 'changed'));
}

function performance(data, report) {
  const p = data?.current;
  const {game, package: pkg} = report;
  if (data?.ok !== true || p?.format !== 'loopcade-perf/1' || typeof p.key !== 'string' ||
      !p.key.startsWith([game.id, 'dist', game.target, ''].join('/')) || p.version !== game.version ||
      p.sha256 !== pkg.sha256 || p.bytes !== pkg.bytes || p.files !== pkg.files) return null;
  if (p.sample === null) return { sample: null };
  if (typeof p.scenario !== 'string' || !/^[a-z0-9-]{1,48}$/.test(p.scenario)) return null;
  try { return { scenario: p.scenario, sample: frames(p.sample) }; }
  catch { return null; }
}

function summarize(options) {
  const report = read(options.report ?? '.loopcade/test-report.json');
  const out = { format: 'loopcade-insights/1', qa: 'unavailable', phone: 'separate',
    browserFps: null, performance: null, bytesDelta: null, advice: [] };
  let result;
  try {
    if (report?.format === 'loopcade-test/1') result = fullTest(report);
  } catch { /* invalid input */ }
  if (!result) {
    out.advice.push('No readable game test report. Play or build normally. For measurements, try npm run test:game.');
    return out;
  }
  const { tests, game, package: pkg } = report;
  const identified = identity(report);
  out.qa = result.failed ? 'failed' : result.passed && identified ? 'passed' : 'incomplete';
  const suggestions = {
    size: 'Inspect the package budget and largest files.',
    site: 'Inspect the site checks and SDK events.',
    play: 'Try the first action and check the start signal.',
    scenarios: 'Replay the failing scenario on a copy.',
    assets: 'Check the affected media or model files.'
  };
  for (const [name, hint] of Object.entries(suggestions)) {
    if (tests[name]?.status === 'failed') out.advice.push(hint);
  }
  if (out.qa === 'failed' && !out.advice.length) out.advice.push('Inspect the failed checks in the report.');
  if (result.playMissing) out.advice.push('First action unverified. Try one round manually and check the start signal.');
  for (const name of ['size','site','scenarios','assets']) {
    if (!['passed','failed'].includes(tests[name]?.status))
      out.advice.push('No measurement for ' + name + '.');
  }
  if (out.qa === 'incomplete' && !out.advice.length) out.advice.push('Inspect incomplete test evidence.');
  const warnings = new Map([
    ['C05', 'Check the controls and the start of the first round.'],
    ['Q13', 'Check the delay between the first tap and gameplay.'],
    ['Q11', 'Check slow frames under CPU throttling on the computer.'],
    ['Q14', 'Check canvas resolution on smaller screens.'],
    ['Q15', 'Check visible feedback after taps.'],
    ['Q18', 'Check small text on a narrow screen.']
  ]);
  const checks = Array.isArray(tests.site?.checks) ? tests.site.checks : [];
  for (const [id, hint] of warnings) {
    if (checks.some(c => c?.id === id && c.ok === false && c.level === 'warning'))
      out.advice.push(id + ' ' + hint);
  }
  if (!identified) {
    out.advice.push('Package identity missing or inconsistent. Reports kept separate.');
    return out;
  }
  out.game = { id: game.id, version: game.version, target: game.target };
  out.bytes = pkg.bytes;
  if (tests.site?.environment === 'computer-browser' && tests.site.status === 'passed' &&
      Number.isFinite(tests.site.fps) && tests.site.fps > 0 && tests.site.fps <= 1000)
    out.browserFps = tests.site.fps;
  if (options.perf) {
    out.performance = performance(read(options.perf), report);
    if (!out.performance) out.advice.push('Performance report unavailable or mismatched. Use perf on the same dist folder.');
    else if (out.performance.sample?.p95Ms > 1000/30)
      out.advice.push('Slow frames observed. Repeat the same scene on the same device.');
  }
  if (options.previous) {
    const prev = read(options.previous);
    if (identity(prev) && prev.game.id === game.id && prev.game.target === game.target &&
        prev.game.version !== game.version && prev.package.sha256 !== pkg.sha256) {
      out.bytesDelta = pkg.bytes - prev.package.bytes;
      if (out.bytesDelta > 0) out.advice.push('The package grew. Review the largest files before changing visual quality.');
    } else out.advice.push('Size comparison skipped. Use a different version of the same game and target.');
  }
  if (out.browserFps === null && !out.performance?.sample) out.advice.push('Frame rate unmeasured.');
  return out;
}

function print(out) {
  if (out.game) console.log(out.game.id, out.game.version, out.game.target, out.bytes, 'bytes');
  console.log('Local QA:', out.qa, '| Computer browser FPS:', out.browserFps ?? 'unknown');
  if (out.bytesDelta !== null) console.log('Size change in bytes:', out.bytesDelta);
  const sample = out.performance?.sample;
  if (sample) console.log('Frame sample:', out.performance.scenario, sample.fps, 'FPS, p95', sample.p95Ms, 'ms');
  for (const item of out.advice) console.log('-', item);
  console.log('Phone results are separate. This summary does not approve a release.');
}

const { values } = parseArgs({options: {
  report: {type:'string'}, previous: {type:'string'}, perf: {type:'string'}, json: {type:'boolean'}
}});
const summary = summarize(values);
if (values.json) console.log(JSON.stringify(summary));
else print(summary);
