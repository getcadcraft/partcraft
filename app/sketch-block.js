/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-block.js — sketch blocks (0.14 MW.334; DOM-free). A piece of sketch geometry kept once under a name and placed many times.
 *
 *   part.sketchBlocks = [{ id:'B1', name, base:[x,y], entities, constraints, seq }]   the one list of definitions, kept in the part
 *      entities / constraints are the sketch's own form (points, lines, circles, arcs, splines; relations and dimensions inside the piece)
 *      texts? (0.15 MW.713): sketch text records (sketch-text.js), placed, turned and scaled with each copy
 *   sk.blockDefs = [definition]   a copy of the definitions this sketch's instances use, so the sketch stays self-contained for the
 *                                 profile, the kernels and the exports (syncDefs refreshes it whenever a block is edited)
 *   sk.blocks = [{ id:'k1', block:'B1', at:'p7', angle, scale }]
 *      `at` is an ordinary sketch point (the block's base point as placed): it is a solver variable, so a dimension, a relation or a
 *      drag moves the whole instance as one rigid piece. angle (degrees, counter-clockwise) and scale (above zero) are typed values,
 *      not solved. Derived geometry has the stable id `<instance id>:<entity id>` and follows an edit of the block while that entity exists.
 *
 * A dimension or relation can name one line, arc, circle, spline or point of a copy (`k1:l3`): the solver reads it as the copy's base point
 * plus a fixed offset (sketch.js equations), so it moves the whole copy. An edit of the block keeps those whose target still exists.
 *
 * Placed point = at + scale · R(angle) · (point − base). Instances take part in profiles through `withDerived` (the instance's own lines,
 * arcs and circles are plain entities of a copy of the sketch).
 * An older PartCraft that does not know the key `blocks` opens the part without the instances' geometry (it ignores the key): the
 * file says part version 52 when a sketch holds blocks, so such a build refuses the file instead.
 */
import { t as tr } from './i18n.js';

const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const ID = /^[A-Za-z][A-Za-z0-9_:-]{0,40}$/;
export const FILE_FORMAT = 'partcraft-sketch-block';
export const FILE_VERSION = 1;
export const MAX_BLOCKS = 200, MAX_ENTITIES = 2000;
export const BLOCK_TYPES = ['point', 'line', 'circle', 'arc', 'spline'];
export const PART_VERSION = 52;

const POINT_KEYS = ['p1', 'p2', 'c', 's', 'e', 'm', 'p0', 'a', 'p1'];
/** The point ids an entity is built on. */
const refsOf = (e) => (e.type === 'spline' ? e.pts : e.type === 'point' ? [] : [...new Set(POINT_KEYS)].map((k) => e[k]).filter(Boolean));
/** Is this id a part of a placed copy (`k1:l3`)? */
export const isCopyId = (id) => typeof id === 'string' && id.includes(':');
export const instOfId = (sk, id) => (isCopyId(id) ? (sk.blocks || []).find((i) => i.id === id.slice(0, id.indexOf(':'))) || null : null);

/** sketch.js hands over its reader, which checks the splines and texts of a block (no import back: sketch.js imports this file). */
let readSk = null;
export function bindReader(fn) { readSk = fn; }

const clone = (o) => JSON.parse(JSON.stringify(o));

export const hasBlocks = (sk) => !!(sk && Array.isArray(sk.blocks) && sk.blocks.length);
export const defOf = (sk, id) => (sk.blockDefs || []).find((d) => d.id === id) || null;

/** The placing of one instance: a function from the definition's point to the sketch's. */
export function placer(def, at, angle = 0, scale = 1) {
  const a = (angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return ([x, y]) => {
    const dx = (x - def.base[0]) * scale, dy = (y - def.base[1]) * scale;
    return [at[0] + c * dx - s * dy, at[1] + s * dx + c * dy];
  };
}

/** The instance's own geometry as sketch entities with the stable ids `k1:l3`; points are `k1:p2`. */
export function instanceEntities(sk, inst) {
  const def = defOf(sk, inst.block), at = sk.entities.find((e) => e.id === inst.at && e.type === 'point');
  if (!def || !at) return [];
  const put = placer(def, [at.x, at.y], inst.angle, inst.scale);
  const nm = (id) => `${inst.id}:${id}`;
  const out = [];
  for (const e of def.entities) {
    if (e.type === 'point') { const [x, y] = put([e.x, e.y]); out.push({ id: nm(e.id), type: 'point', x, y, derived: inst.id, ...(e.construction ? { construction: true } : {}) }); }
    else if (e.type === 'line') out.push({ id: nm(e.id), type: 'line', p1: nm(e.p1), p2: nm(e.p2), derived: inst.id, ...(e.construction ? { construction: true } : {}) });
    else if (e.type === 'circle') out.push({ id: nm(e.id), type: 'circle', c: nm(e.c), r: e.r * inst.scale, derived: inst.id, ...(e.construction ? { construction: true } : {}) });
    else if (e.type === 'arc') out.push({ id: nm(e.id), type: 'arc', c: nm(e.c), s: nm(e.s), e: nm(e.e), derived: inst.id, ...(e.construction ? { construction: true } : {}) });
    else if (e.type === 'spline') {   // 0.15 MW.713: its points are placed above; end directions turn with the copy, weights and knots stay
      const o = { ...e, id: nm(e.id), pts: e.pts.map(nm), derived: inst.id };
      const turn = (inst.angle || 0) * Math.PI / 180;
      for (const k of ['a0', 'a1']) if (Number.isFinite(e[k])) o[k] = Math.atan2(Math.sin(e[k] + turn), Math.cos(e[k] + turn));
      out.push(o);
    }
  }
  return out;
}

const scaledLoops = new WeakMap();   // definition loops → Map(scale → scaled loops)
function scaled(loops, k) {
  if (k === 1) return loops;
  let m = scaledLoops.get(loops);
  if (!m) scaledLoops.set(loops, m = new Map());
  let got = m.get(k);
  if (!got) { if (m.size > 16) m.clear(); m.set(k, got = loops.map((l) => l.map((v) => v * k))); }
  return got;
}

/** The instance's texts as sketch text records with the ids `k1:t3`: placed, turned and scaled. */
export function instanceTexts(sk, inst) {
  const def = defOf(sk, inst.block), at = sk.entities.find((e) => e.id === inst.at && e.type === 'point');
  if (!def || !at || !def.texts) return [];
  const put = placer(def, [at.x, at.y], inst.angle, inst.scale);
  return def.texts.map((r) => {
    const [x, y] = put([r.x, r.y]);
    const o = { ...r, id: `${inst.id}:${r.id}`, x, y, angle: (r.angle || 0) + (inst.angle || 0), size: r.size * inst.scale, loops: scaled(r.loops || [], inst.scale), derived: inst.id };
    if (r.strokes) o.strokes = scaled(r.strokes, inst.scale);   // 0.16 MW.1777
    if (o.path) { delete o.path; delete o.glyphs; delete o.placed; }   // 0.16 MW.1275: a copy of a block shows plain straight text
    if (r.stencil) o.stencil = { ...r.stencil, width: r.stencil.width * inst.scale, ...(r.stencil.height !== undefined ? { height: r.stencil.height * inst.scale } : {}) };
    return o;
  });
}

/** One derived entity by its id, or null. */
export function derivedById(sk, id) {
  const inst = instOfId(sk, id);
  return inst ? instanceEntities(sk, inst).find((e) => e.id === id) || null : null;
}

/** All derived geometry of the sketch. */
export function derived(sk) { return hasBlocks(sk) ? sk.blocks.flatMap((i) => instanceEntities(sk, i)) : []; }

/** A copy of the sketch with the instances' geometry added as plain entities (for profile finding); the sketch itself when it has none. */
export function withDerived(sk) {
  if (!hasBlocks(sk)) return sk;
  const texts = sk.blocks.flatMap((i) => instanceTexts(sk, i));
  return { ...sk, entities: [...sk.entities, ...derived(sk)], ...(texts.length || sk.texts ? { texts: [...(sk.texts || []), ...texts] } : {}), blocks: [] };
}

/** How many instances use each block, over the sketches given → { id: count }. */
export function counts(sketches) {
  const n = {};
  for (const sk of sketches) for (const i of (sk && sk.blocks) || []) n[i.block] = (n[i.block] || 0) + 1;
  return n;
}

const uniq = (list, prefix, seq) => { let n = seq; while (list.some((x) => x.id === prefix + n)) n++; return prefix + n; };

/** An id no block uses. */
export function freeId(list) { return uniq(list, 'B', list.length + 1); }

/** A name nobody else in the list uses. */
export function freeName(list, want) { let n = 2, nm = want; while (list.some((b) => b.name === nm)) nm = `${want} ${n++}`; return nm; }

/**
 * Make block: the selected entities (ids, points included) become a definition in `blocks` and ONE instance in `sk`, at the base point's place.
 * Relations wholly inside the selection go into the block; a relation that reaches outside geometry is dropped and the report says how many.
 * → { block, instance, droppedOuter } or { error }.
 */
export function makeBlock(sk, blocks, ids, name, baseXY, removeEntities) {
  const sel = new Set(ids);
  const picked = sk.entities.filter((e) => sel.has(e.id) && e.type !== 'point' && BLOCK_TYPES.includes(e.type));
  const words = (sk.texts || []).filter((r) => sel.has(r.id));
  if (!picked.length && !words.length) return { error: tr('model.block.nothing') };
  if (sk.entities.some((e) => sel.has(e.id) && e.type !== 'point' && !BLOCK_TYPES.includes(e.type))) return { error: tr('model.block.holds') };
  if (blocks.length >= MAX_BLOCKS) return { error: tr('model.block.too_many') };
  const pts = new Set();
  const P = (id) => sk.entities.find((e) => e.id === id);
  for (const e of picked) for (const p of refsOf(e)) pts.add(p);
  if (pts.has('O')) return { error: tr('model.block.origin') };
  // a point shared with geometry outside the selection cannot go into the block
  for (const e of sk.entities) if (e.type !== 'point' && !sel.has(e.id) && refsOf(e).some((p) => pts.has(p))) return { error: tr('model.block.shared_point') };
  const ents = [...pts].map((id) => P(id)).concat(picked);
  const first = ents[0];
  const base = baseXY && baseXY.every(num) ? [baseXY[0], baseXY[1]] : first ? [first.x, first.y] : [words[0].x, words[0].y];
  const inner = sk.constraints.filter((c) => c.refs.every((r) => pts.has(r) || picked.some((e) => e.id === r)));
  const innerIds = new Set(inner.map((c) => c.id));
  const outer = sk.constraints.filter((c) => !innerIds.has(c.id) && c.refs.some((r) => pts.has(r) || picked.some((e) => e.id === r)));
  const def = { id: uniq(blocks, 'B', blocks.length + 1), name: String(name || '').trim().slice(0, 60) || freeName(blocks, tr('model.block.default_name')), base, seq: sk.seq, entities: clone(ents), constraints: clone(inner) };
  for (const e of def.entities) { delete e.blend; delete e.formula; delete e.proj; if (e.src?.sketch) delete e.src; }   // ties to curves and edges stay behind
  if (words.length) def.texts = clone(words);
  def.name = freeName(blocks, def.name);
  // the instance: its base point stays a loose point of the sketch
  const gone = [...pts, ...picked.map((e) => e.id), ...words.map((r) => r.id)];
  removeEntities(sk, gone);
  sk.constraints = sk.constraints.filter((c) => !outer.some((o) => o.id === c.id));
  const at = { id: `p${sk.seq++}`, type: 'point', x: base[0], y: base[1] };
  sk.entities.push(at);
  const inst = { id: `k${sk.seq++}`, block: def.id, at: at.id, angle: 0, scale: 1 };
  (sk.blocks = sk.blocks || []).push(inst);
  blocks.push(def);
  syncDefs(sk, blocks);
  return { block: def, instance: inst, droppedOuter: outer.length };
}

/** Place one more instance. */
export function insertBlock(sk, blocks, blockId, xy, angle = 0, scale = 1) {
  const def = blocks.find((b) => b.id === blockId);
  if (!def) return { error: tr('model.block.missing') };
  if (!(scale > 0) || !num(scale) || !num(angle) || !xy.every(num)) return { error: tr('model.block.bad_place') };
  const at = { id: `p${sk.seq++}`, type: 'point', x: xy[0], y: xy[1] };
  sk.entities.push(at);
  const inst = { id: `k${sk.seq++}`, block: blockId, at: at.id, angle, scale };
  (sk.blocks = sk.blocks || []).push(inst);
  syncDefs(sk, blocks);
  return { instance: inst };
}

/** Copy into `sk.blockDefs` the definitions its instances use; the sketch holds none when it has no instance. */
export function syncDefs(sk, blocks) {
  const used = new Set((sk.blocks || []).map((i) => i.block));
  const defs = blocks.filter((b) => used.has(b.id)).map(clone);
  if (defs.length) sk.blockDefs = defs; else delete sk.blockDefs;
  if (!(sk.blocks || []).length) delete sk.blocks;
}

/** Explode: the instance becomes plain entities at their solved places (new ids from the sketch's counter). */
export function explode(sk, instId) {
  const inst = (sk.blocks || []).find((i) => i.id === instId);
  if (!inst) return { error: tr('model.block.missing') };
  const ents = instanceEntities(sk, inst);
  const map = new Map();
  for (const e of ents) map.set(e.id, `${e.type === 'point' ? 'p' : e.type === 'line' ? 'l' : e.type === 'circle' ? 'c' : e.type === 'spline' ? 's' : 'a'}${sk.seq++}`);
  const words = instanceTexts(sk, inst);
  const def = defOf(sk, inst.block);
  for (const e of ents) {
    const o = { ...e, id: map.get(e.id) }; delete o.derived;
    for (const k of ['p1', 'p2', 'c', 's', 'e']) if (o[k]) o[k] = map.get(o[k]);
    if (o.pts) o.pts = o.pts.map((p) => map.get(p));
    sk.entities.push(o);
  }
  for (const r of words) { const o = clone(r); delete o.derived; o.id = `t${sk.seq++}`; (sk.texts ||= []).push(o); }
  // the sketch's own relations and dimensions on the copy's parts now name the plain entities
  for (const c of sk.constraints) c.refs = c.refs.map((r) => map.get(r) || r);
  // relations and dimensions that were inside the block come with it (a dimension to a distance keeps its value times the scale)
  if (def) for (const c of def.constraints || []) {
    const refs = c.refs.map((r) => map.get(`${inst.id}:${r}`));
    if (refs.some((r) => !r)) continue;
    const k = { ...clone(c), id: `r${sk.seq++}`, refs };
    if (typeof k.value === 'number' && ['distance', 'hdistance', 'vdistance', 'radius', 'diameter', 'arclength', 'major', 'minor'].includes(c.type)) k.value *= inst.scale;
    delete k.off; delete k.at;
    if (c.type === 'hdistance' || c.type === 'vdistance' || c.type === 'angle' || c.type === 'fix' || c.type === 'horizontal' || c.type === 'vertical') continue;   // these depend on the turned frame: left out when the instance is turned
    sk.constraints.push(k);
  }
  sk.blocks = sk.blocks.filter((i) => i.id !== instId);
  sk.entities = sk.entities.filter((e) => e.id !== inst.at || sk.constraints.some((c) => c.refs.includes(e.id)));
  if (!sk.blocks.length) { delete sk.blocks; delete sk.blockDefs; }
  return { entities: ents.length + words.length };
}

/** Delete an instance and its base point. */
export function removeInstance(sk, instId) {
  const inst = (sk.blocks || []).find((i) => i.id === instId);
  if (!inst) return false;
  sk.blocks = sk.blocks.filter((i) => i.id !== instId);
  sk.constraints = sk.constraints.filter((c) => !c.refs.includes(inst.at) && !c.refs.some((r) => r.startsWith(`${instId}:`)));
  sk.entities = sk.entities.filter((e) => e.id !== inst.at);
  if (!sk.blocks.length) { delete sk.blocks; delete sk.blockDefs; }
  return true;
}

/** Drop relations and dimensions that name derived ids which no longer exist (after a block edit); → the dropped ones. */
export function dropLost(sk) {
  const have = new Set(derived(sk).map((e) => e.id));
  const lost = sk.constraints.filter((c) => c.refs.some((r) => isCopyId(r) && !have.has(r)));
  if (lost.length) sk.constraints = sk.constraints.filter((c) => !lost.includes(c));
  return lost;
}

/** Edit: replace a definition's geometry (the edited sketch's entities and relations) → the new list with every sketch refreshed. */
export function writeBack(blocks, blockId, edited, sketches) {
  const def = blocks.find((b) => b.id === blockId);
  if (!def) return { error: tr('model.block.missing') };
  def.entities = clone(edited.entities.filter((e) => BLOCK_TYPES.includes(e.type)));
  def.constraints = clone(edited.constraints);
  for (const e of def.entities) { delete e.blend; delete e.formula; delete e.proj; if (e.src?.sketch) delete e.src; }
  if (edited.texts?.length) def.texts = clone(edited.texts); else delete def.texts;
  def.seq = edited.seq;
  const dropped = [];
  sketches.forEach((sk, at) => { if (hasBlocks(sk)) { syncDefs(sk, blocks); for (const c of dropLost(sk)) dropped.push({ at, c }); } });
  return { lost: dropped.length, dropped };
}

/** The definition alone as a sketch, for Edit block. */
export function definitionSketch(def) { return { seq: def.seq || 1, entities: clone(def.entities), constraints: clone(def.constraints || []), ...(def.texts ? { texts: clone(def.texts) } : {}) }; }

// ---------------------------------------------------------------- file data (untrusted)

function readDef(d, ids) {
  if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !ID.test(d.id) || ids.has(d.id)) throw new Error(tr('model.block.file.bad_id'));
  ids.add(d.id);
  if (!Array.isArray(d.base) || d.base.length !== 2 || !d.base.every(num) || !Array.isArray(d.entities) || d.entities.length > MAX_ENTITIES) throw new Error(tr('model.block.file.bad_block'));
  const eid = new Set(), ents = [], curves = [];
  for (const e of d.entities) {
    if (!e || typeof e.id !== 'string' || !ID.test(e.id) || eid.has(e.id)) throw new Error(tr('model.block.file.bad_block'));
    eid.add(e.id);
    if (e.type === 'spline') { curves.push({ ...e, blend: undefined, formula: undefined, proj: undefined }); continue; }
    const k = e.construction === true ? { construction: true } : {};
    if (e.type === 'point' && num(e.x) && num(e.y)) ents.push({ id: e.id, type: 'point', x: e.x, y: e.y, ...k });
    else if (e.type === 'line' && typeof e.p1 === 'string' && typeof e.p2 === 'string') ents.push({ id: e.id, type: 'line', p1: e.p1, p2: e.p2, ...k });
    else if (e.type === 'circle' && typeof e.c === 'string' && num(e.r) && e.r > 0) ents.push({ id: e.id, type: 'circle', c: e.c, r: e.r, ...k });
    else if (e.type === 'arc' && typeof e.c === 'string' && typeof e.s === 'string' && typeof e.e === 'string') ents.push({ id: e.id, type: 'arc', c: e.c, s: e.s, e: e.e, ...k });
    else throw new Error(tr('model.block.file.bad_block'));
  }
  const isPt = (id) => ents.some((e) => e.id === id && e.type === 'point');
  for (const e of ents) for (const key of ['p1', 'p2', 'c', 's', 'e']) if (e[key] !== undefined && !isPt(e[key])) throw new Error(tr('model.block.file.bad_block'));
  // 0.15 MW.713: splines and texts are checked by the sketch's own reader
  let texts = [];
  if (curves.length || (d.texts !== undefined && d.texts !== null)) {
    if (!readSk) throw new Error(tr('model.block.file.bad_block'));
    const got = readSk({ seq: 1, entities: [...ents.filter((e) => e.type === 'point'), ...curves], constraints: [], ...(d.texts ? { texts: d.texts } : {}) });
    ents.push(...got.entities.filter((e) => e.type === 'spline'));
    texts = got.texts || [];
    if (texts.some((r) => eid.has(r.id))) throw new Error(tr('model.block.file.bad_block'));
  }
  const cons = [];
  for (const c of Array.isArray(d.constraints) ? d.constraints.slice(0, 5000) : []) {
    if (c && typeof c.id === 'string' && typeof c.type === 'string' && Array.isArray(c.refs) && c.refs.every((r) => eid.has(r))) {
      cons.push({ id: c.id, type: c.type, refs: c.refs.slice(), ...(num(c.value) ? { value: c.value } : {}), ...(Array.isArray(c.value) && c.value.every(num) ? { value: c.value.slice() } : {}), ...(c.sign === 1 || c.sign === -1 ? { sign: c.sign } : {}), ...(Array.isArray(c.side) && c.side.length === c.refs.length && c.side.every((s) => ['center', 'near', 'far'].includes(s)) ? { side: c.side.slice() } : {}), ...(c.over === -1 ? { over: -1 } : {}) });
    }
  }
  const name = typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 60) : d.id;
  return { id: d.id, name, base: [d.base[0], d.base[1]], seq: Number.isInteger(d.seq) && d.seq > 0 ? d.seq : 1, entities: ents, constraints: cons, ...(texts.length ? { texts } : {}) };
}

