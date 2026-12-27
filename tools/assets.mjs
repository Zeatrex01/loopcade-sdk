#!/usr/bin/env node
/* Checks the models and media of a built game. Reads files only.
   Usage: node tools/assets.mjs [dist] [--json]
   Without a plan it finds broken files, missing parts, clips that move nothing and files without a known licence.
   loopcade.assets.json (optional, next to package.json) says what a model must have. See CONTENT.md, "Check the assets".
   Exit code: 0 = nothing broken, 1 = something is broken, 2 = could not run. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLAN = 'loopcade.assets.json';
const MEDIA = /\.(glb|gltf|png|jpe?g|gif|webp|avif|svg|ico|ktx2|basis|atlas|fnt|skel|mp3|ogg|m4a|wav|aac|mp4|webm|woff2?|ttf|otf)$/i;
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && !!v.trim();
const index = v => Number.isSafeInteger(v) && v >= 0;
const mul = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((n, k) => n + a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k], 0));
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function local(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [a, b, c] = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0,
    2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, ...t, 1];
}

export function readModel(file) {
  const raw = readFileSync(file);
  if (!/\.glb$/i.test(file)) return { doc: JSON.parse(raw.toString('utf8')), bin: null };
  if (raw.length < 20 || raw.toString('ascii', 0, 4) !== 'glTF' || raw.readUInt32LE(4) !== 2 || raw.readUInt32LE(8) !== raw.length)
    throw Error('The file is cut off or is not a GLB 2.0 file.');
  let doc, bin = null;
  for (let offset = 12; offset < raw.length;) {
    if (offset + 8 > raw.length) throw Error('Truncated GLB chunk header.');
    const size = raw.readUInt32LE(offset), type = raw.readUInt32LE(offset + 4), end = offset + 8 + size;
    if (size % 4 || end > raw.length) throw Error('Invalid GLB chunk size.');
    if (offset === 12) {
      if (type !== 0x4e4f534a) throw Error('The first GLB chunk must be JSON.');
      doc = JSON.parse(raw.toString('utf8', offset + 8, end));
    } else if (type === 0x004e4942) {
      if (bin) throw Error('Duplicate GLB binary chunk.');
      bin = raw.subarray(offset + 8, end);
    }
    offset = end;
  }
  return { doc, bin };
}

// Check references before following them. Missing geometry used to look like a
// valid model with an unknown size, even when the mesh index did not exist.
function validateModel(doc) {
  if (!record(doc) || doc.asset?.version !== '2.0') throw Error('Expected a glTF 2.0 object with asset.version.');
  for (const key of ['nodes','scenes','meshes','accessors','buffers','bufferViews','images','skins','animations']) {
    if (key in doc && (!Array.isArray(doc[key]) || !doc[key].every(record))) throw Error(key + ' must be a list of objects.');
  }
  if (!['nodes','meshes','buffers','images','animations'].some(k => doc[k]?.length))
    throw Error('The model is empty. Include the geometry or animation when exporting.');
  const ref = (list, id, field) => {
    if (!index(id) || !list?.[id]) throw Error(field + ' points to a missing item.');
    return list[id];
  };
  if ('scene' in doc) ref(doc.scenes, doc.scene, 'scene');
  for (const scene of doc.scenes ?? []) {
    if ('nodes' in scene && !Array.isArray(scene.nodes)) throw Error('scene.nodes must be a list.');
    for (const id of scene.nodes ?? []) ref(doc.nodes, id, 'scene.nodes');
  }
  const seen = new Set(), active = new Set();
  function visit(node) {
    if (active.has(node)) throw Error('Cycle in node.children.');
    if (seen.has(node)) return;
    active.add(node);
    if ('mesh' in node) ref(doc.meshes, node.mesh, 'node.mesh');
    if ('skin' in node) ref(doc.skins, node.skin, 'node.skin');
    if ('children' in node && !Array.isArray(node.children)) throw Error('node.children must be a list.');
    for (const [key, n] of [['translation',3],['scale',3],['rotation',4],['matrix',16]])
      if (key in node && (!Array.isArray(node[key]) || node[key].length !== n || !node[key].every(Number.isFinite)))
        throw Error('node.' + key + ' needs ' + n + ' numbers.');
    for (const id of node.children ?? []) visit(ref(doc.nodes, id, 'node.children'));
    active.delete(node);
    seen.add(node);
  }
  for (const node of doc.nodes ?? []) visit(node);
  for (const a of doc.animations ?? []) {
    if (!Array.isArray(a.channels) || !a.channels.length) throw Error('animation.channels must contain at least one channel.');
    if (!Array.isArray(a.samplers) || !a.samplers.length || !a.samplers.every(record))
      throw Error('animation.samplers must be a non-empty list of objects.');
    for (const c of a.channels) {
      if (!record(c?.target)) throw Error('Missing animation channel target.');
      ref(a.samplers, c.sampler, 'animation.channel.sampler');
      const { path, extensions } = c.target;
      const pointer = path === 'pointer' && text(extensions?.KHR_animation_pointer?.pointer);
      if (!pointer && !['translation', 'rotation', 'scale', 'weights'].includes(path))
        throw Error('Missing or invalid animation.target.path.');
      if ('node' in c.target) ref(doc.nodes, c.target.node, 'animation.target.node');
    }
    for (const sampler of a.samplers) {
      ref(doc.accessors, sampler.input, 'animation.sampler.input');
      ref(doc.accessors, sampler.output, 'animation.sampler.output');
    }
  }
  for (const skin of doc.skins ?? []) {
    if (!Array.isArray(skin.joints) || !skin.joints.length) throw Error('skin.joints is empty.');
    for (const id of skin.joints) ref(doc.nodes, id, 'skin.joints');
    if ('inverseBindMatrices' in skin) ref(doc.accessors, skin.inverseBindMatrices, 'skin.inverseBindMatrices');
  }
  for (const mesh of doc.meshes ?? []) {
    if (!Array.isArray(mesh.primitives) || !mesh.primitives.length) throw Error('The mesh has no primitives.');
    for (const part of mesh.primitives) {
      if (!record(part?.attributes) || !Object.keys(part.attributes).length) throw Error('Missing mesh attributes.');
      for (const [key, id] of Object.entries(part.attributes)) ref(doc.accessors, id, 'mesh.attributes.' + key);
      if ('indices' in part) ref(doc.accessors, part.indices, 'mesh.indices');
    }
  }
  for (const b of doc.buffers ?? []) if (!index(b.byteLength) || !b.byteLength) throw Error('Invalid buffers.byteLength.');
  for (const view of doc.bufferViews ?? []) {
    const buffer = ref(doc.buffers, view.buffer, 'bufferViews.buffer'), offset = view.byteOffset ?? 0;
    if (!index(offset) || !index(view.byteLength) || !view.byteLength || offset + view.byteLength > buffer.byteLength)
      throw Error('bufferViews range exceeds its buffer.');
  }
  for (const a of doc.accessors ?? []) {
    const bytes = { 5120:1, 5121:1, 5122:2, 5123:2, 5125:4, 5126:4 }[a.componentType];
    const count = { SCALAR:1, VEC2:2, VEC3:3, VEC4:4, MAT2:4, MAT3:9, MAT4:16 }[a.type];
    if (!index(a.componentType) || !index(bytes) || !index(count) || !index(a.count) || !a.count) throw Error('Invalid accessors type, componentType or count.');
    for (const key of ['min','max'])
      if (key in a && (!Array.isArray(a[key]) || a[key].length !== count || !a[key].every(Number.isFinite)))
        throw Error('accessors.' + key + ' needs ' + count + ' numbers.');
    if (a.min && a.max && a.min.some((v,i) => v > a.max[i])) throw Error('accessors.min exceeds accessors.max.');
    if (a.bufferView === undefined) continue; // Zero-initialized and sparse accessors can omit the base view.
    const view = ref(doc.bufferViews, a.bufferView, 'accessors.bufferView'), offset = a.byteOffset ?? 0;
    const size = bytes * count, stride = view.byteStride ?? size;
    if (!index(offset) || !index(stride) || stride < size || offset + stride * (a.count - 1) + size > view.byteLength)
      throw Error('An accessors range exceeds its buffer view.');
  }
  for (const image of doc.images ?? []) if ('bufferView' in image) ref(doc.bufferViews, image.bufferView, 'image.bufferView');
}

// Resolve only regular files found under this build. No remote fetches or
// traversal outside it, including through symlinks or encoded path segments.
function checkParts({ doc, bin }, file, sizes, add) {
  function partSize(uri) {
    if (!text(uri)) throw Error('Invalid part uri.');
    if (uri.startsWith('data:')) {
      const comma = uri.indexOf(',');
      if (comma < 0) throw Error('Invalid data uri.');
      const data = uri.slice(comma + 1);
      if (/;base64$/i.test(uri.slice(0, comma))) {
        if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data) || data.length % 4 === 1) throw Error('Invalid base64 data uri.');
        return Buffer.from(data, 'base64').length;
      }
      if (/%(?![0-9a-f]{2})/i.test(data)) throw Error('Invalid data uri.');
      return Buffer.byteLength(data.replace(/%[0-9a-f]{2}/ig, 'x'));
    }
    let path;
    try { path = decodeURIComponent(uri.split(/[?#]/)[0]); } catch { throw Error('Invalid encoding in part uri.'); }
    if (path.startsWith('/') || path.includes('\\') || /^[a-z][a-z0-9+.-]*:/i.test(path)) throw Error('Expected a local part uri.');
    const name = posix.join(posix.dirname(file), path);
    if (!sizes.has(name)) add('part-missing', 'error', file, 'Missing part: ' + name + '.', 'Include the part in the game folder.');
    return sizes.get(name);
  }
  for (const [i, buffer] of (doc.buffers ?? []).entries()) {
    const bytes = 'uri' in buffer ? partSize(buffer.uri) : i === 0 ? bin?.length ?? 0 : 0;
    if (bytes !== undefined && bytes < buffer.byteLength)
      add('part-short', 'error', file, 'Buffer ' + i + ' needs ' + buffer.byteLength + ' bytes but has ' + bytes + '.', 'Export the model and its buffers together.');
  }
  for (const image of doc.images ?? []) if ('uri' in image && partSize(image.uri) === 0) throw Error('Empty image at image.uri.');
}

/** Facts of one model: clips, joints, size in the rest pose. box is null when the file hides what is needed to measure it. */
export function facts({ doc, bin }) {
  const nodes = doc.nodes ?? [], world = [], place = (i, m) => { if (world[i]) return; world[i] = mul(m, local(nodes[i])); for (const c of nodes[i].children ?? []) place(c, world[i]); };
  const inner = new Set(nodes.flatMap(n => n.children ?? []));
  nodes.forEach((_, i) => { if (!inner.has(i)) place(i, ONE); });
  let box = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]], hidden = false;
  const bind = skin => {
    const acc = doc.accessors?.[skin.inverseBindMatrices];
    if (!acc) return null;
    const view = doc.bufferViews?.[acc.bufferView];
    if (!bin || !view || view.buffer || Object.keys(view.extensions ?? {}).length) return null;
    const from = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const at = j => mul(world[skin.joints[j]], Array.from({ length: 16 }, (_, i) => bin.readFloatLE(from + j * (view.byteStride ?? 64) + i * 4)));
    // Only when the file rests in the pose it was bound in does one matrix place the whole body.
    const first = at(0), same = skin.joints.every((_, j) => at(j).every((n, i) => Math.abs(n - first[i]) < .02 * (1 + Math.abs(first[i]))));
    return same ? first : null;
  };
  nodes.forEach((n, i) => {
    if (n.mesh === undefined) return;
    const m = n.skin === undefined ? world[i] : bind(doc.skins[n.skin]);
    for (const part of doc.meshes?.[n.mesh]?.primitives ?? []) {
      const a = doc.accessors?.[part.attributes?.POSITION];
      if (!a?.min || !a.max || !m) { hidden = true; continue; }
      const unit = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] ?? 1 : 1;
      for (let c = 0; c < 8; c++) {
        const p = [0, 1, 2].map(k => ((c >> k) & 1 ? a.max : a.min)[k] / unit);
        for (let k = 0; k < 3; k++) { const v = m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]; box[0][k] = Math.min(box[0][k], v); box[1][k] = Math.max(box[1][k], v); }
      }
    }
  });
  if (hidden || !box.flat().every(Number.isFinite)) box = null;
  return { clips: (doc.animations ?? []).map(a => a.name ?? ''), joints: [...new Set((doc.skins ?? []).flatMap(s => s.joints.map(j => nodes[j]?.name ?? '')))], box };
}

