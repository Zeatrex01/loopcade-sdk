import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { run } from './art.mjs'
import { sheetActor } from '../integrations/animation.mjs'

test('search filters catalog rows and keeps unknown rights explicit', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'kit-art-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir,'catalog.json')
  writeFileSync(file, JSON.stringify({ assets: [
    { id:'engine:art/Cat.png', kind:'texture', usage:'used' },
    { path:'C:/private/cat.png', kind:'texture' },
    { path:'audio/cat.wav', kind:'audio' }
  ] }))
  const result = await run(['search','--catalog',file,'--query','CAT','--kind','texture'])
  assert.equal(result.skipped,1)
  assert.equal(result.assets.length,1)
  assert.equal(result.assets[0].license,'unknown')
  writeFileSync(file,'{')
  assert.equal((await run(['search','--catalog',file])).status,'unavailable')
})

test('missing tools cannot produce a pass', async () => {
  for (const command of ['rig','keyframe','search'])
    assert.equal((await run([command])).status,'unavailable')
})

test('sheet timing, pause and scaled foot anchor', () => {
  const image = { width:60, height:30 }
  const actor = sheetActor(image, { frames:3, durations:[20,50,30], anchor:[10,28] })
  actor.update(.02)
  actor.update(0)
  assert.equal(actor.frame,1)
  actor.draw({drawImage(...args) {
    assert.deepEqual(args,[image,20,0,20,30,80,44,40,60])
  }},100,100,2)
  actor.update(.05)
  assert.equal(actor.frame,2)
  actor.update(.03)
  assert.equal(actor.frame,0)
  assert.throws(() => sheetActor(image, {frames:1,durations:[0],anchor:[0,0]}))
})
