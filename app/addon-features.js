/* SPDX-License-Identifier: Apache-2.0 */
/**
 * addon-features.js — history features that add-ons register (0.12 ORS4.18; DOM-free; docs/ADDONS-SPEC.md § 5.7.1).
 *
 * A feature in part.features:
 *   { id, type: 'addonfeature', name, suppressed?,
 *     addon, kind       the add-on's id and its own name for this feature type
 *     v                 the data version of `inputs` (the type's `v`)
 *     label, addonName  the type's and the add-on's names, kept so the part can say what is missing
 *     by                the add-on's version that last built it
 *     inputs            { <key>: number | boolean | string }  kept as written, also keys this version does not declare
 *     sketch?           the id of an earlier sketch it reads (its tools are then in that sketch's frame)
 *     stamp             a hash of the inputs and the sketch's geometry at the last build
 *     out?              { tools: [{ op, solid }] }  what build() returned, checked by cleanOut(): plain data
 *     fail? }           what build() said when it could not build
 *
 * THE RULE: an add-on's code never runs in the kernel and is never read from a file. build() runs on the page, only for an add-on
 * this PartCraft has loaded under its usual trust rules (addons.js), is given copies of the checked inputs and of the sketch, and
 * returns plain solids. cleanOut() checks and bounds them; the kernel (addon-features-kernel.js, also in its worker) makes the
 * solids from that data alone. So a part with such a feature builds in a PartCraft without the add-on: the stored shape is used,
 * the history says the add-on is missing, and nothing of the feature is dropped.
 */
import { loosePoints, pointXY, profile } from './sketch.js';
import { solveSketch } from './solver.js';
import { t } from './i18n.js';
import * as TR from './topo-refs.js';   // 0.13 MW.13: face, edge and vertex references as inputs

export const TYPE = 'addonfeature';
export const LIMITS = { inputs: 40, storedInputs: 60, text: 2000, tools: 500, loopPoints: 20000, triangles: 60000, coord: 1e6, chars: 4_000_000, min: 1e-6 };
const ADDON_ID = /^[a-z][a-z0-9.-]{1,63}$/;
const KIND = /^[a-z0-9][a-z0-9-]{0,40}$/;
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,30}$/;
const BAD_KEYS = new Set(['constructor', 'prototype']);
const ICON = /^[a-z0-9][a-z0-9-]{0,60}$/;
const VERSION = /^[0-9A-Za-z.+-]{1,60}$/;
const INPUT_TYPES = new Set(['number', 'integer', 'boolean', 'select', 'text', 'face', 'edge', 'vertex']);
const REF_TYPES = new Set(['face', 'edge', 'vertex']);   // 0.13 MW.13 (API 1.5): the value is a list of references { name, at } (topo-refs.js)
export const OPS = ['add', 'cut', 'intersect'];
export const SKETCH_NEEDS = ['points', 'profile', 'any'];

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const words = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, n);
const goodKey = (k) => typeof k === 'string' && KEY.test(k) && !BAD_KEYS.has(k);
const goodRefs = (v) => Array.isArray(v) && v.length <= TR.MAX_REFS && v.every((r) => TR.cleanRef(TR.kindOfRef(r), r));
const goodValue = (v) => goodRefs(v) || (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e12) || typeof v === 'boolean' || (typeof v === 'string' && v.length <= LIMITS.text);
const dev = (m) => { throw new Error('features: ' + m); };   // i18n-ignore: an error for the add-on's developer

// ------------------------------------------------------------------------------------------------ the registry

const REG = new Map();   // "<addon>/<kind>" → { addon, addonName, by, kind, def, serial }
const listeners = new Set();
const CACHE = new Map();   // build key → { out } | { fail }: one build per set of inputs per registration
const CACHE_MAX = 400;
let serial = 0, building = false;

