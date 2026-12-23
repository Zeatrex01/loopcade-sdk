export type ContentStream={sync(x:number,z:number):void;settle():Promise<void>;close():void;stats():{loaded:string[];pending:string[];queued:number;assets:{key:string;refs:number;ready:boolean}[];failures:string[]}}
export function assetPool(load:Function,dispose:Function):{acquire(key:string):{promise:Promise<unknown>;release():void};stats():unknown[]}
export function streamCells(catalog:object,adapter:object):ContentStream
export function openContent(url:string,adapter:object):Promise<ContentStream>
