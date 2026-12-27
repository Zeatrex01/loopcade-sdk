// Local release records only. No game code runs, no upload and no build hook.
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { privateBuildContent, privateBuildPath } from './build-policy.mjs'
import { packageFiles, packageSummary } from './package-files.mjs'

const format = 'loopcade-version/1'
const version = v => typeof v === 'string' && /^\d{1,10}\.\d{1,10}\.\d{1,10}$/.test(v)
const validPath = p => typeof p === 'string' && /^[\w. /()@+-]{1,300}$/.test(p) &&
  !p.split('/').some(part => !part || part === '.' || part === '..') && !privateBuildPath(p)
const parse = body => JSON.parse(body.toString('utf8').replace(/^\uFEFF/, ''))

function readRecord(file) {
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.size > 1024 * 1024) throw Error('Choose a small, local JSON file.')
  return parse(readFileSync(file))
}

// Only the developer can supply this optional statement. It is never verified here.
function declaration(file) {
  if (file === undefined) return null
  const {published, places = ''} = readRecord(file) ?? {}
  if (typeof published !== 'boolean' || typeof places !== 'string' || places.length > 300 ||
      published !== Boolean(places.trim()) || /[\u0000-\u001f]/.test(places) ||
      privateBuildContent('origin.json', places)) throw Error('Check the prior publication statement.')
  return {published, places: places.trim()}
}

function previousBuild(file, id) {
  const old = readRecord(file)
  const invalid = () => { throw Error('Choose an intact local version record for the same game.') }
  if (old?.format !== format || old.game?.id !== id || !version(old.game.version) ||
      !Array.isArray(old.files) || !old.files.length || !old.package ||
      typeof old.recorded_at !== 'string' || !Number.isFinite(Date.parse(old.recorded_at))) invalid()
  let last = ''
  for (const row of old.files) {
    if (!validPath(row?.path) || row.path <= last || !Number.isSafeInteger(row.size) || row.size < 0 ||
        typeof row.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(row.sha256)) invalid()
    last = row.path
  }
  const summary = packageSummary(old.files)
  if (Object.keys(summary).some(key => summary[key] !== old.package[key])) invalid()
  return {version: old.game.version, recorded_at: new Date(old.recorded_at).toISOString(), ...summary}
}

export function versionRecord(dir, {manifest = 'loopcade.json', origin, previous = []} = {}) {
  if (!/^[\w.-]+\.json$/i.test(manifest) || !validPath(manifest)) throw Error('Choose a root manifest filename.')
  if (!lstatSync(dir).isDirectory() || !lstatSync(join(dir, manifest)).isFile() ||
      !lstatSync(join(dir, 'index.html')).isFile()) throw Error('Choose an unpacked game build.')
  let game
  const snapshot = packageFiles(dir, (path, body) => {
    const report = /\.json$/i.test(path) && /"format"\s*:\s*"loopcade-(?:version|test|audit)\/1"/.test(body)
    if (!validPath(path) || report || privateBuildContent(path, body) || (path === 'index.html' && !body.length))
      throw Error('Use a clean game build without source, private files or reports.')
    if (path !== manifest) return
    const {id, version: release, kit} = parse(body) ?? {}
    if (typeof id !== 'string' || id.length > 40 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) ||
        !version(release) || !version(kit)) throw Error('Check game id, version and SDK in the manifest.')
    game = {id, version: release, sdk: kit}
  })
  if (!game) throw Error('Check the exact spelling of the manifest filename.')
  return {
    format, recorded_at: new Date().toISOString(), game, ...snapshot,
    origin: declaration(origin), history: previous.map(file => previousBuild(file, game.id)),
    first_uploaded_at: null, published_at: null,
    notice: 'Local record only. Matching hashes identify files. Ownership and publication dates remain unverified.'
  }
}

function save(dir, name, report) {
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(name)) throw Error('Choose a short record name without folders.')
  // The destination belongs to the Kit, even when inspecting a build elsewhere.
  const folder = '.loopcade'
  const rel = relative(realpathSync(dir), join(realpathSync('.'), folder))
  if (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel))
    throw Error('Run this command outside the game build.')
  if (!existsSync(folder)) mkdirSync(folder, {mode: 0o700})
  if (!lstatSync(folder).isDirectory()) throw Error('Use a local .loopcade folder without links.')
  const file = join(folder, name + '-version.json')
  writeFileSync(file, JSON.stringify(report, null, 2) + '\n', {flag: 'wx', mode: 0o600})
  return {status: 'saved', file, sha256: report.package.sha256}
}

export function run(args) {
  try {
    const {values, positionals} = parseArgs({args, allowPositionals: true, options: {
      manifest: {type: 'string'}, origin: {type: 'string'}, previous: {type: 'string', multiple: true},
      save: {type: 'string'}
    }})
    if (positionals.length > 1) throw Error('Choose one unpacked game build.')
    const dir = resolve(positionals[0] ?? 'dist')
    const report = versionRecord(dir, values)
    return values.save === undefined ? report : save(dir, values.save, report)
  } catch (err) {
    // Never echo private paths, file content or the command line on a failed read.
    const warning = err.code === 'EEXIST' ? 'Record already exists. Choose a new name.' :
      err.code || err instanceof SyntaxError ? 'Check the local folder, JSON files and options.' : err.message
    return {status: 'unavailable', warning}
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  console.log(JSON.stringify(run(process.argv.slice(2)), null, 2))
