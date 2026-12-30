// Local, read-only selection report. Works before npm ci, with no network or writes.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

async function main() {
  const root = new URL('../', import.meta.url);
  const read = path => readFileSync(new URL(path, root));
  const catalog = JSON.parse(read('tools/engine-modules.json'));
  const rules = JSON.parse(read('tools/loopcade-rules.json'));
  if (catalog.format !== 'loopcade-engine-modules/1' || catalog.sdk !== rules.sdk ||
      !Array.isArray(catalog.modules) || catalog.modules.length > 64) throw Error('Invalid module catalog');
  const map = new Map();
  for (const m of catalog.modules) {
    if (!/^[a-z][a-z0-9-]+$/.test(m.id) || map.has(m.id) || !Array.isArray(m.needs) ||
        !Array.isArray(m.exports) || !Array.isArray(m.files) || !m.files.length) throw Error('Invalid module');
    map.set(m.id, m);
    for (const f of m.files) {
      if ((!/^src\/engine\/[A-Za-z][A-Za-z0-9]*\.ts$/.test(f.path) && !['src/metrics.js', 'src/metrics.d.ts'].includes(f.path)) ||
          createHash('sha256').update(read(f.path)).digest('hex') !== f.sha256) throw Error('Module hash mismatch: ' + f.path);
    }
  }
  const args = process.argv.slice(2), json = args.includes('--json');
  let names = args.filter(a => a !== '--json');
  const profiles = catalog.profiles;
  let recommendation = null;
  if (names[0] === 'auto') {
    const shelf = JSON.parse(read('spec/libs.json'));
    const versions = {};
    const pkg = JSON.parse(read('package.json'));
    const lock = JSON.parse(read('package-lock.json'));
    const exact = /^\d+\.\d+\.\d+(?:[-+][a-z0-9.-]+)?$/i;
    for (const name of new Set(shelf.libs.map(lib => lib.import))) {
      try {
        const installed = JSON.parse(read('node_modules/' + name + '/package.json'));
        if (!exact.test(installed.version)) throw Error();
        versions[name] = installed.version;
      } catch (err) {
        if (err.code !== 'ENOENT') throw Error('Cannot verify installed library version.');
        const spec = pkg.dependencies?.[name] || pkg.devDependencies?.[name];
        if (!spec) continue;
        const pinned = exact.test(spec) ? spec : lock.packages?.['node_modules/' + name]?.version;
        if (!exact.test(pinned)) throw Error('Resolve '+name+' locally before selecting a shared version.');
        versions[name] = pinned;
      }
    }
    const { recommend } = await import('./select.mjs');
    recommendation = recommend(names.slice(1), shelf, versions);
    names = recommendation.modules;
  }
  if (names.length === 0 || (names.length === 1 && names[0] === 'list')) {
    if (json) console.log(JSON.stringify(catalog, null, 2));
    else {
      console.log('npm run modules -- auto existing|puzzle|2d|platformer|3d|custom-3d|sdk-only [world effects crowd] [mobile|pc] [web|offline]');
      console.log('Profiles: ' + Object.keys(profiles).join(', '));
      for (const m of map.values()) console.log(m.id + ': ' + m.description);
      console.log('npm run modules -- <profile or module> [extra modules] [--json]');
    }
    return;
  }
  const selected = new Map(), visiting = new Set();
  const add = id => {
    if (visiting.has(id)) throw Error('Circular dependency: ' + id);
    if (selected.has(id)) return;
    const m = map.get(id);
    if (!m) throw Error('Unknown module/profile: ' + id);
    visiting.add(id);
    for (const dep of m.needs) add(dep);
    visiting.delete(id);
    selected.set(id, m);
  };
  for (const name of names) {
    if (Object.hasOwn(profiles, name)) {
      if (!Array.isArray(profiles[name])) throw Error('Invalid profile');
      for (const id of profiles[name]) add(id);
    } else add(name);
  }
  const result = {format: 'loopcade-selection/1', sdk: catalog.sdk, requested: names, recommendation, modules: [...selected.values()], note: 'Files are already in the kit. Import only selected modules from their files. Keep the signed SDK unchanged. No files changed.'};
  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(result.note);
    if (recommendation) {
      console.log(recommendation.profile + ' · ' + recommendation.why);
      for (const lib of recommendation.libraries) console.log(lib.name+'@'+lib.version+' · '+lib.source+' · '+lib.reason);
      console.log(recommendation.command, ...recommendation.checks);
    }
    for (const m of result.modules) console.log(m.id + ': ' + m.files.map(f => f.path).join(', ') + ' — ' + m.exports.join(', '));
  }
}
try { await main(); } catch (e) { console.error(e.message); process.exitCode = 1; }