const keyOf = (addon, kind) => addon + '/' + kind;
const tell = () => { for (const fn of listeners) { try { fn(); } catch (e) { console.warn('addon-features listener failed:', e); } } };   // i18n-ignore
/** The app hears when a type is added or taken away (an add-on switched on or off). → off() */
export function onRegistry(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export const lookup = (addon, kind) => REG.get(keyOf(addon, kind)) || null;
export const registered = () => [...REG.values()].map((r) => ({ addon: r.addon, kind: r.kind, label: r.def.label, icon: r.def.icon }));
export const isBuilding = () => building;

/* i18n-ignore-start: checks of what an add-on's code registered or returned; the messages are for that add-on's developer (they reach a person only as the detail of the add-on's own failed build) */
function cleanInputDef(d, seen) {
  if (!isObj(d) || !goodKey(d.key) || seen.has(d.key)) dev('each input needs its own key (letters, digits, _)');
  seen.add(d.key);
  if (!INPUT_TYPES.has(d.type)) dev(`input "${d.key}": type is number, integer, boolean, select, text, face, edge or vertex`);
  const out = { key: d.key, type: d.type, label: words(d.label || d.key, 60), hidden: d.hidden === true };
  if (REF_TYPES.has(d.type)) {
    const max = d.max === undefined ? 1 : d.max;
    if (!Number.isInteger(max) || max < 1 || max > TR.MAX_REFS) dev(`input "${d.key}": max is the most references it takes (1 to ${TR.MAX_REFS})`);
    out.max = max;
  }
  if (d.type === 'number' || d.type === 'integer') {
    for (const k of ['min', 'max']) if (d[k] !== undefined) { if (!Number.isFinite(d[k])) dev(`input "${d.key}": ${k} must be a number`); out[k] = d[k]; }
  }
  if (d.type === 'select') {
    if (!Array.isArray(d.options) || !d.options.length || d.options.length > 100) dev(`input "${d.key}": options [[value, label], …]`);
    out.options = d.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; if (typeof v !== 'string' || v.length > 100) dev(`input "${d.key}": an option value is text`); return [v, words(l ?? v, 80)]; });
  }
  const fallback = REF_TYPES.has(d.type) ? [] : d.type === 'boolean' ? false : d.type === 'text' ? '' : d.type === 'select' ? out.options[0][0] : Math.max(out.min ?? 0, Math.min(out.max ?? 0, 0));
  out.value = d.value === undefined ? fallback : d.value;
  if (!fits(out, out.value)) dev(`input "${d.key}": its default value does not fit it`);
  return out;
}

/** Does a value fit one declared input? */
export function fits(d, v) {
  if (REF_TYPES.has(d.type)) return Array.isArray(v) && v.length <= d.max && v.every((r) => !!TR.cleanRef(d.type, r) && TR.kindOfRef(r) === d.type);
  if (d.type === 'boolean') return typeof v === 'boolean';
  if (d.type === 'text') return typeof v === 'string' && v.length <= LIMITS.text;
  if (d.type === 'select') return d.options.some((o) => o[0] === v);
  if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e12) return false;
  if (d.type === 'integer' && !Number.isInteger(v)) return false;
  return (d.min === undefined || v >= d.min) && (d.max === undefined || v <= d.max);
}

/** A type's definition as an add-on wrote it → a clean one, or it throws. */
export function cleanDef(def) {
  if (!isObj(def) || typeof def.name !== 'string' || !KIND.test(def.name)) dev('name: lowercase letters, digits and hyphens');
  if (typeof def.build !== 'function') dev('build(args) is needed');
  const label = words(def.label, 60);
  if (!label) dev('label is needed');
  const v = def.v === undefined ? 1 : def.v;
  if (!Number.isInteger(v) || v < 1 || v > 9999) dev('v is a whole number from 1');
  const list = def.inputs === undefined ? [] : def.inputs;
  if (!Array.isArray(list) || list.length > LIMITS.inputs) dev('inputs is a list of at most ' + LIMITS.inputs);
  const seen = new Set();
  const inputs = list.map((d) => cleanInputDef(d, seen));
  if (def.sketch !== undefined && def.sketch !== null && !SKETCH_NEEDS.includes(def.sketch)) dev('sketch is points, profile or any');
  for (const k of ['panel', 'upgrade']) if (def[k] !== undefined && typeof def[k] !== 'function') dev(k + ' is a function');
  return { name: def.name, label, icon: typeof def.icon === 'string' && ICON.test(def.icon) ? def.icon : 'puzzle', v, inputs, sketch: def.sketch || null, build: def.build, panel: def.panel || null, upgrade: def.upgrade || null };
}

