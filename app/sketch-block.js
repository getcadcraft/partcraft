/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-block.js — sketch blocks (0.14 MW.334; DOM-free). A piece of sketch geometry kept once under a name and placed many times.
 *
 *   part.sketchBlocks = [{ id:'B1', name, base:[x,y], entities, constraints, seq }]   the one list of definitions, kept in the part
 *      entities / constraints are the sketch's own form (points, lines, circles, arcs; relations and dimensions inside the piece)
 *   sk.blockDefs = [definition]   a copy of the definitions this sketch's instances use, so the sketch stays self-contained for the
 *                                 profile, the kernels and the exports (syncDefs refreshes it whenever a block is edited)
 *   sk.blocks = [{ id:'k1', block:'B1', at:'p7', angle, scale }]
 *      `at` is an ordinary sketch point (the block's base point as placed): it is a solver variable, so a dimension, a relation or a
 *      drag moves the whole instance as one rigid piece. angle (degrees, counter-clockwise) and scale (above zero) are typed values,
 *      not solved. Derived geometry has the stable id `<instance id>:<entity id>` and follows an edit of the block while that entity exists.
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
export const BLOCK_TYPES = ['point', 'line', 'circle', 'arc'];
export const PART_VERSION = 52;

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
  }
  return out;
}

/** All derived geometry of the sketch. */
export function derived(sk) { return hasBlocks(sk) ? sk.blocks.flatMap((i) => instanceEntities(sk, i)) : []; }

