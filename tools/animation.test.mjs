import test from 'node:test'
import assert from 'node:assert/strict'
import { keyframeActor, sheetActor } from '../integrations/animation.mjs'

test('a resized strip keeps fractional source edges and the same foot anchor', () => {
  const image = { width: 103, height: 28 }
  const actor = sheetActor(image, { frames: 5, durations: [20, 30, 50, 30, 20], anchor: [8, 25] })
  const calls = []
  for (const ms of [20, 30, 50, 30, 20]) {
    actor.draw({ drawImage(...args) { calls.push(args) } }, 100, 90, 1.5)
    actor.update(ms / 1000)
  }
  const width = image.width / 5
  for (let i = 0; i < 5; i++)
    assert.deepEqual(calls[i], [image, i * width, 0, width, 28, 88, 52.5, width * 1.5, 42])
  assert.equal(actor.frame, 0)
})

test('bad images, timings and anchors are still rejected at setup', () => {
  const image = { width: 4, height: 10 }
  const strip = { frames: 2, durations: [30, 30], anchor: [2, 9] }
  for (const bad of [null, {width: 1, height: 1}, {width: 4, height: Infinity}, {width: 4.5, height: 1}])
    assert.throws(() => sheetActor(bad, strip))
  for (const bad of [{frames: 0}, {frames: 1.5}, {durations: [,30]}, {durations: [0,10]},
    {durations: [1e308,1e308]}, {anchor: [2,NaN]}, {anchor: [,5]}])
    assert.throws(() => sheetActor(image, {...strip, ...bad}))
})

test('strip clock agrees with integer ticks for 15 minutes including wraparound', () => {
  for (const hz of [30, 60, 120]) {
    const actor = sheetActor({width: 120, height: 16}, {
      frames: 12, durations: Array(12).fill(84), anchor: [0, 0]
    })
    for (let tick = 1; tick <= 900 * hz; tick++) {
      actor.update(1 / hz)
      const expected = Math.floor(tick * 1000 / (84 * hz)) % 12
      assert.equal(actor.frame, expected, 'rate ' + hz + ', tick ' + tick)
    }
  }
})

test('uneven strip durations, pause, large steps and non-looping end', () => {
  for (const loop of [true, false]) {
    const actor = sheetActor({width: 21, height: 10}, {
      frames: 3, durations: [40, 75, 85], anchor: [0, 0], loop
    })
    actor.update(0.039999)
    assert.equal(actor.frame, 0)
    actor.update(0.000001)
    for (const dt of [0, NaN, Infinity, -1]) actor.update(dt)
    assert.equal(actor.frame, 1)
    actor.update(0.075)
    assert.equal(actor.frame, 2)
    actor.update(2.085)
    assert.equal(actor.frame, loop ? 0 : 2)
    actor.update(0.04)
    assert.equal(actor.frame, loop ? 1 : 2)
  }
})

test('fractional frame durations do not accumulate error across a long strip', () => {
  const actor = sheetActor({width: 1024, height: 10}, {
    frames: 96, durations: Array(96).fill(1000 / 60), anchor: [0,0]
  })
  for (let tick = 1; tick <= 9600; tick++) {
    actor.update(1/60)
    assert.equal(actor.frame, tick % 96)
  }
})

// Keyframe stores timeline keys in float32. Model only the mixer's time window
// so these regressions also run without the optional engine or private assets.
function skeletonActor(events, clip = 'one', loop = true) {
  const animations = new Map([['one', {duration: 1, hit: .25}],
    ['short', {duration: Math.fround(.6), hit: Math.fround(.1)}],
    ['end', {duration: Math.fround(.4), hit: Math.fround(.4)}],
    ['quick', {duration: Math.fround(.01), hit: Math.fround(.01)}]])
  class Mixer {
    addListener(listener) { this.listener = listener }
    setAnimation(track, name, {loop}) {
      this.name = name
      this.time = 0
      this.loop = loop
      this.next = 0
    }
    apply() {}
    step(dt) {
      assert.ok(Number.isFinite(dt) && dt >= 0)
      this.time += dt
      const {duration, hit} = animations.get(this.name)
      while ((this.loop || !this.next) && this.time >= this.next * duration + hit) {
        this.next++
        this.listener.event({event: {name: this.name}})
      }
    }
  }
  const engine = {Mixer, Pose: class {}, compileSkeleton: () => ({animations}),
    parseAtlas: () => ({pages: []}), atlasRegions: () => ({})}
  return keyframeActor(engine, {clip, loop, renderer: {}, onEvent: e => events.push(e.name)})
}

test('Keyframe marker lands on the first eligible tick, once per loop', () => {
  for (const [clip, duration, hit] of [['one', 1000, 250], ['short', 600, 100],
    ['end', 400, 400], ['quick', 10, 10]]) {
    for (const hz of [30, 60, 120]) {
      const events = [], actor = skeletonActor(events, clip)
      for (let tick = 1; tick <= hz * 20; tick++) {
        actor.update(1 / hz)
        const expected = 1 + Math.floor((tick * 1000 - hit * hz) / (duration * hz))
        assert.equal(events.length, expected, clip + ' at ' + hz + ' Hz, tick ' + tick)
      }
      assert.ok(events.every(name => name === clip))
    }
  }
})

test('the mixer poses the same local instant on later laps', () => {
  const track = {trackTime: 0}
  const poses = []
  class Mixer {
    setAnimation() { return track }
    step(dt) {
      track.trackTime += dt
      poses.push(Math.fround(track.trackTime) % 1)
    }
    apply() {}
  }
  const engine = {Mixer, Pose: class {},
    compileSkeleton: () => ({animations:new Map([['walk',{duration:1}]])}),
    parseAtlas: () => ({pages: []}), atlasRegions: () => ({})}
  const actor = keyframeActor(engine, {clip:'walk', renderer:{}})
  for (let i = 0; i < 180; i++) actor.update(1/60)
  assert.deepEqual(poses.slice(0,60), poses.slice(120))
})

test('pause, unknown clips, restarts and multi-loop advances preserve event counts', () => {
  const events = [], actor = skeletonActor(events, 'one', false)
  for (let i = 0; i < 14; i++) actor.update(1/60)
  for (const dt of [0, NaN, Infinity, -1]) actor.update(dt)
  assert.deepEqual(events, [])
  assert.equal(actor.play('unknown'), false)
  actor.update(1/60)
  assert.deepEqual(events, ['one'])
  actor.update(10)
  assert.deepEqual(events, ['one'])
  assert.equal(actor.play('short'), true)
  actor.update(.09999)
  assert.deepEqual(events, ['one'])
  actor.update(1.20001)
  assert.deepEqual(events, ['one', 'short', 'short', 'short'])
})
