// Shared by the Kit page and the optional local report reader. No I/O.
export const count = n => Number.isSafeInteger(n) && n >= 0;
export const versionOf = v => typeof v === 'string' ? v.slice(0,30) : null;

// A local file may be partial or hand-edited. A headline cannot replace the
// measurements. Phone runs and unwritten scenarios are explicitly optional.
export function fullTest(report) {
  if (!report.tests || typeof report.tests !== 'object' || Array.isArray(report.tests) ||
      !['passed','failed','incomplete'].includes(report.result)) throw Error('invalid');
  const { size, site, play, scenarios, assets } = report.tests;
  const parts = [size, site, play, assets, scenarios];
  const checks = Array.isArray(site?.checks) ? site.checks : [];
  const failed = report.result === 'failed' || parts.some(p => p?.status === 'failed') ||
    checks.some(c => c?.level === 'error' && c.ok === false && !['C00','C99'].includes(c.id));
  const playMissing = !play || play.status === 'not_run' || (play.status === 'passed' && play.stage !== 'complete');
  const measured = count(report.package?.files) && report.package.files > 0 &&
    count(size?.bytes) && size.bytes > 0 && size.bytes === report.package.bytes &&
    checks.length > 0 && checks.every(c => typeof c?.ok === 'boolean') &&
    checks.some(c => c.ok && c.level === 'error') && !checks.some(c => !c.ok && ['C00','C99'].includes(c.id)) &&
    !playMissing && count(assets?.media) && count(assets?.models) &&
    ((scenarios?.optional === true && scenarios.status === 'not_run') ||
      (scenarios?.status === 'passed' && count(scenarios.total) && scenarios.total > 0 &&
       scenarios.passed === scenarios.total && !scenarios.failed?.length && !scenarios.unverified?.length));
  const passed = !failed && report.result === 'passed' && measured &&
    [size, site, play, assets].every(p => p?.status === 'passed');
  return { full:true, failed, passed, completed:passed || failed, playMissing,
    scenariosFailed:scenarios?.status === 'failed', assetsFailed:assets?.status === 'failed',
    version:versionOf(report.game?.version) };
}

export function frames(value) {
  const fail = message => { throw new Error(message); };
  if (!value || !count(value.frames) || value.frames < 60 || value.frames > 1200 ||
      ![value.p95Ms,value.fps].every(n=>Number.isFinite(n)&&n>0&&n<=60000) ||
      !count(value.over33Ms) || value.over33Ms>value.frames) fail('Use 60 to 1200 active frame samples.');
  const {frames,fps,p95Ms,over33Ms} = value;
  const tail = frames - Math.ceil(frames * 0.95);
  if ((p95Ms > 1000 / 30) !== (over33Ms > tail)) fail('Frame report has inconsistent p95 and slow frame counts.');
  // Optional: reports made before guide.20 have no median.
  const {medianMs} = value;
  if (medianMs!==undefined && !(Number.isFinite(medianMs)&&medianMs>0&&medianMs<=p95Ms)) fail('Frame report has an invalid median.');
  return {frames,fps,...(medianMs===undefined?{}:{medianMs}),p95Ms,over33Ms};
}
