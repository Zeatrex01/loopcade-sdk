import type {Adapter} from './menu.js'
export const layouts:readonly ['center','low']
interface Art {layout?:'center'|'low'; title:Node; hero:Node}
export interface LayoutOptions extends Art {
 icons?:{settings?:Node;pause?:Node}; profile?:Node; score?:Node; status?:Node
 extra?:{text:string;run():void}[]
}
export function withLayout<T extends Adapter>(game:T,options:LayoutOptions):T
export function mountIntro(root:HTMLElement,options:Art&{lang?:string;name?:string;labels?:{loading?:string;skip?:string}}):{
 opening(play:(parts:{title:HTMLElement;hero:HTMLElement;calm:boolean;signal:AbortSignal})=>Promise<unknown>):Promise<void>
 loading(options?:{tip?:string;marker?:Node}):void; progress(value:number):void; done():void
}