/** The part's block list from untrusted data. */
export function readBlocks(raw) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_BLOCKS) throw new Error(tr('model.block.file.bad_block'));
  const ids = new Set();
  return raw.map((d) => readDef(d, ids));
}

/** A sketch's instances from untrusted data; `sk` already holds its points. Definitions come from the part's list. */
export function readInstances(sk, raw, blocks) {
  if (!Array.isArray(raw) || !raw.length) return;
  const out = [], seen = new Set(sk.entities.map((e) => e.id));
  for (const i of raw.slice(0, 5000)) {
    if (!i || typeof i.id !== 'string' || !ID.test(i.id) || seen.has(i.id) || !blocks.some((b) => b.id === i.block)) throw new Error(tr('model.block.file.bad_instance'));
    if (!sk.entities.some((e) => e.id === i.at && e.type === 'point') || !num(i.angle ?? 0) || !(i.scale === undefined || (num(i.scale) && i.scale > 0))) throw new Error(tr('model.block.file.bad_instance'));
    seen.add(i.id);
    out.push({ id: i.id, block: i.block, at: i.at, angle: i.angle ?? 0, scale: i.scale ?? 1 });
    const m = /^[a-z](\d+)$/.exec(i.id); if (m) sk.seq = Math.max(sk.seq, +m[1] + 1);
  }
  sk.blocks = out;
  syncDefs(sk, blocks);
}

/** 0.15 MW.713: a block holds a spline or text, or a sketch dimensions a part of a copy. An older PartCraft would refuse the block or the
 *  relation as damaged, so such a file takes a newer part version and it refuses by version. */
export const usesBlockParts = (part) => !!part.sketchBlocks?.some((d) => d.texts?.length || d.entities.some((e) => e.type === 'spline'))
  || part.features.some((f) => f.type === 'sketch' && !!f.sketch?.blocks?.length && f.sketch.constraints.some((c) => c.refs.some(isCopyId)));

// ---------------------------------------------------------------- one block as a file

export function blockToFile(def) { return { format: FILE_FORMAT, version: FILE_VERSION, app: 'PartCraft', block: clone(def) }; }

export function blockFromFile(raw) {
  if (!raw || raw.format !== FILE_FORMAT) throw new Error(tr('model.block.file.not_block'));
  if (!Number.isInteger(raw.version) || raw.version > FILE_VERSION) throw new Error(tr('model.block.file.newer'));
  return readDef(raw.block, new Set());
}
