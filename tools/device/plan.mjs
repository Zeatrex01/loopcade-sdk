// Only the two optional test files can fall back. The game build and USB permissions stay strict.
export function optionalPlan(name, read, validate, warn = console.warn) {
  try {
    const raw = read(name);
    if (raw === undefined) return;
    return validate(JSON.parse(raw));
  } catch {
    warn('Kit advice: ' + name + ' is unreadable or does not match this build. Ignoring this file. See DEVICE.md.');
  }
}

// No scripts, URLs, selectors or commands from the game. Coordinates are fractions of the viewport.
export function scenarioFor(manifest, custom) {
  if (custom !== undefined) {
    const check = condition => { if (!condition) throw Error('device-qa.json is not valid. See the example in DEVICE.md.'); };
    check(custom?.id === manifest.id && custom.version === manifest.version && typeof custom.name === 'string' &&
      /^[a-z0-9-]{1,48}$/.test(custom.name) && Array.isArray(custom.steps) && custom.steps.length >= 1 && custom.steps.length <= 40);
    const steps = custom.steps.map(step => {
      const { tap, swipe, wait, label } = step || {};
      const coords = tap ?? swipe;
      check(typeof label === 'string' && label.trim() && label.length <= 70);
      check((tap !== undefined) !== (swipe !== undefined));
      check(Array.isArray(coords) && coords.length === (tap ? 2 : 4) &&
        coords.every(n => Number.isFinite(n) && n >= .01 && n <= .99));
      check(Number.isInteger(wait) && wait >= 150 && wait <= 5000);
      return {label,coords,wait};
    });
    return {name:custom.name,steps};
  }
  const controls = JSON.stringify(manifest.controls || []).toLowerCase();
  const drag = /swipe|drag|slide|kayd|s\u00fcr\u00fckle/.test(controls);
  const steps = [{label:'First tap',coords:[.5,.5],wait:900}];
  for (let i=0;i<6;i++) {
    const x = i%2 ? .73 : .27;
    steps.push({label:drag ? 'Swipe sideways' : i%2 ? 'Tap the right side' : 'Tap the left side',
      coords:drag ? [x,.68,1-x,.44] : [x,.63], wait:800});
  }
  return {name:drag?'Swipe test':'Tap test',steps};
}

export async function gesture(send, coords, view, signal) {
  const [x,y,toX,toY] = coords;
  const point = (x,y) => ({x:x*view.w,y:y*view.h,id:1});
  const dispatch = (type,p) => send('Input.dispatchTouchEvent',{type,touchPoints:p?[p]:[]});
  signal.throwIfAborted();
  try {
    await dispatch('touchStart',point(x,y));
    if (coords.length === 4) {
      for (let n=1;n<=8;n++) {
        await new Promise(done=>setTimeout(done,32));
        signal.throwIfAborted();
        await dispatch('touchMove',point(x+(toX-x)*n/8,y+(toY-y)*n/8));
      }
    }
    signal.throwIfAborted();
    await dispatch('touchEnd');
  } catch (error) {
    await dispatch('touchCancel').catch(()=>{});
    throw error;
  }
}
