import {mobileGraphics as graphics} from './graphics.js'

// For new games. Existing games may use their own views with the same routes.
// Hold simulation synchronously. A game adapter owns saves, audio and resets.
export function mountMenu(root,game){
 const doc=root.ownerDocument
 for(const name of ['apply','pause','start','resume','home','releaseInput']){
  if(typeof game[name]!=='function')throw Error('Missing adapter: '+name)
 }
 const events=new AbortController(), listener={signal:events.signal}
 const words={play:'Oyna',continue:'Devam et',back:'Geri',pause:'Duraklat',paused:'Mola',settings:'Ayarlar',
  menu:'Ana menü',graphics:'Grafik',audio:'Ses',music:'Müzik',effects:'Ses efektleri',haptic:'Titreşim',calm:'Hareketi azalt',
  reset:'Varsayılana dön',unsaved:'Ayarlar bu oturumda geçerli.',leave:'Bu turdan ayrıl?',yes:'Ayrıl',no:'Vazgeç',language:'Dil',again:'Tekrar oyna',result:'Bitti',best:'En iyi'}
 let labels,lang=game.lang
 let page='home',origin='home',temporary=false,outcome={}
 const defaults={graphics:'auto',audio:true,...(game.languages?{language:game.lang}:{}),...game.defaults}
 const prefs={...defaults}
 try{
  const old=game.read?.()||{}
  for(const key of Object.keys(defaults))if(typeof old[key]===typeof defaults[key])prefs[key]=old[key]
 }catch{temporary=true}
 prefs.graphics=graphics.normalize(prefs.graphics)
 // Optional language choice: labels may be a function of the chosen language.
 function translate(){
  if(game.languages){
   if(!game.languages.some(l=>l.id===prefs.language))prefs.language=defaults.language
   lang=prefs.language
  }
  labels={...words,...(typeof game.labels==='function'?game.labels(lang):game.labels)}
 }
 const apply=()=>{translate();game.apply({...prefs})}
 apply()
 function change(key,value){
  if(key) prefs[key]=value
  else Object.assign(prefs,defaults,game.languages?{language:prefs.language}:{})
  apply()
  try{temporary=game.save?.({...prefs})===false}catch{temporary=true}
  const warning=root.querySelector('[role=status]')
  if(warning)warning.hidden=!temporary
 }
 function to(next){page=next;draw()}
 function pause(){
  if(page!=='play')return
  game.releaseInput();game.pause();to('pause')
 }
 function back(){
  if(page==='settings'){game.releaseInput();if(origin==='home')game.resume();to(origin)}
  else if(page==='leave')to('pause')
  else if(page==='result'){game.home();to('home')}
  else if(page==='play')pause()
  else if(page==='pause'){game.releaseInput();game.resume();to('play')}
  else return false
  return true
 }
 // Call once when a round ends: {title, score, best, art}.
 function finish(result={}){
  if(page!=='play')return
  outcome=result;game.releaseInput();to('result')
 }
 function draw(){
  root.replaceChildren();root.dataset.route=page
  const node=(tag,text,parent=root)=>{
   const el=doc.createElement(tag);if(text)el.textContent=text;parent.append(el);return el
  }
  function button(action,fn,text=labels[action]){
   const el=node('button',text);el.type='button';el.dataset.action=action;el.onclick=fn;return el
  }
  function toggle(key){
   const box=node('input',null,node('label',labels[key]))
   box.type='checkbox';box.name=key;box.checked=prefs[key];box.onchange=()=>change(key,box.checked)
  }
  function choice(key,options,done){
   const select=node('select',null,node('label',labels[key]));select.name=key
   for(const [id,text] of options)node('option',text,select).value=id
   select.value=prefs[key]
   select.onchange=()=>{change(key,select.value);done?.()}
  }
  if(page==='play'){button('pause',pause);game.decorate?.(root,page,{});return}
  node('h2',page==='home'?game.title:page==='pause'?labels.paused:page==='result'?outcome.title||labels.result:labels[page])
  if(page==='home'||page==='pause'){
   if(page==='home')button('play',()=>{game.releaseInput();game.start();to('play')},game.hasSave?.()?labels.continue:labels.play)
   else{
    for(const key of game.quick||[])if(typeof defaults[key]==='boolean')toggle(key)
    button('continue',back)
   }
   button('settings',()=>{origin=page;game.releaseInput();if(page==='home')game.pause();to('settings')})
   if(page==='pause')button('menu',()=>to('leave'))
  }else if(page==='leave'){
   button('no',back);button('yes',()=>{game.home();to('home')})
  }else if(page==='result'){
   if(outcome.score!=null)node('output',String(outcome.score)).dataset.part='score'
   if(outcome.best!=null)node('p',labels.best+': '+outcome.best).dataset.part='best'
   const ready=performance.now()+600
   // A tap can begin during the guard and generate its click after the guard.
   let acceptedPress=false
   const again=button('again',e=>{
    if(e.detail>0&&!acceptedPress)return
    if(page!=='result'||!root.contains(again)||performance.now()<ready)return
    game.releaseInput();game.start();to('play')
   })
   again.onpointerdown=e=>{
    if(e.isPrimary)acceptedPress=e.button===0&&performance.now()>=ready
   }
   again.onpointercancel=e=>{if(e.isPrimary)acceptedPress=false}
   again.onkeydown=e=>{
    if((e.key==='Enter'||e.key===' ')&&(e.repeat||performance.now()<ready))e.preventDefault()
   }
   button('menu',back)
  }else{
   choice('graphics',graphics.ids.map(id=>[id,graphics.label(id,lang)]))
   if(game.languages)choice('language',game.languages.map(l=>[l.id,l.label]),()=>{draw();root.querySelector('[name=language]').focus({preventScroll:true})})
   for(const key of ['audio','music','effects','haptic','calm'])if(typeof defaults[key]==='boolean')toggle(key)
   node('p',labels.unsaved).setAttribute('role','status')
   root.lastChild.hidden=!temporary
   button('reset',()=>{change();draw()});button('back',back)
  }
  game.decorate?.(root,page,outcome)
  if(page!=='home')root.querySelector('h2[tabindex],button,select')?.focus({preventScroll:true})
 }
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)pause()},listener)
 doc.defaultView.addEventListener('pagehide',pause,listener)
 doc.addEventListener('keydown',e=>{if(!e.defaultPrevented&&e.key==='Escape'&&!e.repeat&&back())e.preventDefault()},listener)
 draw()
 return {pause,back,finish,syncPlaying(){if(page!=='play')to('play')},get route(){return page},destroy(){events.abort();root.replaceChildren();delete root.dataset.route}}
}
