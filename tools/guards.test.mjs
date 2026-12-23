import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,cpSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
function project(t,target='mobile'){
 const dir=mkdtempSync(join(tmpdir(),'lc-guard-'))
 t.after(()=>rmSync(dir,{force:true,recursive:true}))
 const put=(file,body)=>writeFileSync(join(dir,file),JSON.stringify(body))
 for(const sub of ['public','src'])mkdirSync(join(dir,sub))
 writeFileSync(join(dir,'src/main.js'),'export const answer=42')
 put('package.json',{loopcade:{template:12}})
 put('public/loopcade.json',{target})
 const run=(tool,...args)=>spawnSync(process.execPath,[resolve('tools/'+tool+'.mjs'),...args],{cwd:dir,encoding:'utf8',env:{...process.env,LOOPCADE_MOBILE:'0',LOOPCADE_CONTENT:'0'}})
 return {dir,run,put}
}
test('missing mobile plan is fatal even with --if-mobile',t=>{
 const {run}=project(t)
 for(const [tool,...args] of [['mobile-check','--if-mobile','--source-only'],['prepare'],['audit','--source-only']]){
  const r=run(tool,...args);assert.notEqual(r.status,0);assert.match(r.stderr,/Missing loopcade.mobile.json/)
 }
})
test('pc does not require mobile but cannot skip content',t=>{
 const {run}=project(t,'pc')
 assert.equal(run('mobile-check','--if-mobile').status,0)
 for(const [tool,...args] of [['prepare'],['audit','--source-only'],['content','optional']]){
  const r=run(tool,...args);assert.notEqual(r.status,0);assert.match(r.stderr,/Missing loopcade.content.json/)
 }
})
test('unknown target and malformed mobile plan fail closed',t=>{
 const {run,put}=project(t,'other')
 assert.notEqual(run('prepare').status,0)
 put('public/loopcade.json',{target:'mobile'});put('loopcade.mobile.json',{})
 assert.match(run('prepare').stderr,/route home/)
})
test('legacy opt-in tools leave existing projects alone',t=>{
 const {run,put}=project(t)
 put('package.json',{scripts:{dev:'vite'}})
 assert.equal(run('mobile-check','--if-mobile').status,0)
 assert.equal(run('content','optional').status,0)
 assert.equal(run('audit','--source-only').status,0)
})
for(const type of ['2d','arena','world'])test(type+' rejects changed, missing and stale content',t=>{
 const {dir,run}=project(t,'pc')
 const check=(...args)=>run('content',...args)
 assert.equal(check('init',type).status,0)
 assert.notEqual(check('init',type).status,0)
 assert.equal(check('build').status,0)
 assert.equal(check('check').status,0)
 cpSync(join(dir,'public'),join(dir,'dist'),{recursive:true})
 assert.equal(check('check','--dist','dist').status,0)
 rmSync(join(dir,'dist/content/page-markers.webp'))
 assert.notEqual(check('check','--dist','dist').status,0)
 const f=join(dir,'art/scene.json')
 writeFileSync(f,readFileSync(f,'utf8')+' ')
 assert.notEqual(check('check').status,0)
})
