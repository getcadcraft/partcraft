/* SPDX-License-Identifier: Apache-2.0 */
/**
 * clipboard.js — PartCraft's copy and paste (DOM-free). A clip is plain JSON so it can sit in memory and in
 * localStorage ("partcraft.clipboard", so another tab can paste it). Whatever comes back from storage is
 * untrusted and goes through readClip(), which checks it as strictly as the file loader does (it reuses
 * readSketch / readPart).
 *
 *   { format:'partcraft-clip', version:1, kind, … }
 *   kind 'sketch'    sketch geometry: { sketch:{entities, constraints}, anchor:[x,y], dropped }
 *                    the selected points and curves (a curve brings its end points); relations and
 *                    dimensions among them come along, those that tie them to other geometry (or the
 *                    origin) are dropped — `dropped` counts them, so the app can say so
 *   kind 'features'  one history step or a group of steps, in history order (a solid brings its sketch):
 *                    { features:[…], from, token, ext, outside } (pasted as new features at the rollback bar).
 *                    Links inside the group are remapped on paste. A fillet's or chamfer's edges and a shell's faces are
 *                    cleared at copy (the paste asks for new ones). Another reference to a step outside the group is kept
 *                    only when the target part still holds that same step (`ext`); else it is replaced and said in words.
 *   kind 'instance'  an assembly part: { name, part (the part JSON), place:[16 numbers] }
 *
 *   copySketch(sk, ids)            → clip | null
 *   pasteSketch(sk, clip, [dx,dy]) → { ids (new entity ids), constraints (new constraint ids) }   mutates sk
 *   copyFeature(part, id)          → clip, or throws Error with the reason it cannot be copied
 *   copyFeatures(part, ids)        → the same for several selected steps
 *   pasteFeatures(part, clip)      → { features, note, waiting }   mutates part (P.addFeature); waiting = the pasted fillets,
 *                                    chamfers and shells that need new edges or faces
 *   copyInstance(asm, id)          → clip
 *   pasteInstance(asm, clip, mat)  → the new instance   mutates asm (same part when the asm already has it)
 *   readClip(raw)                  → a clean clip, or throws Error
 */
import * as S from './sketch.js';
import * as P from './part.js';
import { insertPart } from './assembly.js';
import { readEntryCfg } from './asm-config-read.js';   // 0.14 MW.245: a copy keeps its configuration
import { goodSizes, sizesOf } from './lipgroove.js';   // 0.14 MW.148
import { t } from './i18n.js';

export const FORMAT = 'partcraft-clip';
export const VERSION = 1;
export const STORAGE_KEY = 'partcraft.clipboard';
/** History steps that can be copied, one or several together; the rest are refused in words. */
export const COPYABLE = new Set(['sketch', 'extrude', 'revolve', 'hole', 'lpattern', 'cpattern', 'pointpattern', 'mirror', 'fillet', 'chamfer', 'shell']);
const PATTERNS = new Set(['lpattern', 'cpattern', 'pointpattern', 'mirror']);
const NEEDS_SKETCH = new Set(['extrude', 'revolve', 'hole']);
export const MAX_STEPS = 200;

const clone = (v) => JSON.parse(JSON.stringify(v));
const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;

// ---------------------------------------------------------------- sketch geometry

/** Copy the selected points and curves of a sketch (ids may include relations; they are ignored). */
export function copySketch(sk, ids) {
  const take = new Set();
  for (const id of ids) {
    if (id === S.ORIGIN) continue;
    const e = sk.entities.find((x) => x.id === id);
    if (!e) continue;
    take.add(e.id);
    if (e.type !== 'point') for (const p of S.pointsOf(e)) take.add(p);
  }
  const entities = sk.entities.filter((e) => take.has(e.id)).map(clone);
  const texts = (sk.texts || []).filter((x) => ids.includes(x.id)).map(clone);   // 0.13 MW.7
  if (!entities.length && !texts.length) return null;
  const constraints = [], dropped = [];
  for (const c of sk.constraints) {
    const inside = c.refs.filter((r) => take.has(r)).length;
    if (inside === c.refs.length) constraints.push(clone(c));
    else if (inside) dropped.push(c.id);
  }
  // an offset link goes only with its offset dimension
  for (let i = constraints.length - 1; i >= 0; i--) {
    const c = constraints[i];
    if (c.type === 'offsetlink' && !constraints.some((m) => m.id === c.of)) { constraints.splice(i, 1); dropped.push(c.id); }
  }
  const sketch = { seq: 1, entities, constraints, ...(texts.length ? { texts } : {}) };
  const b = S.bounds(sketch);
  return {
    format: FORMAT, version: VERSION, kind: 'sketch', sketch,
    anchor: b ? [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] : [0, 0],
    dropped: dropped.length,
    curves: entities.filter((e) => e.type !== 'point').length + texts.length,
    points: S.loosePoints(sketch).length,
  };
}

