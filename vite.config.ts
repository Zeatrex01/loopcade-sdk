import { defineConfig } from 'vite';
import { shelf } from './tools/shelf.mjs';

// base './' → the game runs from any folder (the Loopcade player).
// Files in public/ (loopcade.json, SDK) are copied into the build UNCHANGED.
// shelf(): three.js / Phaser at a Loopcade shelf version are not bundled; index.html points at the shared copy on the
// site (spec/libs.json). npm run build:standalone bundles everything, for other hosts. Games without them: no change.
export default defineConfig({
  base: './',
  plugins: [shelf()],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    sourcemap: false,
    // Code is minified; the published game's source is not shipped in readable form.
    minify: 'esbuild',
    target: 'es2020'
  }
});
