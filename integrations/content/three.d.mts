import type {ContentStream} from './runtime.mjs'
export function openWorld(options:{T:object;scene:object;loader?:object;clone?:Function;instances?:Function;url?:string;onError?:Function}):Promise<ContentStream>