/** Register one type for an add-on ({ id, name, version }). → off() */
export function register(addon, raw) {
  const def = cleanDef(raw);
  const key = keyOf(addon.id, def.name);
  if (REG.has(key)) dev(`"${def.name}" is already registered`);
  const entry = { addon: addon.id, addonName: words(addon.name, 60), by: VERSION.test(addon.version) ? addon.version : '0', kind: def.name, def, serial: ++serial };
  REG.set(key, entry);
  tell();
  return () => { if (REG.get(key) === entry) { REG.delete(key); CACHE.clear(); tell(); } };
}

// ------------------------------------------------------------------------------------------------ values

/** Stored inputs from an untrusted file or a caller: simple values only, kept whether or not a type declares them. → object or null */
export function cleanStored(raw) {
  if (!isObj(raw)) return null;
  const keys = Object.keys(raw);
  if (keys.length > LIMITS.storedInputs) return null;
  const out = {};
  for (const k of keys) { if (!goodKey(k) || !goodValue(raw[k])) return null; out[k] = Array.isArray(raw[k]) ? raw[k].map((r) => TR.cleanRef(TR.kindOfRef(r), r)) : raw[k]; }
  return out;
}

/** What build() and the panel see: every declared input, the stored value when it fits, else the default. */
export function effective(def, stored) {
  const out = {};
  for (const d of def.inputs) out[d.key] = stored && Object.prototype.hasOwnProperty.call(stored, d.key) && fits(d, stored[d.key]) ? stored[d.key] : d.value;
  return out;
}

/** New values someone sets: each must be declared and fit, or it throws (before any undo step). */
export function checkValues(def, values) {
  if (!isObj(values)) dev('the values are an object { key: value }');
  for (const [k, v] of Object.entries(values)) {
    const d = def.inputs.find((x) => x.key === k);
    if (!d) dev(`"${k}" is not an input of this feature`);
    if (!fits(d, v)) dev(`the value of "${k}" does not fit it`);
  }
  return values;
}

const num = (v) => { if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > LIMITS.coord) dev('a coordinate is not a number within ' + LIMITS.coord); return v; };
const vec = (v, n) => { if (!Array.isArray(v) || v.length !== n) dev(`a point needs ${n} numbers`); return v.map(num); };
const size = (v, what) => { num(v); if (!(v > LIMITS.min)) dev(what + ' must be positive'); return v; };

function cleanSolid(s, count) {
  if (!isObj(s)) dev('each tool needs a solid');
  if (s.type === 'box') {
    const a = vec(s.min, 3), b = vec(s.max, 3);
    for (let i = 0; i < 3; i++) if (!(b[i] - a[i] > LIMITS.min)) dev('a box needs max above min in all three directions');
    return { type: 'box', min: a, max: b };
  }
  if (s.type === 'cylinder') {
    const axis = s.axis === undefined ? [0, 0, 1] : vec(s.axis, 3);
    if (!(Math.hypot(...axis) > LIMITS.min)) dev('a cylinder axis has no length');
    return { type: 'cylinder', at: vec(s.at, 3), axis, r: size(s.r, 'a cylinder radius'), h: size(s.h, 'a cylinder height') };
  }
  if (s.type === 'prism') {
    if (!Array.isArray(s.loops) || !s.loops.length) dev('a prism needs loops');
    const loops = s.loops.map((l) => {
      if (!Array.isArray(l) || l.length < 3) dev('a loop needs three points or more');
      count.points += l.length;
      if (count.points > LIMITS.loopPoints) dev('too many loop points');
      return l.map((p) => vec(p, 2));
    });
    const from = num(s.from), to = num(s.to);
    if (!(Math.abs(to - from) > LIMITS.min)) dev('a prism needs a height');
    return { type: 'prism', loops, from: Math.min(from, to), to: Math.max(from, to) };
  }
  if (s.type === 'mesh') {
    const P = s.positions, I = s.indices;
    if (!(Array.isArray(P) || ArrayBuffer.isView(P)) || !(Array.isArray(I) || ArrayBuffer.isView(I))) dev('a mesh needs positions and indices');
    if (P.length < 12 || P.length % 3 || I.length < 12 || I.length % 3) dev('a mesh needs a closed set of triangles');
    count.tris += I.length / 3;
    if (count.tris > LIMITS.triangles || P.length > 3 * LIMITS.triangles) dev('too many triangles');
    const positions = Array.from(P, num), indices = Array.from(I);
    if (!indices.every((i) => Number.isInteger(i) && i >= 0 && i < positions.length / 3)) dev('a mesh index is out of range');
    return { type: 'mesh', positions, indices };
  }
  return dev('a solid is a box, a cylinder, a prism or a mesh');
}

