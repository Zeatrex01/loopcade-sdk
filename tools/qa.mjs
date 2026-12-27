// Tests only a local build in a fresh tab. No site keys, screenshots, remote URLs or replay.
import {createServer} from 'node:http';
import {readFileSync,existsSync,realpathSync,lstatSync,mkdirSync,writeFileSync,statSync} from 'node:fs';
import {resolve,sep,extname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const fail=m=>{throw Error(m)};
function profileError(message) {
  throw Object.assign(Error(message), {reason:'profile-invalid'});
}
function readSettings(path) {
  if(!existsSync(path))return {};
  const raw=readFileSync(path,'utf8');
  if(!raw.trim())profileError(path+' is empty. Supply a JSON object.');
  try{return JSON.parse(raw)}catch{profileError(path+' needs valid JSON. Check the brackets and quotes.')}
}
const safe=x=>typeof x==='string'&&/^[a-z0-9_-]{1,64}$/i.test(x);
export function options(args) {
  const dirs=args.filter(a=>!a.startsWith('--'));
  if(dirs.length>1||!['dist','dist-offline'].includes(dirs[0]||'dist')||
    args.some(a=>a.startsWith('--')&&!['--android','--tablet','--software','--review-mobile','--full','--json'].includes(a)))fail('usage');
  const flag=k=>args.includes('--'+k);
  if(flag('android')&&(flag('software')||flag('tablet')))fail('device-profile-conflict');
  return {dir:dirs[0]||'dist',android:flag('android'),tablet:flag('tablet'),software:flag('software'),full:flag('full')};
}
export function plan(config,meta) {
  if(!config || typeof config!=='object' || Array.isArray(config))profileError('loopcade.qa.json needs a JSON object.');
  if(!meta || typeof meta!=='object' || Array.isArray(meta))profileError('loopcade.json needs a JSON object.');
  const p={id:meta.id,version:meta.version,canvas:'#game',tap:'#game',renderer:'2d',
    begin:'run_start',end:'run_end',ready:'game_ready',...config};
  for(const key of ['id','version','ready','begin','end']) {
    const value=p[key];
    if(!safe(key==='version' && typeof value==='string'?value.replaceAll('.','-'):value))
      profileError((Object.hasOwn(config,key)?'loopcade.qa.json':'loopcade.json')+': invalid '+key+'.');
  }
  for(const key of ['canvas','tap'])if(typeof p[key]!=='string'||!/^#[A-Za-z][\w-]*$/.test(p[key]))
    profileError('loopcade.qa.json: '+key+' needs an element ID such as #game.');
  if(!['webgl2','2d','webgl'].includes(p.renderer))profileError('loopcade.qa.json: renderer must be 2d, webgl or webgl2.');
  if(new Set([p.ready,p.begin,p.end]).size!==3)profileError('loopcade.qa.json: ready, begin and end must be different.');
  if(meta.id && (meta.id!==p.id||meta.version!==p.version))
    throw Object.assign(Error('loopcade.qa.json: id and version must match loopcade.json.'),{reason:'manifest-mismatch'});
  return p;
}
export function check(s,p,full){
  const c=s.counts;
  if(!s.draws||s.renderer!==p.renderer||s.lost) fail('renderer-mismatch');
  if(s.overflow||s.occluded)fail('layout');
  if(s.duplicates||s.dropped||c.game_error||s.pageErrors)fail('runtime-or-duplicate');
  if(c[p.ready]!==1||c[p.begin]!==1||c[p.end]>1||(full&&c[p.end]!==1))fail('lifecycle');
  if(p.begin==='flight_start' && c.first_kick!==1)fail('first-kick');
}
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm',
  '.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml',
  '.mp3':'audio/mpeg','.ogg':'audio/ogg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
function serve(root){
  const server=createServer((req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      if(req.method!=='GET'||req.headers.host!=='127.0.0.1:'+(server.allowedPort||req.socket.localPort))throw Error();
      const path=realpathSync(resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname)));
      if(!path.startsWith(root+sep)||!statSync(path).isFile())throw Error();
      const data=readFileSync(path);
      res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':'no-store',
        'Content-Security-Policy':"connect-src 'self'; frame-src 'none'; worker-src 'self' blob:; form-action 'none'"});
      res.end(data);
    }catch{res.writeHead(404);res.end()}
  });
  return server;
}
export function linkAndroid(port,cmd=(...a)=>execFileSync('adb',a,{timeout:10000,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()){
  if(cmd('get-state')!=='device')fail('device-not-authorized');
  const tcp=x=>/^\d{1,5}$/.test(x)&&+x>0&&+x<65536?x:fail('adb-port');
  let f,r;
  function close(){
    const errors=[];
    for(const [op,n] of [['forward',f],['reverse',r]])if(n)try{cmd(op,'--remove','tcp:'+n)}catch{errors.push(op)}
    if(errors.length)fail('adb-cleanup');
  }
  try{
    r=tcp(cmd('reverse','tcp:0','tcp:'+port));
    // Preserve the same origin on the host and phone via the server's explicit host allowlist.
    f=tcp(cmd('forward','tcp:0','localabstract:chrome_devtools_remote'));
    return {socket:'http://127.0.0.1:'+f,port:r,close};
  }catch(e){close();throw e}
}
function instrument(p){
  window.__loopcadeQA=true;
  const get=HTMLCanvasElement.prototype.getContext;
  const rows=[]
  let calls=0,tris=0,upload=0
  function interval(){
    if(calls){
      if(rows.length===600)rows.shift()
      rows.push([calls,tris,upload])
    }
    calls=tris=upload=0
    requestAnimationFrame(interval)
  }
  function sceneSummary(){
    if(!rows.length)return null
    function stats(i){
      const samples=rows.map(r=>r[i]).sort((a,b)=>a-b)
      const q=p=>samples[Math.floor((samples.length-1)*p)]
      return {median:q(.5),p95:q(.95),max:q(1)}
    }
    return {scope:'last-600-nonempty-raf-intervals',intervals:rows.length,calls:stats(0),triangles:stats(1),bufferSubDataBytes:stats(2)}
  }
  let gl,kind='',draws=0;
  HTMLCanvasElement.prototype.getContext=function(type,...a){
    const ctx=get.call(this,type,...a);
    if(ctx&&this.matches(p.canvas)&&!kind){
      kind=type; gl=type.startsWith('webgl')?ctx:null;
      if(gl&&gl.bufferSubData){
        const send=gl.bufferSubData
        gl.bufferSubData=function(...args){
          const v=args[2],unit=v?.BYTES_PER_ELEMENT||1
          upload+=args[4]?args[4]*unit:(v?.byteLength||0)-(args[3]||0)*unit
          return send.apply(this,args)
        }
        requestAnimationFrame(interval)
      }
      for(const k of gl?['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']:
        ['fillRect','drawImage','fill','fillText','stroke']){
        const orig=ctx[k]; if(!orig)continue;
        ctx[k]=function(...args){const result=orig.apply(this,args);draws++
          if(!gl){if(draws>=3)ctx[k]=orig}
          else{
            calls++
            const n=args[k.startsWith('drawElements')?1:2]
            const instances=k.endsWith('Instanced')?args[args.length-1]:1
            if(args[0]===gl.TRIANGLES)tris+=Math.floor(n/3)*instances
            else if(args[0]===gl.TRIANGLE_STRIP||args[0]===gl.TRIANGLE_FAN)tris+=Math.max(0,n-2)*instances
          }
          return result};
      }
    }
    return ctx;
  };
  window.__lcInspect=()=>{
    const c=document.querySelector(p.canvas),b=document.querySelector(p.tap),r=b?.getBoundingClientRect();
    const x=r?r.x+r.width/2:0,y=r?r.y+r.height/2:0;
    const metrics=window.LoopcadeMetrics?.read();
    return {...metrics,scene:sceneSummary(),renderer:kind,draws,lost:!!gl?.isContextLost(),
      overflow:document.documentElement.scrollWidth>innerWidth+1,screen:[innerWidth,innerHeight],
      valid:!!(c?.width&&c.height&&draws&&!document.hidden),
      occluded:!b||!r?.width||!r.height||!b.contains(document.elementFromPoint(x,y)),x,y};
  };
}
async function run(){
  const o=options(process.argv.slice(2));
  if(!o.android&&process.env.LOOPCADE_SOFTWARE==='1')o.software=true;
  const root=realpathSync(o.dir);
  const meta=readSettings(o.dir+'/loopcade.json'),p=plan(readSettings('loopcade.qa.json'),meta);
  const dir='.loopcade/qa/'+p.id+'-'+Date.now()+'-'+randomBytes(3).toString('hex');
  for(const d of ['.loopcade','.loopcade/qa',dir]){
    if(!existsSync(d))mkdirSync(d,{mode:0o700});if(!lstatSync(d).isDirectory())fail('local-folder');
  }
  const started=new Date().toISOString(),server=serve(root);
  const report={format:'loopcade-qa/1',id:p.id,version:p.version,path:dir,ok:false,
    environment:o.android?'android-chrome':o.software?'software-browser':'desktop-browser',
    test:o.full?'round':'first-action',stage:'setup',signals:{ready:p.ready,begin:p.begin,end:p.end}};
  let browser,page,device;
  try{
    const {chromium}=createRequire(import.meta.url)('playwright');
    await new Promise((yes,no)=>server.once('error',no).listen(0,'127.0.0.1',yes));
    const port=server.address().port;
    const timeout=o.software?300000:90000;
    const dims=o.tablet?[800,1280]:[390,844];
    if(meta.orientation==='landscape')dims.reverse();
    if(o.android){
      report.stage='adb';
      device=linkAndroid(port);
      server.allowedPort=device.port;
      browser=await chromium.connectOverCDP(device.socket,{timeout:15000});
      page=await browser.contexts()[0].newPage();
    }else{
      report.stage='browser';
      browser=await chromium.launch({executablePath:process.env.LOOPCADE_CHROME||undefined,timeout,
        args:o.software?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
      page=await browser.newPage({viewport:{width:dims[0],height:dims[1]},isMobile:true,hasTouch:true,
        reducedMotion:o.software?'reduce':'no-preference',serviceWorkers:'block'});
    }
    const origin='http://127.0.0.1:'+(device?.port||port);
    page.setDefaultTimeout(timeout);
    let errors=0;page.on('pageerror',()=>errors++);
    const catalog=new URL('../spec/libs.json',import.meta.url);
    const base=existsSync(catalog)?JSON.parse(readFileSync(catalog,'utf8')).base:null;
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin)return route.continue();
      if(base && url.href.startsWith(base)){
        try{
          const {shelfFile}=await import('./shelf.mjs');
          const body=await shelfFile(url.href.slice(base.length), {localOnly:true});
          if(body)return route.fulfill({body,contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':origin}});
        } catch {}
      }
      return route.abort();
    });
    await page.addInitScript(instrument,p);
    report.stage='navigation';
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    report.stage='ready-and-hit-test';
    const point=await page.waitForFunction(p=>{
      const s=window.__lcInspect();
      if(s.counts?.game_error)throw Error('runtime');
      if(s.valid&&s.renderer!==p.renderer)throw Error('renderer');
      return s.valid&&!s.lost&&!s.occluded&&s.counts?.[p.ready]===1?[s.x,s.y,s.overflow]:false;
    },p,{polling:150,timeout});
    const [x,y,overflow]=await point.jsonValue();
    report.stage='tap';
    if(o.android){
      const session=await page.context().newCDPSession(page);
      try{
        await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }finally{await session.detach()}
    }else await page.touchscreen.tap(x,y);
    report.stage=o.full?'result':'first-action';
    await page.waitForFunction(key=>window.LoopcadeMetrics.read().counts[key]>0,o.full?p.end:p.begin,{polling:100,timeout});
    const state=await page.evaluate(()=>window.__lcInspect());
    state.pageErrors=errors;state.occluded=false;state.overflow||=overflow;
    const {sample,screen,renderer,counts,duplicates,events}=state;
    Object.assign(report,{scene:state.scene,renderer,screen,counts,duplicates,frames:sample?.frames||0,performance:null});
    check(state,p,o.full);
    if(sample?.frames>=60&&!o.software){
      report.performance=sample;
      const frame={format:'loopcade-frames/1',id:p.id,version:p.version,directory:o.dir,
        scenario:(o.android?'android':'desktop')+'-'+screen.join('x')+'-'+report.test,sample};
      writeFileSync(dir+'/frames.json',JSON.stringify(frame));
    }
    const lines=[{v:1,t:0,kind:'session_start',data:{game:p.id,game_version:p.version,kit_version:'1.5.0',engine:renderer,screen,started}},
      ...events,{v:1,t:events.at(-1)?.t||0,kind:'session_end',data:{reason:'toggle'}}];
    writeFileSync(dir+'/events.jsonl',lines.map(e=>JSON.stringify(e)).join('\n')+'\n');
    if(process.argv.includes('--review-mobile') && !o.android){
      report.stage='mobile-routes'
      const {requirements}=await import('./requirements.mjs')
      if(!requirements().mobile || readSettings('loopcade.mobile.json')?.probe!=='menu-v1'){
        report.message='Mobile review not run. The sample probe needs loopcade.mobile.json with probe "menu-v1". For a custom menu see MOBILE.md.'
        fail('mobile-probe-unavailable')
      }
      const {reviewMobile}=await import('./mobile-probe.mjs')
      await reviewMobile(page,o.dir)
      if(errors)fail('mobile-runtime-error')
    }
    report.stage='complete';report.ok=true;
  }catch(e){
    if(report.stage==='mobile-routes')console.error(report.message||e.message.slice(0,400))
    if(e.code==='MODULE_NOT_FOUND'||report.stage==='browser'){
      report.fix=e.code==='MODULE_NOT_FOUND'?'npm ci && npx playwright install chromium':'npx playwright install chromium';
      report.message=e.code==='MODULE_NOT_FOUND'?'Playwright is not installed.':'The test browser is not installed or did not start.';
      console.error(report.message+' Run: '+report.fix+'\nTo use a browser you already have, set LOOPCADE_CHROME to its program file.');
    }
    report.reason=e.code==='MODULE_NOT_FOUND'?'install-playwright':e.code==='ENOENT'?'missing-tool':
      e.name==='TimeoutError'?'timeout':report.stage==='browser'?'browser-missing':String(e.message).match(/^(?:[a-z-]+)$/)?.[0]||'check-failed';
  }finally{
    await page?.close().catch(()=>{}); await browser?.close().catch(()=>{});server.close();
    try{device?.close()}catch{report.ok=false;report.reason='adb-cleanup'}
    writeFileSync(dir+'/report.json',JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report)); if(!report.ok)process.exitCode=report.reason==='mobile-probe-unavailable'?2:1;
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  run().catch(e=>{
    const message=e.reason?e.message:'QA could not start. Check build, arguments, profile and permissions.';
    console.error(message);
    if(e.reason)console.log(JSON.stringify({format:'loopcade-qa/1',ok:false,stage:'setup',reason:e.reason,message}));
    process.exitCode=2;
  });
