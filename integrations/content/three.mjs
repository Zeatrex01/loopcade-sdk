// Existing Three renderer and GLTFLoader are injected. No extra engine copy.
import {openContent} from './runtime.mjs'
import {planes} from './planes.mjs'
export function openWorld({T,scene,loader,clone,instances,url='content/catalog.json',onError}){
 function dispose(resource){
  if(resource.kind==='atlas'){resource.map.dispose();resource.material.dispose();return}
  const owned=new Set()
  resource.root.traverse(n=>{
   if(n.geometry)owned.add(n.geometry)
   if(n.skeleton)owned.add(n.skeleton)
   for(const m of Array.isArray(n.material)?n.material:[n.material]){
    if(!m)continue
    owned.add(m)
    for(const tex of Object.values(m))if(tex?.isTexture)owned.add(tex)
   }
  })
  for(const v of owned){v.dispose();if(v.isTexture)v.image?.close?.()}
 }
 async function decode(file,src,signal){
  const r=await fetch(src,{signal})
  if(!r.ok)throw Error('Asset HTTP '+r.status)
  if(file.kind==='model'){
   if(!loader)throw Error('Provide GLTFLoader for GLB assets')
   const gltf=await loader.parseAsync(await r.arrayBuffer(),'')
   let rigged=false;gltf.scene.traverse(n=>{if(n.isSkinnedMesh)rigged=true})
   if(rigged&&!clone){dispose({root:gltf.scene});throw Error('Provide SkeletonUtils.clone for skinned assets')}
   return {kind:'model',root:gltf.scene,rigged}
  }
  const srcURL=URL.createObjectURL(await r.blob()),img=new Image()
  try{img.src=srcURL;await img.decode()}finally{URL.revokeObjectURL(srcURL)}
  const map=new T.Texture(img);map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true
  const material=new T.MeshBasicMaterial({map,alphaTest:.45})
  return {kind:'atlas',map,material}
 }
 function unmount(state){
  state.group.removeFromParent()
  for(const fn of state.cleanup)fn()
 }
 function mount(items,assets,catalog,key){
  const group=new T.Group(),cleanup=[],pages=new Map(),solids=[]
  group.name='cell '+key
  try{
   for(const item of items){
    const frame=catalog.frames[item.asset]
    if(frame?.page){
     if(item.swatch)continue
     if(!pages.has(frame.page))pages.set(frame.page,[])
     pages.get(frame.page).push(item)
    }else if(frame?.shape)solids.push(item)
    else{
     const asset=assets.get(item.asset)
     const copy=asset.rigged?clone(asset.root):asset.root.clone()
     if(asset.rigged)copy.traverse(n=>{if(n.skeleton)cleanup.push(()=>n.skeleton.dispose())})
     const node=new T.Group();node.add(copy);node.position.fromArray(item.at)
     if(item.rotate)node.rotation.set(...item.rotate,'YXZ')
     if(item.scale)node.scale.fromArray(item.scale)
     group.add(node)
    }
   }
   for(const [id,rows] of pages){
    const geometry=planes(T,rows,catalog.frames)
    cleanup.push(()=>geometry.dispose())
    group.add(new T.Mesh(geometry,assets.get(id).material))
   }
   if(solids.length){
    if(!instances)throw Error('Provide a cell instance adapter for shared volumetric shapes')
    instances(solids,group,cleanup)
   }
   scene.add(group)
   return {group,cleanup}
  }catch(error){unmount({group,cleanup});throw error}
 }
 return openContent(url,{decode,dispose,mount,unmount,onError})
}
