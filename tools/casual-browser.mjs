// Reference-template regression. Adapt scene names before using this with a different game.
import { strict as assert } from 'node:assert'
import { mkdirSync, realpathSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from './qa.mjs'

const dir = process.argv[2] || 'dist'
assert(['dist','dist-offline'].includes(dir))
const server = serve(realpathSync(dir))
await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
const origin = 'http://127.0.0.1:' + server.address().port
const out = '.loopcade/casual-' + dir
mkdirSync(out,{recursive:true})
const errors=[]
let browser
try {
 browser=await chromium.launch({executablePath:process.env.LOOPCADE_CHROME||undefined})
 const context = await browser.newContext({locale:'tr-TR',hasTouch:true,isMobile:true,viewport:{width:390,height:844}})
 const p = await context.newPage()
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>errors.push(e.message))
 const at = route=>p.locator('.runner[data-route='+route+']').waitFor({state:'visible'})
 const act = name=>p.locator('[data-action='+name+']').tap()
 const audio=p.locator('[name=audio]'), lang=p.locator('[name=language]'), graphics=p.locator('[name=graphics]')
 const prefs = async () => p.evaluate(()=>window.Loopcade.load('display-v1',{}))
 async function snap(name){
  const outside=await p.locator('.runner').evaluate(root=>{
   const rects=[...root.querySelectorAll('button,select,input')].filter(b=>b.offsetWidth).map(b=>b.getBoundingClientRect())
   return rects.some((b,i)=>b.left<-.5||b.right>innerWidth+.5||b.top<-.5||b.bottom>innerHeight+.5||
    rects.slice(i+1).some(a=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>0&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>0))
  })
  assert.equal(outside,false,'Control clipping or overlap in '+name)
  await p.screenshot({path:out+'/'+name+'.png'})
 }
 const open = async (path='')=>{
  await p.goto(origin+'/'+path)
  await at('home')
  await act('settings')
  await at('settings')
 }
 await open()
 assert.equal(await lang.inputValue(),'en')
 assert.deepEqual(await graphics.locator('option').allTextContents(),['Standard','Battery saver'])
 await snap('settings-en')
 await graphics.selectOption('eco')
 await audio.uncheck()
 assert.equal((await prefs()).language,undefined)
 await lang.selectOption('tr')
 assert.deepEqual(await graphics.locator('option').allTextContents(),['Standart','Pil tasarrufu'])
 assert.equal(await p.locator('html').getAttribute('lang'),'tr')
 assert.deepEqual(await prefs(),{graphics:'eco',audio:false,language:'tr'})
 await p.reload();await at('home');await act('settings')
 assert.equal(await lang.inputValue(),'tr')
 assert.equal(await graphics.inputValue(),'eco')
 assert.equal(await audio.isChecked(),false)
 for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[800,1280],[1366,768]]){
  await p.setViewportSize({width,height})
  await snap('settings-tr-'+width)
 }
 await p.setViewportSize({width:390,height:844})
 await open('?lang=en')
 assert.equal(await lang.inputValue(),'en')
 assert.equal((await prefs()).language,'tr')
 await open()
 assert.equal(await lang.inputValue(),'tr')
 await lang.selectOption('en')
 await act('back');await at('home');await snap('home-en')
 const run = async mode=>{
  await p.locator('#game').tap()
  await at('play')
  await p.waitForFunction(()=>window.LoopcadeMetrics.read().sample?.frames>=32)
  const stats=await p.evaluate(()=>window.LoopcadeMetrics.read().sample)
  console.log(mode,stats)
  if(mode==='eco')assert(stats.fps<=32,'Battery saver unexpectedly exceeded the frame cap')
  await act('pause');await at('pause');await snap('pause-'+mode)
  await act('settings');await at('settings')
  await lang.selectOption('tr')
  assert.equal(await p.locator('h2').innerText(),'Ayarlar')
  await act('back');await at('pause')
  await act('continue');await at('play')
  await act('pause');await at('pause')
  await act('menu');await at('leave');await snap('leave-'+mode)
  await act('yes');await at('home')
 }
 await run('eco')
 await act('settings');await act('reset')
 assert.equal(await graphics.inputValue(),'auto')
 assert.equal(await lang.inputValue(),'tr')
 await act('back');await at('home')
 await run('auto')
 for(const old of ['high','balanced']){
  await p.evaluate(graphics=>window.Loopcade.save('display-v1',{graphics,audio:true,language:'en'}),old)
  await open()
  assert.equal(await graphics.inputValue(),'auto')
  assert.equal(await lang.inputValue(),'en')
 }
 // Same-origin test harness to keep this profile's game preferences between launches.
 // Production sandbox + CORS behavior is exercised separately by check:site.
 await p.route(origin+'/host',route=>route.fulfill({contentType:'text/html',body:
  '<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><iframe src="/" style="border:0;width:100vw;height:100vh"></iframe>'}))
 async function hosted(locale,explicit,expected){
  await p.goto(origin+'/host')
  const frame=p.frameLocator('iframe')
  const menu=frame.locator('.runner')
  await frame.locator('[data-action=settings]').tap()
  const send=()=>p.evaluate(data=>document.querySelector('iframe').contentWindow.postMessage({source:'loopcade-host',type:'welcome',data},location.origin),{locale,localeExplicit:explicit,perf:'low'})
  await send()
  await menu.evaluate(async root=>{
   for(let i=0;i<30&&!window.Loopcade.host.connected;i++)await new Promise(requestAnimationFrame)
   if(!window.Loopcade.host.connected)throw Error('no welcome')
  })
  assert.equal(await menu.getAttribute('lang'),expected)
  assert.equal(await menu.getAttribute('data-route'),'settings')
  assert.equal(await frame.locator('[name=language]').inputValue(),expected)
  const before=await menu.evaluate(()=>window.Loopcade.load('display-v1',{}))
  assert.equal(before.language,'tr')
  assert.equal(before.graphics,'eco')
  assert.equal(await frame.locator('[name=graphics]').inputValue(),'eco')
 }
 await p.evaluate(()=>window.Loopcade.save('display-v1',{graphics:'eco',audio:true,language:'tr'}))
 await hosted('en',false,'tr')
 await hosted('en',true,'en')
 await hosted('tr',true,'tr')
 assert.deepEqual(errors,[])
 console.log('Template screens, choices, restart, pause and legacy settings checked in simulated Chromium.',out)
} finally { await browser?.close();server.close() }
