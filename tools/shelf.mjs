/* Loopcade shelf: shared, pinned libraries the player host serves once for every game (spec/libs.json).
   A game built with the shelf does not carry three.js or Phaser in its own files: index.html gets an import map
   that points the bare import ('three', 'phaser') at the shelf address. The browser caches the file once for all games.

   Rules (spec/libs.json "rule"): at most 2 versions per library; a published path never changes and is never removed.

   Used by:
     vite.config.ts   shelf()                    build: mark shelf libraries external + write the import map
                                                 (npm run build:standalone bundles them instead, for other hosts)
     tools/rules.mjs  SHELF, detectBundled()     W108: a shelf library copied into the build; import map paths
                                                 (rules.mjs keeps its own copy of the list: the site uses that file alone)
     tools/check.mjs  shelfFile()                serves shelf files locally while the game is played
   Command line:
     node tools/shelf.mjs fetch [dir]   builds every shelf file from the npm registry into dir (default shelf/),
                                        checks each SHA-256 against spec/libs.json; the site copies dir to /lib/
     node tools/shelf.mjs hash  [dir]   prints the SHA-256 of the files in dir (after a new version is added) */
import { readFileSync, existsSync, mkdirSync, writeFileSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { detectBundled, importMapTargets } from './rules.mjs';
export { detectBundled, importMapTargets };

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SHELF = JSON.parse(readFileSync(join(KIT, 'spec/libs.json'), 'utf8'));
const sha256 = b => createHash('sha256').update(b).digest('hex');

/** The full address of a shelf entry's import: https://play.loopcade.games/lib/three/0.180.0/three.module.min.js */
export const shelfUrl = lib => `${SHELF.base}${lib.name}/${lib.version}/${lib.entry}`;

/** The shelf entry for an import name and an installed version (exact match), or null. */
export function findLib(name, version) {
  return SHELF.libs.find(l => l.import === name && l.version === version) || null;
}

/** Shelf versions of one library, newest first. */
export const versionsOf = name => SHELF.libs.filter(l => l.import === name).map(l => l.version).sort(cmpVer).reverse();
function cmpVer(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
/** The shelf version closest to a given one (same major first, then the newest). */
export function nearest(name, version) {
  const all = versionsOf(name);
  if (!version) return all[0] || null;
  const major = String(version).split('.')[0];
  return all.find(v => v.split('.')[0] === major) || all[0] || null;
}

/** The import map tag for the given shelf entries. */
export const importMapTag = libs => `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(libs.map(l => [l.import, shelfUrl(l)])) })}</script>`;

/** Installed version of a package in a game project (node_modules/<name>/package.json), or null. */
function installed(root, name) {
  try { return JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')).version; } catch { return null; }
}

/**
 * Vite plugin. On `vite build` every shelf library the game uses at a shelf version is left out of the bundle and
 * index.html gets the import map. `vite build --mode standalone` (npm run build:standalone) bundles everything, for
 * hosts other than Loopcade. A library at a version that is not on the shelf is bundled too, with a console note.
 * Dev server (`vite`) is untouched: imports resolve from node_modules as usual.
 */
export function shelf(opts = {}) {
  let use = [];
  return {
    name: 'loopcade-shelf',
    apply: 'build',
    config(config, env) {
      use = [];
      if (env.mode === 'standalone') return;
      const root = opts.root || config.root || process.cwd();
      for (const name of [...new Set(SHELF.libs.map(l => l.import))]) {
        const v = installed(root, name);
        if (!v) continue;
        const lib = findLib(name, v);
        if (lib) use.push(lib);
        else console.warn(`[loopcade-shelf] ${name} ${v} is not on the shelf (${versionsOf(name).join(', ')}); keeping the installed version in the bundle.`);
      }
      if (!use.length) return;
      const ids = use.map(l => l.import);
      return { build: { rollupOptions: { external: id => ids.includes(id) } } };
    },
    transformIndexHtml(html, ctx) {
      // Only package roots are shared. Vite bundles subpaths and addons locally.
      const imports = new Set(Object.values(ctx.bundle || {}).filter(item => item.type === 'chunk')
        .flatMap(item => [...item.imports, ...item.dynamicImports]));
      const needed = use.filter(lib => imports.has(lib.import));
      if (!needed.length) return html;
      if (/<script\b[^>]*\btype\s*=\s*["']?importmap\b/i.test(html))
        throw Error('Custom import map conflicts with Loopcade shelf. Use one map or build:standalone.');
      const tag = importMapTag(needed);
      // The import map must come before any module script.
      return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + '\n    ' + tag) : tag + html;
    }
  };
}

/** Bytes of one shelf file for local play (check:site): from shelf/ if present, else built from npm into a cache. */
export async function shelfFile(path, {localOnly = false} = {}) {
  const [name, version, ...rest] = path.split('/');
  const lib = SHELF.libs.find(l => l.name === name && l.version === version);
  const file = rest.join('/');
  if (!lib || !Object.hasOwn(lib.files, file)) return null;
  for (const dir of [join(KIT, 'shelf'), join(KIT, 'node_modules/.cache/loopcade-shelf')]) {
    const p = join(dir, name, version, file);
    if (existsSync(p)) { const b = readFileSync(p); if (sha256(b) === lib.files[file]) return b; }
  }
  if (localOnly) return null;
  await build(lib, join(KIT, 'node_modules/.cache/loopcade-shelf'));
  return readFileSync(join(KIT, 'node_modules/.cache/loopcade-shelf', name, version, file));
}

/** Builds one shelf entry from its npm tarball into dir/<name>/<version>/ and checks every SHA-256. */
async function build(lib, dir) {
  const out = join(dir, lib.name, lib.version);
  mkdirSync(out, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'shelf-'));
  try {
    const url = `https://registry.npmjs.org/${lib.npm}/-/${lib.npm}-${lib.version}.tgz`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    writeFileSync(join(tmp, 'p.tgz'), Buffer.from(await res.arrayBuffer()));
    execFileSync('tar', ['xzf', 'p.tgz'], { cwd: tmp });
    for (const [file, how] of Object.entries(lib.make)) {
      const dst = join(out, file);
      if (how.copy) copyFileSync(join(tmp, 'package', how.copy), dst);
      else if (how.minify) {
        const { transform } = await import('esbuild');
        const r = await transform(readFileSync(join(tmp, 'package', how.minify), 'utf8'), { minify: true, format: 'esm', target: 'es2020', legalComments: 'inline' });
        writeFileSync(dst, r.code);
      } else if (how.text) writeFileSync(dst, how.text);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  for (const [file, want] of Object.entries(lib.files)) {
    const got = sha256(readFileSync(join(out, file)));
    if (want && got !== want) throw new Error(`shelf ${lib.name} ${lib.version} ${file}: SHA-256 ${got}, spec/libs.json says ${want}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, dir = join(KIT, 'shelf')] = process.argv.slice(2);
  if (cmd === 'fetch') {
    for (const lib of SHELF.libs) { await build(lib, dir); console.log(`✓ ${lib.name} ${lib.version}`); }
  } else if (cmd === 'hash') {
    for (const lib of SHELF.libs) {
      let bytes = 0; const files = {};
      for (const f of Object.keys(lib.make)) { const b = readFileSync(join(dir, lib.name, lib.version, f)); files[f] = sha256(b); bytes += b.length; }
      console.log(JSON.stringify({ name: lib.name, version: lib.version, bytes, files }));
    }
  } else { console.log('usage: node tools/shelf.mjs fetch|hash [dir]'); process.exit(1); }
}
