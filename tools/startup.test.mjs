import test from 'node:test';
import assert from 'node:assert/strict';
import { beginRenderer } from '../integrations/mobile/startup.js';

function portal(flags = {}, safeStart = true) {
  const requests = [], handlers = {};
  const sdk = {
    host: { get: (name, fallback) => flags[name] ?? fallback },
    request: async (type, data, opts) => {
      requests.push({ type, data, opts });
      return { safeStart };
    },
    on(event, callback) { handlers[event] = callback; }
  };
  const capture = id => handlers.host?.({ type: 'capture_frame', data: { id } });
  return { sdk, requests, capture, handlers };
}

test('offline standalone and unadvertised hosts never wait on a request', async () => {
  const p = portal({ captureFrame:true });
  for (const sdk of [null, {}, p.sdk, {host:{get:()=>true}}]) {
    const session = await beginRenderer(sdk);
    assert.equal(session.supported || session.safeStart || session.canCapture, false);
    session.presented();
    session.failed();
  }
  assert.deepEqual(p.requests, []);
});

test('one startup probe, first outcome wins, no writes or measurements', async () => {
  for (const finished of ['presented','failed']) {
    const p = portal({startupProbe:true});
    const session = await beginRenderer(p.sdk);
    assert.equal(session.supported && session.safeStart, true);
    assert.equal(session.canCapture, false);
    session[finished]();
    session.failed();
    session.presented();
    assert.deepEqual(p.requests, [
      {type:'renderer_start',data:{captureFrame:false},opts:{timeout:450}},
      {type:'renderer_'+finished,data:null,opts:{timeout:450}}
    ]);
  }
});

test('timeout or incomplete answer never forces a lighter mode', async () => {
  const {sdk} = portal({startupProbe:true});
  for (const request of [()=>{ throw Error('old host'); }, async()=>{ throw Error('timeout'); },
                        async()=>({safeStart:'yes'}), async()=>null]) {
    const session = await beginRenderer({...sdk,request});
    assert.equal(session.safeStart,false);
    session.presented();
  }
});

test('opt-in capture receives only requested current surfaces, including after handoff', async () => {
  const p = portal({startupProbe:true,captureFrame:true},false);
  let calls = 0, source = 'data:image/jpeg;base64,AA==';
  const session = await beginRenderer(p.sdk, {capture:()=>{
    calls++;
    if (source === null) throw Error('lost');
    return source;
  }});
  assert.equal(session.canCapture,true);
  session.presented();
  for (const bad of ['2','s','s-1','s1/','s99999999999',null,['s1']]) p.capture(bad);
  p.handlers.host({type:'other',data:{id:'s3'}});
  assert.equal(calls,0);
  p.capture('s1');
  source = 'data:image/png;base64,BB==';
  p.capture('s2');
  source = null;
  p.capture('s3');
  source = 'http://invalid.example';
  p.capture('s4');
  assert.equal(calls,4);
  assert.equal(p.requests[0].data.captureFrame,true);
  assert.deepEqual(p.requests.slice(2).map(r=>r.data),[
    {id:'s1',image:'data:image/jpeg;base64,AA=='}, {id:'s2',image:'data:image/png;base64,BB=='},
    {id:'s3',image:null}, {id:'s4',image:null}
  ]);
});
