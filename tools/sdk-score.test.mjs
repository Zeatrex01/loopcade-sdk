import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source = readFileSync(new URL('../public/loopcade/sdk-1.5.1.js', import.meta.url), 'utf8')

// Observe the frame boundary. No network, storage, browser or private SDK state.
async function fixture() {
  const messages = []
  const events = {}
  const parent = { postMessage: message => messages.push(structuredClone(message)) }
  const addEventListener = (type, callback) => { events[type] = callback }
  const document = { addEventListener, hidden: false }
  const window = { parent, addEventListener }
  runInNewContext(source, {
    window, document,
    fetch: async () => ({ ok: true, json: async () => ({id: 'runner', kit: '1.5.1'}) })
  })
  const sdk = window.Loopcade
  await sdk.init({canvas: {}})
  const data = type => messages.filter(m => m.type === type).map(m => m.data)
  return {
    sdk, data,
    scores: () => data('score').map(({mode, value}) => [mode, value]),
    host: type => events.message({source: parent, origin: 'https://host.test', data: {source: 'loopcade-host', type}}),
    hidden(value) { document.hidden = value; events.visibilitychange() }
  }
}

test('zero scores survive and duplicate end calls cannot report twice', async () => {
  const {sdk, scores, data} = await fixture()
  sdk.play()
  sdk.end({score: 0})
  sdk.end({score: 99})
  assert.deepEqual(scores(), [['default', 0]])
  assert.equal(data('run').length, 1)
  assert.deepEqual(data('gameplay').map(x => x.on), [true, false])
})

test('invalid input cannot post a score or strand the next round', async () => {
  const {sdk, scores, data} = await fixture()
  for (const score of ['', ' \t\n', null, undefined, false, true, [], {}, 'NaN', NaN, -Infinity, Infinity, Symbol("score"), {valueOf() { throw Error("coercion") }}]) {
    sdk.score(score)
    sdk.submitScore(score)
    sdk.play()
    sdk.end({score})
    assert.deepEqual(scores(), [])
    assert.equal(sdk.run.last.score, null)
    assert.equal(data("run").at(-1).score, null)
    assert.equal(sdk.run.active, false)
    assert.equal(data('gameplay').at(-1).on, false)
  }
  sdk.play()
  sdk.end({score: 42})
  assert.deepEqual(scores(), [['default', 42]])
})

test('broken replay requests cannot become scored rounds through either public entry point', async () => {
  const {sdk, data, scores} = await fixture()
  const valid = {seed: 1, hz: 60, inputs: []}
  for (const start of [opts => sdk.play(opts), opts => sdk.run.start(opts)]) {
    for (const replay of [{}, {...valid, hz: 0}, {...valid, inputs: [1]}, {...valid, inputs: [3, 1, 2, 1]}]) {
      start({replay})
      sdk.end({score: 80})
      assert.deepEqual(scores(), [])
      assert.deepEqual(data('run'), [])
    }
  }
  sdk.play()
  sdk.end({score: 80})
  assert.deepEqual(scores(), [['default', 80]])
})

test('a valid replay emits its result without any leaderboard submission', async () => {
  const {sdk, data, scores} = await fixture()
  sdk.play({replay: {seed: 0, hz: 60, inputs: [0, 1]}})
  assert.equal(sdk.run.replaying, true)
  sdk.score(5)
  sdk.submitScore(5)
  sdk.end({score: 5})
  assert.deepEqual(scores(), [])
  assert.deepEqual(data('run'), [])
  assert.deepEqual(data('replay_end').map(x => x.score), [5])
  sdk.play()
  sdk.end({score: 5})
  assert.deepEqual(scores(), [['default', 5]])
})

test('a score sent during a round is not repeated by end, including on subsequent rounds', async () => {
  const {sdk, scores, data} = await fixture()
  for (const method of ['score', 'submitScore']) {
    sdk.play()
    sdk[method](12, 'arcade')
    sdk.end({score: 12, mode: 'arcade'})
  }
  assert.deepEqual(scores(), [['arcade', 12], ['arcade', 12]])
  assert.equal(data('run').length, 2)
  assert.deepEqual(data('gameplay').map(x => x.on), [true, false, true, false])
})