/** Shift a fix relation's stored position by (dx, dy). */
function shiftFix(c, ents, dx, dy) {
  const e = ents.get(c.refs[0]);
  if (!e || !Array.isArray(c.value)) return;
  const pairs = e.type === 'circle' ? 1 : Math.floor(c.value.length / 2);   // a circle's (and an ellipse's) value ends with its radius
  for (let i = 0; i < pairs; i++) { c.value[2 * i] += dx; c.value[2 * i + 1] += dy; }
}

/** Paste clip geometry into a sketch, moved by d = [dx, dy]. New ids throughout; returns them. */
export function pasteSketch(sk, clip, d = [0, 0]) {
  const [dx, dy] = d;
  const map = new Map([[S.ORIGIN, S.ORIGIN]]);
  const src = clip.sketch;
  for (const e of src.entities) map.set(e.id, S.newId(sk, e.type));
  const ids = [];
  const ents = new Map();
  // points first, so curves always refer to points that exist
  for (const e of [...src.entities.filter((x) => x.type === 'point'), ...src.entities.filter((x) => x.type !== 'point')]) {
    const n = clone(e);
    n.id = map.get(e.id);
    if (n.type === 'point') { n.x += dx; n.y += dy; }
    for (const k of S.POINT_KEYS) if (typeof n[k] === 'string' && n.type !== 'point') n[k] = map.get(n[k]);
    delete n.proj;   // ORS4.20: a pasted copy does not follow a model edge
    if (n.src?.sketch) delete n.src;   // MW.1250: nor a curve of another sketch
    if (n.type === 'spline') n.pts = n.pts.map((p) => map.get(p));
    sk.entities.push(n);
    ids.push(n.id);
    ents.set(n.id, n);
  }
  for (const x of src.texts || []) {   // 0.13 MW.7: a pasted text keeps its outlines, moved with the rest
    const n = clone(x);
    n.id = S.newId(sk, 'text'); n.x += dx; n.y += dy;
    if (n.path) {   // 0.16 MW.1275: pasted with its curve it follows the copy of the curve, without it it is plain text
      const curves = (n.path.curves || [n.path.curve]).map((id) => map.get(id));   // 0.16 MW.1620: all of a chain, or plain text
      if (curves.every(Boolean)) { if (n.path.curves) n.path.curves = curves; else n.path.curve = curves[0]; n.placed = (n.placed || []).map((l) => l.map((v, i) => v + (i % 2 ? dy : dx))); }
      else { delete n.path; delete n.glyphs; delete n.placed; }
    }
    (sk.texts ||= []).push(n);
    ids.push(n.id);
  }
  const cons = [];
  const kmap = new Map();
  for (const c of src.constraints) {
    if (!c.refs.every((r) => map.has(r))) continue;
    const n = clone(c);
    n.id = 'k' + sk.seq++;
    kmap.set(c.id, n.id);
    if (n.type === 'offsetlink') { if (!kmap.has(c.of)) continue; n.of = kmap.get(c.of); }
    n.refs = c.refs.map((r) => map.get(r));
    if (n.type === 'fix') shiftFix(n, ents, dx, dy);
    if (Array.isArray(n.at)) n.at = [n.at[0] + dx, n.at[1] + dy];
    sk.constraints.push(n);
    cons.push(n.id);
  }
  return { ids, constraints: cons };
}

// ---------------------------------------------------------------- features

/** The part each copy of this tab came from: a paste back into it keeps a reference even after that step was edited. */
const origins = new Map();   // token → WeakRef(part)

/** Every feature id a stored value names: an id, a face name ("f2.side:e5@f4#1") or a body id ("f3:1@f5#2"). */
function refIds(v, out = new Set()) {
  if (typeof v === 'string') { if (/^f\d+($|[.:@~])/.test(v)) for (const m of v.matchAll(/(?:^|[@~])(f\d+)/g)) out.add(m[1]); }
  else if (Array.isArray(v)) v.forEach((x) => refIds(x, out));
  else if (v && typeof v === 'object') for (const x of Object.values(v)) refIds(x, out);
  return out;
}
/** The same value with every id in `map` replaced by the pasted step's id. */
function remap(v, map) {
  if (typeof v === 'string') return /^f\d+($|[.:@~])/.test(v) ? v.replace(/(^|[@~])(f\d+)/g, (m, sep, id) => sep + (map.get(id) || id)) : v;
  if (Array.isArray(v)) return v.map((x) => remap(x, map));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remap(x, map)]));
  return v;
}