export function checkAssets(dir, plan = {}) {
  validatePlan(plan);
  const found = [], add = (id, level, file, message, fix) => found.push({ id, level, file, message, fix });
  const sizes = new Map();
  (function walk(prefix) {
    for (const e of readdirSync(join(dir, prefix), { withFileTypes: true })) {
      const name = prefix + e.name;
      if (e.isDirectory()) walk(name + '/');
      else if (e.isFile()) sizes.set(name, statSync(join(dir, name)).size);
    }
  })('');
  if (!sizes.size) add('empty-build', 'not_run', dir, 'There are no files to inspect.', 'Build the game first.');
  const files = [...sizes.keys()].filter(f => MEDIA.test(f));
  for (const file of files) if (sizes.get(file) === 0 && !/\.gl(b|tf)$/i.test(file))
    add('media-empty', 'error', file, 'This media file is empty.', 'Replace it with the original file.');
  const models = Object.create(null);
  for (const file of files.filter(f => /\.gl(b|tf)$/i.test(f))) {
    let model;
    try {
      model = readModel(join(dir, file));
      validateModel(model.doc);
      checkParts(model, file, sizes, add);
      models[file] = facts(model);
    } catch (error) { add('model-broken', 'error', file, 'This model cannot be read: ' + error.message, 'Export it again.'); continue; }
    const { doc } = model;
    const names = models[file].clips;
    for (const [i, a] of (doc.animations ?? []).entries()) if (!a.channels?.some(c => doc.nodes?.[c.target?.node] || c.target?.extensions)) add('clip-empty', 'warning', file, 'Clip "' + (names[i] || i) + '" moves nothing in this model.', 'Bind it to this skeleton or remove it.');
    const twice = names.filter((n, i) => n && names.indexOf(n) !== i);
    if (twice.length || names.includes('')) add('clip-name', 'warning', file, twice.length ? 'More than one clip is called "' + twice[0] + '".' : 'A clip has no name.', 'Give every clip its own name.');
  }
  for (const [file, want] of Object.entries(plan.models ?? {})) {
    const m = models[file];
    if (!m) { if (!files.includes(file)) add('model-missing', 'error', file, 'The plan names this model, but it is not in the build.', 'Add it or correct ' + PLAN + '.'); continue; }
    const absent = (want.clips ?? []).filter(c => !m.clips.includes(c));
    if (absent.length) add('clip-missing', 'error', file, 'Missing clips: ' + absent.join(', ') + '. It has: ' + (m.clips.join(', ') || 'none') + '.', 'Export the clip or correct its name.');
    if (want.skeleton) {
      const base = models[want.skeleton];
      const lack = base ? base.joints.filter(j => !m.joints.includes(j)) : [];
      if (!base) add('skeleton', 'error', file, 'The skeleton model ' + want.skeleton + ' is not in the build.', 'Correct ' + PLAN + '.');
      else if (lack.length || !base.joints.length) add('skeleton', 'error', file, base.joints.length ? 'Joints of ' + want.skeleton + ' are missing: ' + lack.slice(0, 5).join(', ') + (lack.length > 5 ? ' and ' + (lack.length - 5) + ' more' : '') + '.' : want.skeleton + ' has no skeleton.', 'Clips of the one will not move the other. Rename the joints or retarget the clips.');
    }
    if (want.height || want.pivot) {
      if (!m.box) { add('not-measured', 'not_run', file, 'The size could not be read from this file.', 'Measure it in the game.'); continue; }
      const [low, high] = m.box, height = high[1] - low[1], round = n => Math.round(n * 1000) / 1000;
      if (want.height && (height < want.height[0] || height > want.height[1])) add('scale', 'error', file, 'It is ' + round(height) + ' units high, the plan says ' + want.height.join(' to ') + '.', 'Correct the unit or scale in the source file.');
      const goal = want.pivot === 'base' ? low[1] : want.pivot === 'center' ? (low[1] + high[1]) / 2 : 0, side = Math.max(Math.abs(low[0] + high[0]), Math.abs(low[2] + high[2])) / 2;
      if (want.pivot && (Math.abs(goal) > height * .05 || side > Math.max(height, high[0] - low[0]) * .1)) add('pivot', 'error', file, 'The pivot is not at the ' + want.pivot + ': off by ' + round(goal) + ' in height, ' + round(side) + ' to the side.', 'Move the origin in the source file, not in game code.');
    }
  }
  const rights = Object.entries(plan.rights ?? {}).filter(([, licence]) => text(licence));
  // A replacement with the same filename must not inherit the sample's licence.
  const byHash = plan.rightsByHash ?? {};
  const matchBytes = Object.keys(byHash).length > 0;
  const unknown = files.filter(f => {
    if (rights.some(([r]) => r.endsWith('/') ? f.startsWith(r) : f === r)) return false;
    if (!matchBytes) return true;
    const hash = createHash('sha256').update(readFileSync(join(dir,f))).digest('hex');
    return !text(byHash[hash]);
  });
  if (unknown.length) add('rights', plan.rights ? 'warning' : 'tip', unknown[0], unknown.length + ' of ' + files.length + ' media files have no known licence: ' + unknown.slice(0, 5).join(', ') + (unknown.length > 5 ? ' ...' : '') + '.', 'Write the source and licence under "rights" in ' + PLAN + '. Unknown is not free to use.');
  const incomplete = found.some(f => f.level === 'not_run') && !found.some(f => f.level === 'error');
  return { format: 'loopcade-assets-report/1', ok: !incomplete && !found.some(f => f.level === 'error'), ...(incomplete && { incomplete }),
    media: files.length, models: Object.keys(models).length, unknown_rights: unknown.length, findings: found };
}

