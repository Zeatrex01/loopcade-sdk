import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function inspect(t,files) {
  const dir = mkdtempSync(join(tmpdir(),'lc-review-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  for (const [file,text] of Object.entries(files)) writeFileSync(join(dir,file),text);
  const tool = fileURLToPath(new URL('./architecture.mjs',import.meta.url));
  const child = spawnSync(process.execPath,[tool,'--src','.','--json'],{cwd:dir,encoding:'utf8'});
  assert.equal(child.status,0,child.stderr);
  assert.deepEqual(readdirSync(dir).sort(),Object.keys(files).sort());
  for (const [file,text] of Object.entries(files)) assert.equal(readFileSync(join(dir,file),'utf8'),text);
  assert.doesNotMatch(child.stdout,/PRIVATE_NOTE/);
  const result = JSON.parse(child.stdout);
  assert.equal(result.advisory,true);
  return result;
}

test('find a saved locale fallback without running game code or reading comments as code', t=>{
  const r = inspect(t,{
    'menu.ts':"throw Error('PRIVATE_NOTE');\nconst K = window.Loopcade; const prefs = K.load('opts',{}) || {};\nui.lang = prefs.lang || 'en';",
    'ok.js':"const state=Loopcade.load('s',{}); const lang=['tr','en'].includes(state.lang)?state.lang:'en'; function display(state){return state.lang || 'en'}",
    'guard.js':"try { JSON.parse(localStorage.getItem('s')) } catch {} // JSON.parse(localStorage.getItem('b'))",
    'legacy.js':"const M=window.Loopcade, a=M.load('s',{}), b=a && typeof a==='object'?a:{}; ui.lang=b.lang ?? 'en'"
  });
  assert.deepEqual(r.findings.map(f=>[f.id,f.file,f.line]),[['saved-language','legacy.js',1],['saved-language','menu.ts',3]]);
  assert.equal(r.gaps.length,0);
});

test('independent layout, host controls and manual checks',t=>{
  const r=inspect(t,{
    'custom.mjs':"const S=window.Loopcade; S.init(); S.on('pause',stop); JSON.parse(sessionStorage.getItem('s'));",
    'other.js':"Loopcade.on('resume',start)",
    'rules.js':'context.drawImage(image,0,0)'
  });
  assert.deepEqual(r.findings.map(f=>f.id),['stored-json','host-events','rules-drawing']);
  assert.deepEqual(r.findings[1].missing,['mute']);
  assert.ok(r.findings.every(f=>f.why && f.change && f.verify));
});

test('a bundle, syntax error or empty folder does not imply a pass',t=>{
  const report=inspect(t,{'app.js':'const bad = ;','game.min.js':'a()','scene.ts':'','big.js':'x'.repeat(530000)});
  assert.equal(report.files.length,0);
  assert.ok(report.gaps.length>=4);
  assert.ok(inspect(t,{}).gaps.length);
});