/** A short fingerprint of a string (53-bit; not for security). */
function hash(str) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}
/** What says "this is still the same step": itself and the sketch it is made from. */
function print(part, f) {
  const sk = typeof f.sketch === 'string' ? P.featureById(part, f.sketch) : null;
  return { t: f.type, n: f.name, h: hash(JSON.stringify([f, sk])) };
}

/**
 * The references of a solid or pattern that go outside the group: each is taken off the copy (a plain default takes its
 * place) and kept beside it in `outside`, to be put back only where the same step is still there. `null` = the key was absent.
 */
function takeOutside(c, inGroup) {
  const out = {};
  const off = (v) => v !== null && v !== undefined && typeof v === 'object' && [...refIds(v)].some((id) => !inGroup.has(id));
  const hold = (...keys) => { for (const k of keys) if (!(k in out)) out[k] = c[k] === undefined ? null : clone(c[k]); };
  for (const [k, axis] of [['dir', 'x'], ['dir2', 'y']]) {
    if (!off(c[k])) continue;
    if (c.type === 'extrude') { hold('dir', 'depthSq'); delete c.dir; delete c.depthSq; } else { hold(k); c[k] = { kind: 'world', axis }; }
  }
  if (off(c.layerDir)) { hold('layerDir', 'layerDirOwn'); delete c.layerDir; delete c.layerDirOwn; }   // MW.1020, MW.1319: back to the automatic layer direction
  if (off(c.axis)) { hold('axis'); c.axis = c.type === 'cpattern' ? { kind: 'world', axis: 'y' } : null; }
  for (const s of ['', '2']) {
    for (const k of ['upto' + s, 'vertex' + s]) {
      if (!off(c[k])) continue;
      if (c.type === 'extrude') { hold('end', 'upto', 'vertex'); c.end = 'blind'; delete c.upto; delete c.vertex; }
      else if (c.type === 'revolve') { hold('end', 'upto', 'vertex'); delete c.end; delete c.upto; delete c.vertex; }
      else { hold('extent' + s, k); delete c['extent' + s]; delete c[k]; }
    }
  }
  if (off(c.startFace)) { hold('start', 'startFace'); delete c.start; delete c.startFace; }
  if (off(c.nutSlot)) { hold('nutSlot'); delete c.nutSlot; }
  return Object.keys(out).length ? out : null;
}

/** Copy one step of the part (a solid brings its sketch). Throws Error(reason). */
export function copyFeature(part, id) { return copyFeatures(part, [id]); }

/** Copy the selected steps as one group, in history order. Throws Error(reason). */
export function copyFeatures(part, ids) {
  const take = new Set();
  for (const id of ids) {
    const f = P.featureById(part, id);
    if (!f) throw new Error(t('xch.clip.select_feature'));
    if (!COPYABLE.has(f.type)) throw new Error(t('xch.clip.not_copyable_step', { name: f.name }));
    take.add(id);
    if (NEEDS_SKETCH.has(f.type) || (f.type === 'pointpattern' && f.sketch)) {
      if (!P.featureById(part, f.sketch)) throw new Error(t('xch.clip.no_sketch', { name: f.name }));
      take.add(f.sketch);
    }
    if (f.bounds?.sketch && P.featureById(part, f.bounds.sketch)) take.add(f.bounds.sketch);   // 0.16 MW.1242: the outline goes along
  }
  if (!take.size) throw new Error(t('xch.clip.select_feature'));
  if (take.size > MAX_STEPS) throw new Error(t('xch.clip.too_many', { n: MAX_STEPS }));
  const list = part.features.filter((f) => take.has(f.id));
  // a pattern or mirror copies only with what it repeats
  for (const f of list) {
    if (!PATTERNS.has(f.type)) continue;
    const need = f.seeds === 'body'
      ? part.features.slice(0, P.indexOf(part, f.id)).filter((g) => !['sketch', 'plane', 'axis', 'point'].includes(g.type) && !g.suppressed).map((g) => g.id)   // the whole part so far
      : [...(f.seeds || []), ...refIds(f.bodies || [])];
    const missing = [...new Set(need)].filter((x) => !take.has(x));
    if (missing.length) throw new Error(t('xch.clip.source_missing', { name: f.name, source: missing.map((x) => P.featureById(part, x)?.name || x).join(', ') }));
  }
  const features = [], outside = [], ext = {};
  const note = (v) => { for (const x of refIds(v)) { const g = !take.has(x) && P.featureById(part, x); if (g) ext[x] = print(part, g); } };
  list.forEach((f, i) => {
    const c = clone(f);
    delete c.linked; delete c.linkGone;   // 0.16: a copy of a linked sketch or plane is an ordinary one
    if (c.type === 'sketch') {
      for (const e of c.sketch.entities) { delete e.proj; delete e.broken; delete e.spot; if (e.src?.sketch) delete e.src; }   // a copy follows no edge and no named spot of the old part
      note(c.plane);
    } else {
      // edge and face names are of the old part's solid: the paste asks for new ones
      if (c.type === 'fillet' || c.type === 'chamfer') { c.edges = []; if (c.corners !== undefined) c.corners = []; delete c.edgeRule; }
      if (c.type === 'shell') { c.faces = []; delete c.faceRule; delete c.walls; }   // MW.894: the walls name faces too
      if (c.type === 'mirror') note(c.plane);
      const keys = takeOutside(c, take);
      if (keys) { outside.push({ i, keys }); note(keys); }
    }
    features.push(c);
  });
  const token = Math.random().toString(36).slice(2, 12);
  origins.set(token, new WeakRef(part));
  return { format: FORMAT, version: VERSION, kind: 'features', from: part.name, token, features, ext, outside };
}

