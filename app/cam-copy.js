/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-copy.js — 0.16 MW.900: copy and paste Manufacture operations (or a whole setup), also into another part, and take the
 * settings of one operation for another. DOM-free (Node imports it). A "packet" is plain JSON:
 * { kind: 'cadcraft-cam-ops', version, from, box, ops, tools, posts?, setup? }. Whatever is pasted is read back through
 * cam.js readStudy, so a damaged or foreign packet is refused, never trusted.
 */
import { readStudy, newSetup, newOp, OP_PARAMS, STUDY_VERSION } from './cam.js';
import { mergeTools, sameTool } from './cam-tools.js';
import { t } from './i18n.js';

export const PACKET_KIND = 'cadcraft-cam-ops';
export const PACKET_VERSION = 1;
export const PACKET_BYTES = 2 * 1024 * 1024;
/** The operation types that cut what is picked on the part (the others take the whole model). */
export const NEEDS_GEO = { pocket: true, adaptive: true, contour: true, drill: true, chamfer: true, probe: true, blend: true, bore: true, threadmill: true };

const copy = (v) => JSON.parse(JSON.stringify(v));
const refuse = (key, vars) => { throw new Error(t(key, vars)); };
const hasGeo = (o) => !!(o.geo && (o.geo.faces?.length || o.geo.edges?.length || o.geo.sketch?.loops?.length));
export const needsGeometry = (o) => !!NEEDS_GEO[o.type] && !o.restOf && !hasGeo(o);

function packetOps(study, ids) {
  const want = new Set(ids);
  return study.ops.filter((o) => want.has(o.id)).map((o) => {
    const out = copy(o);
    if (out.restOf && !want.has(out.restOf)) {
      // a detail operation taken without its main one stands alone: a plain operation of its kind, on the shapes the main one cuts
      const main = study.ops.find((m) => m.id === out.restOf);
      if (main) { out.geo = copy(main.geo); if (out.geo.sketch) out.geo.sketch.use = {}; }
      delete out.restOf;
    }
    return out;
  });
}
const usedTools = (study, ops, extra = []) => {
  const used = new Set([...ops.map((o) => o.tool), ...extra].filter(Boolean));
  return study.tools.filter((x) => used.has(x.id)).map(copy);
};
const head = (from, box) => ({ kind: PACKET_KIND, version: PACKET_VERSION, from: String(from || '').slice(0, 80), box: Array.isArray(box) ? box : null });

/** The operations with these ids (in list order) and the tools they use. */
export function copyOps(study, ids, from = '', box = null) {
  const ops = packetOps(study, ids);
  return { ...head(from, box), ops, tools: usedTools(study, ops) };
}
/** Every operation with the setup (machine, post choice, stock, origin, two sides, more places). */
export function copySetup(study, from = '', box = null) {
  const ops = packetOps(study, study.ops.map((o) => o.id));
  const setup = copy(study.setup), post = setup.machine.post;
  return { ...head(from, box), ops, tools: usedTools(study, ops, [setup.sides?.pinTool]), setup, posts: (study.posts || []).filter((p) => 'custom:' + p.id === post).map(copy) };
}

/** Text or object → a checked packet; throws a message for anything else. */
export function readPacket(src) {
  let j = src;
  if (typeof src === 'string') {
    if (src.length > PACKET_BYTES || new TextEncoder().encode(src).length > PACKET_BYTES) refuse('mfg.copy.err.big');
    try { j = JSON.parse(src); } catch { refuse('mfg.copy.err.not_packet'); }
  }
  if (!j || typeof j !== 'object' || j.kind !== PACKET_KIND) refuse('mfg.copy.err.not_packet');
  if (j.version !== PACKET_VERSION) refuse('mfg.copy.err.version');
  const full = j.setup !== undefined;
  if (full && (!j.setup || typeof j.setup !== 'object')) refuse('mfg.copy.err.not_packet');
  const st = readStudy({ version: STUDY_VERSION, setup: full ? j.setup : newSetup(), tools: j.tools, ops: j.ops, posts: full ? j.posts : [] });
  const box = Array.isArray(j.box) && j.box.length === 6 && j.box.every((v) => Number.isFinite(v)) ? j.box.slice() : null;
  return { kind: PACKET_KIND, version: PACKET_VERSION, from: String(j.from || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80), box, ops: st.ops, tools: st.tools, ...(full ? { setup: st.setup, posts: st.posts } : {}) };
}
export function packetText(packet) {
  const s = JSON.stringify(packet);
  if (new TextEncoder().encode(s).length > PACKET_BYTES) refuse('mfg.copy.err.big');
  return s;
}

