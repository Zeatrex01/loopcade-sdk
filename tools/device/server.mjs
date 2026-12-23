import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { connectAndroid } from './android.mjs';
import { createSession } from './session.mjs';
import { scenarioFor } from './plan.mjs';

const token = () => randomBytes(24).toString('hex');
const asset = file => readFileSync(new URL(file,import.meta.url));
const mime = {
  '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.html':'text/html',
  '.json':'application/json', '.wasm':'application/wasm', '.svg':'image/svg+xml', '.png':'image/png',
  '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.avif':'image/avif', '.gif':'image/gif',
  '.mp3':'audio/mpeg', '.ogg':'audio/ogg', '.m4a':'audio/mp4', '.wav':'audio/wav', '.webm':'video/webm',
  '.mp4':'video/mp4', '.woff2':'font/woff2', '.woff':'font/woff', '.ttf':'font/ttf', '.glb':'model/gltf-binary'
};
function reply(res, code, body, type='application/json') {
  res.writeHead(code, {'Content-Type': type, 'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff', 'X-DNS-Prefetch-Control':'off',
    'Permissions-Policy':'camera=(), microphone=(), geolocation=(), usb=(), serial=(), payment=()'});
  res.end(type === 'application/json' && !Buffer.isBuffer(body) ? JSON.stringify(body) : body);
}
async function listen(handler) {
  const server = createServer({requestTimeout:5000,headersTimeout:5000}, (req,res) => {
    const origin = 'http://127.0.0.1:'+server.address()?.port;
    if ('http://'+req.headers.host !== origin) return reply(res,403,{});
    Promise.resolve().then(()=>handler(req,res,origin)).catch(()=>reply(res,400,{error:'Invalid request.'}));
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
  return {port:server.address().port, close:()=>new Promise(done=>{server.close(done);server.closeAllConnections();})};
}

// Only this server is forwarded to the phone. It reads from a validated, immutable build snapshot.
export async function serveGame(files, profile) {
  const config = profile ? encodeURIComponent(JSON.stringify({tap:profile.tap, begin:profile.begin, end:profile.end})) : '';
  const path = '/'+token()+'/';
  const host = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><title>Loopcade Kit · USB</title><style>body{margin:0;background:#101217}iframe{width:100vw;height:100dvh;display:block;border:0}</style><body><script src="host.js"></script></body></html>';
  const server = await listen((req,res,origin)=>{
    if (req.method !== 'GET' || !req.url.startsWith(path)) return reply(res,404,{});
    const name = decodeURIComponent(req.url.split('?')[0].slice(path.length));
    const base = "default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; ";
    if (!name || name === 'host.js') {
      res.setHeader('Content-Security-Policy',base+"script-src 'self'; style-src 'unsafe-inline'; frame-src 'self'; frame-ancestors 'none'");
      return name ? reply(res,200,asset('host.js'),mime['.js']) : reply(res,200,host,mime['.html']);
    }
    const key = name.startsWith('game/') ? name.slice(5) : '';
    let file = name === 'probe.js' ? asset('probe.js') : files.get(key);
    if (!file) return reply(res,404,{});
    if (key === 'index.html') {
      const html = file.toString('utf8');
      const shim = '<script data-profile="' + config + '" src="../probe.js"></script>';
      file = /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i,m=>m+shim) : shim+html;
    }
    // allow-scripts without allow-same-origin gives the frame a null origin.
    res.setHeader('Access-Control-Allow-Origin','null');
    res.setHeader('Content-Security-Policy',base+`frame-ancestors ${origin}; script-src ${origin} 'unsafe-inline' 'wasm-unsafe-eval'; style-src ${origin} 'unsafe-inline'; connect-src ${origin}; img-src ${origin} data: blob:; font-src ${origin} data:; media-src ${origin} data: blob:; worker-src 'none'`);
    reply(res,200,file,mime[extname(name).toLowerCase()] || 'application/octet-stream');
  });
  return {...server,path};
}

export async function startDevice({files, manifest, serial, scenario, profile, connect = connectAndroid}) {
  const secret = token();
  const plan = scenarioFor(manifest,scenario);
  if (profile && !scenario) plan.steps[0].useTarget = true;
  const game = await serveGame(files,profile);
  const session = createSession({manifest, plan, open:onDisconnect=>connect({serial,port:game.port,path:game.path,onDisconnect}),
    target:'http://127.0.0.1:'+game.port+game.path});
  let lastSeen = Date.now();
  const panel = await listen(async (req,res,origin)=>{
    const route = req.url;
    res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self' data:; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    if (req.method==='GET' && ['/', '/panel.css','/panel.js'].includes(route)) {
      const file = route==='/'?'panel.html':route.slice(1);
      return reply(res,200,asset(file),mime[extname(file)]);
    }
    if (req.headers.authorization!=='Bearer '+secret || (req.headers.origin && req.headers.origin!==origin))
      return reply(res,403,{error:'Open the panel link from the terminal again.'});
    if (req.method==='GET' && route==='/state') {
      lastSeen = Date.now();
      return reply(res,200,session.state);
    }
    if (req.method==='GET' && route==='/report') {
      res.setHeader('Content-Disposition','attachment; filename="loopcade-device.json"');
      return reply(res,200,session.report());
    }
    if (req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']?.split(';')[0]!=='application/json')
      return reply(res,403,{});
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length>256) return reply(res,413,{});
    }
    const args = JSON.parse(body || '{}');
    lastSeen = Date.now();
    try {
      if (route==='/start' && typeof args.live==='boolean') await session.start(args.live);
      else if (route==='/manual') await session.manual();
      else if (route==='/stop') await session.stop();
      else return reply(res,400,{error:'Unknown command.'});
      reply(res,200,{ok:true});
    } catch (err) { reply(res,409,{error:err.message}); }
  }).catch(async e=>{await game.close();throw e;});
  const timer = setInterval(()=>{
    if (Date.now()-lastSeen>30000 && session.active()) void session.stop('The panel was closed.');
  },2500);
  return {url:'http://127.0.0.1:'+panel.port+'/#'+secret, async close(){
    clearInterval(timer);
    await Promise.all([panel.close(),session.stop()]);
    await game.close();
  }};
}