/** Paste copied features as new ones (new ids and names) at the rollback bar. → { features, note, waiting } */
export function pasteFeatures(part, clip) {
  if (clip.outside?.length) {   // references put back are checked on a spare copy first, as an opened file is
    const spare = JSON.parse(JSON.stringify(part));
    const r = pasteInto(spare, clip, true);
    if (r.restored) {
      try { P.readPart(P.toJSON(spare)); } catch { return pasteInto(part, clip, false); }
    }
  }
  return pasteInto(part, clip, true);
}

function pasteInto(part, clip, restore) {
  const same = origins.get(clip.token)?.deref() === part;
  const map = new Map(), out = [], waiting = [], notes = [];
  /** Is every step this value names, and that was not copied, still here (before the place of the paste)? */
  const fits = (v) => [...refIds(v)].every((id) => {
    if (map.has(id)) return true;
    const g = P.featureById(part, id), was = clip.ext?.[id];
    if (!g || !was || P.indexOf(part, id) >= P.builtCount(part) || g.type !== was.t) return false;
    return same ? g.name === was.n : part.name === clip.from && print(part, g).h === was.h;   // another part: never a silent match
  });
  let restored = 0;
  clip.features.forEach((src, i) => {
    const props = clone(src);
    delete props.id; delete props.name; delete props.type;
    if (src.type === 'sketch') for (const e of props.sketch.entities) { delete e.proj; delete e.spot; if (e.src?.sketch) delete e.src; }
    if ((src.type === 'sketch' || src.type === 'mirror') && props.plane && !fits(props.plane)) {
      const name = src.type === 'sketch' ? 'front' : 'right';
      props.plane = { kind: 'base', name };
      notes.push(t(src.type === 'sketch' ? 'xch.clip.face_missing' : 'xch.clip.mirror_plane_missing', { name: src.name }));
    }
    const held = clip.outside?.find((o) => o.i === i);
    if (held) {
      if (restore && fits(held.keys)) {
        for (const [k, v] of Object.entries(held.keys)) { if (v === null) delete props[k]; else props[k] = clone(v); }
        restored++;
      } else notes.push(t('xch.clip.reference_missing', { name: src.name }));
    }
    // the step's own links to the steps copied with it
    for (const [k, v] of Object.entries(props)) {
      if (k === 'buildWhen' || k === 'picture' || (k === 'sketch' && src.type === 'sketch')) continue;
      props[k] = remap(v, map);
    }
    const g = P.addFeature(part, src.type, props);
    map.set(src.id, g.id);
    out.push(g);
    if (((g.type === 'fillet' || g.type === 'chamfer') && !g.edges.length && !g.corners?.length) || (g.type === 'shell' && !g.faces.length)) waiting.push(g);
  });
  return { features: out, note: notes.join(' '), waiting, restored };
}

// ---------------------------------------------------------------- assembly instances

