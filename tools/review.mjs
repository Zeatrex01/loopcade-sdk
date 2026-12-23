// Distributed as tools/review.mjs. Read aggregate exports only. No network, SDK or API key.
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const PLAN = '.loopcade/plan.json';
const TARGETS = {
  low_fps: ['First measured minimum below 30 FPS', 'decrease', 'effects'],
  short_first: ['First timed run under 5 s', 'decrease', 'opening'],
  repeat: ['At least two recorded runs', 'increase', 'retry']
};
// Never print report text (including suggested instructions), arbitrary properties or file contents.
const ACTIONS = {
  effects: 'Reduce one expensive effect in the busiest scene. Recheck the same scene on a phone.',
  opening: 'Make the first objective clear before the first obstacle. A short run does not prove a quit.',
  retry: 'Offer a single-tap replay on the results screen. Keep the input lock to prevent accidental taps.',
  collect: 'Wait for more measured sessions. Keep instrumentation stable.',
  monitor: 'No alert for FPS, short runs or repeat play. Keep monitoring these metrics.',
  instrument: 'Check the manifest version and run start/end recording before tuning the game.'
};
const check = (ok, message = 'Invalid review. Export a fresh regular-traffic report from the developer panel.') => {
  if (!ok) throw new Error(message);
};
const release = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9.+-]{0,19}$/.test(v);
const number = n => Number.isSafeInteger(n) && n >= 0;
function read(file, brief = false) {
  let text;
  try {
    const info = lstatSync(file);
    if (info.isFile() && info.size <= 1024 * 1024) text = readFileSync(file, 'utf8').trim();
  } catch { /* Do not echo paths or file contents. */ }
  check(text, brief ? 'Expected a local report of at most 1 MiB.' : 'Missing local plan. Run --pin or --pin-checkpoint before comparing.');
  try { return JSON.parse(text); } catch {
    if (brief && !text.startsWith('{')) {
      try { return JSON.parse(text.split('\n').at(-1)); } catch { /* invalid copied brief */ }
    }
    throw new Error('Invalid JSON. Use the downloaded report or the full brief.');
  }
}
function validate(row, report, goal) {
  check(['baseline','collect','unavailable','inconclusive','improved','regressed'].includes(row.status));
  for (const side of [row.before, row.after]) {
    if (side == null) continue;
    check(number(side.count) && number(side.total) && side.count <= side.total);
  }
  const { before, after, delta_pp: delta } = row;
  if (delta != null) {
    check(Number.isFinite(delta) && before?.total && after?.total);
    check(Math.abs(delta - (after.count / after.total - before.count / before.total) * 100) <= .050001);
  }
  if (['improved', 'regressed'].includes(row.status)) {
    check(!row.coverage_changed && report.current && report.previous && before?.total >= report.minimum_sessions && after?.total >= report.minimum_sessions);
    check(Number.isFinite(delta) && Math.abs(delta) >= report.threshold_pp);
    check((row.status === 'improved') === (goal === 'increase' ? delta > 0 : delta < 0));
  }
}
function checkpointKey(row) {
  check(['level','upgrade'].includes(row?.kind) && number(row.id) && row.id >= 1 && row.id <= 99);
  return row.kind + ' #' + row.id;
}

function checkpoints(data, report) {
  const rows = new Map();
  if (data === undefined) return { rows, next: null }; // Older reports still work.
  check(data?.format === 'loopcade-checkpoints/1' && data.source === 'regular' &&
    data.current === report.current && data.previous === report.previous &&
    data.minimum_sessions === report.minimum_sessions && data.threshold_pp === report.threshold_pp);
  check(Array.isArray(data.rows) && data.rows.length <= 8);
  for (const row of data.rows) {
    const key = checkpointKey(row);
    check(!rows.has(key));
    validate(row, report, 'decrease');
    for (const side of [row.before, row.after]) {
      if (side?.sessions !== undefined) check(number(side.sessions) && side.total > 0 && side.total <= side.sessions);
    }
    const { before, after } = row;
    if (before?.sessions && after?.sessions && Math.min(before.total, after.total) >= report.minimum_sessions) {
      const shifted = Math.abs(before.total / before.sessions - after.total / after.sessions) > .20 + 1e-10;
      check(shifted === row.coverage_changed && (!shifted || row.status === 'inconclusive'));
    }
    check((!row.before || !!report.previous) && (!row.after || !!report.current));
    rows.set(key, row);
  }
  const next = data.next == null ? null : rows.get(checkpointKey(data.next));
  if (next !== null) check(!next?.coverage_changed && next?.after?.total >= report.minimum_sessions && next.after.count / next.after.total >= .4);
  return { rows, next };
}

const ratio = side => side?.total
  ? side.count + '/' + side.total + ' (' + (100 * side.count / side.total).toFixed(1) + '%)' : 'unmeasured';

function describe(label, row) {
  const change = row.delta_pp == null ? '' : ' (' + (row.delta_pp > 0 ? '+' : '') + row.delta_pp.toFixed(1) + ' pp)';
  return label + ' · ' + ratio(row.before) + ' → ' + ratio(row.after) + change + ' · ' + row.status;
}

