// Explicit local imports only. No game build hook, downloads or project discovery.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'

const read = file => readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
const json = file => JSON.parse(read(file))
// Toolbox distributes standalone UMD files, sometimes inside a type=module checkout.
// Like Python and Vite below, this executes code from an explicitly trusted installation.
function toolboxModule(path) {
  const mod = { exports: {} }
  runInNewContext(read(path), { module: mod }, { timeout: 3000 })
  return mod.exports
}
const record = value => value && typeof value === 'object' && !Array.isArray(value)
const skip = warning => ({ status: 'unavailable', warning })

function queryArtbench(options, limit, offset) {
  if (!options.root || !options.project) throw Error('Supply --catalog or both --root and --project.')
  const root = resolve(options.root)
  if (!existsSync(resolve(root, 'artbench/__main__.py'))) throw Error('Artbench source folder unavailable.')
  const args = ['-B', '-m', 'artbench', 'call', 'catalog', '--project', options.project, '--compact']
  const fields = { detail: 'full', search: options.query, kind: options.kind, usage: options.usage, limit, offset }
  for (const [k,v] of Object.entries(fields)) if (v !== undefined) args.push('--arg', k + '=' + v)
  const run = spawnSync(process.env.LOOPCADE_PYTHON || 'python', args, {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 8 * 1024 * 1024
  })
  if (run.status !== 0) throw Error('Artbench catalog unavailable. Check the project ID, Python and engine inventory.')
  return JSON.parse(run.stdout)
}

export function searchAssets(options) {
  const limit = Number(options.limit ?? 25), offset = Number(options.offset ?? 0)
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500 || !Number.isSafeInteger(offset) || offset < 0)
    throw Error('Use a limit of 1 to 500 and a nonnegative offset.')
  const snapshot = options.catalog
  if (snapshot && (options.root || options.project)) throw Error('Choose one catalog source.')
  const data = snapshot ? json(snapshot) : queryArtbench(options, limit, offset)
  if (!Array.isArray(data?.assets)) throw Error('Expected an Artbench catalog with an assets array.')
  const query = (options.query ?? '').trim().toLowerCase()
  const results = []
  let invalid = 0
  for (const row of data.assets) {
    const path = typeof row?.path === 'string' ? row.path : row?.id?.replace?.(/^engine:/, '')
    if (!path || /^(?:[a-z]:|[/\\]|~)|(?:^|[/\\])\.\.(?:[/\\]|$)/i.test(path) || typeof row.kind !== 'string') {
      invalid++
      continue
    }
    const name = path.split(/[/\\]/).at(-1)
    if (snapshot && (!path.toLowerCase().includes(query) || (options.kind && options.kind !== row.kind) ||
        (options.usage && options.usage !== row.usage))) continue
    results.push({ name, path, kind: row.kind, usage: row.usage || 'unknown',
      license: typeof row.license === 'string' && row.license.trim() ? row.license : 'unknown' })
  }
  if (data.assets.length && invalid === data.assets.length) throw Error('No usable relative catalog paths.')
  return { status: 'read', source: snapshot ? 'snapshot' : 'artbench', offset, skipped: invalid,
    total: snapshot ? results.length : data.total, assets: snapshot ? results.slice(offset, offset + limit) : results }
}

export function inspectRig(options) {
  if (!options.root || !options.file) throw Error('Supply a trusted Toolbox --root and a skeleton --file.')
  const core = resolve(options.root, 'site/core')
  const sk = json(options.file)
  if (!record(sk)) throw Error('Expected a skeleton object.')
  const { check } = toolboxModule(resolve(core, 'spinecheck.js'))
  const findings = check(sk)
  const result = { status: findings.length ? 'review' : 'checked', findings, clips: Object.keys(sk.animations ?? {}) }
  if (options.before) {
    const before = json(options.before)
    if (!Array.isArray(before?.bones) || !Array.isArray(sk.bones)) throw Error('Both rigs need a bones array to compare.')
    const { diff } = toolboxModule(resolve(core, 'skeldiff.js'))
    const change = diff(before, sk)
    result.changes = { rigChanged: change.rigDokunuldu, removedBones: change.rig.kemik.silinen,
      removedClips: change.animasyon.silinen, addedClips: change.animasyon.eklenen, changedClips: change.animasyon.degisen }
    if (change.rigDokunuldu || change.animasyon.silinen.length) result.status = 'review'
  }
  return result
}

async function prepareKeyframe({ root, out }) {
  if (!root || !out?.endsWith('.mjs')) throw Error('Supply a trusted Keyframe --root and a new .mjs --out file.')
  const license = read(resolve(root, 'LICENSE'))
  if (!license.startsWith('MIT License') || !license.includes('Keyframe') || license.includes('*/'))
    throw Error('Check the Keyframe license before bundling.')
  const { build } = await import('vite')
  const entry = resolve('kit-keyframe-entry.mjs')
  const [result] = await build({
    configFile: false, envFile: false, publicDir: false, logLevel: 'silent',
    plugins: [{
      name: 'kit-keyframe',
      resolveId(id) {
        if (id === entry) return '\0' + entry
        if (id === 'kit:engine') return resolve(root, 'src/engine/index.js')
        if (id === 'kit:canvas') return resolve(root, 'src/engine/canvas.js')
      },
      load(id) {
        if (id === '\0' + entry) return 'export {compileSkeleton, Pose, Mixer, parseAtlas, atlasRegions, collectDraws} from "kit:engine"; export {createCanvasRenderer} from "kit:canvas"'
      }
    }],
    build: { write: false, lib: { entry, formats: ['es'] } }
  })
  const [chunk] = result.output
  if (result.output.length !== 1 || chunk.type !== 'chunk' || chunk.imports.length || chunk.dynamicImports.length)
    throw Error('Expected a self-contained Keyframe module.')
  const code = '/*!\n' + license.replaceAll('\r\n','\n') + '\n*/\n' + chunk.code
  writeFileSync(out, code, { flag: 'wx' })
  return { status: 'created', bytes: Buffer.byteLength(code), license: 'MIT' }
}

export async function run(args) {
  try {
    const [command, ...rest] = args
    const flags = { search: ['root','project','catalog','query','kind','usage','limit','offset'],
      rig: ['root','file','before'], keyframe: ['root','out'] }
    if (!Object.hasOwn(flags, command)) return skip('Choose search, rig or keyframe. See ART.md.')
    const options = Object.fromEntries(flags[command].map(name => [name, { type: 'string' }]))
    const { values } = parseArgs({ args: rest, options })
    if (command === 'search') return searchAssets(values)
    if (command === 'rig') return inspectRig(values)
    return await prepareKeyframe(values)
  } catch (err) {
    if (err.code === 'EEXIST') return skip('Output already exists. Choose another name.')
    if (err.code === 'ENOENT' || err.code === 'MODULE_NOT_FOUND') return skip('Local file or tool missing. Check ART.md.')
    if (err instanceof SyntaxError) return skip('Cannot read JSON. Check the input file.')
    return skip(err.message)
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  console.log(JSON.stringify(await run(process.argv.slice(2)), null, 2))
