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

test('result protects replay for 600 ms and ignores held Enter',async t=>{
 const browser=await chromium.launch({executablePath:process.env.LOOPCADE_CHROME||undefined})
 t.after(()=>browser.close())
 const page=await browser.newPage()
 const out=await build({entryPoints:['integrations/mobile/menu.js'],globalName:'menu',bundle:true,write:false})
 await page.addScriptTag({content:out.outputFiles[0].text})
 await page.evaluate(()=>{
  window.now=0
  performance.now=()=>now
  const noop=()=>{}
  window.starts=0
  window.view=menu.mountMenu(document.body,{read:noop,save:noop,apply:noop,pause:noop,start:()=>starts++,resume:noop,home:noop,releaseInput:noop})
  document.querySelector('button').click()
  view.finish()
 })
 await page.keyboard.down('Enter')
 await page.evaluate(()=>{now=599;document.querySelector('button').click();now=600})
 await page.keyboard.down('Enter')
 await page.keyboard.up('Enter')
 assert.equal(await page.evaluate(()=>starts),1)
 await page.keyboard.press('Enter')
 assert.equal(await page.evaluate(()=>starts),2)
})
