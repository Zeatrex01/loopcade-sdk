// Trusted local player. Never import the site player, account, analytics or save clients.
(() => {
  let frame, state, started;
  const post = (type, data) => frame.contentWindow.postMessage({source:'loopcade-host',type,data}, '*');
  const measurement = m => {
    const fields = ['fps','p95Ms','frames','over33Ms','stalls'];
    if (!fields.every(k=>Number.isFinite(m?.[k]) && m[k]>=0 && m[k]<=60000) ||
        !Number.isInteger(m.frames) || m.frames<4 || m.frames>600 ||
        m.over33Ms>m.frames || m.stalls>m.over33Ms) return null;
    return Object.fromEntries(fields.map(k=>[k,m[k]]));
  };
  function reset() {
    frame?.remove();
    state = {ready:false, readyMs:null, inputs:0, errors:0, blocked:0, playing:false, ended:false, sample:null, callbacks:null, tap:null};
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
      if (type === 'frames' && state.inputs>0 && !state.ended) {
        state.callbacks = measurement(data?.browser);
        state.sample = measurement(data?.canvas);
      }
      return;
    }
    if (source !== 'loopcade-sdk') return;
    if (type === 'ready' && !state.ready) {
      state.ready = true;
      state.readyMs = Math.round(performance.now()-started);
      // Match the online host's first visit on a phone, including devices
      // that do not disclose memory. Do not persist hardware attributes.
      const modest = n => !Number.isFinite(n) || n<=4;
      const perf=modest(navigator.deviceMemory)||modest(navigator.hardwareConcurrency)?'low':'normal';
      post('welcome',{protocol:3,locale:'en',localeSource:'default',localeExplicit:false,perf,
        muted:false,features:['ping','request']});
      if (!data?.features?.includes?.('self_start')) { post('start'); post('resume'); }
    }
    if (type === 'error') state.errors++;
    if (type === 'gameplay') {
      if (state.playing && data?.on === false) state.ended = true;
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