/** "Pocket 1" stays when it is free; otherwise "Pocket 1 (2)", "(3)" … */
export function freeName(names, name) {
  if (!names.has(name)) return name;
  const base = name.replace(/ \(\d{1,4}\)$/, '') || name;
  for (let n = 2; ; n++) { const s = base.slice(0, 72) + ' (' + n + ')'; if (!names.has(s)) return s; }
}
const freshId = (type, taken) => { let id; do { id = newOp(type).id; } while (taken.has(id)); taken.add(id); return id; };

/**
 * Put a packet's operations into `study` (changed in place, only after everything has been checked).
 * afterId: they go behind that operation (and its detail operations); else at the end.
 * samePart false: picked geometry is dropped, since it names faces and shapes of the other part.
 * withSetup: the packet's machine, stock and origin too.
 * → { ids, names, needs (ids that need geometry picked), added (tool names), setup (true when the setup was taken) }
 */
export function pasteOps(study, packet, afterId = null, { samePart = true, withSetup = false } = {}) {
  const p = readPacket(typeof packet === 'string' ? packet : copy(packet));
  let tools = study.tools.slice();
  const toolMap = new Map(), added = [];
  for (const tl of p.tools) {
    const same = tools.find((x) => sameTool(x, tl));
    if (same) { toolMap.set(tl.id, same.id); continue; }
    const m = mergeTools(tools, [tl]);
    tools = m.tools; added.push(m.added[0].name); toolMap.set(tl.id, m.added[0].id);
  }
  if (tools.length > 200) refuse('mfg.copy.err.tools');
  if (study.ops.length + p.ops.length > 500) refuse('mfg.copy.err.ops');

  let setup = study.setup, posts = study.posts || [];
  const takeSetup = !!(withSetup && p.setup);
  if (takeSetup) {
    setup = copy(p.setup);
    if (setup.sides) {
      if (!samePart) delete setup.sides.pins;   // pins stand at places chosen on the other part
      if (setup.sides.pinTool) { const to = toolMap.get(setup.sides.pinTool); if (to) setup.sides.pinTool = to; else delete setup.sides.pinTool; }
    }
    if (setup.machine.post.startsWith('custom:')) {
      const mine = p.posts.find((q) => 'custom:' + q.id === setup.machine.post);
      let id = mine.id, n = 1;
      while (posts.some((q) => q.id === id && q.text !== mine.text)) id = mine.id.slice(0, 36) + '-' + (++n);
      if (!posts.some((q) => q.id === id)) posts = [...posts, { id, text: mine.text }];
      if (posts.length > 20) refuse('mfg.copy.err.posts');
      setup.machine.post = 'custom:' + id;
    }
  }

  const taken = new Set([...study.ops.map((o) => o.id), ...p.ops.map((o) => o.id)]);
  const idMap = new Map(p.ops.map((o) => [o.id, freshId(o.type, taken)]));
  const names = new Set(study.ops.map((o) => o.name));
  const made = p.ops.map((o) => {
    const out = copy(o);
    out.id = idMap.get(o.id);
    out.name = freeName(names, o.name); names.add(out.name);
    if (out.tool) out.tool = toolMap.get(out.tool) || null;
    if (out.restOf) { if (idMap.has(out.restOf)) out.restOf = idMap.get(out.restOf); else delete out.restOf; }
    if (!samePart) { out.geo = { faces: [], edges: [] }; delete out.params.tabAt; delete out.params.startAt; }
    if (!setup.sides) delete out.side;
    return out;
  });

  let at = study.ops.findIndex((o) => o.id === afterId);
  if (at < 0) at = study.ops.length;
  else { at++; while (at < study.ops.length && study.ops[at].restOf === afterId) at++; }
  study.tools = tools;
  study.setup = setup;
  study.posts = posts;
  study.ops.splice(at, 0, ...made);
  return { ids: made.map((o) => o.id), names: made.map((o) => o.name), needs: made.filter(needsGeometry).map((o) => o.id), added, setup: takeSetup };
}

