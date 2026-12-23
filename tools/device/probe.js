// Installed in the sandboxed game document only. No keyboard, identifiers or saved input log.
(() => {
  // Must precede game and SDK initialization so consent cannot enable a production adapter.
  window.__loopcadeQA = true;
  const profile = JSON.parse(decodeURIComponent(document.currentScript.dataset.profile || 'null'));
  const emit = (type, data) => parent.postMessage({source:'loopcade-local',type,data}, '*');
  addEventListener('securitypolicyviolation', () => emit('blocked'));
  if (profile) {
    let first;
    const inspect = () => {
      const target = document.querySelector(profile.tap);
      const rect = target?.getBoundingClientRect();
      const metrics = window.LoopcadeMetrics?.read?.();
      const started = !!metrics?.counts?.[profile.begin];
      const ended = !!metrics?.counts?.[profile.end];
      if (rect?.width && rect.height && !first) {
        const x=rect.left+rect.width/2, y=rect.top+rect.height/2;
        if (target.contains(document.elementFromPoint(x,y))) first={x:x/innerWidth,y:y/innerHeight};
      }
      emit('profile',{first,started,ended});
      if (!ended) setTimeout(inspect,400);
    };
    addEventListener('DOMContentLoaded',inspect,{once:true});
  }
  const samples = [];
  let last = 0, active = false, next = 0, paused = false;
  addEventListener('pointerdown', e => {
    if (!e.isTrusted) return;
    active = true;
    emit('tap',{x:e.clientX/innerWidth,y:e.clientY/innerHeight});
  }, true);
  addEventListener('message', e => {
    if (e.source !== parent || e.data?.source !== 'loopcade-host') return;
    if (e.data.type === 'pause') paused = true;
    if (e.data.type === 'resume') paused = false;
    last = 0;
  });
  document.addEventListener('visibilitychange', () => { last = 0; });
  function tick(t) {
    requestAnimationFrame(tick);
    if (!active || document.hidden || paused) return;
    if (last && t > last) {
      samples.push(t-last);
      if (samples.length > 600) samples.shift();
    }
    last = t;
    if (samples.length < 60 || t < next) return;
    next = t+500;
    const sorted = samples.slice().sort((a,b) => a-b);
    const n = sorted.length;
    emit('frames', {frames:n, fps:Math.round(10000*n/sorted.reduce((a,b)=>a+b,0))/10,
      p95Ms:sorted[Math.ceil(n*.95)-1], over33Ms:sorted.filter(x=>x>1000/30).length});
  }
  requestAnimationFrame(tick);
})();
