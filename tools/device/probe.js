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

  // Only the local USB test page installs these wrappers. Count animation
  // callbacks separately. A browser tick need not contain a game draw.
  const painted = new Set();
  function observe(proto, names) {
    if (!proto) return;
    for (const name of names) {
      const original = proto[name];
      if (!original) continue;
      proto[name] = function(...args) {
        const value = original.apply(this, args);
        if (active && !paused) painted.add(this.canvas);
        return value;
      };
    }
  }
  let active = false, paused = false;
  observe(window.CanvasRenderingContext2D?.prototype,
    ['fill','stroke','fillRect','strokeRect','fillText','strokeText','drawImage','putImageData']);
  for (const type of [window.WebGLRenderingContext,window.WebGL2RenderingContext]) {
    observe(type?.prototype,['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']);
  }
  observe(window.ImageBitmapRenderingContext?.prototype, ['transferFromImageBitmap']);

  const clock = () => ({last:null, gaps:[]});
  const callbacks = clock();
  let draws = clock(), surface = null, next = 0;
  function add(sample, t) {
    if (sample.last !== null && t > sample.last) {
      sample.gaps.push(t - sample.last);
      if (sample.gaps.length > 600) sample.gaps.shift();
    }
    sample.last = t;
  }
  function reset() {
    painted.clear();
    draws.last = callbacks.last = null;
  }
  function stats(sample) {
    const gaps = sample.gaps;
    const n = gaps.length;
    if (n < 4) return null;
    const ms = gaps.reduce((a,b)=>a+b,0);
    if (ms < 1000) return null;
    const sorted = gaps.slice().sort((a,b)=>a-b);
    return {frames:n, fps:Math.round(10000*n/ms)/10, p95Ms:sorted[Math.ceil(n*.95)-1],
      over33Ms:sorted.filter(x=>x>1000/30).length, stalls:sorted.filter(x=>x>100).length};
  }

  // Select the largest visible drawn surface. Do not add draws on a small
  // overlay to the main game's frame rate. A marked game surface takes priority.
  function area(canvas) {
    if (!canvas?.isConnected || !canvas.width || !canvas.height ||
        canvas.checkVisibility?.({opacityProperty:true,visibilityProperty:true}) === false) return 0;
    const rect=canvas.getBoundingClientRect();
    const w=Math.min(innerWidth,rect.right)-Math.max(0,rect.left);
    const h=Math.min(innerHeight,rect.bottom)-Math.max(0,rect.top);
    return w > 0 && h > 0 ? (canvas.hasAttribute('data-loopcade-surface') ? Infinity : w*h) : 0;
  }
  function tick(t) {
    requestAnimationFrame(tick);
    if (!active || document.hidden || paused) { reset(); return; }
    add(callbacks,t);
    if (painted.size) {
      let size=area(surface);
      let main=size ? surface : null;
      // A software fallback can leave the WebGL canvas under the new
      // picture to retain pointer input. A full-size successor may take
      // over once the old readout has expired. Smaller HUDs and explicitly
      // marked game surfaces must never be confused with that replacement.
      const idle=surface && Number.isFinite(size) && !painted.has(surface) &&
        (draws.last===null || t-draws.last>=1500);
      for (const canvas of painted) {
        if (canvas===main) continue;
        const pixels=area(canvas);
        if (pixels>size || (idle && main===surface && pixels>0 && pixels===size)) {
          main=canvas;
          size=pixels;
        }
      }
      if (main!==surface) {
        surface=main;
        draws=clock();
      }
      if (main && painted.has(main)) add(draws,t);
      painted.clear();
    }
    if (t<next) return;
    next=t+500;
    const browser=stats(callbacks);
    if (!browser) return;
    // If drawing stopped, do not keep displaying an old FPS next to a live timer.
    const canvas = surface && draws.last !== null && t-draws.last < 1500 ? stats(draws) : null;
    emit('frames',{browser,canvas});
  }
  addEventListener('pointerdown', e => {
    if (!e.isTrusted) return;
    active = true;
    emit('tap',{x:e.clientX/innerWidth,y:e.clientY/innerHeight});
  }, true);
  addEventListener('message', e => {
    if (e.source !== parent || e.data?.source !== 'loopcade-host') return;
    if (e.data.type === 'pause') paused = true;
    else if (e.data.type === 'resume') paused = false;
    else return;
    reset();
  });
  document.addEventListener('visibilitychange', reset);
  requestAnimationFrame(tick);
})();
