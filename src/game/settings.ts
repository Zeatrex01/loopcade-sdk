import {Game,sdk} from '../engine'
import {mountMenu} from '../../integrations/mobile/menu.js'
import '../../integrations/mobile/menu.css'
import './settings.css'
import {initialLanguage,language,setLanguage} from './i18n'
import {MenuScene} from './scenes/MenuScene'
import {PlayScene} from './scenes/PlayScene'

export function settings(game:Game){
 const root=document.createElement('div')
 root.className='lc-menu runner'
 document.body.append(root)
 const key='display-v1'
 const saved=sdk().load<{graphics:string;audio:boolean;language?:string}>(key,{graphics:'auto',audio:true})
 let chosen=language(saved?.language),manual=false
 const menu=mountMenu(root,{
   title:game.manifest.title,lang:initialLanguage(chosen),
   languages:[{id:'en',label:'English'},{id:'tr',label:'Türkçe'}],
   read:()=>({...saved,language:initialLanguage(chosen)}),
   save:(p,changed)=>{
     if(changed==='language'){chosen=language(p.language);manual=true}
     // A sound or graphics change must not turn an inferred language into a saved choice.
     return sdk().save(key,{graphics:p.graphics,audio:p.audio,...(chosen?{language:chosen}:{})})
   },
   apply:p=>{
     setLanguage(p.language)
     game.canvas.setAttribute('aria-label',p.language==='tr'?'Pati Kaç. Oynamak için dokun veya boşluk tuşuna bas.':'Pati Kaç. Tap or press Space to play.')
     game.preferences(p.graphics,p.audio)
   },
   releaseInput:()=>game.input.clear(),
   pause:()=>game.holdMenu(true),
   resume:()=>game.holdMenu(false),
   start:()=>game.go(new PlayScene()),
   home:()=>{
     if(game.run.active)game.run.quit()
     game.go(new MenuScene())
     game.holdMenu(false)
   }
 })
 sdk().on('welcome',()=>{if(!manual)menu.setLanguage(initialLanguage(chosen))})
 game.onScene=scene=>{
   root.hidden=game.run.replaying||!(scene instanceof PlayScene||scene instanceof MenuScene)
   if(root.hidden)menu.syncInactive()
   else if(scene instanceof PlayScene)menu.syncPlaying()
 }
 game.onInterrupt=()=>menu.pause()
}
