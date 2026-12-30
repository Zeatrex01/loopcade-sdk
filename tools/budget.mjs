// Installed as tools/budget.mjs. This local preflight runs before the Kit's full verifier.
import { lstatSync, opendirSync, readFileSync } from 'node:fs';

import { createHash } from 'node:crypto';
class BudgetError extends Error {}
const source = import.meta.url.endsWith('/kit-budget.mjs');
const policyURL = new URL(source ? '../public/loopcade-rules.json' : './loopcade-rules.json', import.meta.url);
const mb = bytes => (bytes / 1048576).toFixed(2) + ' MiB';
const byteCount = n => n + (Math.abs(n) === 1 ? ' byte' : ' bytes');

function fileAdvice(path) {
  if (/^loopcade\/sdk-/.test(path)) return 'Keep the official SDK unchanged.';
  if (/\.(png|jpe?g|gif|avif|webp)$/i.test(path)) return 'Resize to the displayed resolution and compare WebP output.';
  if (/\.(mp3|wav|ogg|m4a|aac)$/i.test(path)) return 'Trim silence and compare Ogg or M4A compression.';
  if (/\.(glb|gltf|ktx2|basis)$/i.test(path)) return 'Remove unused meshes and downsize textures.';
  if (/\.(js|mjs|wasm)$/i.test(path)) return 'Remove unused imports and check for duplicate libraries.';
  if (/\.(ttf|woff2?|otf)$/i.test(path)) return 'Subset the needed glyphs and use WOFF2.';
  if (/\.(webm|mp4)$/i.test(path)) return 'Trim the clip and reduce video resolution.';
  return 'Remove unused data and duplicate content.';
}

function budget(dir, limits, { ALLOWED, checkManifest, detectBundled, importMapTargets, findExternal }, safety) {
  const { privateBuildPath, privateBuildContent, textualBuildPath } = safety;
  const offline = dir === 'dist-offline';
  const maxFiles = offline ? limits.offline_max_files : limits.max_files;
  const pathRule = offline ? /^[\w.\-/]+$/ : /^[\w. /()@+-]+$/;
  const files = new Map(), errors = new Set();
  const shared = new Map(), bundled = new Set(), advice = new Set(), fingerprints = new Map();
  let bytes = 0;

  // Count unpacked bytes without buffering the build. Never walk links or echo suspect paths.
  function walk(prefix) {
    const folder = opendirSync(dir + '/' + prefix);
    try {
      for (let entry; (entry = folder.readSync());) {
        const path = prefix + entry.name;
        if (privateBuildPath(path))
          throw new BudgetError('Remove developer files, secrets and reports from the game output.');
        if (path.length > 300 || !pathRule.test(path)) throw new BudgetError('Use supported relative file names for this build.');
        const stat = lstatSync(dir + '/' + path);
        if (stat.isDirectory()) { walk(path + '/'); continue; }
        if (!stat.isFile()) throw new BudgetError('Remove symbolic links and special files from the build.');
        if (!ALLOWED.has(path.split('.').pop().toLowerCase())) throw new BudgetError('Remove file types outside the Loopcade allowlist.');
        files.set(path, stat.size);
        bytes += stat.size;
        if (files.size > maxFiles) throw new BudgetError('Too many files. This build allows at most ' + maxFiles + ' files.');
      }
    } finally { folder.closeSync(); }
  }

  if (!lstatSync(dir).isDirectory()) throw new BudgetError('Use a real build directory without symbolic links.');
  walk('');
  for (const name of limits.required) if (!files.get(name)) errors.add('Missing or empty root file ' + name + '.');
  if (bytes > limits.max_bytes) errors.add('Remove at least ' + byteCount(bytes - limits.max_bytes) + ' before verification.');
  if (!errors.size) {
    for (const path of files.keys()) {
      if (files.get(path) >= 16384) {
        const key = createHash('sha256').update(readFileSync(dir + '/' + path)).digest('hex');
        if (fingerprints.has(key)) advice.add('Duplicate file: ' + path + ' matches ' + fingerprints.get(key) + '. Reuse one copy.');
        else fingerprints.set(key, path);
      }
      if (!textualBuildPath(path)) continue;
      const body = readFileSync(dir + '/' + path, 'utf8');
      if (privateBuildContent(path, body))
        throw new BudgetError('Keep keys, recordings, plans and agent reports outside game builds.');
      if (/\.html?$/i.test(path)) {
        if (offline && /<script\b[^>]*\btype\s*=\s*["']?(?:module|importmap)\b|<base\b/i.test(body))
          errors.add('Offline requires classic scripts, local files and no import maps or base tag.');
        for (const {lib} of importMapTargets(body, { strict: true })) {
          if (!lib) errors.add('Invalid import map or unsupported shared library address. Use a local file or a pinned shelf entry.');
          else shared.set(lib.name+'@'+lib.version,lib);
        }
      }
      if (/\.(?:m?js|html?)$/i.test(path)) {
        if (offline && findExternal(path,body).length)
          errors.add('Offline builds cannot request external scripts or services. Bundle dependencies locally.');
        for (const lib of detectBundled(body)) bundled.add(lib.name);
      }
      if (path !== 'loopcade.json') continue;
      let game;
      try { game = JSON.parse(body); } catch { /* Report a fixed message without the document. */ }
      const issues = checkManifest(game, { lang: 'en' });
      if (issues.length) {
        for (const issue of issues) errors.add(issue);
        continue;
      }
      const images = [game.cover, ...(game.screenshots || [])];
      if (images.some(name => name && !files.has(name))) errors.add('Include all declared cover and screenshot files.');
      if (images.some(name => files.get(name) > limits.image_max_bytes))
        errors.add('Each declared cover and screenshot must fit in ' + mb(limits.image_max_bytes) + '.');
    }
  }

  for (const name of new Set([...shared.values()].map(lib => lib.name))) {
    if ([...shared.values()].filter(lib => lib.name === name).length > 1)
      advice.add('Multiple shared versions of ' + name + '. Check the dependency tree before changing versions.');
  }
  if (!offline) for (const name of bundled)
    advice.add([...shared.values()].some(lib=>lib.name===name) ? 'Both shared and bundled ' + name + ' detected. Check for duplicate imports.' :
      'Bundled ' + name + ' detected. Check version compatibility before choosing the shelf.');
  // Decimal, unpacked project target. Keep the independent Fast Open and upload policies intact.
  const targetBytes = 5_000_000;
  const mobile_target = { bytes:targetBytes, scope:'unpacked', excess_bytes:Math.max(0,bytes-targetBytes),
    status:errors.size?'incomplete':bytes>targetBytes?'review':'within-target' };
  const largest = Array.from(files, ([path, bytes]) => ({ path, bytes }))
    .sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path, 'en'))
    .slice(0, 3).map(file => ({ ...file, advice: fileAdvice(file.path) }));
  return {
    format: 'loopcade-budget/1', ok: errors.size === 0, directory: dir,
    bytes, mobile_target, max_bytes: limits.max_bytes, remaining_bytes: limits.max_bytes - bytes,
    files: files.size, max_files: maxFiles, fast_open_bytes: limits.fast_open_bytes,
    fast_open: bytes <= limits.fast_open_bytes && errors.size === 0,
    bytes_to_fast_open: Math.max(0, bytes - limits.fast_open_bytes),
    shared: [...shared.keys()], shared_bytes: [...shared.values()].reduce((n,lib)=>n+lib.bytes,0),
    advice: [...advice].slice(0,10), largest, errors: [...errors]
  };
}

