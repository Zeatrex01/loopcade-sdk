import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,copyFileSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import {build} from 'esbuild'

test('2d selection builds in isolation and keeps exact ticks',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'kit-start-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const select=(...args)=>JSON.parse(execFileSync(process.execPath,['tools/modules.mjs',...args,'--json'])).modules
 assert.equal(select('auto','existing','mobile','web').length,0)
 for(const {files} of select('2d'))for(const {path} of files){
  mkdirSync(dirname(join(dir,path)),{recursive:true})
  copyFileSync(path,join(dir,path))
 }
 copyFileSync('tsconfig.json',join(dir,'tsconfig.json'))
 execFileSync(process.execPath,[join(process.cwd(),'node_modules/typescript/bin/tsc'),'--noEmit'],{cwd:dir,stdio:'inherit'})
 await build({absWorkingDir:dir,entryPoints:['src/engine/Game.ts'],bundle:true,write:false})
 const out=await build({absWorkingDir:dir,entryPoints:['src/engine/FixedStep.ts'],format:'esm',write:false})
 const {FixedStep}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].contents).toString('base64'))
 for(const hz of [60,120])for(const fps of [30,60,90,120,144]){
  const clock=new FixedStep(hz)
  let ticks=0
  for(const invalid of [NaN,Infinity,-1])clock.advance(invalid,()=>ticks++)
  for(let i=1;i<=fps*60;i++){
   clock.advance(1/fps,()=>ticks++)
   if(i%fps===0)assert.equal(ticks,i/fps*hz)
  }
 }
})

async function resultPage(t){
 const browser=await chromium.launch({executablePath:process.env.LOOPCADE_CHROME||undefined})
 t.after(()=>browser.close())
 const page=await browser.newPage({hasTouch:true})
 const out=await build({entryPoints:['integrations/mobile/menu.js'],globalName:'menu',bundle:true,write:false})
 await page.addScriptTag({content:out.outputFiles[0].text})
 await page.evaluate(()=>{
  window.now=0
  performance.now=()=>now
  const noop=()=>{}
  window.starts=0
  window.view=menu.mountMenu(document.body,{apply:noop,pause:noop,start:()=>starts++,resume:noop,home:noop,releaseInput:noop})
  document.querySelector('button').click()
  view.finish()
 })
 return page
}

test('result protects replay for 600 ms and ignores held Enter',async t=>{
 const page=await resultPage(t)
 await page.keyboard.down('Enter')
 await page.evaluate(()=>{now=599;document.querySelector('button').click();now=600})
 await page.keyboard.down('Enter')
 await page.keyboard.up('Enter')
 assert.equal(await page.evaluate(()=>starts),1)
 await page.keyboard.press('Enter')
 assert.equal(await page.evaluate(()=>starts),2)
})

test('holding Space through the result guard requires a fresh press',async t=>{
 const page=await resultPage(t)
 await page.keyboard.down('Space')
 await page.evaluate(()=>{now=600})
 await page.keyboard.up('Space')
 assert.equal(await page.evaluate(()=>starts),1)
 await page.keyboard.press('Space')
 assert.equal(await page.evaluate(()=>starts),2)
})

test('a held or canceled touch cannot leak into replay, a fresh tap works',async t=>{
 const page=await resultPage(t)
 const cdp=await page.context().newCDPSession(page)
 const again=page.locator('[data-action=again]')
 const {x,y}=await again.boundingBox()
 const touch=type=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchStart'?[{x:x+5,y:y+5}]:[]})
 await page.evaluate(()=>{now=599})
 await touch('touchStart')
 await page.evaluate(()=>{now=700})
 await touch('touchEnd')
 assert.equal(await page.evaluate(()=>starts),1)
 await touch('touchStart')
 await touch('touchCancel')
 await again.dispatchEvent('click',{detail:1})
 assert.equal(await page.evaluate(()=>starts),1)
 await again.tap()
 assert.equal(await page.evaluate(()=>starts),2)
})

test('menu preferences work in memory without read or save hooks',async t=>{
 const page=await resultPage(t)
 await page.locator('[data-action=menu]').click()
 await page.locator('[data-action=settings]').click()
 await page.locator('[name=audio]').uncheck()
 assert.equal(await page.locator('[role=status]').isVisible(),false)
 await page.locator('[data-action=back]').click()
 await page.locator('[data-action=settings]').click()
 assert.equal(await page.locator('[name=audio]').isChecked(),false)
})
