import {setTimeout as sleep} from 'node:timers/promises';
import {gesture} from './plan.mjs';

export function createSession({manifest, plan, open, target}) {
  const state = {status:'idle',model:'',game:manifest.title || manifest.id,scenario:plan.name,
    live:true,message:'Connect the Android phone by USB and open Chrome.',actions:[],rounds:[],frame:null,tap:null};
  const log = (text,kind='info') => {
    state.actions.push({at:Date.now(),text,kind});
    if (state.actions.length>100) state.actions.shift();
  };
  function status(value,message,kind) {
    state.status=value;
    state.message=message;
    log(message,kind);
  }
  let current;
  const active = ()=>!!current;
  const report = ()=>({
    format:'loopcade-device/1', game:{id:manifest.id,version:manifest.version},model:state.model,
    scenario:state.scenario,status:state.status,rounds:state.rounds,actions:state.actions
  });
  function stop(message='The test was stopped.') {
    const run=current;
    if (!run) return;
    run.stop=message;
    run.controller.abort();
    state.frame=state.tap=null;
    return run.done;
  }
  function manual() {
    if (!current || current.stop || !['agent','ready','finished'].includes(state.status) || current.handoff)
      throw Error('Wait for the phone to connect first.');
    current.handoff=true;
    current.controller.abort();
    state.frame=state.tap=null;
    status('connecting','The agent stopped. Preparing a new round.');
  }
  function start(live) {
    if (current) throw Error('Stop the current session before starting a new test.');
    Object.assign(state,{model:'',live,actions:[],rounds:[],tap:null,frame:null});
    status('connecting','Checking the USB connection.');
    const run={controller:new AbortController()};
    current=run;
    run.done=execute(run);
  }

  async function execute(run) {
    let device;
    try {
      device=await open(()=>{
        if (run.closing || run.stop) return;
        run.failure='Lost the connection to the phone or the test tab.';
        run.controller.abort();
      });
      run.controller.signal.throwIfAborted();
      state.model=device.model;
      const {send}=device;
      // HTTP allow-list also stops frame navigation to a different host, which CSP alone cannot do.
      device.on('Fetch.requestPaused',({requestId,request})=>{
        const allowed = request.method==='GET' && request.url.startsWith(target);
        if (!allowed) {
          log('An outside request was blocked.','warn');
          const last=state.rounds.at(-1);
          if (last) last.networkBlocks++;
        }
        const task=allowed ? send('Fetch.continueRequest',{requestId}) :
          send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});
        task.catch(()=>{});
      });
      await send('Fetch.enable',{patterns:[{urlPattern:'*'}]});
      await send('Page.bringToFront');
      const evaluate=async method=>{
        const {result,exceptionDetails}=await send('Runtime.evaluate',{
          expression:`location.href===${JSON.stringify(target)} && window.qa ? window.qa.${method}() : null`,
          returnByValue:true
        });
        if (exceptionDetails) throw Error('The local player did not respond.');
        return result?.value;
      };
      for (let i=0;!(await evaluate('read'));i++) {
        if (i>=50) throw Error('The local player could not open over USB.');
        await sleep(150,null,{signal:run.controller.signal});
      }
      const deadline=Date.now()+10*60*1000;
      let mode='agent';
      for (;;) {
        const {signal}=run.controller;
        try {
          signal.throwIfAborted();
          await play({mode,signal,evaluate,send,deadline});
        } catch (error) {
          if (!run.handoff || run.stop || run.failure || !signal.aborted) throw error;
        }
        if (!run.handoff || run.stop || run.failure) break;
        run.handoff=false;
        run.controller=new AbortController();
        mode='manual';
      }
    } catch (error) {
      if (!run.stop) run.failure ||= error.message || 'Device error.';
    } finally {
      run.closing=true;
      state.frame=state.tap=null;
      if (device) {
        try { await device.close(); }
        catch { run.failure='The USB session could not close. Unplug the phone.'; }
      }
      const last=state.rounds.at(-1);
      if (last && !last.result) last.result=run.failure?'Connection error':'Stopped';
      current=null;
      if (run.failure) status('error',run.failure,'error');
      else status('stopped',run.stop || 'The session ended.');
    }
  }

  async function play({mode,signal,evaluate,send,deadline}) {
    const agent=mode==='agent';
    const round={mode,start:Date.now(),seconds:0,inputs:0,fps:null,p95:null,errors:0,ready:false,
      live:state.live,result:'',networkBlocks:0,blocked:0,readyMs:null,sample:null,callbacks:null,frameSource:'canvas',ended:false};
    state.rounds.push(round);
    state.frame=state.tap=null;
    await evaluate('reset');
    signal.throwIfAborted();
    status(mode,agent?'The agent is waiting for the game.':'Your turn. Play one round on the phone.');
    let index=0,next=0,nextFrame=0,wasPlaying=false;
    try {
      for (;;) {
        signal.throwIfAborted();
        const view=await evaluate('read');
        signal.throwIfAborted();
        const now=Date.now();
        if (now>deadline) throw Error('The 10-minute local session ended.');
        if (!view || !view.visible || !view.w || !view.h) throw Error('Keep the test tab in front and start again.');
        if (!round.result) {
          round.seconds=Math.floor((now-round.start)/1000);
          if (!round.ready && view.ready) {
            round.ready=true;
            round.readyMs=view.readyMs;
            next=now+600;
            log('SDK ready · '+round.readyMs+' ms','ok');
          }
          if (!round.ready && round.seconds>=15) throw Error('The SDK did not report ready within 15 seconds.');
          if (view.inputs>round.inputs && view.tap) state.tap={...view.tap,at:now};
          if (view.errors>round.errors) log('The SDK reported a game error.','error');
          if (view.blocked>round.blocked) log('A local content rule blocked a resource.','warn');
          if (!wasPlaying && view.playing) { log('The game started.','ok'); wasPlaying=true; }
          Object.assign(round,{inputs:view.inputs,errors:view.errors,blocked:view.blocked});
          round.callbacks=view.callbacks ?? null;
          round.sample=view.sample ?? null;
          round.fps=view.sample?.fps ?? null;
          round.p95=view.sample ? Math.round(view.sample.p95Ms*10)/10 : null;
          if (view.ended || (agent && index===plan.steps.length && now>=next)) {
            round.ended=view.ended===true;
            round.result=view.ended ? 'End of round received' : 'Scenario finished, end of round not confirmed';
            if (!round.inputs) log('The game received no touch.','warn');
            status(agent?'ready':'finished',round.result,view.ended && !round.errors && round.inputs?'ok':'warn');
          } else if (agent && round.ready && now>=next) {
            const step=plan.steps[index++];
            state.message=step.label;
            log(step.label,'input');
            const coords=step.useTarget && view.target ? view.target : step.coords;
            state.tap={x:coords[0],y:coords[1],at:now};
            await gesture(send,coords,view,signal);
            next=Date.now()+step.wait;
          }
        }
        if (state.live && now>=nextFrame && !signal.aborted) {
          const scale=Math.min(1,720/(Math.max(view.w,view.h)*view.dpr));
          const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:52,
            clip:{x:0,y:0,width:view.w,height:view.h,scale},captureBeyondViewport:false});
          signal.throwIfAborted();
          if (data && data.length<1200000) state.frame='data:image/jpeg;base64,'+data;
          nextFrame=now+400;
        }
        await sleep(round.result?500:150,null,{signal});
      }
    } finally {
      if (!round.result && current?.handoff) round.result='Handed over to the player';
    }
  }
  return {state,report,active,stop,manual,start};
}