function display(result) {
  if (process.argv.includes('--json')) console.log(JSON.stringify(result));
  else {
    if (result.directory) {
      console.log(result.directory + ' unpacked · ' + mb(result.bytes) + ' / ' + mb(result.max_bytes)
        + ' · ' + byteCount(result.remaining_bytes) + ' remaining · ' + result.files + ' / ' + result.max_files + ' files');
      console.log('Mobile goal · 5 MB unpacked · ' + result.mobile_target.status +
        (result.mobile_target.excess_bytes ? ' · review ' + byteCount(result.mobile_target.excess_bytes) + ' over target' : ''));
      console.log('Fast Open target · ' + mb(result.fast_open_bytes) + (result.bytes_to_fast_open
        ? ' · save ' + byteCount(result.bytes_to_fast_open) + ' to reach it' : ' · within size target'));
      if (result.shared.length) console.log('Shared libraries (outside ZIP, cold cache estimate): ' + result.shared.join(', ') + ' · ' + mb(result.shared_bytes));
      for (const note of result.advice) console.log('Note: ' + note);
      for (const item of result.largest) console.log('  ' + item.path + ' · ' + byteCount(item.bytes) + ' · ' + item.advice);
    }
    for (const issue of result.errors) console.error(issue);
  }
  if (!result.ok) process.exitCode = 1;
}

try {
  const args = process.argv.slice(2);
  const policy = JSON.parse(readFileSync(policyURL, 'utf8'));
  const limits = policy.package;
  if (policy.format !== 'loopcade-rules/1' ||
      ![limits.max_bytes, limits.fast_open_bytes, limits.image_max_bytes, limits.max_files, limits.offline_max_files]
        .every(n => Number.isSafeInteger(n) && n > 0) || !Array.isArray(limits.required))
    throw new BudgetError('Restore the Loopcade policy from the Kit.');
  if (args.length === 1 && args[0] === '--rules') console.log(JSON.stringify(policy, null, 2));
  else {
    const options = args.filter(arg => arg !== '--json' && arg !== '--offline');
    const dir = options[0] ?? (args.includes('--offline') ? 'dist-offline' : 'dist');
    if (options.length > 1 || !['dist', 'dist-offline'].includes(dir) || (args.includes('--offline') && dir !== 'dist-offline'))
      throw new BudgetError('Run npm run rules or npm run budget -- [dist|dist-offline] [--json].');
    const rules = await import(source ? '../api/_lib/kit.js' : './rules.mjs');
    const safety = await import(source ? '../src/lib/build-policy.js' : './build-policy.mjs');
    display(budget(dir, limits, rules, safety));
  }
} catch (error) {
  // Native filesystem and parse errors can contain local paths or file contents.
  const message = error instanceof BudgetError ? error.message : 'Cannot inspect the Kit or output folder. Check the Kit files and build the game first.';
  display({ format: 'loopcade-budget/1', ok: false, errors: [message] });
}