/** What build() returned (or a file holds) → the clean { tools } with only the known fields, or it throws. */
export function cleanOut(raw) {
  if (!isObj(raw) || !Array.isArray(raw.tools)) dev('build() returns { tools: [{ op, solid }] }');
  if (raw.tools.length < 1 || raw.tools.length > LIMITS.tools) dev(`a feature makes 1 to ${LIMITS.tools} tools`);
  const count = { points: 0, tris: 0 };
  const out = { tools: raw.tools.map((tl) => { if (!isObj(tl) || !OPS.includes(tl.op)) dev('a tool op is add, cut or intersect'); return { op: tl.op, solid: cleanSolid(tl.solid, count) }; }) };
  if (JSON.stringify(out).length > LIMITS.chars) dev('the shape is too large to keep in the part');
  return out;
}

/* i18n-ignore-end */

// ------------------------------------------------------------------------------------------------ reading a file

/** part.js readPart: the fields of one add-on feature from an untrusted file into g; need(cond, key) throws the app's message. */
export function readAddonFeature(f, g, ids, types, need) {
  need(typeof f.addon === 'string' && ADDON_ID.test(f.addon) && typeof f.kind === 'string' && KIND.test(f.kind) && Number.isInteger(f.v) && f.v >= 1 && f.v <= 9999, 'addonfeat.file.bad_type');
  const inputs = cleanStored(f.inputs);
  need(inputs, 'addonfeat.file.bad_inputs');
  Object.assign(g, { addon: f.addon, kind: f.kind, v: f.v, label: words(f.label, 60) || f.kind, addonName: words(f.addonName, 60) || f.addon, by: typeof f.by === 'string' && VERSION.test(f.by) ? f.by : '0', inputs });
  if (f.sketch !== undefined && f.sketch !== null) {
    need(ids.has(f.sketch) && types.get(f.sketch) === 'sketch', 'addonfeat.file.bad_sketch');
    g.sketch = f.sketch;
  }
  if (typeof f.stamp === 'string' && /^[a-z0-9.]{1,40}$/.test(f.stamp)) g.stamp = f.stamp;
  if (typeof f.refs === 'string' && /^[a-z0-9.]{1,40}$/.test(f.refs)) g.refs = f.refs;
  if (f.out !== undefined) {
    let out = null;
    try { out = cleanOut(f.out); } catch { /* said below */ }
    need(out, 'addonfeat.file.bad_shape');
    g.out = out;
  }
  if (typeof f.fail === 'string' && f.fail) g.fail = words(f.fail, 300);
}

// ------------------------------------------------------------------------------------------------ building

const round = (v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 + 0 : v);
function hash(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + '.' + (h1 >>> 0).toString(36);
}
/** The stamp of what a feature is built from: its type, data version, inputs and its sketch's geometry (to 1e-6 mm). */
export function stampOf(f, sketchFeature, refs = '') {
  const inputs = Object.keys(f.inputs).sort().map((k) => [k, f.inputs[k]]);
  const geo = sketchFeature ? sketchFeature.sketch.entities : null;
  return hash(JSON.stringify([f.addon, f.kind, f.v, inputs, geo, refs], (k, v) => round(v)));
}

/** What build() sees of a sketch, in the sketch's own two directions (mm). */
export function sketchView(sk, resolution = 64) {
  const pr = profile(sk, resolution);
  const xy = (id) => pointXY(sk, id).slice(0, 2);
  return {
    points: loosePoints(sk).map((p) => [p.x, p.y]),
    lines: sk.entities.filter((e) => e.type === 'line').map((e) => ({ a: xy(e.p1), b: xy(e.p2), construction: !!e.construction })),
    circles: sk.entities.filter((e) => e.type === 'circle').map((e) => ({ c: xy(e.c), r: e.r, construction: !!e.construction })),
    loops: pr.error ? [] : pr.loops.map((l) => l.map((p) => [p[0], p[1]])),
    profileError: pr.error || null,
  };
}

const freeze = (v) => { if (v && typeof v === 'object') { for (const x of Object.values(v)) freeze(x); Object.freeze(v); } return v; };

