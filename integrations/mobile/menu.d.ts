interface Preferences {graphics:string; audio:boolean; language?:string}
type Labels=Record<string,string>
export interface Result {title?:string; score?:string|number; best?:string|number; art?:Node}
export interface Adapter {
 title:string; lang?:string; labels?:Labels|((lang:string)=>Labels)
 languages?:{id:string;label:string}[]; defaults?:Record<string,string|boolean>
 quick?:string[]; decorate?(root:HTMLElement,page:string,result:Result):void
 hasSave?():boolean
 read():Preferences; save(p:Preferences,changed?:string):boolean; apply(p:Preferences):void
 releaseInput():void; pause():void; resume():void; start():void; home():void
}
export function mountMenu(root:HTMLElement,game:Adapter):{
 setLanguage(id:string):void; pause():void; back():boolean; finish(result?:Result):void; destroy():void; readonly route:string; syncPlaying():void; syncInactive():void
}
