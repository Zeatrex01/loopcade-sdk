// Inject only in local Playwright tests before page scripts.
(() => {
 const p=globalThis.WebGL2RenderingContext?.prototype
 if(!p||window.probe)return
 let row
 const reset=()=>row={draws:0,triangles:0,offscreen:0,upload:0}
 reset()
 const key=new WeakMap()
 function hook(method,observe){
  const raw=p[method]
  p[method]=function(...args){observe(this,...args);return raw.apply(this,args)}
 }
 hook('bindFramebuffer',(gl,t,fb)=>{if(t!==gl.READ_FRAMEBUFFER)key.set(gl,!!fb)})
 function count(gl,mode,n,k=1){
  row.draws++
  if(mode!==gl.TRIANGLES)return
  row.triangles+=n*k/3
  if(key.get(gl))row.offscreen+=n*k/3
 }
 hook('drawElements',(gl,m,n)=>count(gl,m,n))
 hook('drawArrays',(gl,m,i,n)=>count(gl,m,n))
 hook('drawElementsInstanced',(gl,m,n,t,o,k)=>count(gl,m,n,k))
 hook('drawArraysInstanced',(gl,m,i,n,k)=>count(gl,m,n,k))
 hook('bufferSubData',(gl,t,o,v,begin=0,len=0)=>{row.upload+=len?len*v.BYTES_PER_ELEMENT:v.byteLength-begin*(v.BYTES_PER_ELEMENT||1)})
 window.probe={reset,sample:()=>({...row})}
})()
