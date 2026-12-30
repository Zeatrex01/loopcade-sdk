import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { activeFrames, judgeFps, judgeLanguage } from './quality-checks.mjs'
import { casualGraphics, mobileGraphics } from '../integrations/mobile/graphics.js'

test('two visible choices preserve old saved IDs and the original API',()=>{
 assert.deepEqual(casualGraphics.ids,['auto','eco'])
 for(const id of ['auto','high','balanced',null,'unknown']){
  assert.equal(casualGraphics.normalize(id),'auto')
  assert.equal(casualGraphics.label(id),'Standard')
  assert.equal(casualGraphics.label(id,'tr'),'Standart')
  assert.equal(casualGraphics.next(id),'eco')
 }
 assert.equal(casualGraphics.label('eco','tr-TR'),'Pil tasarrufu')
 assert.equal(casualGraphics.label('eco','en'),'Battery saver')
 assert.equal(casualGraphics.next('eco'),'auto')
 assert.equal(mobileGraphics.normalize('high'),'high')
 assert.equal(mobileGraphics.next('eco'),'balanced')
})

test('language evidence requires both locales, explicit EN first and a translated late TR menu',()=>{
 const tr=['Pati Kaç','Başla','Ayarlar'],en=['Pati Kaç','Play','Settings']
 const check=(first,late)=>judgeLanguage(tr,en,'Pati Kaç',{first,late,tr,en})
 assert.equal(check(en,tr).level,null)
 assert.equal(check(tr,tr).level,'error')
 assert.equal(check(en,en).level,'error')
 assert.equal(check([],tr).measured,false)
 assert.equal(judgeLanguage([],[]).measured,false)
 assert.equal(judgeLanguage(tr,[]).measured,false)
 assert.equal(judgeLanguage(tr,['Pati Kaç'],'Pati Kaç').measured,false)
 assert.equal(judgeLanguage(en,en,'Pati Kaç').level,'error')
})

test('active draws exclude the menu, score and inter-round idle time',()=>{
 const play=t=>({type:'gameplay',data:{on:true},t})
 const end=t=>({type:'gameplay',data:{on:false},t})
 assert.deepEqual(activeFrames([0,10,20,30,40,50,60,1000,1020],[play(25),end(55),play(1000)],5),[10,10,20])
 assert.deepEqual(activeFrames([10,20,null,5000,5020],[play(0)],0),[10,20])
 assert.deepEqual(activeFrames([10,20],[],0),[])
 assert.deepEqual(activeFrames([10,20],[play(0)],NaN),[])
})

test('a missing sample or a short session cannot verify sustained performance',()=>{
 for(const list of [null,[],Array(29).fill(10),Array(60).fill(Infinity)]){
  const r=judgeFps(list)
  assert.equal(r.measured,false)
  assert.equal(r.ok,false)
  assert.equal(r.fps,null)
 }
 const short=judgeFps(Array(60).fill(16),true)
 assert.equal(short.measured,true)
 assert.equal(short.floor.status,'incomplete')
 assert.equal(short.cpuSlowdown,4)
})

test('full 10 second windows expose repeated drops and preserve long hitches',()=>{
 const r=judgeFps([...Array(2000).fill(10),...Array(400).fill(50)])
 assert.equal(r.fps,60)
 assert.equal(r.floor.status,'repeated-drops')
 assert.equal(r.floor.windows.length,4)
 assert.equal(r.p95Ms,50)
 assert.equal(r.ok,false)
 const hitch=judgeFps([...Array(60).fill(16),1500])
 assert.equal(hitch.hitchesOver100Ms,1)
 assert.equal(hitch.durationMs,2460)
 assert.equal(hitch.floor.status,'review')
 assert.equal(judgeFps(Array(600).fill(1000/30)).floor.status,'observed')
})
import { mkdtempSync, readFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

test('decimal mobile budget warns before the independent Fast Open limit',t=>{
 const cwd=mkdtempSync(join(tmpdir(),'casual-budget-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 mkdirSync(join(cwd,'dist'))
 const manifest=Buffer.from(JSON.stringify({kit:JSON.parse(readFileSync('tools/loopcade-rules.json')).sdk,id:'orbit',title:'Orbit',version:'1.0.0',target:'mobile',orientation:'portrait',resolution:{width:360,height:640}}))
 writeFileSync(join(cwd,'dist','loopcade.json'),manifest)
 writeFileSync(join(cwd,'dist','index.html'),'x')
 const report=bytes=>{
  writeFileSync(join(cwd,'dist','cover.png'),Buffer.alloc(bytes-manifest.length-1))
  const raw=spawnSync(process.execPath,[resolve('tools/budget.mjs'),'dist','--json'],{cwd,encoding:'utf8'})
  assert.equal(raw.status,0,JSON.stringify(raw))
  return JSON.parse(raw.stdout)
 }
 assert.equal(report(5000000).mobile_target.status,'within-target')
 const over=report(5000001)
 assert.equal(over.fast_open,true)
 assert.equal(over.mobile_target.status,'review')
 assert.equal(over.mobile_target.excess_bytes,1)
 assert.equal(over.ok,true)
})
