// Trusted local player. Never import the site player, account, analytics or save clients.
(() => {
  let frame, state, started;
  const post = (type, data) => frame.contentWindow.postMessage({source:'loopcade-host',type,data}, '*');
  function reset() {
    frame?.remove();
    state = {ready:false, readyMs:null, inputs:0, errors:0, blocked:0, playing:false, ended:false, sample:null, tap:null};
    started = performance.now();
    frame = document.createElement('iframe');
    frame.sandbox = 'allow-scripts allow-pointer-lock';
    frame.allow = 'autoplay; fullscreen; gamepad';
    frame.src = 'game/index.html';
    document.body.append(frame);
  }
  addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow || !event.data) return;
    const { source, type, data } = event.data;
    if (source === 'loopcade-local') {
      if (type === 'profile') {
        if ([data?.first?.x,data?.first?.y].every(n=>Number.isFinite(n)&&n>=.01&&n<=.99))
          state.target=[data.first.x,data.first.y];
        if (data?.started === true) state.playing=true;
        if (data?.ended === true) state.ended=true;
      }
      if (type === 'blocked') state.blocked++;
      if (type === 'tap' && [data?.x,data?.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)) {
        state.inputs++;
        state.tap = {x:data.x,y:data.y};
      }
      if (type === 'frames' && [data?.fps,data?.p95Ms,data?.frames,data?.over33Ms].every(n=>Number.isFinite(n)&&n>=0&&n<=60000)) {
        const {fps,p95Ms,frames,over33Ms} = data;
        state.sample = {fps,p95Ms,frames,over33Ms};
      }
      return;
    }
    if (source !== 'loopcade-sdk') return;
    if (type === 'ready' && !state.ready) {
      state.ready = true;
      state.readyMs = Math.round(performance.now()-started);
      post('welcome',{protocol:3,locale:'tr',muted:false,features:['ping','request']});
      if (!data?.features?.includes?.('self_start')) { post('start'); post('resume'); }
    }
    if (type === 'error') state.errors++;
    if (type === 'gameplay') {
      // A pause or menu also stops gameplay. Only a run or the QA end event confirms a round.
      state.playing = data?.on === true;
    }
    if (type === 'run') state.ended = true;
    if (type === 'request') post('response',{id:data?.id,ok:false,error:{code:'E_UNSUPPORTED',message:'Local QA'}});
  });
  window.qa = {
    reset,
    read: () => ({...state, visible:!document.hidden, w:innerWidth, h:innerHeight, dpr:devicePixelRatio}),
    pause: () => post('pause'),
    resume: () => post('resume')
  };
})();
