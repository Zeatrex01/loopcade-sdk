// Compile inputs the game uses. The optional audit must never stop development
// or packaging, including when its configuration cannot be read.
import { requirements } from './requirements.mjs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const run = (script, args, stdio) => spawnSync(process.execPath,
  [fileURLToPath(new URL(script, import.meta.url)), ...args], { stdio, encoding: 'utf8' })
const args = process.argv.slice(2)
if (!args.length && requirements().content) {
  const result = run('./content.mjs', ['build'], 'inherit')
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

const audit = run('./audit.mjs', args.length ? args : ['--source-only'], 'pipe')
if (audit.stdout) process.stdout.write(audit.stdout)
if (audit.stderr || audit.status !== 0) {
  const reason = audit.error?.message || audit.stderr?.match(/^Error: (.+)$/m)?.[1] ||
    audit.stderr?.trim().split('\n').slice(0, 2).join(' ') || 'Run npm run audit for details.'
  console.warn('Kit advice:', reason)
}
