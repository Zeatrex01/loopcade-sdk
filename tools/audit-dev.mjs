// Use Vite's normal CLI and options. Checks are local and never touch the game.
import { spawn, spawnSync } from 'node:child_process'
import { watch, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js')
let timer
function schedule(){
 clearTimeout(timer)
 timer=setTimeout(()=>{
  const p=spawnSync(process.execPath,['tools/audit.mjs','--source-only'],{stdio:'inherit'})
  if(p.status!==0)console.error('Loopcade source audit failed. Resolve findings before handoff.')
 },400)
}
const watchers=[]
for(const dir of ['src','public','art'])if(existsSync(dir)){
 try{watchers.push(watch(dir,{recursive:true},schedule))}
 catch{console.warn('Watcher unavailable. Run npm run audit after edits.')}
}
watchers.push(watch('.',(_event,name)=>{if(/^loopcade[.](mobile|content)[.]json$/.test(name||''))schedule()}))
const server=spawn(process.execPath,[vite,...process.argv.slice(2)],{stdio:'inherit'})
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.kill(signal))
server.on('exit',(code,signal)=>{
 clearTimeout(timer)
 for(const w of watchers)w.close()
 process.exitCode=code??(signal==='SIGINT'?130:1)
})
