// Optional screen layouts for mountMenu. They set position and size only.
// The game supplies title, hero, colors, font and shapes. See LAYOUTS.md.
const paths={
 settings:'<circle cx="12" cy="12" r="3.4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
 pause:'<path d="M8 5v14M16 5v14"/>'
}
export const layouts=Object.freeze(['center','low'])

function setup(root,{layout='center',title,hero}={}){
 if(!layouts.includes(layout))throw Error('Unknown layout: '+layout)
 // No default art on purpose: a shared picture would make games look alike.
 if(!hero||typeof hero.nodeType!=='number')throw Error('Layout needs the hero drawn for this game')
 if(!title||typeof title.nodeType!=='number')throw Error('Layout needs the title drawn for this game')
 root.dataset.layout=layout
 const doc=root.ownerDocument
 const box=(name,...children)=>{
  const el=doc.createElement('div');el.className='lc-'+name;el.append(...children.filter(Boolean));return el
 }
 return {box,doc}
}

// Wrap the adapter: mountMenu(root, withLayout(adapter, options))
export function withLayout(game,options){
 const {icons={},profile,score,status,extra=[]}=options
 function decorate(root,page,result){
  const {box,doc}=setup(root,options)
  const all=s=>[...root.querySelectorAll(s)], one=s=>root.querySelector(s)
  function icon(name){
   const el=one('[data-action='+name+']');if(!el)return
   el.setAttribute('aria-label',el.textContent);el.classList.add('lc-icon')
   if(icons[name])el.replaceChildren(icons[name])
   else el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+paths[name]+'</svg>'
   return el
  }
  if(page==='play'){
   root.append(box('screen',box('bar',icon('pause'),box('score',score),box('status',status))))
   return
  }
  const heading=one('h2')
  for(const el of all('[data-action=play],[data-action=continue],[data-action=again],[data-action=no]'))el.classList.add('lc-primary')
  if(page==='settings')one('[data-action=back]').classList.add('lc-primary')
  if(page==='home'){
   one('[data-action=play]').id='lc-play' // stable tap target for QA
   heading.setAttribute('aria-label',game.title);heading.replaceChildren(options.title)
   const more=extra.map(({text,run})=>{
    const el=doc.createElement('button');el.type='button';el.textContent=text;el.onclick=run;return el
   })
   root.append(box('screen',box('bar',icon('settings'),box('profile',profile)),heading,box('hero',options.hero),one('[data-action=play]'),box('more',...more)))
   return
  }
  heading.tabIndex=-1 // receives focus, so a screen reader starts at the heading
  const panel=box('panel',...root.childNodes)
  if(page==='settings'){ // switches first, lists after them
   const lists=[...panel.children].filter(el=>el.querySelector('select')).reverse(), last=[...panel.children].filter(el=>el.querySelector('input')).pop()
   last?.after(...lists)
   panel.append(panel.querySelector('[data-action=back]'),panel.querySelector('[data-action=reset]'))
  }
  if(page==='result'&&result.art)heading.after(box('award',result.art))
  root.append(box('screen',panel))
 }
 return Object.assign(Object.create(game),{decorate,quick:game.quick||['music','effects','audio']})
}

// Opening and loading use the same places as the home screen, so nothing jumps.
// Remove it with done() just before mountMenu(root, ...).
export function mountIntro(root,options){
 const {box,doc}=setup(root,options), {labels={}}=options
 root.lang=options.lang||'en'
 const words=/^tr(?:-|$)/i.test(root.lang)?{loading:'Yükleniyor',skip:'Atla',...labels}:{loading:'Loading',skip:'Skip',...labels}
 const heading=doc.createElement('h2');heading.setAttribute('aria-label',options.name||doc.title);heading.append(options.title)
 const hero=box('hero',options.hero), foot=box('foot'), screen=box('screen',box('bar'),heading,hero,foot)
 root.replaceChildren(screen);root.dataset.route='opening'
 let fill,bar,stop
 return {
  // play({title, hero, calm, signal}) animates the game's own parts and returns a promise.
  // A tap, a key or the skip button ends it. calm: the player asked for less motion.
  async opening(play){
   const end=new AbortController(), skip=doc.createElement('button')
   skip.type='button';skip.className='lc-skip';skip.dataset.action='skip';skip.textContent=words.skip
   screen.append(skip)
   const calm=doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches
   const skipped=new Promise(ok=>{
    stop=()=>{end.abort();ok()}
    root.addEventListener('click',stop,{signal:end.signal});doc.addEventListener('keydown',stop,{signal:end.signal})
   })
   try{await Promise.race([play({title:heading,hero,calm,signal:end.signal}),skipped])}
   catch(error){if(!end.signal.aborted)console.warn('Opening skipped',error)}
   finally{stop();skip.remove()}
  },
  loading({tip,marker}={}){
   root.dataset.route='loading'
   fill=doc.createElement('i');bar=box('progress',fill,box('marker',marker))
   for(const [k,v] of [['role','progressbar'],['aria-label',words.loading],['aria-valuemin',0],['aria-valuemax',100],['aria-valuenow',0]])bar.setAttribute(k,v)
   const line=doc.createElement('p');line.textContent=tip||words.loading
   foot.replaceChildren(bar,line)
  },
  // Real progress only, 0 to 1. Never run it on a timer.
  progress(value){
   if(!bar)return
   const n=Math.min(1,Math.max(0,Number(value)||0))
   bar.style.setProperty('--done',n);bar.setAttribute('aria-valuenow',Math.round(n*100))
  },
  done(){stop?.();root.replaceChildren();delete root.dataset.route}
 }
}