function run(file, mode, ...extra) {
  check(file && !extra.length && [undefined,'--pin','--pin-checkpoint','--compare'].includes(mode),
    'Usage: npm run review -- report.json [--pin | --pin-checkpoint | --compare]');
  const doc = read(file, true);
  const { game, days, improvement: r, gameplay } = doc?.data ?? doc ?? {};
  check(typeof game === 'string' && game.length <= 128 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(game));
  check(number(days) && days >= 1 && days <= 365 && r?.format === 'loopcade-improvement/1' && r.source === 'regular');
  check((r.current === null || release(r.current)) && (r.previous === null || (release(r.previous) && r.current && r.previous !== r.current)));
  check(r.minimum_sessions === 20 && r.threshold_pp === 5 && Array.isArray(r.metrics) && r.metrics.length === 3);
  for (const row of r.metrics) {
    check(typeof row?.metric === 'string' && Object.hasOwn(TARGETS, row.metric));
    const [, goal] = TARGETS[row.metric];
    check(row.goal === goal);
    validate(row, r, goal);
  }
  const cp = checkpoints(gameplay, r);
  const rows = new Map(r.metrics.map(row => [row.metric, row]));
  check(rows.size === r.metrics.length);
  const next = r.next;
  check(typeof next?.action === 'string' && Object.hasOwn(ACTIONS, next.action));
  check(next.metric === null ? ['collect','monitor','instrument'].includes(next.action)
    : rows.has(next.metric) && TARGETS[next.metric][2] === next.action);
  let target = r.review?.metric;
  check(target === null || rows.has(target));
  let selected = rows.get(target);
  if (mode === '--compare') {
    const plan = read(PLAN);
    check(plan?.format === 'loopcade-plan/1' && plan.game === game && plan.days === days,
      'Plan mismatch. Use the same game and window length.');
    check(release(plan.version) && plan.version === r.previous && r.current,
      'Plan mismatch. The pinned release must be the immediately preceding published version.');
    if (plan.metric === 'checkpoint') {
      target = checkpointKey(plan);
      selected = cp.rows.get(target);
      check(selected?.before?.total && selected.after?.total, 'Pinned checkpoint missing from one or both releases. No comparison available.');
    } else {
      check(rows.has(plan.metric) && plan.action === TARGETS[plan.metric][2], 'Pinned target missing or invalid.');
      target = plan.metric;
      selected = rows.get(target);
    }
  }
  const regressions = r.metrics.filter(m => m.status === 'regressed').map(m => m.metric);
  for (const [key, row] of cp.rows) if (row.status === 'regressed') regressions.push(key);
  const verdict = selected?.status === 'improved' && regressions.length ? 'mixed' : selected?.status;
  const out = [game + ' · ' + days + ' days · regular sessions · ' + (r.previous ?? '—') + ' → ' + (r.current ?? '—')];
  if (selected) out.push((mode === '--compare' ? 'Pinned' : 'Review') + ' target ' + target + ' · ' + verdict);
  for (const row of r.metrics) {
    out.push(describe(TARGETS[row.metric][0], row));
    if (row.coverage_changed) out.push('Check tracking first. Measurement coverage shifted by more than 20 pp.');
  }
  for (const [key, row] of cp.rows) {
    out.push(describe('Blocked ' + key, row));
    const coverage = side => side?.sessions ? side.total + '/' + side.sessions : 'unmeasured';
    if (row.before?.sessions || row.after?.sessions)
      out.push('Sessions with an explicit outcome · ' + coverage(row.before) + ' → ' + coverage(row.after));
    if (row.coverage_changed) out.push('Outcome coverage shifted by more than 20 pp. Check who could attempt the action before tuning balance.');
  }
  if (gameplay && !cp.rows.size && r.current)
    out.push('No explicit level or upgrade result in this report. Check the marker in a saved run before interpreting balance.');
  if ([...r.metrics, ...cp.rows.values()].some(m => m.status === 'collect')) out.push('A comparison needs ≥20 measured sessions on each release. Try a wider window when starting a new plan.');
  if (regressions.length) out.push('Investigate regressions before keeping the change · ' + regressions.join(', '));
  out.push('Observed session rates only. Release comparisons cannot establish cause.');
  // Present one experiment. An explicit --pin selects the general target instead.
  if (cp.next && mode !== '--pin') {
    out.push('Checkpoint · ' + checkpointKey(cp.next) + ' · decrease the blocked share');
    out.push(cp.next.kind === 'level'
      ? 'Review the first obstacle. Test one hint before changing the move limit.'
      : 'Check who can attempt the purchase. A hidden or disabled button can exclude players with too few resources. If everyone can try, compare the price with normal earnings and test one smaller price step, keeping rewards fixed.');
  } else {
    if (next.metric) out.push('Next target · ' + next.metric + ' · ' + TARGETS[next.metric][1]);
    out.push(ACTIONS[next.action]);
  }
  if (mode === '--pin' || mode === '--pin-checkpoint') {
    const plan = { format: 'loopcade-plan/1', game, days, version: r.current };
    if (mode === '--pin-checkpoint') {
      check(r.current && cp.next, 'No measured checkpoint to pin. Collect explicit outcomes for one level or upgrade.');
      Object.assign(plan, { metric: 'checkpoint', kind: cp.next.kind, id: cp.next.id });
    } else {
      check(r.current && next.metric && rows.get(next.metric).after?.total >= r.minimum_sessions,
        'No measurable next target to pin. Review the latest release and gather more data.');
      Object.assign(plan, { metric: next.metric, action: next.action });
    }
    try {
      mkdirSync('.loopcade', { recursive: true, mode: 0o700 });
      if (!lstatSync('.loopcade').isDirectory()) throw new Error();
      writeFileSync(PLAN, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    } catch { throw new Error('Cannot create ' + PLAN + '. Archive any existing plan before pinning a new one.'); }
    out.push('Pinned in ' + PLAN + '. After publication use --compare with a fresh report.');
  }
  console.log(out.join('\n'));
}
try { run(...process.argv.slice(2)); }
catch (error) { console.error(error.message); process.exitCode = 1; }
