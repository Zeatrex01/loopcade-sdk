import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

test('effect bursts respect priority, cooldown, mute, pause and natural ends', async t=>{
 const out=await build({stdin:{contents:"export {Audio} from './src/engine/Audio'; export {Effects} from './src/engine/Effects'",resolveDir:process.cwd()},bundle:true,format:'esm',write:false})
 const {Audio,Effects}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].contents).toString('base64'))
 const old=globalThis.addEventListener
 globalThis.addEventListener=()=>{}
 t.after(()=>{globalThis.addEventListener=old})
 const voices=[]
 const ctx={currentTime:0,createGain:()=>({gain:{},connect(){}}),
  createBufferSource:()=>({connect:g=>g,start(){voices.push(this)},stop(){this.stopped=true}})}
 const audio=new Audio({ctx:()=>ctx,peek:()=>null,sounds:new Map([['hit',{}],['dust',{}]])})
 const effects=new Effects(audio,3,{hit:{priority:2,cooldownMs:100,copies:2}})
 for(let i=0;i<500;i++)effects.play('dust')
 assert.equal(voices.length,3)
 audio.muted=true
 effects.play('hit')
 audio.muted=false
 audio._setPaused(true)
 effects.play('hit')
 assert.equal(voices.length,3)
 audio._setPaused(false)
 effects.play('hit')
 effects.play('hit')
 assert.equal(voices.length,4)
 assert.ok(voices[0].stopped)
 ctx.currentTime=.2
 effects.play('hit')
 ctx.currentTime=.4
 effects.play('hit')
 assert.equal(voices.length,5)
 voices[3].onended()
 effects.play('hit')
 assert.equal(voices.length,6)
 audio.play('dust')
 assert.equal(voices.length,7)
})
