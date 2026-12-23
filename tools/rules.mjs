/* Loopcade Kit build rules (single source).
   Loopcade applies the same rules on upload: a build that passes here passes on the site. No dependencies, Node 18+.
   Messages come in English and Turkish: checkBuild(files, { lang: 'en' | 'tr' }); the default is Turkish (the site's language). */
import { createHash } from 'node:crypto';

export const KIT_VERSION = '1.5.0';
/** Names inside a build. checkBuild(files, { names }) can check a build that uses other names. */
export const NAMES = { manifest: 'loopcade.json', folder: 'loopcade', api: 'Loopcade', shots: 'npm run shots' };
let N = NAMES;

/* Message language. Each message is written in both languages next to each other: L(english, turkish). */
let LANG = 'tr';
const L = (en, tr) => (LANG === 'en' ? en : tr);
const B = (en, tr) => ({ en, tr });
const T = v => (v && typeof v === 'object' ? L(v.en, v.tr) : v);
const setLang = lang => { LANG = lang === 'en' ? 'en' : 'tr'; };
/** SHA-256 fingerprints of the official SDK files. A new release is added here. */
export const OFFICIAL_SDK = {
  '1.5.0': '453a50ce29e54df8622edabeab01fd78976551a78abf82ebc8d924ebc2f011e7',
};
const MB = 1024 * 1024;
/* Size: one upload limit of 12 MB for both targets; a build of at most 5 MB earns the site's
   "Fast Open" badge (fastOpen in the result). The badge is a reward, not a rule: a bigger build is not warned. */
export const LIMITS = { mobile: 12 * MB, pc: 12 * MB };
export const FAST_OPEN = 5 * MB;
export const ALLOWED = new Set(['html', 'htm', 'js', 'mjs', 'css', 'json', 'wasm', 'data', 'bin',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'ico', 'ktx2', 'basis', 'glb', 'gltf', 'atlas', 'fnt', 'skel',
  'mp3', 'ogg', 'wav', 'm4a', 'aac', 'mp4', 'webm', 'ttf', 'otf', 'woff', 'woff2', 'txt', 'xml', 'csv', 'tmx', 'tsx', 'ldtk']);
/** For these types a file over 1 MB gets a "compress" warning (not rejected). */
export const HEAVY = { png: 'webp', wav: B('ogg or m4a', 'ogg ya da m4a'), mp3: B('ogg or m4a', 'ogg ya da m4a') };
const HEAVY_LIMIT = 1 * MB;
/** Path of the official SDK inside a build. */
export const SDK_FILE = /^loopcade\/sdk-\d+\.\d+\.\d+\.js$/;
const sdkFile = () => new RegExp('^' + N.folder + '\\/sdk-\\d+\\.\\d+\\.\\d+\\.js$');
const isSdk = p => p.startsWith(N.folder + '/sdk-');
const CODE_FILE = /\.(html?|m?js|svg|css|json)$/i;
export const utf16 = b => (b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : null);
/** Code files must be plain UTF-8, or the browser and the checks would read different text. Returns the first bad path or null. */
export function unreadableCode(files) {
  for (const [file, buf] of files) {
    if (!CODE_FILE.test(file)) continue;
    if (utf16(buf) || Buffer.from(buf).includes(0)) return file;
    try { new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return file; }
  }
  return null;
}

const RAW = new Set(['script', 'style', 'textarea', 'title', 'noscript', 'iframe', 'xmp', 'noembed', 'noframes', 'template']);
const SPACE = /[\s/>]/;
/** The <script> elements the browser really builds from this HTML: [{ attrs: Map, body }]. Comments, raw text,
    <template> and unclosed tags are skipped. One pass, linear in the size of the file. */
