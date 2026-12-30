import {casualGraphics as graphics} from './graphics.js'

// For new games. Existing games may use their own views with the same routes.
// Hold simulation synchronously. A game adapter owns saves, audio and resets.
export function mountMenu(root,game){
 const doc=root.ownerDocument
 for(const name of ['read','save','apply','pause','start','resume','home','releaseInput']){
  if(typeof game[name]!=='function')throw Error('Missing adapter: '+name)
 }
 const events=new AbortController(), listener={signal:events.signal}
 const en={play:'Play',continue:'Resume',back:'Back',pause:'Pause',paused:'Paused',settings:'Settings',
  menu:'Home',graphics:'Graphics',audio:'Audio',music:'Music',effects:'Sound effects',haptic:'Vibration',calm:'Reduce motion',
  reset:'Reset settings',unsaved:'Settings apply to this session only.',leave:'Leave this round?',yes:'Leave',no:'Stay',
  language:'Language',again:'Play again',result:'Round over',best:'Best'}
 const tr={play:'Oyna',continue:'Devam et',back:'Geri',pause:'Duraklat',paused:'Mola',settings:'Ayarlar',
  menu:'Ana menü',graphics:'Grafik',audio:'Ses',music:'Müzik',effects:'Ses efektleri',haptic:'Titreşim',calm:'Hareketi azalt',
  reset:'Varsayılana dön',unsaved:'Ayarlar bu oturumda geçerli.',leave:'Bu turdan ayrıl?',yes:'Ayrıl',no:'Vazgeç',language:'Dil',again:'Tekrar oyna',result:'Bitti',best:'En iyi'}
 let labels,lang=game.lang||'en'
 let page='home',origin='home',temporary=false,outcome={}
 const defaults={graphics:'auto',audio:true,...(game.languages?{language:lang}:{}),...game.defaults}
 defaults.graphics=graphics.normalize(defaults.graphics)
 const prefs={...defaults}
 try{
  const old=game.read()||{}
  for(const key of Object.keys(defaults))if(typeof old[key]===typeof defaults[key])prefs[key]=old[key]
 }catch{temporary=true}
 prefs.graphics=graphics.normalize(prefs.graphics)
 // Optional language choice: labels may be a function of the chosen language.
 function translate(){
  if(game.languages){
   if(!game.languages.some(l=>l.id===prefs.language))prefs.language=defaults.language
   lang=prefs.language
  }
  root.lang=lang
  labels={...(/^tr(?:-|$)/i.test(lang)?tr:en),...(typeof game.labels==='function'?game.labels(lang):game.labels)}
 }
 const apply=()=>{translate();game.apply({...prefs})}
 apply()
 function change(key,value){
  if(key) prefs[key]=value
  else Object.assign(prefs,defaults,game.languages?{language:prefs.language}:{})
  apply()
  try{temporary=game.save({...prefs},key)===false}catch{temporary=true}
  const warning=root.querySelector('[role=status]')
  if(warning)warning.hidden=!temporary
 }
 // A late welcome can change the language without resuming a paused round.
 function setLanguage(id){
  if(!id||lang===id||game.languages&&!game.languages.some(l=>l.id===id))return
  const current=root.contains(doc.activeElement)?doc.activeElement:null
  const scroll=root.scrollTop
  if(game.languages)prefs.language=id
  lang=id;apply();draw()
  if(current){
   const match=Array.from(root.querySelectorAll('button,select,input')).find(el=>
    current.name?el.name===current.name:current.dataset.action&&el.dataset.action===current.dataset.action)
   match?.focus({preventScroll:true})
  }
  root.scrollTop=scroll
 }
 function to(next){page=next;root.scrollTop=0;draw()}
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
  if(page==='inactive')return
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
   button('again',()=>{game.releaseInput();game.start();to('play')})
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
  if(page!=='home'){
   const title=root.querySelector('h2')
   if(title){title.tabIndex=-1;title.focus({preventScroll:true})}
  }
 }
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)pause()},listener)
 doc.defaultView.addEventListener('pagehide',pause,listener)
 doc.addEventListener('keydown',e=>{if(!e.defaultPrevented&&e.key==='Escape'&&!e.repeat&&back())e.preventDefault()},listener)
 draw()
 return {pause,back,finish,setLanguage,
  // The game can render its own locked result. Hidden controls must not catch Escape or pagehide.
  syncInactive(){page='inactive';root.dataset.route=page;root.replaceChildren()},
  syncPlaying(){if(page!=='play')to('play')},get route(){return page},destroy(){events.abort();root.replaceChildren();delete root.dataset.route}}
}
