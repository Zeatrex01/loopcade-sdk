import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { render } from './roadmap.mjs'
import { KIT_VERSION, OFFICIAL_SDK } from './rules.mjs'

const read = name => readFileSync(name, 'utf8').replaceAll('\r\n','\n')
const { loopcade, scripts } = JSON.parse(read('package.json'))

test('beta metadata and official SDK match the local upload rules', () => {
  const rules = JSON.parse(read('tools/loopcade-rules.json'))
  assert.equal(loopcade.distribution, rules.distribution)
  assert.equal(loopcade.sdk, rules.sdk)
  assert.equal(loopcade.sdk, KIT_VERSION)
  const sdk = readFileSync('public/loopcade/sdk-' + KIT_VERSION + '.js')
  assert.equal(createHash('sha256').update(sdk).digest('hex'), OFFICIAL_SDK[KIT_VERSION])
  for (const file of ['START.md','AGENTS.md','llms.txt','README.md','BASLA.md','CHANGELOG.md'])
    assert.ok(read(file).includes(loopcade.distribution), file)
})

test('the roadmap has matching stages, offline HTML and current Markdown', () => {
  const { tr, en } = JSON.parse(read('roadmap.json'))
  for (const plan of [tr,en]) {
    assert.deepEqual(plan.stages.map(s=>s.id),['beta','validation','later'])
    assert.ok(plan.stages.every(s=>s.items.length && s.items.every(([a,b])=>a && b)))
  }
  for (const [name,content] of Object.entries(render())) assert.equal(read(name),content,name)
  assert.doesNotMatch(read('roadmap.html'), /<script|https?:\/\//i)
})

test('local links in top-level guides resolve inside the extracted Kit', () => {
  for (const file of readdirSync('.').filter(name=>name.endsWith('.md'))) {
    for (const [,dest] of read(file).matchAll(/\]\(([^\s)]+)\)/g)) {
      if (/^(https?:|mailto:|#)/i.test(dest)) continue
      const path = dest.split('#')[0]
      assert.ok(!path.startsWith('/') && !path.split('/').includes('..') && existsSync(path),file+' '+dest)
    }
  }
})

test('development and builds never require tests, a roadmap or a version record', () => {
  for (const cmd of ['dev','build','build:standalone','build:offline']) {
    for (const prefix of ['pre','','post']) {
      assert.doesNotMatch(scripts[prefix+cmd] || '', /\btest\b|roadmap|insights|architecture|playwright|protection|check:|--strict/)
    }
  }
})

test('missing, empty, damaged or incomplete reports never claim a pass or create a file', t => {
  const dir = mkdtempSync(join(tmpdir(),'kit-report-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file = join(dir,'report.json')
  for (const body of [undefined, '', '{', 'null', '[]', '{"format":"loopcade-test/1","result":"passed","tests":{}}']) {
    if (body !== undefined) writeFileSync(file,body)
    const run = spawnSync(process.execPath,['tools/insights.mjs','--report',file,'--json'],{encoding:'utf8'})
    assert.equal(run.status,0,run.stderr)
    const result = JSON.parse(run.stdout)
    assert.ok(['unavailable','incomplete'].includes(result.qa))
    assert.equal(result.browserFps,null)
    assert.equal(existsSync(file) ? read(file) : undefined,body)
  }
})

test('sample rights follow exact bytes and never transfer to a replacement by name', async t => {
  const { checkAssets, readPlan } = await import('./assets.mjs')
  const plan = readPlan()
  const dir = mkdtempSync(join(tmpdir(),'kit-media-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file = join(dir,'cover.png')
  writeFileSync(file,readFileSync('public/cover.png'))
  assert.equal(checkAssets(dir,plan).unknown_rights,0)
  writeFileSync(file,'A new cover')
  assert.equal(checkAssets(dir,plan).unknown_rights,1)
  assert.equal(checkAssets(dir,{rights:{'cover.png':'Own artwork'}}).unknown_rights,0)
  assert.equal(checkAssets(dir).unknown_rights,1)
  assert.throws(()=>checkAssets(dir,{rightsByHash:{bad:'sample'}}),/SHA-256/)
})