export function copyInstance(asm, id) {
  const inst = asm.instances.find((i) => i.id === id);
  if (!inst) return null;
  const p = asm.parts[inst.part];
  return { format: FORMAT, version: VERSION, kind: 'instance', name: p.name, part: clone(p.part), place: [...inst.place], ...(p.cfg ? { cfg: clone(p.cfg) } : {}) };
}

/** Paste a part instance with placement `place` (16 numbers). Reuses the assembly's copy of the same part. */
export function pasteInstance(asm, clip, place) {
  const want = P.toJSON(P.readPart(clip.part));
  const pid = Object.keys(asm.parts).find((k) => { try { return P.toJSON(P.readPart(asm.parts[k].part)) === want; } catch { return false; } });
  if (pid) return insertPart(asm, null, { pid, place });
  if (clip.cfg) { const id = 'p' + asm.seq++; asm.parts[id] = { name: clip.name, part: JSON.parse(want), cfg: clone(clip.cfg) }; return insertPart(asm, null, { pid: id, place }); }   // 0.14 MW.245
  return insertPart(asm, P.readPart(clip.part), { place });
}

// ---------------------------------------------------------------- the sizes of a Lip and groove (0.14 MW.148)

/** Kept apart from the copy and paste clip, so copying sizes does not lose a copied sketch or part. Another tab can paste them. */
export const SIZES_KEY = 'partcraft.lipgroove.sizes';
let heldSizes = null;
export const copySizes = (f) => ({ format: FORMAT, version: VERSION, kind: 'lipgroove-sizes', from: String(f.name || ''), sizes: sizesOf(f) });
export function readSizes(raw) {
  let j = raw;
  if (typeof raw === 'string') { try { j = JSON.parse(raw); } catch { return null; } }
  if (!j || j.format !== FORMAT || j.version !== VERSION || j.kind !== 'lipgroove-sizes' || !goodSizes(j.sizes)) return null;
  return { format: FORMAT, version: VERSION, kind: j.kind, from: String(j.from ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 60), sizes: sizesOf(j.sizes) };
}
export function storeSizes(clip) {
  heldSizes = clip;
  try { localStorage.setItem(SIZES_KEY, JSON.stringify(clip)); } catch { /* a private window: this tab keeps them */ }
}
export function storedSizes() {
  try { const raw = localStorage.getItem(SIZES_KEY); if (raw) return readSizes(raw); } catch { /* no storage */ }
  return heldSizes;
}

// ---------------------------------------------------------------- untrusted clips

/** Check a clip read back from storage (or anywhere): returns a clean copy or throws Error. */
export function readClip(raw) {
  let j = raw;
  if (typeof raw === 'string') {
    if (raw.length > 80 * 1024 * 1024) throw new Error(t('xch.clip.too_big'));
    try { j = JSON.parse(raw); } catch { throw new Error(t('xch.clip.not_partcraft')); }
  }
  if (!j || typeof j !== 'object' || j.format !== FORMAT) throw new Error(t('xch.clip.not_partcraft'));
  if (j.version !== VERSION) throw new Error(t('xch.clip.other_version'));
  if (j.kind === 'sketch') {
    const sk = S.readSketch(j.sketch);
    if (!sk.entities.length && !sk.texts?.length) throw new Error(t('xch.clip.sketch_empty'));
    if (sk.constraints.some((c) => c.refs.includes(S.ORIGIN))) throw new Error(t('xch.clip.sketch_origin'));
    if (!Array.isArray(j.anchor) || j.anchor.length !== 2 || !j.anchor.every(num)) throw new Error(t('xch.clip.sketch_no_position'));
    const dropped = Number.isInteger(j.dropped) && j.dropped >= 0 && j.dropped < 1e6 ? j.dropped : 0;
    return { format: FORMAT, version: VERSION, kind: 'sketch', sketch: sk, anchor: [...j.anchor], dropped, curves: sk.entities.filter((e) => e.type !== 'point').length + (sk.texts?.length || 0), points: S.loosePoints(sk).length };
  }
  if (j.kind === 'features') return readFeatureClip(j);
  if (j.kind === 'instance') {
    const part = P.readPart(j.part);
    if (!Array.isArray(j.place) || j.place.length !== 16 || !j.place.every(num)) throw new Error(t('xch.clip.part_position'));
    const cfg = readEntryCfg(j.cfg);   // 0.14 MW.245
    return { format: FORMAT, version: VERSION, kind: 'instance', name: part.name, part: JSON.parse(P.toJSON(part)), place: [...j.place], ...(cfg ? { cfg } : {}) };
  }
  throw new Error(t('xch.clip.unknown_kind'));
}

