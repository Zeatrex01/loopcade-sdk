// Optional mobile review of a specific build. Reports stay outside the game.
import {existsSync,readFileSync,readdirSync,lstatSync} from 'node:fs'
import {join,relative} from 'node:path'
import {createHash} from 'node:crypto'
const args=process.argv.slice(2)
const opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d
const file=opt('--config','loopcade.mobile.json')
const exists=existsSync(file)
import {requirements} from './requirements.mjs'
if(args.includes('--if-mobile')&&!requirements().mobile)process.exit(0)
const errors=[]
const check=(ok,msg)=>{if(!ok)errors.push(msg)}
const valid=v=>typeof v==='string'&&v.trim().length>3
const choices=['auto','eco','balanced','high']
function unavailable(message){
 console.warn('Mobile review not run. '+message)
 process.exit(args.includes('--if-mobile')?0:2)
}
const read=p=>{
 let data
 try{data=JSON.parse(readFileSync(p,'utf8'))}catch{unavailable(p+' needs valid JSON.')}
 if(!data||typeof data!=='object'||Array.isArray(data))unavailable(p+' needs a JSON object.')
 return data
}
const c=exists?read(file):{}
const out=opt('--dist',c.output||'dist')
function digest(){
 const hash=createHash('sha256')
 let n=0
 function walk(dir){
  for(const f of readdirSync(dir).sort()){
   const p=join(dir,f),s=lstatSync(p)
   if(s.isSymbolicLink())throw Error('Unexpected symlink '+p)
   if(s.isDirectory())walk(p)
   else if(s.isFile()){
    hash.update(JSON.stringify([relative(out,p).split('\\').join('/'),s.size])).update(readFileSync(p));n++
   }
  }
 }
 walk(out)
 if(!n)throw Error('Empty build '+out)
 return hash.digest('hex')
}
if(args.includes('--digest')){console.log(digest());process.exit(0)}
if(!exists)unavailable('Missing '+file+' (optional, see MOBILE.md).')
check(c.preferences===undefined||['session','persistent'].includes(c.preferences),'preferences must be session or persistent')
check(['2d','3d','hybrid'].includes(c.renderer),'renderer')
for(const k of ['home','play','pause','resume','returnHome','settingsHome','settingsPaused','audio','graphics']){
 check(typeof c.routes?.[k]==="string"&&c.routes[k].trim().length>0,'route '+k)
}
check(c.routes?.graphics!==c.routes?.audio,'separate graphics and audio controls')
for(const mode of choices)check(valid(c.profiles?.[mode]),'describe renderer path for '+mode)
check(Array.isArray(c.visuals)&&c.visuals.length>0,'visual review')
for(const v of Array.isArray(c.visuals)?c.visuals:[]){
 if(!v||typeof v!=='object'){errors.push('visuals needs a list of objects');continue}
 check(valid(v.asset)&&['atlas','decal','sprite','mesh','lod','batch','baked'].includes(v.method)&&valid(v.reason),'visual method and rationale for '+v.asset)
 if(['mesh','lod','batch'].includes(v.method))check(valid(v.alternative),'compare cheaper representation for '+v.asset)
}
if(args.includes('--source-only')&&args.includes('--dist')&&c.probe!=='menu-v1'&&!existsSync(c.report||'.loopcade/mobile.json'))
 console.warn('Custom menu not measured. A mobile report is optional.')
if(!args.includes('--source-only')){
 const report=opt('--report',c.report||(c.probe==='menu-v1'?'.loopcade/mobile-'+out+'.json':'.loopcade/mobile.json'))
 if(!existsSync(report)&&!errors.length)unavailable('No report at '+report+'. You can still play and build.')
 if(existsSync(report)){
  const r=read(report)
  check(r.build===digest(),'build changed, rerun QA')
  check(valid(r.environment)&&valid(r.scenario),'identify device/browser and repeatable scene')
  for(const name of ['home','play','pause','resume','returnHome','settingsHome','settingsPaused','audio','restore','background','safeArea','input','visuals']){
   check(r.checks?.[name]===true,'missing/failed '+name)
  }
  const values=choices.map(k=>r.samples?.[k])
  check(['pixels','triangles','drawCalls','particles','textureBytes','updatesPerSecond','frameCap'].includes(r.metric),'measured graphics metric')
  check(values.every(n=>Number.isFinite(n)&&n>=0)&&values[1]<values[2]&&values[2]<=values[3],'measure eco < balanced <= high in a workload that exercises the setting')
  const session=c.preferences==='session'
  if(session)check(r.checks?.sessionReset===true,'session preferences return to defaults on reload')
  check(choices.includes(r.restored)&&r.restored!=='auto'&&r.selected===r.restored,session?'manual preference after reopening settings':'manual preference after reload')
  check(valid(r.autoEvidence),'automatic adaptation or device selection evidence')
 }
}
if(errors.length){console.error('Mobile review incomplete\n- '+errors.join('\n- '));process.exitCode=1}
else console.log(args.includes('--source-only')?'Mobile plan OK':'Mobile evidence checked for '+out+' (review supplied test data separately)')
