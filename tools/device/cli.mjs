// Distributed inside the Kit. Build only the user's own trusted local project.
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { plan as qaPlan } from '../qa.mjs';
import { checkBuild } from '../rules.mjs';
import { optionalPlan, scenarioFor } from './plan.mjs';
import { startDevice } from './server.mjs';

function readPlan(path) {
  let stat;
  try { stat = lstatSync(path); }
  catch (e) { if (e.code === 'ENOENT') return; throw e; }
  if (!stat.isFile() || stat.size > 16384) throw Error('Invalid plan file.');
  return readFileSync(path,'utf8');
}

function readGame(dir) {
  const files = new Map();
  let bytes = 0;
  function walk(path) {
    const file = join(dir,path);
    const stat = lstatSync(file);
    if (stat.isSymbolicLink()) throw Error('Linked files are not accepted.');
    if (stat.isDirectory()) {
      for (const name of readdirSync(file)) walk(path ? path+'/'+name : name);
      return;
    }
    if (!stat.isFile() || files.size>=1000 || (bytes+=stat.size)>12*1024*1024)
      throw Error('Check the local game files and the package budget.');
    files.set(path, readFileSync(file));
  }
  walk('');
  const build = checkBuild(files);
  if (!build.ok) throw Error(build.errors.join(' '));
  return {files,manifest:build.manifest};
}
async function main() {
  const [flag,serial,...rest] = process.argv.slice(2);
  if (flag !== undefined && (flag!=='--serial' || !serial || rest.length))
    throw Error('npm run device -- --serial <USB_ID>');
  if (!globalThis.WebSocket) throw Error('Node.js 22.15 or newer is required.');
  const game=readGame('.loopcade/device-dist');
  const scenario=optionalPlan('device-qa.json',readPlan,value=>{
    scenarioFor(game.manifest,value);
    return value;
  });
  const profile=optionalPlan('loopcade.qa.json',readPlan,value=>qaPlan(value,game.manifest));
  const panel=await startDevice({...game,serial,scenario,profile});
  console.log('Loopcade Kit · Android USB\nOpen the panel on this computer. Do not share the link.\n'+panel.url+'\nPress Ctrl+C to quit');
  let closing=false;
  async function stop() {
    if (closing) return;
    closing=true;
    await panel.close();
  }
  for (const event of ['SIGINT','SIGTERM','SIGHUP']) process.on(event,stop);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
