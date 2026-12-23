import {requirements} from './requirements.mjs'
import {existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const run=(script,...args)=>execFileSync(process.execPath,[fileURLToPath(new URL('../'+script,import.meta.url)),...args],{stdio:'inherit'})
const r=requirements()
if(r.mobile)run('tools/mobile-check.mjs','--source-only')
if(r.content){
 if(!existsSync('loopcade.content.json'))throw Error('Missing loopcade.content.json. Restore the plan or initialize new art per CONTENT.md.')
 run('tools/content.mjs','build')
}
run('tools/audit.mjs','--source-only')
