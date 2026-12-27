/* Damaged copies of a real save, and what must still be true after the game met one. No browser here: tools/scenarios.mjs plays them.
   The kit knows how a save can break. The game says what a real save looks like ("saves" in loopcade.scenarios.json, see SCENARIOS.md). */
import { isDeepStrictEqual } from 'node:util';

const object = v => v !== null && typeof v === 'object';
const read = text => { try { return JSON.parse(text); } catch { return undefined; } };
// The SDK serializes its argument. Some games already serialized their progress.
// Unwrap only structured JSON, and preserve the original format when writing test inputs.
const progress = value => {
  const inner = typeof value === 'string' ? read(value) : value;
  return object(inner) ? inner : value;
};
const copy = v => JSON.parse(JSON.stringify(v));
export const MOST = 60;

// Escape literal dots and backslashes so an ID like "area.1" cannot be
// mistaken for the second entry of "area". Reserve \0 for an empty key.
const fieldName = key => key.replace(/[.\\]/g, '\\$&') || '\\0';
function fields(path) {
  return (path.match(/(?:\\.|[^.\\])+/gs) ?? []).map(key => key === '\\0' ? '' : key.replace(/\\([.\\])/g, '$1'));
}
/** Every field inside a value as "a.b.0". Of a list only the first entry, the others look the same. */
export function paths(value, prefix = '') {
  if (!object(value)) return [];
  return Object.keys(value).slice(0, Array.isArray(value) ? 1 : undefined).flatMap(k => {
    const path = prefix + fieldName(k);
    return [path, ...paths(value[k], path + '.')];
  });
}
const child = (o, k) => object(o) && Object.hasOwn(o, k) ? o[k] : undefined;
const follow = (root, keys) => keys.reduce(child, root);
const parent = (root, path) => follow(root, fields(path).slice(0, -1));
export const at = (root, path) => follow(root, fields(path));
const change = (root, path, edit) => {
  const out = copy(root), keys = fields(path), last = keys.pop();
  edit(follow(out, keys), last);
  return out;
};
const other = v => (typeof v === 'number' ? 'x' : typeof v === 'string' ? 7 : typeof v === 'boolean' ? 'x' : Array.isArray(v) ? {} : object(v) ? 7 : {});

// The SDK encodes its values as JSON. A localStorage string is already the
// exact text a game reads, including whitespace, quotes and empty strings.
export function storageText(store, raw = {}) {
  return Object.fromEntries(Object.entries(store).map(([key, value]) =>
    [key, Object.hasOwn(raw, key) && typeof value === 'string' ? value : JSON.stringify(value)]));
}
const decode = text => {
  const parsed = read(text);
  return parsed === undefined ? text : parsed;
};
const ignored = (ignore, key, path) => ignore.some(i => i === key + ':' + path || (key + ':' + path).startsWith(i + '.'));

/** store: good save values. raw: keys supplied via start.storage. */
export function damages(store, ignore = [], raw = {}) {
  const list = [], source = storageText(store, raw);
  const add = (kind, name, key, text, path) => {
    const next = { ...source };
    if (text === null) delete next[key]; else next[key] = text;
    list.push({ kind, name, key, path: path ?? null, store: next, ignore });
  };
  for (const [key, text] of Object.entries(source)) {
    const value = decode(text), data = progress(value), wrapped = data !== value;
    const encode = v => JSON.stringify(wrapped ? JSON.stringify(v) : v);
    const prefix = text.slice(0, Math.ceil(text.length * .6));
    if (wrapped) {
      // Exercise an interrupted write both inside the game and in the storage layer.
      add('text', key + ' is cut off', key, JSON.stringify(value.slice(0, Math.ceil(value.length * .6))));
      add('text', key + ' was interrupted during storage', key, prefix);
    } else add('text', key + ' is cut off', key, text.length > 3 ? prefix + (object(value) ? '' : '"') : '{"');
    add('text', key + ' is empty', key, '');
    add('text', key + ' is null', key, 'null');
    if (Object.keys(store).length > 1) add('text', key + ' was not written, the others were', key, null);
    add('type', key + ' has another type', key, JSON.stringify(other(value)));
    for (const path of paths(data)) if (!ignored(ignore, key, path)) {
      if (!Array.isArray(parent(data, path))) add('field', path + ' is missing', key, encode(change(data, path, (o, k) => { delete o[k]; })), path);
      add('type', path + ' has another type', key, encode(change(data, path, (o, k) => { o[k] = other(o[k]); })), path);
    }
  }
  if (list.length <= MOST) return { list, left: 0 };
  // Too many to play: whole-save damage stays, the fields are taken evenly over the save.
  const whole = list.filter(d => !d.path).slice(0, MOST), fields = list.filter(d => d.path), room = MOST - whole.length;
  return { list: [...whole, ...Array.from({ length: room }, (_, i) => fields[Math.floor(i * fields.length / room)])], left: list.length - MOST };
}