function run(reg, args) {
  building = true;
  try {
    const r = reg.def.build(freeze(args));
    if (r && typeof r.then === 'function') dev('build() must return its result at once (no promise)');
    if (r && typeof r.error === 'string' && r.error) return { fail: words(r.error, 300) };
    return { out: cleanOut(r) };
  } catch (e) {
    return { fail: words(e && e.message ? e.message : String(e), 300) || 'build() failed' };
  } finally {
    building = false;
  }
}

// ------------------------------------------------------------------------------------------------ references (0.13 MW.13, API 1.5)

let NAMES = null, RESULTS = null;   // the last rebuild's faces, edges and vertices (topo-refs tables) and its per-feature results
/** The app tells the last rebuild (applyRegen → add-ons' changed()). Features with reference inputs are built against it. */
export function setRegen(regen) { NAMES = regen ? TR.tables(regen) : null; RESULTS = regen && regen.results ? regen.results : null; }
export const refKeys = (def) => def.inputs.filter((d) => REF_TYPES.has(d.type));

/**
 * The references of a feature, resolved: { key: [{ ref, found, … }] } (inputs with nothing picked are left out).
 * Best source: the kernel's own reading, made as it built the feature (addon-features-kernel.js puts it on the feature's result):
 * the names of the body as it stood BEFORE the feature, so a reference to geometry the feature itself changes (a rod on an edge, a
 * boss on a face's rim) still means the same thing. Without one (a first build, or the references just changed) the last rebuild's names.
 */
function resolveRefs(part, f, def, values) {
  const out = {};
  const i = part.features.indexOf(f);
  const seen = RESULTS && RESULTS.get(f.id) ? RESULTS.get(f.id).addonRefs : null;
  for (const d of refKeys(def)) {
    const list = values[d.key] || [];
    if (!list.length) continue;
    const kept = seen && seen[d.key];
    out[d.key] = kept && same(kept.map((x) => x.ref), list) ? kept : TR.resolveList(d.type, list, NAMES, part, i);
  }
  return out;
}
const refsHash = (resolved) => (Object.keys(resolved).length ? hash(JSON.stringify(resolved, (k, v) => round(v))) : '');

/**
 * After a rebuild (names set by setRegen): does any feature with reference inputs mean something else now than when it was built?
 * → true when one does; the app then rebuilds once more (prepare() builds it against the new names). Never loops: a feature that
 * still differs after a build (a build that fails) is left alone by the caller's count.
 */
export function refsMoved(part) {
  if (!NAMES) return false;
  for (const f of part.features) {
    if (f.type !== TYPE || f.suppressed) continue;
    const reg = lookup(f.addon, f.kind);
    if (!reg || f.v > reg.def.v || !refKeys(reg.def).length) continue;
    const values = effective(reg.def, f.inputs);
    if (refsHash(resolveRefs(part, f, reg.def, values)) !== (f.refs || '')) return true;
  }
  return false;
}