// keys that say what is cut or where it lies on this part: they stay with the operation that has them
const STAYS = new Set(['side', 'holes', 'openSide', 'reverse', 'diameter', 'z', 'zFrom', 'zTo', 'zStart', 'stopZ', 'xFrom', 'xTo', 'axisY', 'axisZ', 'angleFrom', 'angleTo', 'length']);
// settings written only when used (cam.js readParams); they follow their kind
const EXTRAS = { rough3d: ['clearing', 'evenWidth', 'deepStep', 'fineStep'], contour: ['finish', 'finishFeed', 'leadIn', 'leadOut', 'leadInLen', 'leadOutLen', 'tabShape'], pocket: ['tabShape'], adaptive: ['entry'], face: ['oneWay'], bore: ['diaMin', 'diaMax'], drill: ['dwell', 'peckReduce', 'diaMin', 'diaMax', 'peckMin', 'order', 'chamferDia', 'pitch', 'tapDepth', 'boreOut'] };
const HOLE_PICK = new Set(['diaMin', 'diaMax']);
const lathe = (type) => type.startsWith('turn');
const fits = (spec, v) => {
  if (typeof spec === 'boolean') return typeof v === 'boolean';
  if (spec.length === 1) return v === null || Number.isFinite(v);
  if (typeof spec[0] === 'string') return spec.includes(v);
  return Number.isFinite(v) && v >= spec[0] && v <= spec[1];
};
/**
 * Take another operation's tool and every setting both kinds have, when the value is one this kind accepts.
 * Geometry, name, side and kind-only settings stay. `suits(tool)` says whether this kind can cut with that tool.
 * → the list of keys taken ('tool' among them)
 */
export function copySettings(fromOp, toOp, { suits = () => true, tools = [] } = {}) {
  const took = [];
  if (fromOp.type === 'manual' || toOp.type === 'manual') return took;
  const tool = tools.find((x) => x.id === fromOp.tool);
  if (fromOp.tool && (!tool || suits(tool))) { toOp.tool = fromOp.tool; took.push('tool'); }
  if (lathe(fromOp.type) !== lathe(toOp.type)) return took;   // a lathe's lengths are radii and a turn's feeds; a mill's are not
  const a = OP_PARAMS[fromOp.type], b = OP_PARAMS[toOp.type];
  for (const k of Object.keys(b)) {
    if (k === 'pitch' && (fromOp.type === 'threadmill' || toOp.type === 'threadmill')) continue;   // 0.16 MW.1752: a thread's pitch belongs to its holes
    if (!(k in a) || STAYS.has(k) || !fits(b[k], fromOp.params[k])) continue;
    toOp.params[k] = fromOp.params[k]; took.push(k);
  }
  if (fromOp.type === toOp.type) {
    for (const k of EXTRAS[toOp.type] || []) {
      if (HOLE_PICK.has(k)) continue;
      if (fromOp.params[k] !== undefined) { toOp.params[k] = fromOp.params[k]; took.push(k); } else delete toOp.params[k];
    }
  }
  return took;
}