function validatePlan(plan) {
  const fail = message => { throw Error(PLAN + ': ' + message); };
  if (!record(plan)) fail('Expected a JSON object.');
  for (const k of Object.keys(plan)) if (!['format','models','rights','rightsByHash'].includes(k)) fail('Unknown field "' + k + '".');
  for (const k of ['models','rights','rightsByHash']) if (k in plan && !record(plan[k])) fail(k + ' must be an object.');
  for (const hash of Object.keys(plan.rightsByHash ?? {})) {
    if (!/^[a-f0-9]{64}$/.test(hash)) fail('rightsByHash keys must be lowercase SHA-256 digests.');
  }
  for (const [name, m] of Object.entries(plan.models ?? {})) {
    const at = 'models.' + name;
    if (!record(m)) fail(at + ' must be an object.');
    for (const k of Object.keys(m)) if (!['clips','skeleton','height','pivot'].includes(k)) fail('Unknown field ' + at + '.' + k + '.');
    if ('clips' in m && (!Array.isArray(m.clips) || !m.clips.every(text))) fail(at + '.clips must list clip names.');
    if ('skeleton' in m && !text(m.skeleton)) fail(at + '.skeleton needs a file name.');
    if ('pivot' in m && !['base','center'].includes(m.pivot)) fail(at + '.pivot must be base or center.');
    if ('height' in m && (!Array.isArray(m.height) || m.height.length !== 2 || !m.height.every(Number.isFinite) || m.height[0] < 0 || m.height[1] < m.height[0]))
      fail(at + '.height needs [minimum, maximum] in increasing order.');
  }
}

