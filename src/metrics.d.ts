interface Window {
  LoopcadeMetrics: {
    emit(name:string, fields?:Record<string, number | boolean>):boolean;
    frame(timestampMs:number):void;
    pause(value:boolean):void;
    connect(sink:((name:string, data:Record<string,number>)=>void)|null, consent?:boolean):boolean;
    read():{counts:Record<string,number>,active:string,duplicates:number,dropped:number,sample:null|{fps:number,medianMs:number,p95Ms:number,frames:number,over33Ms:number}};
  }
}
