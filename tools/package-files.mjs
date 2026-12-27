import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Same unpacked identity as the upload service and the Kit budget check.
// Paths use forward slashes on every OS. Each line ends with LF.
export function packageSummary(files) {
  const hash = createHash('sha256')
  let bytes = 0
  for (const {path, size, sha256} of files) {
    hash.update(sha256 + '  ' + path + '\n')
    bytes += size
  }
  return { sha256: hash.digest('hex'), files: files.length, bytes }
}

export function packageFiles(dir, inspect) {
  if (!lstatSync(dir).isDirectory()) throw Error('Use a build folder without symbolic links.')
  const files = []
  function walk(prefix) {
    for (const name of readdirSync(join(dir, prefix))) {
      const path = prefix + name, file = join(dir, path), stat = lstatSync(file)
      if (stat.isDirectory()) { walk(path + '/'); continue }
      if (!stat.isFile()) throw Error('Remove symbolic links and special files from the build.')
      const body = readFileSync(file)
      inspect?.(path, body)
      files.push({path, size: body.length, sha256: createHash('sha256').update(body).digest('hex')})
    }
  }
  walk('')
  files.sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
  return { package: packageSummary(files), files }
}
