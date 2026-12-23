/* npm run shots — takes the game's store screenshots by playing it.
   Usage: node tools/shots.mjs [dist] [public]   (run npm run build first)
   Opens the built game in its own orientation (portrait 405×720 at pixel ratio 2 = 810×1440, landscape 1280×720),
   taps to start, keeps tapping left and right, and saves 3 frames as WebP to <public>/shots/1.webp ... 3.webp.
   If loopcade.json has no "screenshots" yet, it adds them. Rules: spec/assets.json. Needs Playwright (like check:site).
   The frames are a starting point: replace any of them with a better moment of your game. */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { createRequire } from 'node:module';

const dist = resolve(process.argv[2] || 'dist'), pub = resolve(process.argv[3] || 'public');
const spec = JSON.parse(readFileSync(new URL('../spec/assets.json', import.meta.url), 'utf8')).screenshots;
const fail = (msg, fix) => { console.error(`✗ ${msg}${fix ? `\n  Fix: ${fix}` : ''}`); process.exit(1); };
if (!existsSync(join(dist, 'index.html'))) fail(`No ${join(dist, 'index.html')}.`, 'Run npm run build first.');
const manifestPath = join(pub, 'loopcade.json');
if (!existsSync(manifestPath)) fail(`No ${manifestPath}.`, 'Run this in the game folder (the one with public/loopcade.json).');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

let chromium;
try { chromium = createRequire(import.meta.url)('playwright').chromium; }
catch { fail('Playwright not found.', 'npm i -D playwright && npx playwright install chromium'); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const srv = createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  if (p.endsWith('/')) p += 'index.html';
  const f = join(dist, p);
  if (!f.startsWith(dist) || !existsSync(f) || !statSync(f).isFile()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': TYPES[extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(readFileSync(f));
});
const port = await new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));

const portrait = manifest.orientation === 'portrait' || (manifest.orientation === 'any' && manifest.target === 'mobile');
const size = portrait ? spec.capture.portrait : spec.capture.landscape;
const browser = await chromium.launch({ executablePath: process.env.LOOPCADE_CHROME || undefined });
try {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.dpr, hasTouch: manifest.target === 'mobile', isMobile: manifest.target === 'mobile' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForTimeout(1200);
  const tap = async x => {
    const y = size.height * 0.6;
    if (manifest.target === 'mobile') await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  };
  await tap(size.width / 2);
  const shots = [];
  let side = 0, t = 0;
  for (const at of spec.capture.atMs) {
    while (t < at) { await page.waitForTimeout(400); t += 400; await tap(side++ % 2 ? size.width * 0.25 : size.width * 0.75); }
    const png = await page.screenshot();
    const webp = await page.evaluate(async b64 => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/webp', 0.85).split(',')[1];
    }, png.toString('base64'));
    shots.push(Buffer.from(webp, 'base64'));
  }
  mkdirSync(join(pub, 'shots'), { recursive: true });
  const names = shots.map((b, i) => { const n = `shots/${i + 1}.webp`; writeFileSync(join(pub, n), b); return n; });
  console.log(`✓ ${names.length} screenshots (${size.width * size.dpr}×${size.height * size.dpr}, WebP) in ${join(pub, 'shots')}: ${names.map((n, i) => `${n} ${(shots[i].length / 1024).toFixed(0)} KB`).join(', ')}`);
  if (!Array.isArray(manifest.screenshots) || !manifest.screenshots.length) {
    manifest.screenshots = names;
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    console.log(`  loopcade.json → "screenshots": ${JSON.stringify(names)} added.`);
  } else console.log('  loopcade.json already lists "screenshots"; left as it is.');
  if (errors.length) console.log(`  ! The game threw ${errors.length} error(s) while playing: ${errors[0]}`);
  console.log('  Look at them: replace any frame that does not show the game well (menu, black screen, game over).');
} finally { await browser.close(); srv.close(); }
