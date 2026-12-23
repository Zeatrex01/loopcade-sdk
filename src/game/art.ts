type Frame={x:number,y:number,w:number,h:number,page:string}
let frames:Record<string,Frame>
const pages=new Map<string,HTMLImageElement>()
export async function loadArt(){
  const response=await fetch('./content/catalog.json')
  if(!response.ok)throw Error('Missing content catalog')
  const catalog=await response.json()
  frames=catalog.frames
  await Promise.all([...new Set(Object.values(frames).map(f=>f.page))].map(async page=>{
    const image=new Image()
    image.src='./content/'+catalog.files[page].file
    await image.decode()
    pages.set(page,image)
  }))
}
export function sprite(ctx:CanvasRenderingContext2D,key:string,x:number,y:number,w:number,h:number){
  const f=frames[key]
  ctx.drawImage(pages.get(f.page)!,f.x,f.y,f.w,f.h,x,y,w,h)
}