export function readPlan(file = PLAN) {
  if (!existsSync(file)) return {};
  const raw = readFileSync(file, 'utf8');
  if (!raw.trim()) throw Error(PLAN + ' is empty. Supply a JSON object.');
  let plan;
  try { plan = JSON.parse(raw); } catch { throw Error(PLAN + ' is not valid JSON. Check the brackets and quotes.'); }
  if (plan?.format !== 'loopcade-assets/1') throw Error(PLAN + ': format must be "loopcade-assets/1".');
  validatePlan(plan);
  return plan;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2), json = args.includes('--json'), dir = args.find(a => !a.startsWith('--')) || 'dist';
  try {
    if (!existsSync(dir)) throw Error('No ' + dir + ' folder. Build the game first.');
    const report = checkAssets(dir, readPlan());
    if (json) console.log(JSON.stringify(report, null, 1));
    else { console.log(`${report.media} media files, ${report.models} models`); for (const f of report.findings) console.log(`- [${f.level}] ${f.file}: ${f.message}\n    ${f.fix}`); if (!report.findings.length) console.log('Nothing to fix.'); }
    process.exitCode = report.ok ? 0 : report.incomplete ? 2 : 1;
  } catch (error) { if (json) console.log(JSON.stringify({ format: 'loopcade-assets-report/1', ok: false, error: error.message, findings: [] })); else console.error(error.message); process.exitCode = 2; }
}