/** One reference as it means now (for the Properties panel): the record, or null when it is gone. */
export function resolveNow(kind, ref, fid = null, key = null) {
  const seen = fid && RESULTS && RESULTS.get(fid) ? RESULTS.get(fid).addonRefs : null;
  const hit = seen && seen[key] ? seen[key].find((x) => same([x.ref], [ref])) : null;   // as the kernel read it before the feature
  if (hit) return hit.found ? hit : null;
  return NAMES ? TR.find(kind, NAMES, ref) : null;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const put = (f, k, v) => { if (v === undefined) { if (!(k in f)) return false; delete f[k]; return true; } if (same(f[k], v)) return false; f[k] = v; return true; };

/**
 * Before a rebuild: run build() for every add-on feature whose type is here (not suppressed ones, not those past the rollback bar,
 * or past upTo), and keep what it made in the feature. One build per set of inputs. Never throws. → true when a feature changed.
 */
export function prepare(part, { upTo = null } = {}) {
  if (building) return false;
  const n = upTo === null ? (part.rollback === null || part.rollback === undefined ? part.features.length : Math.min(part.rollback, part.features.length)) : Math.min(upTo, part.features.length);
  let changed = false;
  for (let i = 0; i < n; i++) {
    const f = part.features[i];
    if (f.type !== TYPE || f.suppressed) continue;
    const reg = lookup(f.addon, f.kind);
    if (!reg || f.v > reg.def.v) continue;
    let sf = null;
    if (typeof f.sketch === 'string') {
      sf = part.features.find((g) => g.id === f.sketch && g.type === 'sketch') || null;
      if (!sf || sf.suppressed) continue;   // the kernel says what it needs
      solveSketch(sf.sketch);
    }
    let stored = f.inputs, failed = null;
    if (f.v < reg.def.v && reg.def.upgrade) {
      try { stored = cleanStored(reg.def.upgrade(JSON.parse(JSON.stringify(f.inputs)), f.v)); if (!stored) failed = 'upgrade() did not return the inputs'; }   // i18n-ignore
      catch (e) { failed = words(e && e.message ? e.message : String(e), 300); }
    }
    if (failed) { changed = put(f, 'fail', failed) || changed; continue; }
    const values = effective(reg.def, stored);
    changed = put(f, 'inputs', { ...stored, ...values }) || changed;
    changed = put(f, 'v', reg.def.v) || changed;
    changed = put(f, 'label', reg.def.label) || changed;
    changed = put(f, 'addonName', reg.addonName) || changed;
    const refDefs = refKeys(reg.def);
    if (refDefs.length && !NAMES) continue;   // no rebuild yet to read the references from: the shape kept in the part stands
    const resolved = refDefs.length ? resolveRefs(part, f, reg.def, values) : {};
    const refs = refsHash(resolved);
    const stamp = stampOf(f, sf, refs);
    const resolution = part.resolution || 64;
    const cacheKey = reg.serial + '|' + resolution + '|' + stamp;
    let made = CACHE.get(cacheKey);
    if (!made) {
      const view = sf ? sketchView(sf.sketch, resolution) : null;
      if (reg.def.sketch && !view) made = { fail: t('addonfeat.needs_sketch') };
      else made = run(reg, { inputs: { ...values, ...JSON.parse(JSON.stringify(resolved)) }, sketch: view, resolution, units: 'mm' });
      CACHE.set(cacheKey, made);
      if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value);
    }
    changed = put(f, 'stamp', stamp) || changed;
    changed = put(f, 'refs', refs || undefined) || changed;
    changed = put(f, 'by', reg.by) || changed;
    changed = put(f, 'fail', made.fail) || changed;
    if (made.out) changed = put(f, 'out', JSON.parse(JSON.stringify(made.out))) || changed;   // a failed build keeps the last shape in the file
  }
  return changed;
}

/** Why a feature is not being rebuilt: null (the add-on builds it) or { state: 'missing' | 'newer', stale }. */
export function stateOf(part, f) {
  if (f.type !== TYPE) return null;
  if (f.script && f.addon === 'cadcraft.script' && f.kind === 'script' && !(f.v > 1)) return null;   // a script step is built by the app itself
  const reg = lookup(f.addon, f.kind);
  if (reg && f.v <= reg.def.v) return null;
  const sf = typeof f.sketch === 'string' ? part.features.find((g) => g.id === f.sketch) : null;
  return { state: reg ? 'newer' : 'missing', stale: !!(f.out && f.stamp && stampOf(f, sf, f.refs || '') !== f.stamp) };
}

/** The words for a feature the add-on is not building. */
export function stateWords(f, st) {
  const head = t(st.state === 'newer' ? 'addonfeat.newer' : 'addonfeat.missing', { addon: f.addonName, id: f.addon });
  const tail = f.out ? t(st.stale ? 'addonfeat.shape_stale' : 'addonfeat.shape_kept') : t('addonfeat.shape_none');
  return head + ' ' + tail;
}

/** After a rebuild: each add-on feature nobody is building says so (a warning when its kept shape was built). */
export function decorate(part, regen) {
  if (!regen?.results) return;
  for (const f of part.features) {
    const st = stateOf(part, f);
    if (!st) continue;
    const r = regen.results.get(f.id);
    if (!r) continue;
    r.addonState = st.state;
    if (r.status === 'ok') r.warning = r.warning ? stateWords(f, st) + ' ' + r.warning : stateWords(f, st);
  }
}

export const usesAddonFeature = (part) => part.features.some((f) => f.type === TYPE);
/** 0.13 MW.13: a feature that keeps face, edge or vertex references (a list in its inputs): file version 8, the released reader (7) would drop them. */
export const usesAddonRefs = (part) => part.features.some((f) => f.type === TYPE && f.inputs && Object.values(f.inputs).some((v) => Array.isArray(v)));
