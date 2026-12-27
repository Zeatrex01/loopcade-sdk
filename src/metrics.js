// Portable, bounded and offline by default. Never sends inputs, text or player IDs.
(() => {
  const w = globalThis;
  if (w.LoopcadeMetrics) return;
  const rules = {
    game_ready: [], run_start:['level'], run_quit:[], run_end:['score'], flight_start:['n','course','power','kick'],
    flight_end:['meters','walls','perfect','coins','duration_ms'], first_kick:[], retry:[],
    duel_start:['titan'], duel_end:['won'], chest_open:['count'], gear_upgrade:['id','level','cost'],
    training_upgrade:['cost','level'], region_unlock:['level'], rewarded_ad_complete:['id'],
    game_error:['code'], performance_summary:['fps','frames','p95_ms','slow_frames']
  };
  const counts=Object.create(null), qa=w.__loopcadeQA === true, events=[];
  let active='', adapter=null, duplicates=0, last=null, n=0, dropped=0, paused=false, dirty=true, cache=null;
  const times = new Float64Array(240);
  function push(name,fields={}) {
    if (!Object.hasOwn(rules,name) || w.Loopcade?.run?.replaying) return false;
    const data={};
    for(const k of rules[name]){
      const x=fields?.[k];
      if(typeof x==='boolean') data[k]=Number(x);
      else if(Number.isFinite(x) && x>=0 && x<=2147483647) data[k]=Math.round(x);
    }
    counts[name]=(counts[name]||0)+1;
    if(qa){
      if(events.length<384) events.push({v:1,t:performance.now()/1000,kind:'event',data:{name,...data}});
      else dropped++;
    } else if(adapter) {
      try { Promise.resolve(adapter(name,{...data})).catch(()=>{}); } catch {}
    }
    return true;
  }
  function sample(){
    if (!dirty) return cache;
    const a=Array.from(times.subarray(0,Math.min(n,times.length))).sort((a,b)=>a-b);
    const mid=a.length>>1;
    dirty=false;
    return cache=a.length?{frames:a.length,fps:1000*a.length/a.reduce((a,b)=>a+b,0),
      medianMs:a.length%2?a[mid]:(a[mid-1]+a[mid])/2,p95Ms:a[Math.ceil(a.length*.95)-1],over33Ms:a.filter(ms=>ms>1000/30).length}:null;
  }
  function emit(name,fields) {
    if(!Object.hasOwn(rules,name) || w.Loopcade?.run?.replaying) return false;
    if(name==='game_ready'&&counts[name]){duplicates++;return false}
    if(name.endsWith('_start')){
      if(active){duplicates++;return false}
      active=name.split('_')[0]; last=null; n=0; dirty=true;
      if(name==='flight_start'){
        if(fields?.n===1&&!counts.first_kick) push('first_kick');
        if(counts.flight_start) push('retry');
      }
    }
    if(name.endsWith('_end')||name==='run_quit'){
      if(active!==name.split('_')[0]){duplicates++;return false}
      active=''; last=null;
      const a=sample();
      if(a?.frames>=60) push('performance_summary',{frames:a.frames,fps:a.fps,p95_ms:a.p95Ms,slow_frames:a.over33Ms});
    }
    return push(name,fields);
  }
  function frame(t) {
    if(!active||paused||w.document?.hidden||!Number.isFinite(t)){last=null;return}
    if(last!==null&&t>last){times[n++%times.length]=t-last;dirty=true}
    last=t;
  }
  const resetClock=()=>{last=null};
  w.document?.addEventListener('visibilitychange',resetClock);
  if(w.addEventListener){
    w.addEventListener('error',()=>push('game_error',{code:1}));
    w.addEventListener('unhandledrejection',()=>push('game_error',{code:2}));
    w.addEventListener('webglcontextlost',()=>push('game_error',{code:3}),true);
  }
  w.LoopcadeMetrics=Object.freeze({emit,frame,pause(value){paused=!!value;last=null},
    connect(fn,consent=false){adapter=!qa&&consent===true&&typeof fn==='function'?fn:null;return !!adapter},
    read(){return {counts:{...counts},active,duplicates,dropped,sample:sample()?{...sample()}:null,
      events:qa?JSON.parse(JSON.stringify(events)):[]}}
  });
})();
