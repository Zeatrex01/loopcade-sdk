// WebGL2, Three.js. Only opt in immutable geometry. Bounds are in object space.
// Keep a union of camera/light visibility when the renderer shares one list.
export function createVisibility(T) {
 const vp=new T.Matrix4(),lightVP=new T.Matrix4(),mvp=new T.Matrix4()
 const active=new T.Frustum(),light=new T.Frustum()
 const box=new T.Box3(),scratch=new T.Box3(),mat=new T.Matrix4()
 const sources=new WeakMap(),slices=new WeakMap()
 let shadow=false
 function begin(camera,sun=null){
  vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  shadow=!!sun
  if(shadow){
   sun.updateWorldMatrix(true,false);sun.target.updateWorldMatrix(true,false)
   sun.shadow.updateMatrices(sun)
   const c=sun.shadow.camera
   lightVP.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
  }
 }
 function local(matrix,casts){
  active.setFromProjectionMatrix(mvp.multiplyMatrices(vp,matrix))
  if(shadow&&casts)light.setFromProjectionMatrix(mvp.multiplyMatrices(lightVP,matrix))
 }
 function visible(bounds,casts){
  return active.intersectsBox(bounds)||(shadow&&casts&&light.intersectsBox(bounds))
 }
 // Fully dynamic, pre-batch. Axis-aligned world bounds conservatively include
 // rotation, bevels, non-uniform scale and off-camera shadow casters.
 function world(){active.setFromProjectionMatrix(vp);if(shadow)light.setFromProjectionMatrix(lightVP)}
 function object(geo,matrix,casts=true){
  if(!geo.boundingBox)geo.computeBoundingBox()
  return visible(box.copy(geo.boundingBox).applyMatrix4(matrix),casts)
 }
 function prepare(m,group=12){
  if(!Number.isInteger(group)||group<1)throw Error('Invalid cluster size')
  if(!m.isInstancedMesh||!m.instanceColor||!m.count||sources.has(m))return
  const geo=m.geometry
  if(!geo.boundingBox)geo.computeBoundingBox()
  if(!m.boundingSphere)m.computeBoundingSphere()
  const bins=[]
  for(let i=0;i<m.count;i+=group){
   const end=Math.min(m.count,i+group)
   box.makeEmpty()
   for(let j=i;j<end;j++){
    m.getMatrixAt(j,mat);box.union(scratch.copy(geo.boundingBox).applyMatrix4(mat))
   }
   bins.push({box:box.clone().expandByScalar(.002),i,end,on:true})
  }
  const data=[m.instanceMatrix,m.instanceColor].map(attr=>({attr,src:attr.array.slice()}))
  sources.set(m,{bins,data})
 }
 function compact(m){
  const cache=sources.get(m)
  if(!cache||!m.visible)return
  local(m.matrixWorld,m.castShadow)
  let dirty=false,n=0
  for(const part of cache.bins){
   const on=visible(part.box,m.castShadow)
   if(on!==part.on){dirty=true;part.on=on}
   if(on)n+=part.end-part.i
  }
  if(!dirty)return
  m.count=n
  if(!n)return
  for(const {attr,src} of cache.data){
   const k=attr.itemSize,a=attr.array
   let w=0
   for(const part of cache.bins)if(part.on){
    const end=part.end*k
    for(let i=part.i*k;i<end;i++)a[w++]=src[i]
   }
   attr.clearUpdateRanges();attr.addUpdateRange(0,w);attr.needsUpdate=true
  }
 }
 // Tighten only the two ends of an immutable index stream. No index uploads.
 function trim(m,group=384){
  const g=m.geometry
  if(!g.index||g.groups.length||!Number.isInteger(group)||group<3||group%3||g.index.count<group*2)return
  let bins=slices.get(g)
  if(!bins){
   if(g.drawRange.start!==0||g.drawRange.count!==Infinity)return
   const pos=g.attributes.position,pt=new T.Vector3()
   bins=[]
   for(let i=0;i<g.index.count;i+=group){
    box.makeEmpty()
    const end=Math.min(i+group,g.index.count)
    for(let j=i;j<end;j++)box.expandByPoint(pt.fromBufferAttribute(pos,g.index.getX(j)))
    bins.push({box:box.clone().expandByScalar(.002),i,end})
   }
   slices.set(g,bins)
  }
  local(m.matrixWorld,m.castShadow)
  let a=0,b=bins.length-1
  while(a<=b&&!visible(bins[a].box,m.castShadow))a++
  while(b>=a&&!visible(bins[b].box,m.castShadow))b--
  if(b<a)g.setDrawRange(0,0)
  else g.setDrawRange(bins[a].i,bins[b].end-bins[a].i)
 }
 return {begin,world,object,prepare,compact,trim}
}
