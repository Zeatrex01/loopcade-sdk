// Exercise the portrait sample on a short landscape display. No orientation lock.
import {strict as assert} from 'node:assert'
import {mkdirSync, realpathSync, writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {serve} from './qa.mjs'

const dir=process.argv[2]||'dist'
assert(['dist','dist-offline'].includes(dir))
const out='.loopcade/casual-'+dir
mkdirSync(out,{recursive:true})
const server=serve(realpathSync(dir))
await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok))
const origin='http://127.0.0.1:'+server.address().port
const wide={width:568,height:320},portrait={width:320,height:568}
const errors=[],evidence={}
let browser
try{
 browser=await chromium.launch({executablePath:process.env.LOOPCADE_CHROME||undefined})
 const page=await browser.newPage({viewport:wide,hasTouch:true,isMobile:true,locale:'tr-TR'})
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(12000)
 await page.addInitScript(()=>{
   // Observe the actual drawn text in CSS pixels, including the active resolution scale.
   const proto=CanvasRenderingContext2D.prototype,fill=proto.fillText,clear=proto.fillRect
   window.labels=[]
   proto.fillRect=function(...args){
     if(this.canvas.id==='game'&&args[0]===0&&args[1]===0)window.labels=[]
     return clear.apply(this,args)
   }
   proto.fillText=function(value,x,y,...args){
     if(this.canvas.id==='game'){
       const m=this.getTransform(),c=this.canvas,ratio=c.clientWidth/c.width
       const width=this.measureText(value).width*m.a*ratio
       window.labels.push({value:String(value),x:(m.a*x+m.e)*ratio,y:(m.d*y+m.f)*c.clientHeight/c.height,
         width,px:Number(this.font.match(/([.\d]+)px/)[1])*m.a*ratio,opacity:this.globalAlpha})
     }
     return fill.call(this,value,x,y,...args)
   }
 })
 const state=scene=>page.waitForFunction(s=>window.devNotesContext?.().scene===s,scene)
 const find=text=>page.waitForFunction(t=>window.labels.some(l=>l.value===t),text)
 const read=()=>page.evaluate(()=>window.labels)
 const record=async (name,strings)=>{
   const rows=await read()
   evidence[name]=rows
   const settings=await page.evaluate(()=>document.querySelector('[data-action=settings]')?.getBoundingClientRect().toJSON())
   const bounds=rows.map(r=>({l:r.x-r.width/2,r:r.x+r.width/2,t:r.y-r.px*.58,b:r.y+r.px*.58}))
   const intersects=(a,b)=>a.r>b.l&&a.l<b.r&&a.t<b.b&&a.b>b.t
   for(const text of strings)assert(rows.some(r=>r.value.startsWith(text)),name+' '+text)
   for(const [i,b] of bounds.entries()){
     assert(rows[i].px>=12,name+' small '+rows[i].value)
     assert(b.l>=0&&b.r<=wide.width&&b.t>=0&&b.b<=wide.height,name+' clipped '+rows[i].value)
     assert(!bounds.slice(i+1).some(a=>intersects(a,b)),name+' overlap '+rows[i].value)
     if(settings)assert(!intersects(b,{l:settings.x,r:settings.x+settings.width,t:settings.y,b:settings.y+settings.height}))
   }
   await page.screenshot({path:out+'/'+name+'.png'})
 }
 for(const lang of ['en','tr']){
   const en=lang==='en',start=en?'Tap to start':'Başlamak için dokun',retry=en?'Tap to play again':'Tekrar için dokun'
   await page.goto(origin+'/?lang='+lang)
   await state('menu');await find(start)
   await record('wide-home-'+lang,['Pati Kaç',start,en?'Switch lanes':'Şerit değiştir',en?'Tap left':'Sola veya'])
   const target=async text=>(await read()).find(r=>r.value===text)
   const startAt=await target(start)
   assert(startAt.x>wide.width/2)
   await page.setViewportSize(portrait)
   await page.waitForFunction(t=>window.labels.some(r=>r.value===t&&Math.abs(r.x-160)<2),start)
   await page.setViewportSize(wide)
   await page.waitForFunction(t=>window.labels.some(r=>r.value===t&&r.x>300),start)
   // Seed the sample's first round like the Kit scenario runner. No changes to SDK or game code.
   await page.evaluate(()=>{const original=Math.random;Math.random=()=>{Math.random=original;return 10/4294967296}})
   await page.touchscreen.tap(startAt.x,startAt.y)
   await state('play')
   assert.equal(await page.evaluate(()=>window.devNotesContext().lane),1,'starting must not move the cat')
   await state('result')
   await find(retry)
   const locked=await target(retry)
   assert(locked.opacity<1,'retry is visibly locked')
   await page.touchscreen.tap(locked.x,locked.y)
   assert.equal(await page.evaluate(()=>window.devNotesContext().scene),'result')
   await page.waitForFunction(t=>window.labels.some(r=>r.value===t&&r.opacity===1),retry)
   await record('wide-result-'+lang,[en?'Caught!':'Yakalandın!',en?'Score:':'Skor:',en?'Best:':'Rekor:',retry])
   await page.touchscreen.tap(locked.x,locked.y)
   await state('play')
   assert.equal(await page.evaluate(()=>window.devNotesContext().lane),1)
 }
 await page.goto(origin+'/')
 await state('menu');await find('Tap to start')
 await page.evaluate(()=>postMessage({source:'loopcade-host',type:'welcome',data:{gate:true,locale:'en',localeSource:'link'}},location.origin))
 await page.waitForFunction(()=>window.Loopcade.host.gate&&window.labels.some(r=>r.value==='Pati Kaç')&&!window.labels.some(r=>r.value==='Tap to start'))
 await page.evaluate(()=>postMessage({source:'loopcade-host',type:'start',data:{}},location.origin))
 await state('play')
 assert.deepEqual(errors,[])
 writeFileSync(out+'/wide.json',JSON.stringify(evidence,null,2))
 console.log('EN/TR at 568×320, rotation, result lock, retry and single host start passed.',out)
}finally{await browser?.close();server.close()}