test('standalone calls and distinct modes remain independent', async () => {
  const {sdk, scores} = await fixture()
  sdk.score(10)
  sdk.submitScore(10)
  sdk.play()
  sdk.score(10, 'bonus')
  sdk.end({score: 10})
  assert.deepEqual(scores(), [['default', 10], ['default', 10], ['bonus', 10], ['default', 10]])
})

test('host pause and hidden tab stay independent and do not split a round', async () => {
  const {sdk, host, hidden, scores, data} = await fixture()
  const transitions = []
  for (const name of ['pause', 'resume']) sdk.on(name, () => transitions.push(name))
  sdk.play()
  sdk.score(7)
  host('pause')
  hidden(true)
  host('resume')
  assert.equal(sdk.paused, true)
  hidden(false)
  assert.equal(sdk.paused, false)
  sdk.end({score: 7})
  assert.deepEqual(transitions, ['pause', 'resume'])
  assert.equal(data('run').length, 1)
  assert.deepEqual(scores(), [['default', 7]])
})

test('low-level run.end records a result without submitting a score', async () => {
  const {sdk, scores, data} = await fixture()
  for (const [score, expected] of [[0, 0], [' 23.9 ', 23], ['', null], [Symbol(), null]]) {
    sdk.run.start()
    sdk.run.end({score})
    assert.equal(sdk.run.last.score, expected)
    assert.equal(data('run').at(-1).score, expected)
    assert.equal(sdk.run.active, false)
  }
  assert.deepEqual(scores(), [])
  assert.deepEqual(data('gameplay'), [])
})

test('legacy numeric strings and mode aliases normalize before duplicate checks', async () => {
  const {sdk, scores} = await fixture()
  sdk.play()
  sdk.score('  0  ', 'Not a valid mode')
  sdk.submitScore(0, 'default')
  sdk.score(' 12.8 ', 'arcade')
  sdk.end({score: 12, mode: 'arcade'})
  assert.deepEqual(scores(), [['default', 0], ['arcade', 12]])
  sdk.play()
  sdk.end({score: ' 0 '})
  assert.deepEqual(scores().at(-1), ['default', 0])
  assert.equal(scores().length, 3)
})

test('an invalid low-level replay does not replace an active round or its score history', async () => {
  const {sdk, scores, data} = await fixture()
  const seed = sdk.play()
  sdk.run.input(1, 4)
  sdk.score(2)
  assert.equal(sdk.run.start({replay: {seed: 0, hz: 60, inputs: [1]}}), -1)
  assert.equal(sdk.run.active, true)
  assert.equal(sdk.run.seed, seed)
  assert.equal(sdk.run.replaying, false)
  sdk.end({score: 2, steps: 2})
  assert.deepEqual(data('run').map(run => run.inputs), [[1, 4]])
  assert.deepEqual(scores(), [['default', 2]])
})

test('same-handler end then score is one result, without suppressing another run', async () => {
  const {sdk, scores} = await fixture()
  sdk.play()
  sdk.end({score: 8})
  sdk.submitScore(8)
  sdk.score(8, 'bonus')
  sdk.play()
  sdk.end({score: 8})
  await Promise.resolve()
  sdk.score(8)
  assert.deepEqual(scores(), [['default', 8], ['bonus', 8], ['default', 8], ['default', 8]])
})

test('explicit null replay is invalid but a zero seed is valid', async () => {
  const {sdk, data} = await fixture()
  assert.equal(sdk.play({replay:null}), -1)
  assert.equal(sdk.run.active, false)
  assert.equal(sdk.play({replay:{seed:0,hz:60,inputs:[]}}), 0)
  assert.deepEqual(data('gameplay'), [])
})

test('SDK metadata, upload check and offline declarations agree', async () => {
  const {createHash} = await import('node:crypto')
  const {KIT_VERSION, OFFICIAL_SDK} = await import('./rules.mjs')
  const json = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
  const rules = json('./loopcade-rules.json')
  assert.equal((await fixture()).sdk.version, KIT_VERSION)
  assert.equal(json('../public/loopcade.json').kit, KIT_VERSION)
  assert.equal(rules.sdk, KIT_VERSION)
  assert.equal(createHash('sha256').update(source).digest('hex'), OFFICIAL_SDK[KIT_VERSION])
  for (const version of ['1.5.0', KIT_VERSION]) {
    assert.ok(OFFICIAL_SDK[version])
    assert.ok(rules.offline.sdk_versions.includes(version))
  }
})
