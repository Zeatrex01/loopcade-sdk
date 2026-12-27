// Explicit local review only. Parse source as data, without loading the game or its configuration.
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const advice = {
  'saved-language': [
    'A saved language can reach the selected language through a fallback. Check which values are allowed.',
    'Accept only supported language keys before looking up text. Keep the other settings.',
    'On a copy, try a valid language, an unknown string and a number. Open the menu and start a round each time.'
  ],
  'stored-json': [
    'JSON.parse reads browser storage directly outside a local try block.',
    'Check how the caller handles a truncated save. Recover to safe defaults without overwriting the original.',
    'Try an empty save and a half-written save, then reopen a valid older save.'
  ],
  'host-events': [
    'Some host event bindings are not visible in these files.',
    'Check the existing adapter first. Connect missing events there and keep menu pauses separate.',
    'Pause mid-input, mute and resume. Check for stuck movement, duplicate sounds and an unintended restart.'
  ],
  'rules-drawing': [
    'A rules or simulation module also calls the renderer.',
    'If changing graphics affects play, pass state or events to drawing code. Keep the current engine.',
    'Compare the same inputs and seed with drawing enabled and disabled. Check score and final state.'
  ],
  'shared-entry': [
    'One file handles input, drawing, platform calls and the frame loop.',
    'If changes are hard to isolate, start with one small boundary such as translating controls into actions. A small game can stay in one file.',
    'Repeat one round with the same controls and confirm that the old save still loads.'
  ]
};

function review(ts, file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  if (source.parseDiagnostics.length) throw Error('syntax');
  const roles = new Map(), events = new Set(), findings = new Map();
  const scopes = [new Map([['Loopcade','sdk']])];
  function binding(name) {
    for (let i=scopes.length-1;i>=0;i--) if (scopes[i].has(name)) return scopes[i].get(name);
  }
  const line = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const mark = (role,node) => { if (!roles.has(role)) roles.set(role,line(node)); };
  function suggest(id,node) {
    if (findings.has(id)) return;
    const [why,change,verify] = advice[id];
    findings.set(id,{id,file,line:line(node),why,change,verify});
  }
  const prop = node => ts.isPropertyAccessExpression(node) ? node.name.text : '';
  const isSdk = node => ts.isIdentifier(node) ? binding(node.text)==='sdk' :
    ts.isCallExpression(node) ? ts.isIdentifier(node.expression) && node.expression.text === 'sdk' :
    ts.isPropertyAccessExpression(node) && prop(node)==='Loopcade' &&
      ts.isIdentifier(node.expression) && ['window','globalThis'].includes(node.expression.text);
  const isStored = node => ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
    (prop(node.expression) === 'load' && isSdk(node.expression.expression) ||
      prop(node.expression) === 'getItem' && /^(window\.)?(local|session)Storage$/.test(node.expression.expression.getText(source)));
  function fromSave(node) {
    if (ts.isIdentifier(node)) return binding(node.text)==='stored';
    if (ts.isParenthesizedExpression(node)) return fromSave(node.expression);
    if (ts.isConditionalExpression(node)) return fromSave(node.whenTrue) || fromSave(node.whenFalse);
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind))
      return fromSave(node.left) || fromSave(node.right);
    return isStored(node);
  }
  function guarded(node) {
    for (let p=node.parent; p && !ts.isFunctionLike(p); p=p.parent)
      if (ts.isBlock(p) && ts.isTryStatement(p.parent) && p===p.parent.tryBlock && p.parent.catchClause) return true;
    return false;
  }
  function visit(node) {
    const scoped = ts.isBlock(node) || ts.isFunctionLike(node);
    if (scoped) scopes.push(new Map());
    if ((ts.isVariableDeclaration(node) || ts.isParameter(node)) && ts.isIdentifier(node.name)) {
      const init = node.initializer;
      const sdk = init && (isSdk(init) || (ts.isBinaryExpression(init) && isSdk(init.left)));
      scopes.at(-1).set(node.name.text, sdk ? 'sdk' : init && fromSave(init) ? 'stored' : 'other');
    }
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)
        && ts.isPropertyAccessExpression(node.left) && ['lang','locale','language'].includes(prop(node.left))
        && fromSave(node.left.expression)) suggest('saved-language',node);
    if (ts.isBinaryExpression(node) && node.operatorToken.kind===ts.SyntaxKind.EqualsToken &&
        /^on(pointer|mouse|touch|key|click)/.test(prop(node.left) || (ts.isIdentifier(node.left) ? node.left.text : '')))
      mark('input',node);
    if (ts.isCallExpression(node)) {
      const callee = node.expression, key = prop(callee);
      const arg = node.arguments[0];
      const literal = arg && ts.isStringLiteralLike(arg) ? arg.text : '';
      if (isStored(node)) mark('storage',node);
      if (key === 'parse' && callee.expression.getText(source)==='JSON' && arg && isStored(arg) && !guarded(node))
        suggest('stored-json',node);
      if (key && isSdk(callee.expression)) {
        mark('sdk',node);
        if (key==='save') mark('storage',node);
        if (key==='init') mark('host',node);
        if (key==='on' && ['pause','resume','mute'].includes(literal)) events.add(literal);
      }
      if (key==='requestAnimationFrame' || (ts.isIdentifier(callee) && callee.text==='requestAnimationFrame')) mark('frames',node);
      if ((key==='addEventListener' || (ts.isIdentifier(callee) && callee.text==='addEventListener')) &&
          /^(pointer|mouse|touch|key|click)/.test(literal)) mark('input',node);
      if (['fillRect','drawImage','fillText','drawArrays','drawElements'].includes(key)) {
        mark('drawing',node);
        if (/(^|\/)(rules|sim|simulation)(\.|\/)/i.test(file)) suggest('rules-drawing',node);
      }
    }
    ts.forEachChild(node,visit);
    if (scoped) scopes.pop();
  }
  visit(source);
  if (['input','drawing','frames','sdk'].every(key=>roles.has(key))) {
    suggest('shared-entry',source);
    findings.get('shared-entry').line = roles.get('frames');
  }
  return {file,roles:Object.fromEntries(roles),events:[...events],findings:[...findings.values()]};
}

