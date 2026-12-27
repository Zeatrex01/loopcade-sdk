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
test('mobile advice never forces a plan or a report',t=>{
 const {run,dir,put}=project(t)
 for(const [tool,...args] of [['mobile-check','--if-mobile','--source-only'],['prepare'],['audit','--source-only']]){
  const r=run(tool,...args);assert.equal(r.status,0,r.stderr);assert.match(r.stderr,/Missing loopcade.mobile.json/)
 }
 assert.equal(run('mobile-check').status,2)
 const {probe,...menu}=JSON.parse(readFileSync('loopcade.mobile.json','utf8'))
 put('loopcade.mobile.json',menu)
 cpSync(join(dir,'public'),join(dir,'dist'),{recursive:true})
 writeFileSync(join(dir,'dist/index.html'),'<p>ready</p>')
 const result=run('prepare','--dist','dist')
 assert.equal(result.status,0,result.stderr)
 assert.match(result.stderr,/report is optional/)
 const review=run('mobile-check')
 assert.equal(review.status,2)
 assert.match(review.stderr,/No report/)
})
test('games with their own assets need no kit content plan',t=>{
 const {run}=project(t,'pc')
 assert.equal(run('mobile-check','--if-mobile').status,0)
 for(const [tool,...args] of [['prepare'],['audit','--source-only'],['content','optional']]){
  const r=run(tool,...args);assert.equal(r.status,0,r.stderr)
 }
})
test('target and mobile plan problems only warn while developing',t=>{
 const {run,put,dir}=project(t,'other')
 const manifest=join(dir,'public/loopcade.json')
 for(const state of ['invalid target','empty','broken','missing']){
  if(state==='empty')writeFileSync(manifest,'')
  if(state==='broken')writeFileSync(manifest,'{')
  if(state==='missing')rmSync(manifest)
  const prep=run('prepare')
  assert.equal(prep.status,0,prep.stderr)
  assert.match(prep.stderr,/Kit advice: set target/)
 }
 put('public/loopcade.json',{target:'mobile'});put('loopcade.mobile.json',{})
 const result=run('prepare')
 assert.equal(result.status,0)
 assert.match(result.stderr,/renderer/)
 assert.match(run('mobile-check','--source-only').stderr,/route home/)
})
test('empty advice cannot block the art compiler or hide a compilation error',t=>{
 const {run,dir}=project(t)
 cpSync('art',join(dir,'art'),{recursive:true})
 writeFileSync(join(dir,'loopcade.audit.json'),'')
 const r=run('prepare')
 assert.equal(r.status,0,r.stderr)
 assert.match(r.stderr,/loopcade.audit.json needs valid JSON/)
 assert.ok(JSON.parse(readFileSync(join(dir,'public/content/catalog.json'),'utf8')).frames.cat)
 writeFileSync(join(dir,'art/scene.json'),'[]')
 const broken=run('prepare')
 assert.notEqual(broken.status,0)
 assert.match(broken.stderr,/Empty scene/)
})
test('legacy opt-in tools leave existing projects alone',t=>{
 const {run,put}=project(t)
 put('package.json',{scripts:{dev:'vite'}})
 assert.equal(run('mobile-check','--if-mobile').status,0)
 assert.equal(run('content','optional').status,0)
 assert.equal(run('audit','--source-only').status,0)
})
test('decorative art can compile without an explanation or an exception',t=>{
 const {dir,run,put}=project(t)
 mkdirSync(join(dir,'art'))
 put('art/assets.json',{marker:{kind:'instance',shape:'box'}})
 put('art/scene.json',[{asset:'marker',at:[0,0,0]}])
 const result=run('prepare')
 assert.equal(result.status,0,result.stderr)
 assert.match(result.stderr,/consider flat artwork.*marker/)
 assert.equal(JSON.parse(readFileSync(join(dir,'public/content/catalog.json'),'utf8')).frames.marker.shape,'box')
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
test('source audit runs in a new project before the first build',t=>{
 const {dir,run}=project(t,'pc')
 assert.equal(run('content','init','2d').status,0)
 const fresh=run('audit','--source-only')
 assert.equal(fresh.status,0,fresh.stderr)
 assert.match(run('content','check').stderr,/Run npm run content:build/)
 assert.equal(run('content','build').status,0)
 assert.equal(run('audit','--source-only').status,0)
 rmSync(join(dir,'public/content/catalog.json'))
 assert.notEqual(run('audit','--source-only').status,0)
 rmSync(join(dir,'public/content'),{recursive:true})
 writeFileSync(join(dir,'art/scene.json'),'[]')
 assert.notEqual(run('audit','--source-only').status,0)
})
test('source audit names engine files that use the game',t=>{
 const {dir,run,put}=project(t)
 put('package.json',{})
 for(const sub of ['engine/core','game'])mkdirSync(join(dir,'src',sub),{recursive:true})
 const write=(file,text)=>writeFileSync(join(dir,'src',file),text)
 write('game/config.js','export const speed=1')
 const uses=text=>{
  write('engine/core/Loop.js',text)
  const r=run('audit','--source-only','--json');assert.equal(r.status,0,r.stderr)
  return JSON.parse(r.stdout).findings.filter(f=>f.id==='engine-uses-game').flatMap(f=>f.detail.uses)
 }
 for(const text of ["import {speed} from '../../game/config'","import {\n speed\n} from '../../game/config'","export * from '../../game/config'","import '../../game/config'",
  "const c=await import('../../game/config')","import {speed} from '@/game/config'","import type {A} from '/src/game/config'"])assert.deepEqual(uses(text),['game/config'],text)
 assert.deepEqual(uses("import {a} from '../../main'"),['main'])
 for(const text of ["import {a} from '../Game'","import {a} from '..'","import {a} from 'three'","import {a} from '../../metrics.js'","import {a} from '@/engine/Game'",
  "// import {speed} from '../../game/config'","/* import '../../game/config' */","export const url='https://a.b/game/config'"])assert.deepEqual(uses(text),[],text)
})
test('source audit explains layer problems and only fails in explicit strict mode',t=>{
 const {dir,run,put}=project(t)
 put('package.json',{})
 rmSync(join(dir,'src/main.js'))
 for(const sub of ['rules','art'])mkdirSync(join(dir,'src',sub))
 const write=(file,text)=>writeFileSync(join(dir,'src',file),text)
 const plan={layers:{rules:{files:['rules/','balance.js'],ban:['three','lib/']},art:{files:['art/'],uses:['rules']}},entry:{'main.js':3},owners:[{write:'\\bstate\\.money\\s*[-+]?=(?!=)',only:['rules/ledger.js']}]}
 const clean=()=>{
  put('loopcade.audit.json',plan)
  write('balance.js','export const price=2')
  write('rules/ledger.js',"import {price} from '../balance'\nexport const pay=state=>{state.money-=price}")
  write('art/house.js',"import {price} from '../balance.js'\nimport * as T from 'three'\nif(price===2)T.x()")
  write('main.js',"import './art/house.js'\nimport './rules/ledger.js'")
 }
 const found=()=>{const r=run('audit','--source-only','--json');return {status:r.status,ids:r.stdout?JSON.parse(r.stdout).findings.filter(f=>f.level==='review').map(f=>f.id+'@'+f.file):[],err:r.stderr}}
 clean();assert.deepEqual(found(),{status:0,ids:[],err:''})
 const breaks=[
  ['rules/ledger.js',"import '../art/house.js'",'layer@rules/ledger.js'],
  ['rules/ledger.js',"const a=await import('../art/house')",'layer@rules/ledger.js'],
  ['rules/ledger.js',"import * as T from 'three'",'layer@rules/ledger.js'],
  ['rules/ledger.js',"import * as T from 'three/addons/x.js'",'layer@rules/ledger.js'],
  ['rules/ledger.js',"import * as T from '../lib/three.min.js'",'layer@rules/ledger.js'],
  ['art/house.js',"import '../main.js'",'layer@art/house.js'],
  ['art/house.js','state.money=5','owner@art/house.js'],
  ['main.js','1\n2\n3\n4','entry-lines@main.js'],
  ['stray.js','export{}','layer-unknown@stray.js']]
 for(const [file,text,id] of breaks){
  clean();write(file,text);const r=found()
  const expected=text==="import '../main.js'"?[id,'cycle@art/house.js']:[id]
  assert.equal(r.status,0,text);assert.deepEqual(r.ids,expected,text)
  assert.equal(run('audit','--source-only','--strict').status,1,text)
  rmSync(join(dir,'src/stray.js'),{force:true})
 }
 clean();write('art/house.js',"// import '../main.js'\n/* state.money=5 */\nif(state.money==5)go()");assert.equal(found().status,0)
 clean();write('rules/ledger.js',"import '../art/house.js'");put('loopcade.audit.json',{...plan,exceptions:{'layer@rules/ledger.js':'Old code, moves with the shop.'}});assert.equal(found().status,0)
 put('loopcade.audit.json',{layers:{rules:{files:['rules/'],uses:['nothing']}}});assert.match(found().err,/unknown layer/)
 put('loopcade.audit.json',{});assert.equal(found().status,0)
})

test('cycle advice distinguishes type-only TS declarations from executable imports',t=>{
 const {dir,run}=project(t,'pc')
 const write=(file,text)=>writeFileSync(join(dir,'src',file),text)
 write('helper.ts',"import './entry'")
 const cycles=text=>{
  write('entry.ts',text)
  const r=run('audit','--source-only','--json')
  assert.equal(r.status,0,r.stderr)
  return JSON.parse(r.stdout).findings.filter(f=>f.id==='cycle')
 }
 for(const decl of ['import type { Item }','export type { Item }','import type Item','import type{Item}'])
  assert.equal(cycles(decl+" from './helper'").length,0)
 for(const decl of ['import { Item }','export { Item }','import type'])
  assert.equal(cycles(decl+" from './helper'").length,1)
})