export function scriptTags(html) {
  // Only A-Z is lowered: toLowerCase() turns "İ" into two characters and would shift every position after it.
  const out = [], low = html.replace(/[A-Z]+/g, m => m.toLowerCase()), n = html.length;
  let at = 0;
  while ((at = html.indexOf('<', at)) >= 0) {
    if (html.startsWith('<!--', at)) {   // the browser also ends a comment at <!-->, <!---> and --!>
      const short = /^-?>/.exec(html.slice(at + 4, at + 6));
      if (short) { at += 4 + short[0].length; continue; }
      let end = at + 4;
      while ((end = html.indexOf('--', end)) >= 0 && html[end + 2] !== '>' && !html.startsWith('!>', end + 2)) end++;
      if (end < 0) break;
      at = end + 3;
      continue;
    }
    if (!/[a-z]/.test(low[at + 1] || '')) { at++; continue; }
    let i = at + 1;
    while (i < n && !SPACE.test(html[i])) i++;
    const name = low.slice(at + 1, i), attrs = new Map();
    while (i < n && html[i] !== '>') {
      while (i < n && /[\s/]/.test(html[i])) i++;
      if (i >= n || html[i] === '>') break;
      const from = i++;   // a leading "=" belongs to the name
      while (i < n && !/[\s/>=]/.test(html[i])) i++;
      const key = low.slice(from, i);
      let value = '', k = i;
      while (k < n && /\s/.test(html[k])) k++;
      if (html[k] === '=') {
        k++;
        while (k < n && /\s/.test(html[k])) k++;
        if (html[k] === '"' || html[k] === "'") {
          const end = html.indexOf(html[k], k + 1);
          if (end < 0) return out;
          value = html.slice(k + 1, end); i = end + 1;
        } else { i = k; while (i < n && !/[\s>]/.test(html[i])) i++; value = html.slice(k, i); }
      } else i = k;
      if (!attrs.has(key)) attrs.set(key, value);
    }
    if (i >= n || name === 'plaintext') break;   // an unfinished tag is never shown
    at = i + 1;
    if (!RAW.has(name)) continue;
    let end = at;
    while ((end = low.indexOf('</' + name, end)) >= 0 && !SPACE.test(html[end + name.length + 2] || '')) end++;
    if (end < 0) break;   // the browser never runs a script that is not closed
    if (name === 'script') out.push({ attrs, body: html.slice(at, end) });
    at = end + 2;
  }
  return out;
}
/** Addresses of the scripts that run. */
export function liveScripts(html) {
  const out = [];
  for (const { attrs } of scriptTags(html)) {
    const type = (attrs.get('type') || '').trim().toLowerCase();
    if (attrs.has('src') && !attrs.has('nomodule') && (!type || type === 'module' || /^(text|application)\/(x-)?(java|ecma)script$/.test(type))) out.push(attrs.get('src').trim());
  }
  return out;
}
const sdkPath = (html, file = SDK_FILE) => liveScripts(html).map(src => src.replace(/^\.?\//, '')).find(src => file.test(src));
export const sdkRuns = (html, file) => !!sdkPath(html, file);

/** What the player's frame does not allow (sandbox). The game keeps running, the call does nothing. */
const BLOCKED = [
  [/(?<![\w$.])(?:window\s*\.\s*)?(?:prompt|alert|confirm)\s*\(\s*["'`]/, B('alert, prompt or confirm', 'alert, prompt ya da confirm')],
  [/\b(?:window|self|top|parent|globalThis)\s*(?:\?\.|\.)\s*open\s*\(|\btarget\s*[=:]\s*\\?["'`]_blank/i, B('a new tab or window', 'yeni sekme ya da pencere')],
];

/** Requests to outside addresses: the player blocks them (CSP). Warning only. */
const EXTERNAL = [
  [/<script[^<>]+src\s*=\s*["']?(?:https?:)?\/\/([^\/"'\s>]+)/gi, B('external script', 'dış script')],
  [/\bfetch\s*\(\s*["'`](?:https?:)?\/\/([^\/"'`\s]+)/g, B('fetch to an external address', 'dış adrese fetch')],
  [/\bnew\s+WebSocket\s*\(\s*["'`]wss?:\/\/([^\/"'`\s]+)/g, B('external WebSocket', 'dış WebSocket')],
  [/\bimport\s*\(\s*["'`](?:https?:)?\/\/([^\/"'`\s]+)/g, B('import from an external address', 'dış adresten import')],
  [/\.open\s*\(\s*["'`][A-Z]+["'`]\s*,\s*["'`](?:https?:)?\/\/([^\/"'`\s]+)/g, B('XMLHttpRequest to an external address', 'dış adrese XMLHttpRequest')],
];
/** Finds external requests in the build: [{ file, kind, host }] */
export function findExternal(path, source) {
  const out = [];
  for (const [re, kind] of EXTERNAL) for (const m of source.matchAll(re)) out.push({ file: path, kind: T(kind), host: m[1] });
  return out;
}

const AI_AREAS = ['kod', 'gorsel', 'ses', 'muzik', 'metin', 'tasarim'];
/** Cover: an image in the build (loopcade.json "cover"). The site shows it 16:10 on the game card; a game without a cover cannot be sent for review. */
export const COVER = { types: ['png', 'jpg', 'jpeg', 'webp'], maxBytes: 1 * 1024 * 1024, minWidth: 640, ratio: [1.5, 1.85] };
/** Screenshots: real moments of play in the game's orientation (loopcade.json "screenshots"); same numbers as spec/assets.json.
    npm run shots takes them by playing the game. The logo is uploaded on the site, not checked here. */
export const SHOTS = { min: 3, max: 6, types: ['png', 'jpg', 'jpeg', 'webp'], maxBytes: 1 * 1024 * 1024, minShortSide: 720, ratio: { portrait: [0.5, 0.62], landscape: [1.6, 1.95] } };
/** SHA-256 of the template's own images (Pati Kaç). Another game that ships them unchanged gets W106. */
export const TEMPLATE = { id: 'pati-kac', images: [
  '4448f3beeeb3be9e90d87a667deba01a54e081b0dc158d3cffc5e1a8334f2fa1',
  '1dc0b846b38957925bf55c00b24e47c343cd51be9c161adf3eafc5ac3a7f14c7',
  'be6798c6eb862425c4200b2d524a09cc447ed92c68dda9a0e7020defa8c20952',
  'df175cfd0f37b7600e609711c5ca9edb731a2d6226f1bad8f7d790422f050c88',
] };
/** Loopcade shelf: shared libraries the player host serves once for every game (same list as spec/libs.json; a test
    keeps them equal). A game built with the shelf has an import map pointing at these addresses instead of its own copy. */
export const SHELF = {
  base: 'https://play.loopcade.games/lib/',
  libs: [
    { name: 'three', import: 'three', version: '0.180.0', entry: 'three.module.min.js', bytes: 721113 },
    { name: 'three', import: 'three', version: '0.187.0', entry: 'three.module.js', bytes: 773462 },
    { name: 'phaser', import: 'phaser', version: '3.90.0', entry: 'phaser.mjs', bytes: 1198461 },
    { name: 'phaser', import: 'phaser', version: '4.3.0', entry: 'phaser.esm.min.js', bytes: 1563134 }
  ]
};
/** Shelf libraries copied into a build file: [{ name, version|null }]. Fingerprints come from the libraries' own code. */
export function detectBundled(source) {
  const out = [];
  // three.js sets data-engine="three.js r<REVISION>" on its canvas (WebGLRenderer)
  if (source.includes('data-engine') && source.includes('three.js r')) {
    let m = source.match(/three\.js r(\d{2,3})/);
    if (!m) {   // minified: `three.js r${X}` with X="180" defined elsewhere
      const v = source.match(/three\.js r\$\{([\w$]+)\}/);
      const def = name => source.match(new RegExp('(?:^|[^\\w$])' + name.replace(/\$/g, '\\$') + '\\s*=\\s*["\'](\\d{2,3})(?:dev)?["\']'));
      if (v) m = def(v[1]);
      // three's own module build: the value lives in three.core under another name, exported as REVISION
      if (!m) { const e = source.match(/(?<![\w$])([\w$]+) as REVISION\b/); if (e) m = def(e[1]); }
    }
    out.push({ name: 'three', version: m ? `0.${m[1]}.0` : null });
  }
  // Phaser prints "Phaser v<version>" and keeps VERSION:"x.y.z"
  if (source.includes('Phaser v') && source.includes('phaser.io')) {
    const m = source.match(/VERSION\s*:\s*["'](\d+\.\d+\.\d+)["']/);
    out.push({ name: 'phaser', version: m ? m[1] : null });
  }
  return out;
}
// Strict preflight also reports malformed maps and remote libraries unavailable in the player.
export function importMapTargets(html, { strict = false } = {}) {
  const out = [];
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  const invalid = () => { if (strict) out.push({url: null, lib: null}); };
  for (const { attrs, body } of scriptTags(html)) {
    if ((attrs.get('type') || '').trim().toLowerCase() !== 'importmap') continue;
    let map;
    try { map = JSON.parse(body); } catch { invalid(); continue; }
    if (!record(map) || ('scopes' in map && !record(map.scopes))) { invalid(); continue; }
    const groups = Object.values(map.scopes || {});
    if ('imports' in map) groups.push(map.imports);
    for (const group of groups) {
      if (!record(group)) { invalid(); continue; }
      for (const [id, url] of Object.entries(group)) {
        if (typeof url !== 'string') { invalid(); continue; }
        if (!url.startsWith(SHELF.base)) {
          if (/^(?:https?:)?\/\//i.test(url)) invalid();
          continue;
        }
        const lib = SHELF.libs.find(l => SHELF.base + l.name + '/' + l.version + '/' + l.entry === url);
        if (strict && lib && lib.import !== id && SHELF.libs.some(l => l.import === id)) invalid();
        else out.push({url, lib: lib || null});
      }
    }
  }
  return out;
}
/** Reads { width, height } from a PNG, JPEG or WebP header; null if it cannot. */
export function imageSize(buf) {
  const b = Buffer.from(buf);
  if (b.length > 30 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const c = b.toString('latin1', 12, 16);
    if (c === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (c === 'VP8L') { const v = b.readUInt32LE(21); return { width: 1 + (v & 0x3fff), height: 1 + ((v >> 14) & 0x3fff) }; }
    if (c === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    return null;
  }
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}

const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

export function checkManifest(m, opts = {}) {
  setLang(opts.lang);
  const e = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) return [L(`${N.manifest} must be an object.`, `${N.manifest} bir nesne olmalı.`)];
  if (typeof m.kit !== 'string' || !/^\d+\.\d+\.\d+$/.test(m.kit)) e.push(L(`${N.manifest} → "kit" version is missing or invalid (e.g. "${KIT_VERSION}").`, `${N.manifest} → "kit" sürümü eksik ya da hatalı (ör. "${KIT_VERSION}").`));
  if (typeof m.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.id) || m.id.length > 40) e.push(L(`${N.manifest} → "id" must be lowercase letters, digits and hyphens (e.g. "pati-kac").`, `${N.manifest} → "id" küçük harf, rakam ve tire olmalı (ör. "pati-kac").`));
  if (typeof m.title !== 'string' || !m.title.trim() || m.title.length > 60) e.push(L(`${N.manifest} → "title" must be 1–60 characters.`, `${N.manifest} → "title" 1–60 karakter olmalı.`));
  if (typeof m.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(m.version)) e.push(L(`${N.manifest} → "version" must be in x.y.z form.`, `${N.manifest} → "version" x.y.z biçiminde olmalı.`));
  if (!['mobile', 'pc'].includes(m.target)) e.push(L(`${N.manifest} → "target" must be "mobile" or "pc".`, `${N.manifest} → "target" "mobile" ya da "pc" olmalı.`));
  if (!['portrait', 'landscape', 'any'].includes(m.orientation)) e.push(L(`${N.manifest} → "orientation" must be "portrait", "landscape" or "any".`, `${N.manifest} → "orientation" "portrait", "landscape" ya da "any" olmalı.`));
  if (!m.resolution || !isInt(m.resolution.width, 160, 4096) || !isInt(m.resolution.height, 160, 4096)) e.push(L(`${N.manifest} → "resolution" {width, height} must be integers from 160 to 4096.`, `${N.manifest} → "resolution" {width, height} 160–4096 arası tam sayı olmalı.`));
  if (m.controls !== undefined && (!Array.isArray(m.controls) || m.controls.length > 20 || m.controls.some(c => !c || typeof c.key !== 'string' || typeof c.desc !== 'string'))) e.push(L(`${N.manifest} → "controls" must be a list of [{key, desc}] (at most 20).`, `${N.manifest} → "controls" [{key, desc}] listesi olmalı (en fazla 20).`));
  if (m.cover !== undefined && (typeof m.cover !== 'string' || !new RegExp(`^[A-Za-z0-9_\\-./]+\\.(${COVER.types.join('|')})$`, 'i').test(m.cover) || m.cover.split('/').some(x => x === '..' || x === '.' || x === ''))) e.push(L(`${N.manifest} → "cover" must be the path of an image in the build (${COVER.types.join(', ')}; e.g. "cover.png").`, `${N.manifest} → "cover" build içindeki bir görselin yolu olmalı (${COVER.types.join(', ')}; ör. "cover.png").`));
  const shotPath = x => typeof x === 'string' && new RegExp(`^[A-Za-z0-9_\\-./]+\\.(${SHOTS.types.join('|')})$`, 'i').test(x) && !x.split('/').some(y => y === '..' || y === '.' || y === '');
  if (m.screenshots !== undefined && (!Array.isArray(m.screenshots) || m.screenshots.length > SHOTS.max || !m.screenshots.every(shotPath) || new Set(m.screenshots).size !== m.screenshots.length)) e.push(L(`${N.manifest} → "screenshots" must be a list of at most ${SHOTS.max} different image paths in the build (${SHOTS.types.join(', ')}; e.g. ["shots/1.webp", "shots/2.webp", "shots/3.webp"]).`, `${N.manifest} → "screenshots" build içindeki en fazla ${SHOTS.max} farklı görselin yol listesi olmalı (${SHOTS.types.join(', ')}; ör. ["shots/1.webp", "shots/2.webp", "shots/3.webp"]).`));
  if (m.sdkPin !== undefined && typeof m.sdkPin !== 'boolean') e.push(L(`${N.manifest} → "sdkPin" must be true/false.`, `${N.manifest} → "sdkPin" true/false olmalı.`));
  if (m.ai !== undefined) {
    const a = m.ai;
    if (!a || typeof a.used !== 'boolean') e.push(L(`${N.manifest} → "ai.used" must be true/false.`, `${N.manifest} → "ai.used" true/false olmalı.`));
    else if (a.areas !== undefined && (!Array.isArray(a.areas) || a.areas.some(x => !AI_AREAS.includes(x)))) e.push(L(`${N.manifest} → "ai.areas" must be one of: ${AI_AREAS.join(', ')}.`, `${N.manifest} → "ai.areas" şunlardan olmalı: ${AI_AREAS.join(', ')}.`));
  }
  return e;
}

/**
 * files: Map<relative path, Buffer|Uint8Array>. Returns: { ok, errors, warnings, manifest, sdk, total }
 * opts.lang: 'en' or 'tr' (default) for the messages.
 * Rules:
 *  1. index.html and loopcade.json are at the root.
 *  2. loopcade.json is valid.
 *  3. index.html loads the official SDK with <script src="loopcade/sdk-X.Y.Z.js"> and the file is the exact official release.
 *     The tag must really run (not inside a comment or other text) and code files must be plain UTF-8.
 *  4. File types are allowed, paths are clean, total size is within the limit (12 MB). Result: fastOpen = at most 5 MB (site badge).
 *  5. If loopcade.json names a "cover" or "screenshots", those images are in the build, at most 1 MB each.
 * Warnings (not rejected): old SDK, source map, PNG/WAV/MP3 over 1 MB, script/fetch/WebSocket to outside addresses,
 *  W101 browser storage, W102 phone touch settings, W103 cover missing or wrong size, W104 no run recording or replay,
 *  W105 fewer than 3 screenshots or wrong size, W106 the template's images left in another game,
 *  W108 a shelf library (three.js, Phaser) copied into the build, W109 a new tab or system dialog (the player blocks it). Error: an import map address not on the shelf.
 */
export function checkBuild(files, opts = {}) {
  setLang(opts.lang);
  N = opts.names || NAMES;
  const pins = opts.sdk || OFFICIAL_SDK;
  const errors = [], warnings = [];
  let total = 0;
  for (const [p, buf] of files) {
    total += buf.length;
    if (p.startsWith('/') || p.includes('\\') || p.split('/').some(s => s === '..' || s === '.' || s === '')) errors.push(L(`Invalid file path: ${p}`, `Geçersiz dosya yolu: ${p}`));
    const ext = (p.split('.').pop() || '').toLowerCase();
    if (!ALLOWED.has(ext)) errors.push(L(`File type not allowed: ${p}`, `İzin verilmeyen dosya türü: ${p}`));
    if (/\.map$/i.test(p)) warnings.push(L(`Source map (${p}) should not be uploaded; it exposes the source code.`, `Kaynak haritası (${p}) yüklenmemeli; kaynak kodunu açığa çıkarır.`));
    if (HEAVY[ext] && buf.length > HEAVY_LIMIT) warnings.push(L(`${p} ${(buf.length / MB).toFixed(1)} MB; compress it (${T(HEAVY[ext])}). The game opens faster.`, `${p} ${(buf.length / MB).toFixed(1)} MB; sıkıştır (${T(HEAVY[ext])}). Oyun daha hızlı açılır.`));
  }
  const odd = unreadableCode(files);
  if (odd) errors.push(L(`${odd} is not plain UTF-8 text. Save the file as UTF-8 and build again.`, `${odd} düz UTF-8 metin değil. Dosyayı UTF-8 olarak kaydedip yeniden derle.`));
  const external = [];
  for (const [p, buf] of files) {
    if (/\.(html?|m?js)$/i.test(p)) external.push(...findExternal(p, Buffer.from(buf).toString('utf8')));
  }
  const seen = new Set();
  for (const x of external) {
    const key = `${x.file}|${T(x.kind)}|${x.host}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (seen.size > 10) { warnings.push(L('More external requests found; only the first 10 are shown.', 'Daha fazla dış istek var; yalnızca ilk 10 gösterildi.')); break; }
    warnings.push(L(`${x.file}: ${T(x.kind)} (${x.host}). The site's player blocks external requests; install it with npm and bundle it into the build.`, `${x.file}: ${T(x.kind)} (${x.host}). Sitedeki oynatıcı dış istekleri engelleyecek; dosyayı npm ile kurup build'e kat.`));
  }
  // LOOPCADE_W109: the player's frame opens no other tab and no system dialog, so a game that relies on them gets stuck.
  for (const [re, kind] of BLOCKED) for (const [p, buf] of files) {
    if (isSdk(p) || !/\.(html?|m?js)$/i.test(p) || !re.test(Buffer.from(buf).toString('utf8'))) continue;
    warnings.push(L(`LOOPCADE_W109: ${p} uses ${T(kind)}. The site's player blocks it and the call does nothing. Show the message inside the game.`, `LOOPCADE_W109: ${p} ${T(kind)} kullanıyor. Sitedeki oynatıcı bunu engeller, çağrı hiçbir şey yapmaz. Mesajı oyunun içinde göster.`));
    break;
  }
  // LOOPCADE_W101: direct storage is unreliable in the sandbox. Only SDK save slots use the host bridge.
  for (const [p, buf] of files) {
    if (isSdk(p) || !/\.(html?|m?js)$/i.test(p)) continue;
    const m = Buffer.from(buf).toString('utf8').match(/\b(localStorage|sessionStorage|indexedDB)\b|\bdocument\s*\.\s*cookie\b/);
    if (m) {
      warnings.push(L(`LOOPCADE_W101: ${p} uses ${m[1] || 'document.cookie'}. Direct browser storage can be temporary or unavailable. Use ${N.api}.save and ${N.api}.load for progress. Keep the game playable without a save.`, `LOOPCADE_W101: ${p} ${m[1] || 'document.cookie'} kullanıyor. Tarayıcı deposu geçici veya erişime kapalı olabilir. İlerleme için ${N.api}.save ve ${N.api}.load kullan. Kayıt yokken de oyun açılabilsin.`));
      break;
    }
  }
  const text = p => files.has(p) ? Buffer.from(files.get(p)).toString('utf8') : null;

  const html = text('index.html');
  if (html == null) errors.push(L('No index.html at the root.', 'Kökte index.html yok.'));
  let manifest = null;
  const mj = text(N.manifest);
  if (mj == null) errors.push(L(`No ${N.manifest} at the root. Use public/${N.manifest} from the Loopcade Kit template.`, `Kökte ${N.manifest} yok. Loopcade Kit şablonundaki public/${N.manifest} dosyasını kullan.`));
  else {
    try { manifest = JSON.parse(mj); } catch { errors.push(L(`${N.manifest} is not valid JSON.`, `${N.manifest} geçerli JSON değil.`)); }
    if (manifest) errors.push(...checkManifest(manifest, { lang: LANG }));
  }

  // The kit check names three cases separately: no kit / kit present but version unknown / kit file modified.
  // The version is read without the fingerprint too (script tag, SDK file header, loopcade.json "kit").
  let sdk = null;
  const known = Object.keys(pins).join(', ');
  const sdkFiles = [...files.keys()].filter(p => sdkFile().test(p));
  const headerVer = p => { const m = (text(p) || '').slice(0, 300).match(/ SDK (\d+\.\d+\.\d+)/); return m ? m[1] : null; };
  const kitField = manifest && typeof manifest.kit === 'string' ? ` (${N.manifest}: kit ${manifest.kit})` : '';
  if (html != null) {
    const path = sdkPath(html, sdkFile());
    if (!path) {
      if (sdkFiles.length) errors.push(L(`Kit not wired: ${sdkFiles[0]} exists but index.html does not load it. Add <script src="./${sdkFiles[0]}"></script> to <head>. A tag inside a comment or other text never runs.`, `Kit eksik bağlanmış: ${sdkFiles[0]} dosyası var ama index.html onu yüklemiyor. <head> içine <script src="./${sdkFiles[0]}"></script> ekle. Yorumun ya da başka bir metnin içindeki etiket çalışmaz.`));
      else errors.push(L(`No kit: index.html does not load the SDK and the build has no ${N.folder}/sdk-x.y.z.js. Include the official Loopcade Kit SDK (<script src="./${N.folder}/sdk-${KIT_VERSION}.js"></script>).`, `Kit yok: index.html SDK'yı yüklemiyor ve build'de ${N.folder}/sdk-x.y.z.js yok. Resmî Loopcade Kit SDK’sını ekle (<script src="./${N.folder}/sdk-${KIT_VERSION}.js"></script>).`));
    } else {
      const ver = path.match(/sdk-([\d.]+)\.js$/)[1];
      const want = pins[ver];
      if (!want) errors.push(L(`Kit found but its version is not known here: SDK ${ver}${kitField}. Accepted versions: ${known}. A newer kit cannot be uploaded until the site supports it.`, `Kit var ama sürümü bu sitede tanınmıyor: SDK ${ver} bulundu${kitField}. Site şu sürümleri kabul ediyor: ${known}. Daha yeni bir kit kullanıyorsan site güncellenene kadar yüklenemez.`));
      else if (!files.has(path)) errors.push(L(`Kit missing: index.html loads ${path} but the file is not in the build.`, `Kit eksik: index.html ${path} dosyasını yüklüyor ama dosya build'de yok.`));
      else if (sha256(files.get(path)) !== want) {
        const hv = headerVer(path);
        errors.push(L(`Kit file modified: ${path} is not identical to the official SDK ${ver}${hv && hv !== ver ? ` (the file header says SDK ${hv})` : ''}. Put the kit's file back unchanged.`, `Kit dosyası değiştirilmiş: ${path} resmî SDK ${ver} ile birebir aynı değil${hv && hv !== ver ? ` (dosyanın başlığı SDK ${hv} diyor)` : ''}. Kitteki dosyayı değiştirmeden geri koy.`));
      } else {
        sdk = ver;
        if (ver !== KIT_VERSION) warnings.push(L(`SDK ${ver} is old but valid. The current version is ${KIT_VERSION}; copy the new SDK file from the kit to upgrade.`, `SDK ${ver} eski ama geçerli. Güncel sürüm ${KIT_VERSION}; yükseltmek için kitten yeni SDK dosyasını kopyala.`));
      }
    }
  }
  // LOOPCADE_W102: a phone game without touch settings (spec/warnings.json). Quick taps then zoom, scroll or select text
  // and the game misses taps. The kit template ships html, body { touch-action: none }.
  if (manifest && manifest.target === 'mobile' && html != null) {
    const own = [...files].filter(([p]) => !isSdk(p) && /\.(html?|css|m?js)$/i.test(p));
    if (!own.some(([, buf]) => /touch-action\s*:\s*(none|manipulation)|touchAction\s*=\s*['"](none|manipulation)/.test(Buffer.from(buf).toString('utf8')))) {
      warnings.push(L('LOOPCADE_W102: index.html has no touch settings for phones. Quick taps zoom or scroll the page and the game misses taps. Fix: add html, body { touch-action: none; user-select: none; } and user-scalable=no in the viewport (as in the kit template).', 'LOOPCADE_W102: index.html telefonda dokunmayı ayarlamıyor. Hızlı dokununca sayfa yakınlaşır ya da kayar, oyun dokunuşu kaçırır. Çözüm: html, body { touch-action: none; user-select: none; } ve viewport\'a user-scalable=no ekle (kit şablonundaki gibi).'));
    }
  }
  // LOOPCADE_W103: cover (spec/warnings.json). The site does not send a game without a cover for review; the build's cover
  // becomes the game's cover on upload. A cover that is named but missing is an error (a wrong path must not stay silent).
  if (manifest && typeof manifest.cover === 'string' && !errors.some(x => x.includes('"cover"'))) {
    const c = files.get(manifest.cover);
    if (!c) errors.push(L(`${N.manifest} → "cover" ${manifest.cover} is named but the file is not in the build. Put the image in public/ (it ends up at the build root as ${manifest.cover}).`, `${N.manifest} → "cover" ${manifest.cover} diyor ama dosya build'de yok. Görseli public/ klasörüne koy (build kökünde ${manifest.cover} olarak çıkar).`));
    else if (c.length > COVER.maxBytes) errors.push(L(`Cover ${manifest.cover} is ${(c.length / MB).toFixed(1)} MB; at most 1 MB (use webp or jpg).`, `Kapak ${manifest.cover} ${(c.length / MB).toFixed(1)} MB; en fazla 1 MB (webp ya da jpg kullan).`));
    else {
      const d = imageSize(c);
      if (d && (d.width < COVER.minWidth || d.width / d.height < COVER.ratio[0] || d.width / d.height > COVER.ratio[1])) warnings.push(L(`LOOPCADE_W103: cover ${manifest.cover} is ${d.width}×${d.height}. The game card shows 16:10; use 16:10 or 16:9 at least ${COVER.minWidth} px wide (e.g. 1280×800) or it gets cropped.`, `LOOPCADE_W103: kapak ${manifest.cover} ${d.width}×${d.height}. Oyun kartı 16:10 gösterir; en az ${COVER.minWidth} px genişlikte 16:10 ya da 16:9 kullan (ör. 1280×800), yoksa kırpılır.`));
    }
  } else if (manifest && manifest.cover === undefined) {
    warnings.push(L(`LOOPCADE_W103: no cover. A game without a cover cannot be sent for review. Put a 1280×800 (16:10) image at public/cover.png and add "cover": "cover.png" to ${N.manifest} (or upload a cover on the game page).`, `LOOPCADE_W103: kapak yok. Kapaksız oyun incelemeye gönderilemez. 1280×800 (16:10) bir görseli public/cover.png olarak koy ve ${N.manifest}'a "cover": "cover.png" yaz (ya da oyun sayfasından kapak yükle).`));
  }
  // LOOPCADE_W105: screenshots (spec/assets.json). The site shows them on the game page; fewer than 3 is a warning for now.
  // A screenshot that is named but missing or too big is an error, like the cover.
  if (manifest && !errors.some(x => x.includes('"screenshots"'))) {
    const list = Array.isArray(manifest.screenshots) ? manifest.screenshots : [];
    const tall = manifest.orientation === 'portrait' || (manifest.orientation === 'any' && manifest.target === 'mobile');
    const range = manifest.orientation === 'any' ? null : SHOTS.ratio[tall ? 'portrait' : 'landscape'];
    let good = 0;
    for (const p of list) {
      const buf = files.get(p);
      if (!buf) { errors.push(L(`${N.manifest} → "screenshots" names ${p} but the file is not in the build. Put it in public/ (e.g. public/${p}) or run ${N.shots}.`, `${N.manifest} → "screenshots" ${p} diyor ama dosya build'de yok. public/ içine koy (ör. public/${p}) ya da ${N.shots} çalıştır.`)); continue; }
      if (buf.length > SHOTS.maxBytes) { errors.push(L(`Screenshot ${p} is ${(buf.length / MB).toFixed(1)} MB; at most 1 MB (use webp).`, `Ekran görüntüsü ${p} ${(buf.length / MB).toFixed(1)} MB; en fazla 1 MB (webp kullan).`)); continue; }
      const d = imageSize(buf);
      if (d && Math.min(d.width, d.height) < SHOTS.minShortSide) { warnings.push(L(`LOOPCADE_W105: screenshot ${p} is ${d.width}×${d.height}; the short side must be at least ${SHOTS.minShortSide} px (${N.shots} takes 810×1440 or 1280×720).`, `LOOPCADE_W105: ekran görüntüsü ${p} ${d.width}×${d.height}; kısa kenar en az ${SHOTS.minShortSide} px olmalı (${N.shots} 810×1440 ya da 1280×720 alır).`)); continue; }
      const r = d ? d.width / d.height : null;
      const ok = r == null || (range ? r >= range[0] && r <= range[1] : (r >= SHOTS.ratio.portrait[0] && r <= SHOTS.ratio.portrait[1]) || (r >= SHOTS.ratio.landscape[0] && r <= SHOTS.ratio.landscape[1]));
      if (!ok) { warnings.push(L(`LOOPCADE_W105: screenshot ${p} is ${d.width}×${d.height}; a ${tall ? 'portrait' : 'landscape'} game needs ${tall ? '9:16 (e.g. 810×1440)' : '16:9 (e.g. 1280×720)'} screenshots.`, `LOOPCADE_W105: ekran görüntüsü ${p} ${d.width}×${d.height}; ${tall ? 'dikey' : 'yatay'} oyunun görüntüsü ${tall ? '9:16 (ör. 810×1440)' : '16:9 (ör. 1280×720)'} olmalı.`)); continue; }
      good++;
    }
    if (list.length < SHOTS.min) warnings.push(L(`LOOPCADE_W105: ${list.length} screenshot${list.length === 1 ? '' : 's'}; every game needs at least ${SHOTS.min} (moments of play, not menus). Fix: npm run build && ${N.shots} (saves public/shots/1-3.webp and adds "screenshots" to ${N.manifest}), or add your own images.`, `LOOPCADE_W105: ${list.length} ekran görüntüsü var; her oyunda en az ${SHOTS.min} olmalı (menü değil, oyun anı). Çözüm: npm run build && ${N.shots} (public/shots/1-3.webp kaydeder ve ${N.manifest}'a "screenshots" ekler) ya da kendi görsellerini ekle.`));
    // LOOPCADE_W106: the template's own images left in another game.
    if (manifest.id !== TEMPLATE.id) {
      const same = [manifest.cover, ...list].filter(p => typeof p === 'string' && files.has(p) && TEMPLATE.images.includes(sha256(files.get(p))));
      if (same.length) warnings.push(L(`LOOPCADE_W106: ${same.join(', ')} ${same.length === 1 ? 'is' : 'are'} still the kit template's image (Pati Kaç). Replace with your game's own cover and screenshots (${N.shots} for screenshots).`, `LOOPCADE_W106: ${same.join(', ')} hâlâ kit şablonunun görseli (Pati Kaç). Kendi oyununun kapağını ve ekran görüntülerini koy (ekran görüntüsü için ${N.shots}).`));
    }
  }
  // Shelf (spec/libs.json): an import map address that is not on the shelf fails on the site (error);
  // a shelf library copied into the build is a warning (LOOPCADE_W108), never an automatic upgrade.
  const copied = new Map();
  for (const [p, buf] of files) {
    if (isSdk(p) || !/\.(html?|m?js)$/i.test(p)) continue;
    const src = Buffer.from(buf).toString('utf8');
    if (/\.html?$/i.test(p)) for (const t of importMapTargets(src)) if (!t.lib) errors.push(L(`${p}: the import map points at ${t.url}, which is not on the Loopcade shelf (${SHELF.libs.map(l => l.name + ' ' + l.version).join(', ')}). Use the exact matching shelf URL or bundle locally with npm run build:standalone.`, `${p}: import map ${t.url} adresini gösteriyor; bu adres Loopcade rafında yok (${SHELF.libs.map(l => l.name + ' ' + l.version).join(', ')}). Tam eşleşen raf adresini kullan veya npm run build:standalone ile yerel derle.`));
    for (const d of detectBundled(src)) if (!copied.has(d.name)) copied.set(d.name, { ...d, file: p, bytes: buf.length });
  }
  for (const d of copied.values()) {
    const label = d.name + (d.version ? ' ' + d.version : '');
    warnings.push(L(
      `LOOPCADE_W108: ${d.file} bundles ${label}. Keep it local for offline, standalone or unmatched versions. For web use shelf() only with an exact version match and compare build sizes.`,
      `LOOPCADE_W108: ${d.file} içinde ${label} var. Çevrimdışı, bağımsız veya sürümü eşleşmeyen paketlerde yerel kopyayı koru. Web için yalnız tam sürüm eşleşmesinde shelf() kullanıp boyutları karşılaştır.`
    ));
  }
  // LOOPCADE_W104: SDK 1.2.0+ runs without input recording or replay listener cannot be replayed visually in Analytics.
  if (sdk && !sdk.startsWith('1.0.') && !sdk.startsWith('1.1.')) {
    const own = [...files].filter(([p]) => !isSdk(p) && /\.(html?|m?js)$/i.test(p));
    if (!own.some(([, buf]) => /(run\.input|run\.action|inputsAt|on\(\s*['"]replay['"]|onReplay)/.test(Buffer.from(buf).toString('utf8')))) {
      warnings.push(L('LOOPCADE_W104: no run.input()/on("replay") detected. Analytics will still log events and duration, but live visual replay ("Watch") will not start.', 'LOOPCADE_W104: oyun içinde run.input() veya on("replay") görülmedi. Analiz süre ve olayları kaydeder ama "İzle" ile canlı tekrar oynatılmaz.'));
    }
  }
  if (manifest && manifest.target && LIMITS[manifest.target] && total > LIMITS[manifest.target]) {
    errors.push(L(`Total size ${(total / MB).toFixed(1)} MB; the ${manifest.target === 'pc' ? 'PC' : 'mobile'} limit is ${LIMITS[manifest.target] / MB} MB.`, `Toplam boyut ${(total / MB).toFixed(1)} MB; ${manifest.target === 'pc' ? 'PC' : 'mobil'} sınırı ${LIMITS[manifest.target] / MB} MB.`));
  }
  return { ok: errors.length === 0, errors, warnings, manifest, sdk, total, fastOpen: total <= FAST_OPEN };
}
