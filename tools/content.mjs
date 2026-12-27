// Local authoring/build tool. Only the output tree belongs in the game.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
const cmd=process.argv[2]||'check',root='art',plan='loopcade.content.json'
const read=f=>JSON.parse(fs.readFileSync(f,'utf8')),write=(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj,null,2)+'\n',{flag:'wx'})
const fail=m=>{throw Error(m)}, digest=data=>createHash('sha256').update(data).digest('hex')
const valid=(s)=>typeof s==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_./-]*$/.test(s)&&!s.includes('..')&&!s.includes('//')
const vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite)
const standard=type=>({type,output:'public/content',cellSize:64,radius:type==='world'?1:0,retain:type==='world'?2:0,parallel:2,limit:type==='world'?12:1,pageSize:1024,exceptions:{}})
if(cmd==='init'){
 const type=process.argv[3]
 if(!['2d','arena','world'].includes(type))fail('init 2d | arena | world')
 if(fs.existsSync(plan)||fs.existsSync(root))fail('Existing content: merge explicitly, no files overwritten')
 fs.mkdirSync(root+'/models',{recursive:true});fs.mkdirSync(root+'/sprites')
 fs.writeFileSync(root+'/sprites/direction.svg','<svg xmlns="http://www.w3.org/2000/svg" width="128" height="64"><path fill="white" d="M4 24H75V5L123 32L75 59V40H4Z"/></svg>')
 write(root+'/assets.json',{direction:{source:'sprites/direction.svg',page:'markers',kind:'flat'}})
 write(root+'/scene.json',[{asset:'direction',at:[0,0,0],size:[2,1]}])
 write(plan,standard(type))
 console.log('Editable starter created. Replace the sample and run content:build.');process.exit(0)
}
import {requirements} from './requirements.mjs'
const required=requirements()
if(cmd==='optional'&&!required.content)process.exit(0)
if(!required.defaults&&!fs.existsSync(plan))fail('Missing loopcade.content.json. See CONTENT.md')
if(!['check','build','optional'].includes(cmd))fail('Use init, build or check')
const cfg=required.defaults?standard('2d'):read(plan),out=cfg.output
if(required.defaults&&cmd==='build')console.warn('No loopcade.content.json. Using 2D defaults for the art folder.')
if((required.managed&&out!=='public/content')||!valid(out)||!out.endsWith('/content')||out.startsWith('art/'))fail('Use a dedicated relative output ending in /content')
const {cellSize,radius,retain,parallel,limit,pageSize,type}=cfg
if(!['2d','arena','world'].includes(type)||![cellSize,radius,retain,parallel,limit,pageSize].every(Number.isSafeInteger)||cellSize<=0||radius<0||retain<radius||retain>16||parallel<1||parallel>8||limit<1||limit>1089||pageSize<64||pageSize>4096)fail('Invalid content budget')
if(type==='world'&&(radius<1||limit<(2*radius+1)**2))fail('Missing neighbour coverage')
const inputs=[plan,root+'/assets.json',root+'/scene.json'],defs=read(inputs[1]),scene=read(inputs[2])
if(!Array.isArray(scene)||!scene.length)fail('Empty scene')
const files=Object.create(null),frames=Object.create(null),cells=Object.create(null),groups=new Map(),pages=new Map(),used=new Set()
const registry={version:1,type,cellSize,radius,retain,parallel,limit,cells,files,frames}
for(const item of scene){
 const id=item.asset
 if(!Object.hasOwn(defs,id)||!vec(item.at,3)||item.rotate&&!vec(item.rotate,3))fail('Unknown asset or transform: '+id)
 const def=defs[id]
 if(def.kind==='flat'&&(!vec(item.size,2)||item.size.some(v=>v<=0)))fail('Bad size: '+id)
 if(cmd==='build'&&!used.has(id)&&def.kind!=='flat'&&/arrow|chevron|logo|label|marker|sticker|paint|decal/i.test(id)&&
    !(typeof cfg.exceptions?.[id]==='string'&&cfg.exceptions[id].trim()))
  console.warn('Kit advice: consider flat artwork if '+id+' does not need depth.')
 used.add(id)
 const key=type==='world'?[Math.floor(item.at[0]/cellSize),Math.floor(item.at[2]/cellSize)].join(','):'0,0'
 if(!groups.has(key))groups.set(key,{needs:new Set(),items:[]})
 const g=groups.get(key);g.items.push(item)
 if(def.kind!=='instance')g.needs.add(def.kind==='flat'?'page-'+def.page:id)
}
for(const id of [...used].sort()){
 const d=defs[id]
 if(!valid(id)||id.includes('/')||id.startsWith('page-'))fail('Bad ID: '+id)
 if(d.kind==='instance'){
  if(!d.shape)fail('Missing instance shape: '+id)
  frames[id]={shape:d.shape};continue
 }
 if(!valid(d.source)||!fs.statSync(root+'/'+d.source).isFile())fail('Missing source: '+id)
 inputs.push(root+'/'+d.source)
 if(d.kind==='flat'){
  if(!valid(d.page)||d.page.includes('/')||!/\.(png|svg|webp|jpg)$/i.test(d.source))fail('Bad page: '+id)
  if(!pages.has(d.page))pages.set(d.page,[])
  pages.get(d.page).push(id)
 }else if(d.kind==='model'&&d.source.endsWith('.glb')){
  const b=fs.readFileSync(root+'/'+d.source)
  if(b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length)fail('Bad GLB '+id)
  const json=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)))
  if([...(json.images||[]),...(json.buffers||[])].some(v=>v.uri&&!v.uri.startsWith('data:')))fail('Use self-contained GLB '+id)
  files[id]={kind:'model',file:id+'.glb'}
 }else fail('Unknown asset format '+id)
}
const hash=createHash('sha256')
for(const p of [...new Set(inputs)].sort())hash.update(JSON.stringify([p,digest(p===plan&&required.defaults?JSON.stringify(cfg):fs.readFileSync(p))]))
registry.source=hash.digest('hex')
if(cmd==='build'){
 const output=new Map()
 for(const [id,d] of Object.entries(files))output.set(d.file,fs.readFileSync(root+'/'+defs[id].source))
 if(pages.size){
  const {default:sharp}=await import('sharp')
  const pad=4
  for(const [name,ids] of pages){
   const images=[]
   for(const id of ids){
    const image=sharp(root+'/'+defs[id].source,{limitInputPixels:pageSize**2})
    const {width:w,height:h}=await image.metadata()
    images.push({id,w,h,input:await image.ensureAlpha().extend({top:pad,bottom:pad,left:pad,right:pad,extendWith:'copy'}).png().toBuffer()})
   }
   let x=0,y=0,row=0,right=0;const layers=[]
   for(const {id,w,h,input} of images.sort((a,b)=>b.h-a.h||b.w-a.w)){
    const W=w+pad*2,H=h+pad*2
    if(x+W>pageSize){x=0;y+=row;row=0}
    if(W>pageSize||y+H>pageSize)fail('Split page '+name+' by lifetime or region')
    layers.push({input,left:x,top:y});frames[id]={page:'page-'+name,x:x+pad,y:y+pad,w,h}
    x+=W;right=Math.max(right,x);row=Math.max(row,H)
   }
   const width=right,height=y+row
   for(const id of ids)Object.assign(frames[id],{width,height})
   const file='page-'+name+'.webp'
   files['page-'+name]={kind:'atlas',file,width,height}
   output.set(file,await sharp({create:{width,height,channels:4,background:'#00000000'}}).composite(layers).webp({lossless:true}).toBuffer())
  }
 }
 for(const [key,g] of groups){
  const file='cell-'+key.replace(',','_')+'.json';cells[key]=file
  output.set(file,Buffer.from(JSON.stringify({needs:[...g.needs],items:g.items})))
 }
 registry.hashes=Object.fromEntries(Array.from(output,([name,b])=>[name,digest(b)]))
 output.set('catalog.json',Buffer.from(JSON.stringify(registry)))
 if(fs.existsSync(out)){
  if(!fs.existsSync(out+'/catalog.json'))fail('Output directory not owned by compiler')
  const prior=read(out+'/catalog.json')
  if(prior.version!==1||!prior.hashes)fail('Unknown output')
  for(const name of fs.readdirSync(out))if(name!=='catalog.json'&&(!Object.hasOwn(prior.hashes,name)||digest(fs.readFileSync(out+'/'+name))!==prior.hashes[name]))fail('Unmanaged or edited file '+name)
 }
 fs.mkdirSync(path.dirname(out),{recursive:true})
 const stage=fs.mkdtempSync(out+'-stage-')
 for(const [name,b] of output)fs.writeFileSync(stage+'/'+name,b)
 const old=stage+'-old'
 if(fs.existsSync(out))fs.renameSync(out,old)
 try{fs.renameSync(stage,out)}catch(e){if(fs.existsSync(old))fs.renameSync(old,out);throw e}
 if(fs.existsSync(old))fs.rmSync(old,{recursive:true})
}
if(!fs.existsSync(out+'/catalog.json')){
 // A new project has no compiled content yet. Its plan and sources were checked above.
 if(!process.argv.includes('--source-only')||fs.existsSync(out))fail('No compiled content in '+out+'. Run npm run content:build.')
 console.log('Content plan OK. Not compiled yet: npm run dev and npm run build do it.');process.exit(0)
}
const current=read(out+'/catalog.json')
if(process.argv.includes('--dist')){
 const dir=process.argv[process.argv.indexOf('--dist')+1]+'/content/'
 for(const file of ['catalog.json',...Object.keys(current.hashes)]){
  if(!valid(file)||file.includes('/')||!fs.readFileSync(out+'/'+file).equals(fs.readFileSync(dir+file)))fail('Missing or stale packaged content: '+file)
 }
}
if(current.version!==1||current.source!==registry.source||Object.keys(current.cells).length!==groups.size)fail('Stale content. Rebuild.')
for(const name of [...Object.values(current.cells),...Object.values(current.files).map(v=>v.file)]){
 if(!valid(name)||name.includes('/')||digest(fs.readFileSync(out+'/'+name))!==current.hashes[name])fail('Invalid output '+name)
}
console.log('Content OK',type,scene.length,'placements',groups.size,'cells',pages.size,'atlas pages',Object.keys(defs).length-used.size,'unused assets excluded')
