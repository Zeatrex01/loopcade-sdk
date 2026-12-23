// Optional native/web host ports. Inject preconfigured Firebase functions, never credentials.
// A QA build cannot export events or enable remote overrides.
export function connectFirebase(metrics, {consent=false, logEvent, recordException}={}){
  if(!consent || typeof logEvent!=='function'){metrics.connect(null);return false}
  return metrics.connect((name,data)=>{
    if(name==='game_error' && typeof recordException==='function')
      return recordException(new Error('loopcade_game_error_'+(data.code||0)));
    return logEvent(name,data);
  },consent===true);
}
// Use only at a menu or before a new level. No mid-run fetch, money or entitlement overrides.
export function remoteTuning(readNumber, defaults, limits, {enabled=false,qa=false}={}){
  const result={...defaults};
  if(!enabled||qa||globalThis.__loopcadeQA===true||typeof readNumber!=='function')return result;
  for (const [key,range] of Object.entries(limits)){
    if(!Object.hasOwn(defaults,key)||!Array.isArray(range)||range.length!==2||!range.every(Number.isFinite))continue;
    try{
      const v=readNumber(key);
      if(Number.isFinite(v)&&v>=range[0]&&v<=range[1])result[key]=v;
    }catch{}
  }
  return result;
}
