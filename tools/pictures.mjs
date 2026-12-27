#!/usr/bin/env node
/* Compares two pictures of the same moment and marks what changed. A difference is a reason to look, not a fault.
   Usage: node tools/pictures.mjs <before.png> <after.png> [sheet.png]
   The scenario runner uses it for { "picture": "name" } steps. Trusted pictures are in loopcade.pictures/ and change only with --keep-pictures. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const TRUSTED = 'loopcade.pictures', LATEST = '.loopcade/pictures';

/* Runs in an empty page. A pixel counts when a channel moved by more than 24 of 255; small groups of pixels are joined into areas. */
async function inPage([a, b, moving]) {
  const load = async src => { const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode(); return i; };
  const [x, y] = [await load(a), await load(b)];
  if (x.width !== y.width || x.height !== y.height) return { comparable: false, reason: `sizes differ: ${x.width}×${x.height} and ${y.width}×${y.height}` };
  const w = x.width, h = x.height, tile = 16, cols = Math.ceil(w / tile), rows = Math.ceil(h / tile);
  const data = i => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); return g.getImageData(0, 0, w, h).data; };
  const p = data(x), q = data(y), hits = new Uint16Array(cols * rows);
  let changed = 0;
  for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 24) {
    changed++; const n = i / 4; hits[Math.floor(Math.floor(n / w) / tile) * cols + Math.floor((n % w) / tile)]++;
  }
  // Places that also change between two plays of the same build (smoke, leaves) say nothing about this change.
  const tiles = [...hits.keys()].filter(t => hits[t]), still = tiles.filter(t => !moving.includes(t));
  for (const t of tiles) if (moving.includes(t)) { changed -= hits[t]; hits[t] = 0; }
  const areas = [], seen = new Uint8Array(hits.length);
  for (let s = 0; s < hits.length; s++) if (hits[s] && !seen[s]) {
    const box = [cols, rows, 0, 0], stack = [s]; let pixels = 0; seen[s] = 1;
    while (stack.length) {
      const t = stack.pop(), cx = t % cols, cy = (t - cx) / cols; pixels += hits[t];
      box[0] = Math.min(box[0], cx); box[1] = Math.min(box[1], cy); box[2] = Math.max(box[2], cx + 1); box[3] = Math.max(box[3], cy + 1);
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        const nx = cx + dx, ny = cy + dy, n = ny * cols + nx;
        if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && hits[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
    }
    areas.push({ x: box[0] * tile, y: box[1] * tile, width: Math.min(w, box[2] * tile) - box[0] * tile, height: Math.min(h, box[3] * tile) - box[1] * tile, pixels });
  }
  areas.sort((m, n) => n.pixels - m.pixels);
  const sheet = document.createElement('canvas'), gap = 12; sheet.width = w * 2 + gap; sheet.height = h;
  const g = sheet.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sheet.width, h); g.drawImage(x, 0, 0); g.drawImage(y, w + gap, 0);
  g.strokeStyle = '#ff00c8'; g.lineWidth = 2;
  for (const r of areas.slice(0, 20)) for (const off of [0, w + gap]) g.strokeRect(r.x + off + 1, r.y + 1, r.width - 2, r.height - 2);
  return { comparable: true, changed_share: changed / (w * h), areas: areas.length, moving: tiles.length - still.length, tiles, largest: areas.slice(0, 5), sheet: sheet.toDataURL('image/png').split(',')[1] };
}

export async function compare(browser, before, after, sheet, again) {
  const page = await browser.newPage();
  try {
    const [a, b, c] = [before, after, again].map(f => f && readFileSync(f).toString('base64'));
    const moving = c ? (await page.evaluate(inPage, [b, c, []])).tiles ?? [] : [];
    const { sheet: picture, tiles, ...result } = await page.evaluate(inPage, [a, b, moving]);
    if (picture && sheet && result.areas) { writeFileSync(sheet, Buffer.from(picture, 'base64')); result.sheet = sheet; }
    return result;
  } finally { await page.close(); }
}

/** One picture of a scenario against the trusted one. again: the same moment from a second play of this build. keep: make this one the trusted picture, only when the maker asked for it. */
export async function review(browser, { name, file, conditions, version, keep, again }) {
  const trusted = `${TRUSTED}/${name}.png`, info = `${TRUSTED}/${name}.json`;
  if (keep) {
    mkdirSync(TRUSTED, { recursive: true }); copyFileSync(file, trusted);
    writeFileSync(info, JSON.stringify({ format: 'loopcade-picture/1', version, conditions }, null, 1) + '\n');
    return { name, status: 'kept', file: trusted };
  }
  if (!existsSync(trusted) || !existsSync(info)) return { name, status: 'new', file };
  const old = JSON.parse(readFileSync(info, 'utf8'));
  const differs = Object.keys({ ...old.conditions, ...conditions }).filter(k => old.conditions?.[k] !== conditions[k]);
  if (differs.length) return { name, status: 'not_comparable', file, reason: 'other conditions: ' + differs.join(', '), before: old.version };
  const found = await compare(browser, trusted, file, `${LATEST}/${name}--compare.png`, again);
  return { name, status: !found.comparable ? 'not_comparable' : found.areas ? 'changed' : 'same', file, before: old.version, ...found };
}

export const describe = p => p.status === 'changed' ? `"${p.name}" looks different from version ${p.before}: ${p.areas} areas, ${(p.changed_share * 100).toFixed(2)}% of the picture. Compare: ${p.sheet}${p.moving ? ` (${p.moving} spots of 16×16 move by themselves and were not compared)` : ''}`
  : p.status === 'new' ? `"${p.name}" has no trusted picture yet: ${p.file}` : p.status === 'not_comparable' ? `"${p.name}" could not be compared (${p.reason}).` : p.moving ? `"${p.name}" looks the same, but ${p.moving} spots of 16×16 move by themselves and were not compared. Pick a calmer moment to see them.` : null;

async function main() {
  const [before, after, sheet = '.loopcade/pictures/compare.png', extra] = process.argv.slice(2);
  if (!before || !after || extra || ![before, after].every(f => existsSync(f))) { console.error('Usage: node tools/pictures.mjs <before.png> <after.png> [sheet.png]'); process.exitCode = 2; return; }
  mkdirSync(LATEST, { recursive: true });
  let browser;
  try {
    browser = await createRequire(import.meta.url)('playwright').chromium.launch({ executablePath: process.env.LOOPCADE_CHROME || undefined });
    console.log(JSON.stringify(await compare(browser, before, after, sheet), null, 1));
  } catch (error) { console.error('Could not compare: ' + String(error.message).split('\n')[0]); process.exitCode = 2; }
  finally { await browser?.close(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
