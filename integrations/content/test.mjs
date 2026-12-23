import {strict as assert} from 'node:assert'
import {assetPool,streamCells} from './runtime.mjs'
import {drawFrame} from './planes.mjs'
let disposed=0,loads=0
const pool=assetPool(async k=>{loads++;return k},()=>disposed++)
const p=pool.acquire('a'),q=pool.acquire('a')
await Promise.all([p.promise,q.promise]);p.release();p.release();assert.equal(disposed,0)
q.release();assert.equal(disposed,1);assert.equal(loads,1)
const cfg={type:'world',cellSize:10,radius:1,retain:2,parallel:2,limit:9,files:{bank:{}},cells:{}}
for(let x=-8;x<=8;x++)cfg.cells[x+',0']=x
let open=0,peak=0,active=new Set(),bad=0,fail=false,err=0
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const s=streamCells(cfg,{read:async x=>{
 peak=Math.max(peak,++open);await wait(5);open--
 if(fail){fail=false;throw Error('expected')}
 return {needs:['bank','bank'],items:[x]}
},load:async()=>{loads++;return {}},dispose:()=>disposed++,onError:()=>err++,
mount:([x],assets,key)=>{if(!assets.get('bank')||active.has(key))bad++;active.add(key);return key},
unmount:key=>{if(!active.delete(key))bad++}})
s.sync(-.1,0);await s.settle()
assert.deepEqual([...active].sort(),['-1,0','-2,0','0,0'])
assert.equal(s.stats().assets[0].refs,3)
s.sync(1,0);await s.settle();assert.equal(active.size,4)
s.sync(70,0);s.sync(-70,0);s.sync(70,0);await s.settle()
assert.deepEqual([...active].sort(),['6,0','7,0','8,0'])
fail=true;s.sync(0,0);await s.settle();assert.equal(err,1)
s.sync(75,0);s.close();await s.settle()
assert.equal(s.stats().assets.length,0);assert.equal(active.size,0)
assert.equal(loads,disposed);assert.equal(bad,0);assert.equal(peak,2)
let late=0
const slow=assetPool(async()=>{await wait(6);return {}},()=>late++)
const lease=slow.acquire('far');lease.release();await lease.promise;assert.equal(late,1)
let args;drawFrame({drawImage:(...a)=>args=a},'image',{x:4,y:5,w:2,h:3},11,12,14,15)
assert.deepEqual(args,['image',4,5,2,3,11,12,14,15])
console.log('PASS: shared page lifetime, negative cells, retention, teleport, cancellation, bounded parallelism, failed request, disposal, 2D crop')
