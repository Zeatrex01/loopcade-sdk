// The new template owns its build. A standalone audit copied to an older
// project without template scripts remains opt-in. Never infer from game IDs.
import {existsSync,readFileSync} from 'node:fs'
const json=file=>JSON.parse(readFileSync(file,'utf8'))
export function requirements(){
 const pkg=existsSync('package.json')?json('package.json'):{}
 const managed=pkg.loopcade?.template>=11 || Object.values(pkg.scripts||{}).some(s=>String(s).includes('tools/prepare.mjs'))
 let target
 if(managed){
  if(!existsSync('public/loopcade.json'))throw Error('Missing public/loopcade.json. Set the project target first.')
  target=json('public/loopcade.json').target
  if(!['mobile','pc'].includes(target))throw Error('Invalid manifest target: mobile or pc required.')
 }
 return {managed,content:managed||existsSync('loopcade.content.json')||process.env.LOOPCADE_CONTENT==='1',
  mobile:target==='mobile'||process.env.LOOPCADE_MOBILE==='1'||(!managed&&existsSync('loopcade.mobile.json'))}
}
