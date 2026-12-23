// Host controls decoding and GPU cleanup. One lease per page/model per loaded cell.
export function assetPool(load, dispose) {
 const cache=new Map()
 function acquire(key){
  let item=cache.get(key)
  if(!item){
   const controller=new AbortController()
   item={controller,refs:0,ready:false}
   cache.set(key,item)
   item.promise=Promise.resolve().then(()=>load(key,controller.signal)).then(value=>{
    item.ready=true;item.value=value
    if(!item.refs)dispose(value,key)
    return value
   },error=>{if(cache.get(key)===item)cache.delete(key);throw error})
  }
  item.refs++
  let live=true
  return {promise:item.promise,release(){
   if(!live)return
   live=false
   if(--item.refs)return
   if(cache.get(key)===item)cache.delete(key)
   if(item.ready)dispose(item.value,key)
   else item.controller.abort()
  }}
 }
 return {acquire,stats:()=>Array.from(cache,([key,v])=>({key,refs:v.refs,ready:v.ready}))}
}

// Coordinates are X/Z or X/Y for a scrolling 2D world. sync() schedules, it never stalls the frame.
export function streamCells(catalog,{read,load,dispose,mount,unmount,onError=console.error}){
 const {cellSize:size,radius,retain,parallel,limit,cells}=catalog
 if(![size,radius,retain,parallel,limit].every(Number.isSafeInteger)||size<=0||radius<0||retain<radius||retain>16||parallel<1||parallel>8||limit<1||limit>1089)throw Error('Invalid streaming budget')
 const pool=assetPool(load,dispose), live=new Map(), pending=new Map(), failures=new Map()
 let queue=[],cx,cz,stopped=false,retryAt=Infinity
 const idle=[]
 function release(job){for(const token of job.leases.values())token.release();job.leases.clear()}
 function remove(key,job){live.delete(key);try{unmount(job.node,key)}finally{release(job)}}
 function pump(){
  while(!stopped&&queue.length&&pending.size<parallel){
   const key=queue.shift()
   if(live.has(key)||pending.has(key))continue
   const job={controller:new AbortController(),leases:new Map()}
   pending.set(key,job)
   run(key,job)
  }
  if(!queue.length&&!pending.size)idle.splice(0).forEach(fn=>fn())
 }
 async function run(key,job){
  const {signal}=job.controller
  try{
   const cell=await read(cells[key],signal)
   if(signal.aborted)return
   const assets=new Map()
   for(const id of cell.needs){
    if(!Object.hasOwn(catalog.files,id))throw Error('Unknown resource '+id)
    if(!job.leases.has(id))job.leases.set(id,pool.acquire(id))
   }
   await Promise.all(Array.from(job.leases,async ([id,t])=>assets.set(id,await t.promise)))
   if(signal.aborted)return
   job.node=mount(cell.items,assets,key)
   failures.delete(key);live.set(key,job)
  }catch(err){
   if(!signal.aborted){
    const until=Date.now()+2500
    failures.set(key,until);retryAt=Math.min(retryAt,until)
    onError(err,key)
   }
  }finally{
   if(!live.has(key))release(job)
   pending.delete(key)
   if(signal.aborted&&!stopped){const x=cx,z=cz;cx=undefined;sync(x*size,z*size)}
   else pump()
  }
 }
 function sync(x,z){
  if(stopped)return
  if(!Number.isFinite(x)||!Number.isFinite(z))throw Error('Invalid streaming origin')
  const single=catalog.type==="arena"||catalog.type==="2d"
  const nx=single?0:Math.floor(x/size),nz=single?0:Math.floor(z/size),now=Date.now()
  if(nx===cx&&nz===cz&&now<retryAt)return
  cx=nx;cz=nz;retryAt=Infinity
  const candidates=[]
  for(let i=-retain;i<=retain;i++)for(let j=-retain;j<=retain;j++){
   const key=(cx+i)+','+(cz+j)
   if(!Object.hasOwn(cells,key))continue
   const outer=Math.max(Math.abs(i),Math.abs(j))>radius
   if(outer&&!live.has(key))continue
   const until=failures.get(key)
   if(until>now){retryAt=Math.min(retryAt,until);continue}
   candidates.push({key,score:i*i+j*j+(outer?10000:0)})
  }
  const wanted=new Set(candidates.sort((a,b)=>a.score-b.score).slice(0,limit).map(v=>v.key))
  for(const [key,job] of live)if(!wanted.has(key))remove(key,job)
  for(const [key,job] of pending)if(!wanted.has(key)){job.controller.abort();release(job)}
  queue=[...wanted].filter(k=>!pending.has(k)&&!live.has(k))
  pump()
 }
 return {sync,settle:()=>pending.size||queue.length?new Promise(resolve=>idle.push(resolve)):Promise.resolve(),
  stats:()=>({loaded:[...live.keys()],pending:[...pending.keys()],queued:queue.length,assets:pool.stats(),failures:[...failures.keys()]}),
  close(){stopped=true;queue=[];for(const [key,job] of live)remove(key,job)
   for(const job of pending.values()){job.controller.abort();release(job)}failures.clear();pump()}}
}

export async function openContent(url,adapter){
 const base=new URL(url,document.baseURI)
 async function request(path,signal){
  const response=await fetch(new URL(path,base),{signal})
  if(!response.ok)throw Error('Content '+path+' HTTP '+response.status)
  return response
 }
 const catalog=await (await request(base)).json()
 return streamCells(catalog,{...adapter,
  read:async(file,signal)=>(await request(file,signal)).json(),
  load:(key,signal)=>adapter.decode(catalog.files[key],new URL(catalog.files[key].file,base),signal),
  mount:(items,assets,key)=>adapter.mount(items,assets,catalog,key)})
}