/** A copy of the sketch with the instances' geometry added as plain entities (for profile finding); the sketch itself when it has none. */
export function withDerived(sk) {
  if (!hasBlocks(sk)) return sk;
  return { ...sk, entities: [...sk.entities, ...derived(sk)], blocks: [] };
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
  if (!picked.length) return { error: tr('model.block.nothing') };
  if (sk.entities.some((e) => sel.has(e.id) && e.type !== 'point' && !BLOCK_TYPES.includes(e.type))) return { error: tr('model.block.only_basic') };
  if (blocks.length >= MAX_BLOCKS) return { error: tr('model.block.too_many') };
  const pts = new Set();
  const P = (id) => sk.entities.find((e) => e.id === id);
  for (const e of picked) for (const k of ['p1', 'p2', 'c', 's', 'e']) if (e[k]) pts.add(e[k]);
  if (pts.has('O')) return { error: tr('model.block.origin') };
  // a point shared with geometry outside the selection cannot go into the block
  for (const e of sk.entities) if (e.type !== 'point' && !sel.has(e.id)) for (const k of ['p1', 'p2', 'c', 's', 'e']) if (e[k] && pts.has(e[k])) return { error: tr('model.block.shared_point') };
  const ents = [...pts].map((id) => P(id)).concat(picked);
  const first = ents[0];
  const base = baseXY && baseXY.every(num) ? [baseXY[0], baseXY[1]] : [first.x, first.y];
  const inner = sk.constraints.filter((c) => c.refs.every((r) => pts.has(r) || picked.some((e) => e.id === r)));
  const innerIds = new Set(inner.map((c) => c.id));
  const outer = sk.constraints.filter((c) => !innerIds.has(c.id) && c.refs.some((r) => pts.has(r) || picked.some((e) => e.id === r)));
  const def = { id: uniq(blocks, 'B', blocks.length + 1), name: String(name || '').trim().slice(0, 60) || freeName(blocks, tr('model.block.default_name')), base, seq: sk.seq, entities: clone(ents), constraints: clone(inner) };
  def.name = freeName(blocks, def.name);
  // the instance: its base point stays a loose point of the sketch
  const gone = [...pts, ...picked.map((e) => e.id)];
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
  for (const e of ents) map.set(e.id, `${e.type === 'point' ? 'p' : e.type === 'line' ? 'l' : e.type === 'circle' ? 'c' : 'a'}${sk.seq++}`);
  const def = defOf(sk, inst.block);
  for (const e of ents) {
    const o = { ...e, id: map.get(e.id) }; delete o.derived;
    for (const k of ['p1', 'p2', 'c', 's', 'e']) if (o[k]) o[k] = map.get(o[k]);
    sk.entities.push(o);
  }
  // relations and dimensions that were inside the block come with it (a dimension to a distance keeps its value times the scale)
  if (def) for (const c of def.constraints || []) {
    const refs = c.refs.map((r) => map.get(`${inst.id}:${r}`));
    if (refs.some((r) => !r)) continue;
    const k = { ...clone(c), id: `r${sk.seq++}`, refs };
    if (typeof k.value === 'number' && ['distance', 'hdistance', 'vdistance', 'radius', 'diameter', 'major', 'minor'].includes(c.type)) k.value *= inst.scale;
    delete k.off; delete k.at;
    if (c.type === 'hdistance' || c.type === 'vdistance' || c.type === 'angle' || c.type === 'fix' || c.type === 'horizontal' || c.type === 'vertical') continue;   // these depend on the turned frame: left out when the instance is turned
    sk.constraints.push(k);
  }
  sk.blocks = sk.blocks.filter((i) => i.id !== instId);
  sk.entities = sk.entities.filter((e) => e.id !== inst.at || sk.constraints.some((c) => c.refs.includes(e.id)));
  if (!sk.blocks.length) { delete sk.blocks; delete sk.blockDefs; }
  return { entities: ents.length };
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

/** Drop relations and dimensions that name derived ids which no longer exist (after a block edit); → how many. */
export function dropLost(sk) {
  const have = new Set(derived(sk).map((e) => e.id));
  const before = sk.constraints.length;
  sk.constraints = sk.constraints.filter((c) => !c.refs.some((r) => /:/.test(r) && !have.has(r)));
  return before - sk.constraints.length;
}

/** Edit: replace a definition's geometry (the edited sketch's entities and relations) → the new list with every sketch refreshed. */
export function writeBack(blocks, blockId, edited, sketches) {
  const def = blocks.find((b) => b.id === blockId);
  if (!def) return { error: tr('model.block.missing') };
  def.entities = clone(edited.entities.filter((e) => BLOCK_TYPES.includes(e.type)));
  def.constraints = clone(edited.constraints);
  def.seq = edited.seq;
  let lost = 0;
  for (const sk of sketches) { if (hasBlocks(sk)) { syncDefs(sk, blocks); lost += dropLost(sk); } }
  return { lost };
}

/** The definition alone as a sketch, for Edit block. */
export function definitionSketch(def) { return { seq: def.seq || 1, entities: clone(def.entities), constraints: clone(def.constraints || []) }; }

// ---------------------------------------------------------------- file data (untrusted)

function readDef(d, ids) {
  if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !ID.test(d.id) || ids.has(d.id)) throw new Error(tr('model.block.file.bad_id'));
  ids.add(d.id);
  if (!Array.isArray(d.base) || d.base.length !== 2 || !d.base.every(num) || !Array.isArray(d.entities) || d.entities.length > MAX_ENTITIES) throw new Error(tr('model.block.file.bad_block'));
  const eid = new Set(), ents = [];
  for (const e of d.entities) {
    if (!e || typeof e.id !== 'string' || !ID.test(e.id) || eid.has(e.id)) throw new Error(tr('model.block.file.bad_block'));
    eid.add(e.id);
    const k = e.construction === true ? { construction: true } : {};
    if (e.type === 'point' && num(e.x) && num(e.y)) ents.push({ id: e.id, type: 'point', x: e.x, y: e.y, ...k });
    else if (e.type === 'line' && typeof e.p1 === 'string' && typeof e.p2 === 'string') ents.push({ id: e.id, type: 'line', p1: e.p1, p2: e.p2, ...k });
    else if (e.type === 'circle' && typeof e.c === 'string' && num(e.r) && e.r > 0) ents.push({ id: e.id, type: 'circle', c: e.c, r: e.r, ...k });
    else if (e.type === 'arc' && typeof e.c === 'string' && typeof e.s === 'string' && typeof e.e === 'string') ents.push({ id: e.id, type: 'arc', c: e.c, s: e.s, e: e.e, ...k });
    else throw new Error(tr('model.block.file.bad_block'));
  }
  const isPt = (id) => ents.some((e) => e.id === id && e.type === 'point');
  for (const e of ents) for (const key of ['p1', 'p2', 'c', 's', 'e']) if (e[key] !== undefined && !isPt(e[key])) throw new Error(tr('model.block.file.bad_block'));
  const cons = [];
  for (const c of Array.isArray(d.constraints) ? d.constraints.slice(0, 5000) : []) {
    if (c && typeof c.id === 'string' && typeof c.type === 'string' && Array.isArray(c.refs) && c.refs.every((r) => eid.has(r))) {
      cons.push({ id: c.id, type: c.type, refs: c.refs.slice(), ...(num(c.value) ? { value: c.value } : {}), ...(Array.isArray(c.value) && c.value.every(num) ? { value: c.value.slice() } : {}), ...(c.sign === 1 || c.sign === -1 ? { sign: c.sign } : {}) });
    }
  }
  const name = typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 60) : d.id;
  return { id: d.id, name, base: [d.base[0], d.base[1]], seq: Number.isInteger(d.seq) && d.seq > 0 ? d.seq : 1, entities: ents, constraints: cons };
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

// ---------------------------------------------------------------- one block as a file

export function blockToFile(def) { return { format: FILE_FORMAT, version: FILE_VERSION, app: 'PartCraft', block: clone(def) }; }

export function blockFromFile(raw) {
  if (!raw || raw.format !== FILE_FORMAT) throw new Error(tr('model.block.file.not_block'));
  if (!Number.isInteger(raw.version) || raw.version > FILE_VERSION) throw new Error(tr('model.block.file.newer'));
  return readDef(raw.block, new Set());
}
