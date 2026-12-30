#!/usr/bin/env node
/* Usage: npm run verify  (or: node tools/verify.mjs dist)
   Checks the build folder against Loopcade's upload rules. A build that passes here passes on the site. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { checkBuild, FAST_OPEN } from './rules.mjs';

const dir = process.argv[2] || 'dist';
const files = new Map();
function walk(d) {
  for (const name of readdirSync(d)) {
    const full = join(d, name);
    if (statSync(full).isDirectory()) walk(full);
    else files.set(relative(dir, full).split(sep).join('/'), readFileSync(full));
  }
}
try { walk(dir); } catch { console.error(`✗ "${dir}" folder not found. First run: npm run build`); process.exit(1); }

const r = checkBuild(files, { lang: 'en' });
if (process.argv.includes('--offline')) {
  if (files.size > 512) r.errors.push('Offline packages can contain at most 512 files.');
  if (!['1.5.0', '1.5.1'].includes(r.sdk)) r.errors.push('This SDK version is unsupported offline.');
  if (!/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(r.manifest?.version)) r.errors.push('Offline builds need a numeric x.y.z version.');
  for (const name of files.keys()) {
    if (!/^[a-zA-Z0-9_.\-/]+$/.test(name)) r.errors.push('Use a simple relative path for offline play. Check ' + name);
  }
}
const mb = (r.total / 1024 / 1024).toFixed(2);
for (const w of r.warnings) console.warn('! ' + w);
if (r.errors.length) {
  for (const e of r.errors) console.error('✗ ' + e);
  console.error(`\nBuild is not ready to upload (${files.size} files, ${mb} MB).`);
  process.exit(1);
}
console.log(`✓ ${r.manifest.title} ${r.manifest.version} — SDK ${r.sdk}, ${r.manifest.target}, ${files.size} files, ${mb} MB`);
console.log(r.fastOpen ? '  ⚡ Fast Open: at most 5 MB, the site shows the Fast Open badge.' : `  No Fast Open badge: ${mb} MB is over ${FAST_OPEN / 1024 / 1024} MB (allowed up to 12 MB; webp images and ogg/m4a sounds make it smaller).`);
console.log(`  Zip the contents of ${dir}/ and upload the ZIP from your game page.`);
if (process.argv.includes('--offline')) console.log('  Test the downloaded game in airplane mode before claiming offline support.');
