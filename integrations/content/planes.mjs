// One indexed geometry per page/material in a cell. XY faces +Z, XZ faces +Y.
// Use normal flipY=true for PNG/WebP textures in Three. Pivot is the frame centre.
export function planes(T,items,frames){
 const pos=[],uv=[],index=[],p=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler()
 for(const item of items){
  const i=pos.length/3,f=frames[item.asset], [x,y,z]=item.at,[w,h]=item.size
  q.setFromEuler(e.set(...(item.rotate||[-Math.PI/2,0,0]),'YXZ'))
  for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
   p.set((a-.5)*w,(b-.5)*h,0).applyQuaternion(q)
   pos.push(x+p.x,y+p.y,z+p.z)
   uv.push((f.x+.5+a*(f.w-1))/f.width,1-(f.y+.5+(1-b)*(f.h-1))/f.height)
  }
  index.push(i,i+1,i+2,i,i+2,i+3)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(index);geo.computeVertexNormals();geo.computeBoundingSphere()
 return geo
}

export function drawFrame(ctx,image,frame,x,y,w,h){
 ctx.drawImage(image,frame.x,frame.y,frame.w,frame.h,x,y,w,h)
}
