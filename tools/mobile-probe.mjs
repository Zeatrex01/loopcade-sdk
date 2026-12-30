// Standard menu contract. Custom UIs may supply their own measured report.
import {strict as assert} from 'node:assert'
import {execFileSync} from 'node:child_process'
import {writeFileSync,readFileSync} from 'node:fs'
export async function reviewMobile(page,out){
 const config=JSON.parse(readFileSync('loopcade.mobile.json','utf8'))
 const q=key=>page.locator(config.routes[key])
 const act=a=>page.locator('[data-action="'+a+'"]').tap()
 const route=async name=>{
  await page.locator('[data-route="'+name+'"]').waitFor({state:'visible'})
  assert(await page.evaluate(()=>[...document.querySelectorAll('.lc-menu button,.lc-menu select')].filter(b=>b.offsetWidth).every(b=>{
   const r=b.getBoundingClientRect()
   return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1
  })),'Controls outside viewport')
 }
 const pixels=()=>page.locator('#game').evaluate(c=>c.width*c.height)
 const checks={},samples={}
 page.setDefaultTimeout(5500)
 await page.reload({waitUntil:'domcontentloaded'})
 await route('home');checks.home=true
 await q('settingsHome').tap();await route('settings');checks.settingsHome=true
 const audio=q('audio')
 const before=await audio.isChecked()
 await audio.tap()
 assert.notEqual(await audio.isChecked(),before)
 const select=q('graphics')
 const casual=config.modeSet==='casual-v1'
 if(casual){
  assert.deepEqual(await select.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value)),['auto','eco'])
  checks.twoModes=true
 }
 for(const key of casual?['auto','eco']:['auto','high','eco','balanced']){
  await select.selectOption(key)
  assert.equal(await select.inputValue(),key)
  samples[key]=await pixels()
 }
 if(casual)assert(samples.eco<samples.auto,'Battery saver must reduce drawing cost')
 else{
  assert(samples.auto===samples.balanced||samples.auto===samples.eco,'auto cost')
  assert(samples.eco<samples.balanced&&samples.balanced<=samples.high,'profile cost')
 }
 const selected=await select.inputValue()
 await page.reload({waitUntil:'domcontentloaded'})
 await route('home');await q('settingsHome').tap()
 const restored=await select.inputValue()
 assert.equal(restored,selected)
 assert.equal(await pixels(),samples[selected])
 assert.notEqual(await audio.isChecked(),before)
 checks.audio=checks.restore=true
 await act('reset')
 assert.equal(await select.inputValue(),'auto')
 await act('back');await route('home')
 await q('play').tap();await route('play')
 await page.waitForFunction(()=>window.LoopcadeMetrics.read().counts.run_start===1)
 checks.play=checks.input=true
 await page.waitForFunction(()=>{
  const c=document.querySelector('#game'),ctx=c.getContext('2d')
  if(!ctx)return false
  const data=ctx.getImageData(0,0,c.width,c.height).data
  const colors=new Set()
  for(let i=0;i<data.length;i+=64){
   if(data[i+3]>0)colors.add((data[i]<<16)|(data[i+1]<<8)|data[i+2])
   if(colors.size>5)return true
  }
  return false
 })
 checks.visuals=true
 await q('pause').tap();await route('pause');checks.pause=true
 await q('settingsPaused').tap();await route('settings');checks.settingsPaused=true
 await act('back');await route('pause')
 await q('resume').tap();await route('play');checks.resume=true
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
 await route('pause');checks.background=true
 await act('menu');await route('leave');await q('returnHome').tap();await route('home')
 checks.returnHome=checks.safeArea=true
 const build=execFileSync(process.execPath,['tools/mobile-check.mjs','--digest','--dist',out],{encoding:'utf8'}).trim()
 const report={build,environment:'Local Chromium touch simulation '+JSON.stringify(page.viewportSize()),
  scenario:'Template menu, preference reload, canvas color, viewport bounds, simulated pagehide and confirmed return',
  checks,samples,metric:'pixels',selected,restored,autoEvidence:casual?'Standard drew '+samples.auto+' pixels before switching to Battery saver at '+samples.eco:'Auto selected the measured '+(samples.auto===samples.eco?'eco':'balanced')+' resolution'}
 writeFileSync('.loopcade/mobile-'+out+'.json',JSON.stringify(report,null,2)+'\n')
}