// Matching a prefix is unsafe: even the brand new save may start with that text.
function keptCopy(after, text, original) {
  const inner = read(text);
  const exact = v => v === text || (typeof inner === 'string' && v === inner);
  const contains = v => {
    if (exact(v) || v === original) return true;
    const value = progress(v);
    return object(value) && (isDeepStrictEqual(value, original) || Object.values(value).some(contains));
  };
  return Object.values(after).some(raw => exact(raw) || contains(read(raw)));
}

// Damage one representative array item, but inspect all items. Only fields
// that stay stable in normal play can prove a loss. The damaged field itself
// can be repaired differently, but it should still have a usable type.
function compareFields(before, usual, now, key, damagedPath, ignore) {
  const gone = [], bad = [];
  const names = value => object(value) ? Object.keys(value) : [];
  let steady = 0, differs = false;
  function visit(old, normal, current, path) {
    if (ignored(ignore, key, path)) return;
    if (typeof old === 'number' && typeof normal === 'number' && current !== undefined && typeof current !== 'number' && bad.length < 3)
      bad.push(path);
    if (path === damagedPath) return;
    if (object(old)) {
      // Normal play may add fields (e.g. earnings for the current turn).
      // They can disagree, but never prove that earlier progress survived.
      const keys = new Set([...Object.keys(old), ...names(normal), ...names(current)]);
      for (const k of keys)
        visit(child(old, k), child(normal, k), child(current, k), path ? path + '.' + fieldName(k) : fieldName(k));
    } else {
      if (!isDeepStrictEqual(normal, current)) differs = true;
      if (old !== undefined && normal === old) {
        steady++;
        if (current !== old && gone.length < 3) gone.push(path);
      }
    }
  }
  visit(before, usual, now, '');
  return { steady, differs, gone, bad };
}

const unknown = { unverified: true, message: 'Could not verify progress. Check the save after reloading the game.' };

function inspectKey(damage, key, good, played, after) {
  const target = key === damage.key, path = target ? damage.path : null;
  const text = damage.store[key];
  if (target) {
    // There is no usable original payload in these damaged inputs. Other
    // keys still need checking, even if this one was empty or never written.
    if ((!path && damage.kind !== 'text') || text === undefined || text === '' || text === 'null') return null;
  } else if (!Object.hasOwn(played, key) || played[key] === after[key] || text === after[key]) return null;
  const before = progress(target ? good[key] : decode(text));
  const now = progress(decode(after[key])), usual = progress(decode(played[key]));
  if (!target && !object(before)) {
    // A matching number in another existing key need not be a backup.
    // Accept an exact copy written to a new key on this run.
    if (Object.entries(after).some(([k, value]) => !Object.hasOwn(good, k) && !Object.hasOwn(played, k) && value === text)) return null;
    if (before !== usual) return unknown;
    return { message: 'A value kept during normal play was lost.' };
  }
  if (!object(before) && typeof before !== 'string') return null;
  if (keptCopy(after, text, before)) return null;
  if (!object(before) || !object(usual)) return unknown;
  if (!object(now)) return { message: 'The save is gone and no copy was kept.' };
  const { steady, differs, gone, bad } = compareFields(before, usual, now, key, path, damage.ignore ?? []);
  if (gone.length && target && !path) return { message: 'The game wrote over the damaged save and kept no copy of it.' };
  if (gone.length) return { message: 'Good values were thrown away: ' + gone.map(p => p + ' was ' + JSON.stringify(at(before, p)) + ', now ' + (JSON.stringify(at(now, p)) ?? 'missing')).join('; ') + '.' };
  if (bad.length) return { message: 'The game saved a damaged value again: ' + bad.join(', ') + '.' };
  return !steady && differs ? unknown : null;
}

/** Compare every key with identical play on the healthy save. A verified loss
   takes precedence over a different key for which there wasn't enough evidence. */
export function inspectSave(damage, good, played, after) {
  const losses = [];
  let uncertain = null;
  for (const key of Object.keys(good)) {
    const issue = inspectKey(damage, key, good, played, after);
    if (!issue) continue;
    const detail = key === damage.key ? issue : { ...issue, message: key + ': ' + issue.message };
    if (issue.unverified) uncertain ??= detail;
    else losses.push(detail.message);
  }
  return losses.length ? { message: losses.join(' ') } : uncertain;
}

export const lost = (...args) => inspectSave(...args)?.message ?? null;
