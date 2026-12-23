// No network. Scan source separately from the exact shipped tree.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
const args=process.argv.slice(2)
const flag=k=>args.includes(k)
function opt(k,d){if(!flag(k))return d;const x=args[args.indexOf(k)+1];if(!x||x.startsWith('--'))throw Error('Missing value for '+k);return x}
const cfg=JSON.parse(fs.existsSync('loopcade.audit.json')?fs.readFileSync('loopcade.audit.json','utf8'):'{}')
const limits={lines:600,imports:16,inline:8192,js:900000,bitrate:192000,pixels:4096*4096,...cfg.limits}
for(const n of Object.values(limits))if(!Number.isFinite(n)||n<=0)throw Error('Invalid audit limit')
const src=opt('--src',cfg.source||'src'),out=opt('--dist',cfg.output||'dist')
const findings=[],audio=[],modules=[],videos=[],images=[],seen=new Map(),assets=[],refs=[],graph=new Map()
let bytes=0,jsBytes=0,inlineBytes=0,gzipCode=0
function warn(id,file,detail,hard=false){
 const reason=cfg.exceptions?.[id+'@'+file]
 const waived=typeof reason==='string'&&reason.trim().length>0
 findings.push({id,file,detail,level:waived?'accepted':hard?'error':'review',...(waived?{reason}:{})})
}
function walk(dir,prefix=''){
 const list=[]
 for(const entry of fs.readdirSync(path.join(dir,prefix),{withFileTypes:true})){
  const file=prefix+entry.name
  if(entry.isSymbolicLink()){warn('symlink',file,'not followed',true);continue}
  if(entry.isDirectory()){
   if(!['.git','node_modules','.loopcade'].includes(entry.name))list.push(...walk(dir,file+'/'))
   else if(dir===out)warn('tooling',file,'development directory',true)
  }else if(entry.isFile())list.push(file)
 }
 return list.sort()
}
function code(text,file,source){
 const blobs=[...text.matchAll(/[A-Za-z0-9+/]{512,}={0,2}/g)]
 const inline=blobs.reduce((a,m)=>a+m[0].length,0)
 if(!source)inlineBytes+=inline
 if(inline>=limits.inline)warn('embedded',file,{inline,source,blocks:blobs.length,signatures:[...new Set(blobs.map(m=>m[0].slice(0,4)))]})
 if(!source)return
 if(!/(?:^|\/)(?:three(?:\.[a-z]+)*\.[cm]?js|loop-visibility\.js)$/i.test(file)){
  const primitives=(text.match(/\b(?:box|obj|cyl|stroke|stripe|mark|solid|soft)\s*\(|\bnew\s+(?:\w+\.)?(?:Box|Cylinder|Cone|Sphere|Ring|Extrude)Geometry\s*\(/g)||[]).length
  const labels=/\b(?:arrow|chevrons?|wind rose|symbol|sticker|timetable|decal|lettering|painted|markings?|pictogram|signage)\b/i.test(text)
  if(primitives>=15||primitives>=3&&labels||/\.fillText\s*\(/.test(text)&&/CanvasTexture/.test(text))
   warn('art-source',file,{primitives,labels,action:'Check flat artwork and repeated props. Prefer authored sources and atlas pages. See CONTENT.md.'})
  const checks={
   foliage:/\b(?:leaf|leaves|canopy|foliage|maple|planeTree|tree|sprig)\b/i,
   uncullable:/\.frustumCulled\s*=\s*false\b/,
   shadow:/\.shadow(?:Map|\.mapSize)\b|\.castShadow\s*=\s*true\b/,
   alpha:/\b(?:alphaTest|transparent\s*:\s*true)\b/,
   instances:/\b(?:InstancedMesh|BatchedMesh)\b/
  }
  const signals=Object.entries(checks).filter(([,rx])=>rx.test(text)).map(([k])=>k)
  if(signals.includes('uncullable')||signals.includes('instances')||signals.includes('shadow')||signals.includes('foliage')&&/Geometry|Mesh|\bobj\(|\bbatch\(/.test(text))
   warn('scene-review',file,{signals,action:'Profile main and shadow views. See SCENES.md.'})
 }
 const lines=text.split(/\r?\n/).length
 const imports=[...text.matchAll(/(?:^|[;\n])\s*(?:import|export)\s+(?:[^;'"\n]*?\s*from\s*)?['"]([^'"]+)['"]/gm)].map(m=>m[1])
 const deps=[...new Set(imports)]
 modules.push({file,lines,imports:imports.length,deps})
 graph.set(file,deps.filter(x=>x.startsWith('.')).map(x=>path.posix.join(path.posix.dirname(file),x)))
 if(lines>limits.lines||imports.length>limits.imports)warn('responsibility',file,{lines,imports:imports.length})
 if(imports.length>deps.length)warn('repeated-import',file,imports.length-deps.length)
}
const sourceFiles=walk(src).filter(f=>/\.[cm]?[jt]sx?$/i.test(f)&&!/(^|\/)(vendor|lib)\/|\.min\.|\.d\.ts$/.test(f))
if(!sourceFiles.length)throw Error('No source modules. Set --src to the editable source tree.')
for(const file of sourceFiles)code(fs.readFileSync(path.join(src,file),'utf8'),file,true)
const visited=new Set(),stack=new Set()
function visit(f){
 if(stack.has(f))return warn('cycle',f,[...stack,f])
 if(visited.has(f))return
 stack.add(f);visited.add(f)
 for(const x of graph.get(f)||[]){
  const dep=[x,x+'.js',x+'.ts',x+'/index.js',x+'/index.ts'].find(t=>graph.has(t))
  if(dep)visit(dep)
 }
 stack.delete(f)
}
for(const f of graph.keys())visit(f)
if(!flag('--source-only')){
 const files=walk(out)
 if(!files.some(f=>/\.html?$/i.test(f)))throw Error('No web entry in '+out)
 for(const file of files){
  const full=path.join(out,file),buf=fs.readFileSync(full),size=buf.length
  bytes+=size
  const sum=createHash('sha256').update(buf).digest('hex')
  if(size>1024&&seen.has(sum))warn('duplicate',file,{copy:seen.get(sum),size},true)
  seen.set(sum,file)
  if(/\.(?:bak|zip|apk|aab|psd|blend|map|p8|jks|keystore)$|(^|\/)\.env(?:\.|$)/i.test(file))warn('development-file',file,size,true)
  if(/\.(js|mjs|cjs|css|html?|svg|webmanifest|json)$/i.test(file)){
   const text=buf.toString()
   if(!/runtime-assets\.json$/.test(file))refs.push(text)
   if(/\.(?:[cm]?js|html?)$/i.test(file)){
    code(text,file,false);jsBytes+=size;gzipCode+=gzipSync(buf).length
    if(size>limits.js)warn('entry-size',file,size)
   }
  }
  if(/\.(mp4|webm|m4v|mov|avi)$/i.test(file)){videos.push({file,size});warn('video',file,size,true)}
  if(/\.(mp3|oga|ogg|opus|aac|flac|wav|m4a|aiff|pcm|caf|mp4|webm|mov|png|jpg|jpeg|webp|avif)$/i.test(file)){
   assets.push(file)
   const image=/\.(png|jpe?g|webp|avif)$/i.test(file)
   let w=0,h=0
   if(image&&buf.length>=32){
    if(buf.toString('ascii',1,4)==='PNG'){w=buf.readUInt32BE(16);h=buf.readUInt32BE(20)}
    if(buf.toString('ascii',8,12)==='WEBP'){
     const kind=buf.toString('ascii',12,16)
     if(kind==='VP8X'){w=1+buf.readUIntLE(24,3);h=1+buf.readUIntLE(27,3)}
     if(kind==='VP8 '){w=buf.readUInt16LE(26)&16383;h=buf.readUInt16LE(28)&16383}
     if(kind==='VP8L'){w=1+(buf.readUInt32LE(21)&16383);h=1+((buf.readUInt32LE(21)>>>14)&16383)}
    }
    if(w&&h){images.push({file,size,pixels:w*h});if(w*h>limits.pixels)warn('texture',file,w*h);continue}
   }
   const probe=spawnSync('ffprobe',['-v','error','-protocol_whitelist','file','-format_whitelist','mov,mp3,wav,flac,ogg,matroska,webm,avi,aac,aiff,caf,image2,jpeg_pipe,png_pipe,webp_pipe','-show_entries','stream=codec_type,codec_name,bit_rate,sample_rate,channels,width,height','-of','json',path.resolve(full)],{encoding:'utf8',timeout:6000,env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}})
   if(probe.status!==0){warn('unverified-media',file,probe.error?.code||'unsupported or invalid');continue}
   const streams=JSON.parse(probe.stdout).streams||[]
   for(const st of streams){
    if(st.codec_type==='audio'){
     audio.push({file,size,...st})
     if(st.codec_name.startsWith('pcm_')||+st.bit_rate>limits.bitrate)warn('audio-budget',file,st,true)
    }else if(image){
     const pixels=st.width*st.height
     images.push({file,size,pixels})
     if(pixels>limits.pixels)warn('texture',file,pixels)
    }
   }
  }
 }
 const ref=refs.join('\n')
 for(const file of assets)if(!ref.includes(path.basename(file)))warn('check-dynamic-reference',file,'Check dynamic lookup before removing')
}
const totals={bytes,jsBytes,gzipCode,inlineBytes,modules:modules.length,videoBytes:videos.reduce((n,f)=>n+f.size,0)}
const baseline=opt('--baseline',null)
if(baseline){
 const old=JSON.parse(fs.readFileSync(baseline,'utf8')).totals
 for(const key of ['bytes','jsBytes','inlineBytes','videoBytes'])if(totals[key]>old[key])warn('growth',key,totals[key]-old[key],true)
}
const report={format:'loopcade-audit/1',totals,findings,modules,audio,videos,images}
const dest=opt('--report',null)
if(dest)fs.writeFileSync(dest,JSON.stringify(report,null,2)+'\n')
if(flag('--json'))console.log(JSON.stringify(report))
else {console.log('Loopcade audit',totals);for(const f of findings)if(f.level!=='accepted')console.log(f.level,f.id,f.file)}
if(findings.some(f=>f.level==='error'||(flag('--strict')&&f.level==='review')))process.exitCode=1
import {requirements} from './requirements.mjs'
const required=requirements()
if(required.mobile){
 const tool=new URL('./mobile-check.mjs',import.meta.url)
 const run=spawnSync(process.execPath,[(await import('node:url')).fileURLToPath(tool),'--source-only'],{encoding:'utf8'})
 if(run.status!==0){console.error(run.stderr||'Missing mobile tool');process.exitCode=1}
}

if(required.content){
 const tool=new URL('./content.mjs',import.meta.url)
 const run=spawnSync(process.execPath,[(await import('node:url')).fileURLToPath(tool),'check',...(!flag('--source-only')?['--dist',out]:[])],{encoding:'utf8'})
 if(run.status!==0){console.error(run.stderr||'Content check failed');process.exitCode=1}
}
