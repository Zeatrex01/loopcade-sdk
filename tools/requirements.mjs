// The new template owns its build. A standalone audit copied to an older
// project without template scripts remains opt-in. Never infer from game IDs.
import {existsSync,readFileSync} from 'node:fs'
const json=file=>JSON.parse(readFileSync(file,'utf8'))
export function requirements(){
 const pkg=existsSync('package.json')?json('package.json'):{}
 const managed=pkg.loopcade?.template>=11 || Object.values(pkg.scripts||{}).some(s=>String(s).includes('tools/prepare.mjs'))
 let target
 if(managed){
  // The target only selects local advice. Upload validation has its own rules.
  try { target=json('public/loopcade.json')?.target } catch { /* unfinished manifest */ }
  if(!['mobile','pc'].includes(target))
   console.warn('Kit advice: set target to mobile or pc in public/loopcade.json before uploading.')
 }
 const plan=existsSync('loopcade.content.json')
 const defaults=managed&&!plan&&existsSync('art/assets.json')&&existsSync('art/scene.json')
 return {managed,defaults,content:plan||defaults||process.env.LOOPCADE_CONTENT==='1',
  mobile:target==='mobile'||process.env.LOOPCADE_MOBILE==='1'||(!managed&&existsSync('loopcade.mobile.json'))}
}
