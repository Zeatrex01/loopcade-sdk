import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { run, versionRecord } from './protection.mjs'

function project(t, manifest = 'loopcade.json') {
  const root = mkdtempSync(join(tmpdir(), 'kit-version-'))
  t.after(() => rmSync(root, {recursive: true, force: true}))
  const dir = join(root, 'dist')
  mkdirSync(join(dir, 'art'), {recursive: true})
  writeFileSync(join(dir, 'index.html'), '<canvas></canvas>')
  writeFileSync(join(dir, 'art', 'item.png'), Buffer.from([0,9,255,2]))
  const meta = {id:'test-game', version:'1.0.0', kit:'1.5.0', title:'PRIVATE'}
  const put = (path, data) => writeFileSync(join(root, path), JSON.stringify(data))
  put('dist/' + manifest, meta)
  const exec = (...args) => {
    const child = spawnSync(process.execPath, [resolve('tools/protection.mjs'), ...args],
      {cwd:root, encoding:'utf8'})
    assert.equal(child.status, 0, child.stderr)
    return JSON.parse(child.stdout)
  }
  return {dir, root, meta, put, exec}
}

test('local file list matches the upload digest and keeps dates unverified', t => {
  const {dir, root} = project(t)
  const before = readdirSync(root, {recursive:true})
  const record = versionRecord(dir)
  const hash = b => createHash('sha256').update(b).digest('hex')
  const rows = ['art/item.png','index.html','loopcade.json'].map(path =>
    hash(readFileSync(join(dir, path))) + '  ' + path + '\n')
  assert.equal(record.package.sha256, hash(rows.join('')))
  assert.equal(record.package.files, 3)
  assert.equal(record.package.bytes, record.files.reduce((sum,f)=>sum+f.size, 0))
  assert.equal(record.first_uploaded_at, null)
  assert.equal(record.published_at, null)
  assert.equal(record.origin, null)
  assert.deepEqual(record.history, [])
  assert.doesNotMatch(JSON.stringify(record), /PRIVATE|<canvas>|kit-version-/)
  assert.deepEqual(readdirSync(root,{recursive:true}), before)
  writeFileSync(join(dir,'art','item.png'),Buffer.from([0,9,255,3]))
  assert.notEqual(versionRecord(dir).package.sha256, record.package.sha256)
})

test('prior statements and build history require explicit inputs for the same game', t => {
  const {dir,root,put,meta} = project(t)
  const old = versionRecord(dir)
  put('old.json', old)
  put('dist/loopcade.json', {...meta,version:'1.1.0'})
  put('statement.json', {published:true,places:'Demo store',other:'PRIVATE'})
  const args = [dir,'--origin',join(root,'statement.json'),'--previous',join(root,'old.json')]
  const current = run(args)
  assert.equal(current.history[0].sha256,old.package.sha256)
  assert.equal(current.history[0].version,'1.0.0')
  assert.equal(current.game.version,'1.1.0')
  assert.deepEqual(current.origin,{published:true,places:'Demo store'})
  put('old.json', {...old, game:{...old.game,id:'unrelated'}})
  assert.equal(run(args).status, 'unavailable')
  old.files[0].sha256 = '0'.repeat(64)
  put('old.json', old)
  assert.equal(run(args).status, 'unavailable')
  assert.equal(run([dir]).format, 'loopcade-version/1')
})

test('a legacy manifest can be selected without rewriting any game file', t => {
  const {dir,root,exec} = project(t,'legacy.json')
  const args = ['dist','--manifest','legacy.json','--save','web-1']
  const files = readdirSync(dir,{recursive:true})
  const result = exec(...args)
  assert.equal(result.status, 'saved')
  const path = join(root,result.file)
  const original = readFileSync(path,'utf8')
  assert.equal(JSON.parse(original).package.sha256, result.sha256)
  assert.equal(exec(...args).status, 'unavailable')
  assert.equal(readFileSync(path,'utf8'),original)
  assert.deepEqual(readdirSync(dir,{recursive:true}),files)
  assert.equal(exec('dist','--manifest','../legacy.json').status,'unavailable')
})

test('missing, malformed and private inputs produce only an advisory', t => {
  const {dir,root,put,meta} = project(t)
  const bad = join(root,'bad.json')
  for (const body of ['','{"PRIVATE":', 'null','[]','{"published":true}']) {
    writeFileSync(bad,body)
    for (const flag of ['--origin','--previous']) {
      const result=run([dir,flag,bad])
      assert.equal(result.status,'unavailable')
      assert.doesNotMatch(JSON.stringify(result), /PRIVATE|kit-version-/)
    }
  }
  for (const value of [null,{}, {...meta,version:'unfinished'}, {...meta,id:'invalid id'}]) {
    put('dist/loopcade.json',value)
    assert.equal(run([dir]).status,'unavailable')
  }
  put('dist/loopcade.json',meta)
  put('dist/.env','PRIVATE')
  const result = run([dir,'--save','invalid'])
  assert.equal(result.status,'unavailable')
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|\.env/)
  assert.deepEqual(readdirSync(root).sort(),['bad.json','dist'])
})

test('a misplaced version record triggers advice without blocking the build', t => {
  const {dir,root,put} = project(t)
  mkdirSync(join(root,'src'))
  writeFileSync(join(root,'src/main.js'),'export const ready = true')
  const previous = versionRecord(dir)
  put('dist/renamed.json', previous)
  const audit = spawnSync(process.execPath,[resolve('tools/prepare.mjs'),'--dist','dist'],
    {cwd:root, encoding:'utf8'})
  assert.equal(audit.status,0,audit.stderr)
  assert.match(audit.stdout,/review version-record renamed.json/,audit.stderr)
  assert.doesNotMatch(audit.stdout, new RegExp(previous.package.sha256))
  assert.equal(run([dir]).status,'unavailable')
  assert.deepEqual(JSON.parse(readFileSync(join(dir,'renamed.json'))),previous)
})

test('never follow linked folders or write a version record inside the build', t => {
  const {root,dir,exec} = project(t)
  // A junction on Windows works without enabling developer mode.
  symlinkSync(dir,join(root,'.loopcade'),'junction')
  assert.equal(exec('dist','--save','inside').status,'unavailable')
  assert.equal(exec('.loopcade').status,'unavailable')
  symlinkSync(join(dir,'art'),join(dir,'link'),'junction')
  assert.equal(run([dir]).status,'unavailable')
  assert.deepEqual(readdirSync(dir).sort(),['art','index.html','link','loopcade.json'])
})