const ID = /^f\d{1,16}$/;
/** The keys a reference taken off a copy may put back. */
const HELD_KEYS = new Set(['dir', 'dir2', 'layerDir', 'layerDirOwn', 'depthSq', 'axis', 'end', 'upto', 'vertex', 'upto2', 'vertex2', 'extent', 'extent2', 'start', 'startFace', 'nutSlot']);

/** A features clip read back: the steps are checked by the part reader, their links must stay inside the clip. */
function readFeatureClip(j) {
  const f = j.features, bad = () => new Error(t('xch.clip.features_bad'));
  if (!Array.isArray(f) || f.length < 1 || f.length > MAX_STEPS) throw bad();
  const ids = new Set();
  for (const x of f) {
    if (!x || !COPYABLE.has(x.type) || typeof x.id !== 'string' || !ID.test(x.id) || ids.has(x.id)) throw bad();
    if (NEEDS_SKETCH.has(x.type) && !ids.has(x.sketch)) throw bad();
    if (x.type === 'pointpattern' && x.sketch != null && !ids.has(x.sketch)) throw bad();
    if (x.bounds !== undefined && !ids.has(x.bounds?.sketch)) throw bad();
    if (PATTERNS.has(x.type) && x.seeds !== 'body' && !(Array.isArray(x.seeds) && x.seeds.every((s) => ids.has(s)))) throw bad();
    if ((x.edges?.length || 0) + (x.faces?.length || 0) + (x.corners?.length || 0) || x.edgeRule !== undefined || x.faceRule !== undefined) throw bad();
    ids.add(x.id);
  }
  // a sketch's or mirror's plane may name a face of another part: check its shape here, whether it fits when pasted
  const planes = f.map((x) => {
    if (x.type !== 'sketch' && x.type !== 'mirror') return null;
    const p = x.plane, named = new Set(p && (p.kind === 'face' || p.kind === 'ref') ? [p.feature, ...(p.name ? P.nameFeatures(p.name) : [])].filter((v) => typeof v === 'string' && ID.test(v)) : []);
    return P.readPlane(p, named);
  });
  const tmp = P.readPart({ format: P.FORMAT, version: P.VERSION, name: 'clip', features: f.map((x, i) => (planes[i] ? { ...x, plane: { kind: 'base', name: 'front' } } : x)) });
  tmp.features.forEach((g, i) => { if (planes[i]) g.plane = planes[i]; });
  const ext = {};
  if (j.ext && typeof j.ext === 'object') {
    for (const [k, v] of Object.entries(j.ext).slice(0, 2000)) if (ID.test(k) && v && typeof v.t === 'string' && typeof v.n === 'string' && num53(v.h)) ext[k] = { t: v.t.slice(0, 40), n: v.n.slice(0, 60), h: v.h };
  }
  const outside = [];
  for (const o of Array.isArray(j.outside) ? j.outside.slice(0, MAX_STEPS) : []) {
    if (!o || !Number.isInteger(o.i) || o.i < 0 || o.i >= f.length || !o.keys || typeof o.keys !== 'object') throw bad();
    const keys = Object.entries(o.keys);
    if (!keys.every(([k]) => HELD_KEYS.has(k)) || JSON.stringify(o.keys).length > 4000) throw bad();
    outside.push({ i: o.i, keys: clone(o.keys) });
  }
  return {
    format: FORMAT, version: VERSION, kind: 'features', from: String(j.from ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120),
    token: typeof j.token === 'string' && /^[a-z0-9]{1,16}$/.test(j.token) ? j.token : '', features: tmp.features, ext, outside,
  };
}
const num53 = (v) => Number.isSafeInteger(v) && v >= 0;

/** Words for a clip: "2 curves", "Sketch2 and Extrude1", "Bracket". */
export function describeClip(c) {
  if (!c) return '';
  if (c.kind === 'sketch') {
    const parts = [];
    if (c.curves) parts.push(t('xch.clip.curves', { n: c.curves }));
    if (c.points) parts.push(t('xch.clip.points', { n: c.points }));
    return parts.reduce((a, b) => t('xch.clip.and', { a, b })) || t('xch.clip.sketch_geometry');
  }
  if (c.kind === 'features') {
    const names = c.features.map((f) => f.name);
    return names.length > 1 ? t('xch.clip.and', { a: names.slice(0, -1).join(', '), b: names[names.length - 1] }) : names[0] || '';
  }
  return c.name;
}
