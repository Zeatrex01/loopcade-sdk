// Optional classic-script build for the Loopcade device library. Keep the normal dist/ intact.
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'vite';

const { output } = await build({
  mode: 'standalone', // bundle shelf libraries so the game can run without a network
  base: './',
  build: {
    outDir: 'dist-offline',
    modulePreload: false,
    rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } }
  }
});
const entries = output.filter(file => file.type === 'chunk' && file.isEntry);
if (entries.length !== 1 || !/^assets\/[A-Za-z0-9_.-]+\.js$/.test(entries[0].fileName)) {
  throw Error('Use one game entry under assets/ for the offline build.');
}
const path = 'dist-offline/index.html';
const entry = './' + entries[0].fileName;
const html = readFileSync(path, 'utf8');
// Vite injects a module tag in the head even with IIFE output. Move this entry only.
// A classic script has to run after the canvas and the unmodified SDK are available.
let found = 0;
const body = html.replace(/<script\b[^>]*\btype="module"[^>]*>\s*<\/script>/gi, tag => {
  if (!tag.includes('src="' + entry + '"')) return tag;
  found++;
  return '';
});
if (found !== 1 || !/<\/body>/i.test(body) || /<script\b[^>]*\btype\s*=\s*["']?(module|importmap)|<base\b/i.test(body)) {
  throw Error('Use the template entry, a closing body tag, local paths and no extra modules, import maps or base tags.');
}
writeFileSync(path, body.replace(/<\/body>/i, '<script src="' + entry + '"></script>\n</body>'));
