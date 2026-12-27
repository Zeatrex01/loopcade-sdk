// Optional browser regression suite. Only the local engine is bundled.
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { build } from 'vite'

let browser, bundle
before(async () => {
  const [output] = await build({
    configFile: false, publicDir: false, logLevel: 'silent',
    build: { write: false, lib: { entry: 'src/engine/index.ts', name: 'Kit', formats: ['iife'] } }
  })
  bundle = output.output.find(file => file.type === 'chunk').code
  browser = await chromium.launch({ executablePath: process.env.LOOPCADE_CHROME || undefined })
})
after(async () => browser?.close())

async function fixture(t) {
  const page = await browser.newPage({ hasTouch: true, offline: true })
  t.after(() => page.close())
  await page.setContent('<body style="margin:0"><canvas style="touch-action:none"></canvas></body>')
  await page.addScriptTag({ content: bundle })
  await page.evaluate(() => {
    window.canvas = document.querySelector('canvas')
    window.input = new Kit.Input(canvas, { tap: ['pointer'], jump: ['Space'] }, (x, y) => ({ x, y }))
  })
  return page
}

test('cancelled tap clears even before the first step and preserves keyboard input', async t => {
  const page = await fixture(t)
  await page.keyboard.down('Space')
  const result = await page.evaluate(() => {
    for (const type of ['pointerdown', 'pointercancel']) {
      canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 4 }))
    }
    return [input.down('tap'), input.pressed('tap'), input.pointer.down, input.down('jump')]
  })
  assert.deepEqual(result, [false, false, false, true])
})

test('lifting a second finger keeps movement and the original coordinates', async t => {
  const page = await fixture(t)
  const session = await page.context().newCDPSession(page)
  const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  const left = { id: 1, x: 35, y: 45 }, right = { id: 2, x: 220, y: 45 }
  await touch('touchStart', [left])
  await page.evaluate(() => input._endFrame())
  await touch('touchStart', [left, right])
  const both = await page.evaluate(() => input.pointers?.size)
  // CDP takes the finger to release, not the list of fingers that stay down.
  await page.evaluate(() => {
    canvas.addEventListener('pointerup', e => { window.upX = e.clientX }, { once: true })
  })
  await touch('touchEnd', [right])
  assert.equal(await page.evaluate(() => window.upX), right.x)
  const held = await page.evaluate(() => [input.down('tap'), input.pointer.x, input.released('tap')])
  assert.deepEqual(held, [true, 35, false])
  assert.equal(both, 2)
  await touch('touchEnd', [left])
  assert.deepEqual(await page.evaluate(() => [input.down('tap'), input.released('tap'), input.pointers.size]), [false, true, 0])
})

test('unrelated up, primary cancellation, blur and a quick tap', async t => {
  const page = await fixture(t)
  const result = await page.evaluate(() => {
    function send(type, pointerId, clientX = 0) {
      canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, clientX }))
    }
    send('pointerdown', 1, 20)
    send('pointerdown', 2, 240)
    send('pointerup', 99)
    const held = input.down('tap')
    send('pointercancel', 1)
    const remaining = [input.pointer.x, input.down('tap')]
    window.dispatchEvent(new Event('blur'))
    const cleared = [input.down('tap'), input.pointers?.size]
    send('pointerdown', 3, 44)
    send('pointerup', 3)
    return [held, remaining, cleared, input.pressed('tap'), input.released('tap'), input.pointer.x]
  })
  assert.deepEqual(result, [true, [240, true], [false, 0], true, true, 44])
})

test('destroy releases descendants exactly once, including under inactive parents', async t => {
  const page = await fixture(t)
  const result = await page.evaluate(() => {
    const removed = []
    class Tracker extends Kit.Component { onRemove() { removed.push(this.entity.name) } }
    const scene = new Kit.Scene()
    const root = scene.spawn(new Kit.Entity('root'))
    const child = root.addChild(new Kit.Entity('child'))
    const leaf = child.addChild(new Kit.Entity('leaf'))
    for (const e of [root, child, leaf]) e.add(new Tracker())
    root.active = false
    child.destroy()
    child.destroy()
    scene._update(1/60)
    const first = removed.slice().sort()
    root.destroy()
    scene._update(1/60)
    scene._update(1/60)
    return [first, removed.sort(), child.parent === null, scene.entities.length]
  })
  assert.deepEqual(result, [['child','leaf'], ['child','leaf','root'], true, 0])
})

test('20 scene switches release old listeners and stop old updates', async t => {
  const page = await fixture(t)
  const result = await page.evaluate(() => {
    let calls = 0, removed = 0, exits = 0, stale = 0
    class Listener extends Kit.Component {
      onAdd() {
        this.handler = () => calls++
        window.addEventListener('kit-test', this.handler)
      }
      onRemove() {
        removed++
        window.removeEventListener('kit-test', this.handler)
      }
      update() { stale++ }
    }
    class Level extends Kit.Scene {
      enter() { this.spawn(new Kit.Entity()).add(new Listener()) }
      exit() { exits++ }
      update() { this.game.go(new Level()) }
    }
    const game = new Kit.Game({ canvas, input: {} })
    game.go(new Level())
    for (let i = 0; i < 20; i++) {
      game.scene._update(1/60)
      window.dispatchEvent(new Event('kit-test'))
    }
    return { calls, removed, exits, stale, remaining: game.scene.entities.length }
  })
  assert.deepEqual(result, { calls: 20, removed: 20, exits: 20, stale: 0, remaining: 1 })
})

test('ending the primary transfers to the remaining finger without a second tap', async t => {
  const page = await fixture(t)
  const result = await page.evaluate(() => {
    const send = (type, id, x) => canvas.dispatchEvent(new PointerEvent(type,
      { pointerId: id, clientX: x, pointerType: 'touch', bubbles: true }))
    send('pointerdown', 1, 20)
    input._endFrame()
    send('pointerdown', 2, 280)
    send('pointermove', 2, 260)
    const before = [input.pointer.x, input.pointers.get(2).x]
    send('pointerup', 1, 20)
    const after = [input.pointer.x, input.pressed('tap'), input.released('tap')]
    send('pointercancel', 2, 260)
    return [before, after, input.released('tap'), input.pointers.size]
  })
  assert.deepEqual(result, [[20, 260], [260, false, false], true, 0])
})

test('pausing clears held fingers and pending presses', async t => {
  const page = await fixture(t)
  const result = await page.evaluate(() => {
    const game = new Kit.Game({ canvas, input: {} })
    game.input = input
    for (const pointerId of [1, 2]) {
      canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId, bubbles: true }))
    }
    game.setPaused(true)
    return [input.pointers.size, input.pointer.down, input.pressed('tap'), input.down('tap')]
  })
  assert.deepEqual(result, [0, false, false, false])
})
