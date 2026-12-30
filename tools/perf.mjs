// Local build and active-frame comparison. No network, no player IDs or raw frame logs.
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2);
const fail = message => { throw new Error(message); };
const flags = args.filter(a => a.startsWith('--'));
const dirs = args.filter(a => !a.startsWith('--'));
const dir = dirs[0] ?? 'dist';
const json = flags.includes('--json');
const print = value => console.log(JSON.stringify(value, null, json ? undefined : 2));
const natural = n => Number.isSafeInteger(n) && n >= 0;
function readSmall(file) {
  const s = lstatSync(file);
  if (!s.isFile() || s.size > 4096) fail('Invalid local performance file.');
  return JSON.parse(readFileSync(file,'utf8'));
}
function frames(value) {
  if (!value || !natural(value.frames) || value.frames < 60 || value.frames > 1200 ||
      ![value.p95Ms,value.fps].every(n=>Number.isFinite(n)&&n>0&&n<=60000) ||
      !natural(value.over33Ms) || value.over33Ms>value.frames) fail('Use 60 to 1200 active frame samples.');
  const {frames,fps,p95Ms,over33Ms} = value;
  const tail = frames - Math.ceil(frames * 0.95);
  if ((p95Ms > 1000 / 30) !== (over33Ms > tail)) fail('Frame report has inconsistent p95 and slow frame counts.');
  return {frames,fps,p95Ms,over33Ms};
}
function run() {
  if (dirs.length>1 || !['dist','dist-offline'].includes(dir) ||
      flags.some(f=>!['--pin','--compare','--frames','--json'].includes(f)) ||
      (flags.includes('--pin') && flags.includes('--compare'))) fail('Use perf [dist|dist-offline] [--frames] [--pin|--compare] [--json].');
  const child=spawnSync(process.execPath,[fileURLToPath(new URL('./budget.mjs',import.meta.url)),dir,'--json'],{encoding:'utf8'});
  const budget=JSON.parse(child.stdout || '{}');
  if (!budget.ok || child.status!==0) fail('Build budget failed. Run npm run budget -- '+dir+' first.');
  const {id,version,target,orientation,resolution} = JSON.parse(readFileSync(dir+'/loopcade.json','utf8'));
  const key=[id,dir,target,orientation,resolution.width,resolution.height].join('/');
  const folder='.loopcade', path=folder+'/perf-'+dir+'.json';
  if (existsSync(folder) && !lstatSync(folder).isDirectory()) fail('Expected a local .loopcade directory.');
  let sample=null, scenario=null, environment=null;
  if (flags.includes('--frames')) {
    const data=readSmall(folder+'/frames.json');
    if(data.format!=='loopcade-frames/1'||data.id!==id||data.version!==version||data.directory!==dir||
       typeof data.scenario!=='string'||!/^[a-z0-9-]{1,48}$/.test(data.scenario)) fail('Frame report does not match this game, build or scenario.');
    sample=frames(data.sample); scenario=data.scenario;
    // A short, non-identifying machine label keeps device and simulation comparisons separate.
    if (typeof data.environment==='string' && /^[a-z0-9-]{1,48}$/.test(data.environment)) environment=data.environment;
  }
  const current={format:'loopcade-perf/1',key,version,bytes:budget.bytes,shared_bytes:budget.shared_bytes,files:budget.files,scenario,environment,sample};
  const notes=[...budget.advice];
  if (!budget.fast_open) notes.push('Reduce the largest assets to approach the 5 MiB Fast Open goal.');
  if (!sample) notes.push('Frame times not measured. Use --frames with a local FrameSampler report.');
  else if (sample.p95Ms>1000/30) notes.push('p95 exceeds 33.3 ms. Profile the busiest scene before reducing visual quality.');
  const measurement={status:!sample?'not_run':!environment?'incomplete':sample.fps<30||sample.p95Ms>1000/30?'review':'observed',
    targetFps:30,scenario,environment,sustained:'not_run'};
  if (sample && !environment) notes.push('Legacy frame times lack a verified environment. Repeat in a named environment before interpreting any delta.');
  if (sample && sample.fps<30) notes.push('Below 30 FPS. Repeat the same active route and inspect slow periods.');
  if (budget.mobile_target?.status==='review') notes.push('Unpacked build exceeds the 5 MB mobile goal.');
  // ok describes the comparison command. Never infer a device pass from a valid package.
  const result={ok:true,current,measurement,mobile_target:budget.mobile_target,shared:budget.shared,notes,delta:null};
  if (flags.includes('--pin')) {
    if (!existsSync(folder)) mkdirSync(folder);
    if (existsSync(path)) fail('Baseline exists. Archive it before starting another comparison.');
    writeFileSync(path,JSON.stringify(current)+'\n',{flag:'wx',mode:0o600});
    result.pinned=true;
  }
  if (flags.includes('--compare')) {
    const before=readSmall(path);
    if (before.format!==current.format || before.key!==key || !natural(before.bytes)|| !natural(before.shared_bytes)|| !natural(before.files) ||
        typeof before.version!=='string'|| !/^\d+\.\d+\.\d+$/.test(before.version) || before.version===version)
      fail('Use a different version of the same game, target, resolution, orientation and output.');
    result.delta={previous:before.version,bytes:current.bytes-before.bytes,shared_bytes:current.shared_bytes-before.shared_bytes,files:current.files-before.files,p95Ms:null,fps:null,over33Ms:null};
    // Legacy reports can still display their numeric deltas. Their environment stays unverified.
    if (sample && (before.environment ?? null)===environment && before.sample && before.scenario===scenario && frames(before.sample).frames===sample.frames) {
      result.delta.p95Ms=sample.p95Ms-before.sample.p95Ms;
      result.delta.fps=sample.fps-before.sample.fps;
      result.delta.over33Ms=sample.over33Ms-before.sample.over33Ms;
      if (result.delta.p95Ms>0) notes.push('Higher p95. Repeat the same workload on the same device to confirm.');
    } else notes.push('No comparable frame samples. Only package changes can be compared.');
    if (result.delta.bytes>0) notes.push('Build grew. Inspect the largest files in the budget report.');
  }
  return result;
}
try {print(run());} catch (e) {
  const message=/^(Use |Baseline |Frame report |Build budget |Invalid local |Expected a local )/.test(e.message)?e.message:'Missing or unreadable local report. Check the build, baseline and sample files.';
  print({ok:false,error:message}); process.exitCode=1;
}