const {values} = parseArgs({options:{src:{type:'string',default:'src'},json:{type:'boolean'}}});
const report = {format:'loopcade-architecture/1',advisory:true,files:[],findings:[],gaps:[]};
const gap = (file,reason) => { if (report.gaps.length<30) report.gaps.push({file,reason}); };
let remaining = 8*1024*1024, entries = 5000;
function scan(ts,dir,prefix='',depth=0) {
  const list = readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name));
  for (const entry of list) {
    if (--entries<0 || report.files.length>=300) return gap('.', 'Scan limit reached. Choose a smaller source folder.');
    const name = entry.name;
    if (name.startsWith('.') || ['node_modules','vendor','build','dist','coverage','out'].includes(name)) continue;
    const file = prefix + name, path = join(dir,name);
    if (/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(name)) { gap('.', 'Unsupported file name.'); continue; }
    if (entry.isSymbolicLink()) { gap(file,'Link skipped.'); continue; }
    if (entry.isDirectory()) {
      if (depth>=12) gap(file,'Folder depth limit.');
      else try { scan(ts,path,file+'/',depth+1); } catch { gap(file,'Unreadable folder.'); }
      continue;
    }
    if (!entry.isFile() || !/\.[cm]?[jt]sx?$/i.test(name) || /\.d\.ts$|^sdk-[\d.]+\.js$|^three(\.module)?\.js$/i.test(name)) continue;
    try {
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.size>Math.min(remaining,512*1024) || /\.min\./i.test(name)) {
        gap(file,'Large or minified file. Prefer editable source.'); continue;
      }
      remaining -= stat.size;
      const text = readFileSync(path,'utf8');
      if (!text.trim() || text.split('\n').some(line=>line.length>=8000)) { gap(file,'Empty or bundled file.'); continue; }
      const {findings,...info} = review(ts,file,text);
      report.files.push(info);
      report.findings.push(...findings);
    } catch { gap(file,'Could not read or parse this source file.'); }
  }
}

const ts = await import('typescript').then(m=>m.default).catch(()=>null);
if (!ts) gap('.', 'Install the Kit dependencies in the Kit folder with npm ci.');
else {
  try {
    if (lstatSync(values.src).isDirectory()) scan(ts,values.src);
    else gap('.','Choose a source directory without links.');
  } catch { gap('.','Cannot read the selected source folder.'); }
}
if (!report.files.length) gap('.', 'No readable JS or TS source. For a single HTML or compiled game, review its editable source manually.');
const host = report.files.find(f=>f.roles.host);
if (host) {
  const missing = ['pause','resume','mute'].filter(key=>!report.files.some(f=>f.events.includes(key)));
  if (missing.length) {
    const [why,change,verify] = advice['host-events'];
    report.findings.push({id:'host-events',file:host.file,line:host.roles.host,missing,why,change,verify});
  }
}
report.findings.sort((a,b)=>Object.keys(advice).indexOf(a.id)-Object.keys(advice).indexOf(b.id));
if (values.json) console.log(JSON.stringify(report));
else {
  console.log('Loopcade Architecture · local suggestions only ·',report.files.length,'files');
  for (const f of report.files) {
    const roles = Object.keys(f.roles);
    if (roles.length) console.log(f.file, '·', roles.join(', '));
  }
  for (const item of report.findings) {
    console.log('\n'+item.file+':'+item.line,item.why,item.missing?.join(', ') ?? '');
    console.log(item.change+' '+item.verify);
  }
  for (const {file,reason} of report.gaps) console.log(file,reason);
  console.log('No game was run. Try saves, pause, sound and frame timing on a copy. See STRUCTURE.md.');
}
